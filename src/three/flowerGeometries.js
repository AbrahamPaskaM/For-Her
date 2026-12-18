import * as THREE from 'three';

/**
 * Procedural botanical 3D geometry generator.
 * Produces rich, organic multi-layered flower geometries with custom vertex attributes:
 *  - aPart: float (0 = stem/leaf/calyx, 1 = petal, 2 = pollen/stamen center)
 *  - aPetalData: vec4 (u in [-1,1], v in [0,1], radialAngle, unfurlDirection)
 *  - aHeadAnchor: vec3 (pivot origin of the flower head for per-instance blooming)
 */

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.parts = [];
    this.petalData = [];
    this.headAnchors = [];
    this.indices = [];
  }

  addVertex(px, py, pz, part, u, v, radialAngle, unfurlDir, anchor) {
    const idx = this.positions.length / 3;
    this.positions.push(px, py, pz);
    this.normals.push(0, 1, 0); // computed later via computeVertexNormals
    this.parts.push(part);
    this.petalData.push(u, v, radialAngle, unfurlDir);
    this.headAnchors.push(anchor[0], anchor[1], anchor[2]);
    return idx;
  }

  addTriangle(a, b, c) {
    this.indices.push(a, b, c);
  }

  addQuad(a, b, c, d) {
    this.indices.push(a, b, c, a, c, d);
  }

  /**
   * Builds a tapered, curved 3D stem along a cubic spline and returns the top anchor point.
   */
  addStem({
    height = 0.7,
    baseRadius = 0.015,
    topRadius = 0.008,
    curveX = 0.04,
    curveZ = 0.02,
    segments = 6,
    radialSegs = 5,
  }) {
    const ringIndices = [];
    let topCenter = [curveX, height, curveZ];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const cx = Math.sin(t * Math.PI * 0.85) * curveX;
      const cz = Math.sin(t * Math.PI * 0.75 + 0.4) * curveZ;
      // Extend stem root -0.06m below origin so sloped flowers never float
      const cy = THREE.MathUtils.lerp(-0.06, height, t);
      const r = THREE.MathUtils.lerp(baseRadius, topRadius, t);

      if (i === segments) {
        topCenter = [cx, cy, cz];
      }

      const ring = [];
      for (let j = 0; j < radialSegs; j++) {
        const ang = (j / radialSegs) * Math.PI * 2;
        const vx = cx + Math.cos(ang) * r;
        const vz = cz + Math.sin(ang) * r;
        ring.push(this.addVertex(vx, cy, vz, 0.0, 0, t, 0, 0, topCenter));
      }
      ringIndices.push(ring);
    }

    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const nextJ = (j + 1) % radialSegs;
        this.addQuad(
          ringIndices[i][j],
          ringIndices[i + 1][j],
          ringIndices[i + 1][nextJ],
          ringIndices[i][nextJ]
        );
      }
    }

    return topCenter;
  }

  /**
   * Evaluates stem center offset at normalized height t in [0, 1].
   */
  static stemPoint(t, height, curveX, curveZ) {
    return [
      Math.sin(t * Math.PI * 0.85) * curveX,
      t * height,
      Math.sin(t * Math.PI * 0.75 + 0.4) * curveZ,
    ];
  }

  /**
   * Adds an arched, cambered botanical leaf blade attached to the stem.
   */
  addLeaf({
    origin,
    angle = 0,
    length = 0.22,
    maxWidth = 0.065,
    pitch = 0.55,
    droop = 0.28,
    anchor,
    uSegs = 2,
    vSegs = 4,
    part = 0.0,
  }) {
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const sideX = -dirZ;
    const sideZ = dirX;

    const grid = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      // Leaf silhouette: narrow petiole -> full belly -> pointed apex
      const widthEnv = Math.sin(Math.pow(v, 0.72) * Math.PI) * (1.0 - 0.15 * v);
      const halfW = maxWidth * widthEnv;

      const reach = length * v;
      const archY = length * (Math.sin(v * Math.PI * 0.65) * pitch - v * v * droop);

      const row = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = (iu / uSegs) * 2 - 1; // -1 to 1
        // Midrib V-fold & soft lateral camber
        const crease = Math.abs(u) * halfW * 0.28;
        const wOffset = u * halfW;

        const px = origin[0] + dirX * reach + sideX * wOffset;
        const py = origin[1] + archY + crease;
        const pz = origin[2] + dirZ * reach + sideZ * wOffset;

        row.push(this.addVertex(px, py, pz, part, u, v, angle, 0, anchor));
      }
      grid.push(row);
    }

    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        this.addQuad(grid[iv][iu], grid[iv + 1][iu], grid[iv + 1][iu + 1], grid[iv][iu + 1]);
      }
    }
  }

  /**
   * Adds a sculpted parametric 3D petal with cupping, recurve, and optional notched edge.
   */
  addPetal({
    anchor,
    angle = 0,
    tilt = 0.6, // radians from UP axis (0 = straight up, PI/2 = horizontal)
    length = 0.13,
    width = 0.085,
    cup = 0.028,
    recurve = 0.02,
    twist = 0.0,
    baseRadius = 0.012,
    baseYOffset = 0.0,
    notch = 0.0,
    ruffle = 0.0,
    uSegs = 3,
    vSegs = 4,
    unfurlDir = 1.0,
    part = 1.0,
  }) {
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const sideX = -dirZ;
    const sideZ = dirX;

    const sinT = Math.sin(tilt);
    const cosT = Math.cos(tilt);

    const grid = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      // Organic obovate / teardrop petal profile
      const profile = Math.pow(Math.sin(Math.pow(v, 0.68) * Math.PI * 0.94), 0.78);
      const halfW = width * 0.5 * (0.18 + 0.82 * profile);

      // Longitudinal spine curve (gentle outward belly + tip recurve)
      const spineLen = length * v;
      const belly = Math.sin(v * Math.PI) * cup * 0.7;
      const tipCurl = Math.pow(Math.max(0, v - 0.55) / 0.45, 2.0) * recurve;

      const row = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = (iu / uSegs) * 2 - 1; // -1..1
        // Cupping across width: edges curl inward toward flower center
        const lateralCup = (1.0 - u * u) * cup * Math.sin(v * Math.PI * 0.88);
        // Optional cosmos/carnation notched tip
        const tipNotch = notch * Math.pow(v, 3.0) * (1.0 - Math.abs(u) * 0.85) * 0.018;
        const marginRuffle = ruffle * Math.sin(u * Math.PI * 2.5 + angle) * Math.pow(v, 1.5);

        const localR =
          baseRadius +
          (spineLen - tipNotch) * sinT +
          (belly - lateralCup + tipCurl) * cosT;
        const localY =
          baseYOffset +
          (spineLen - tipNotch) * cosT -
          (belly - lateralCup + tipCurl) * sinT +
          marginRuffle;
        const localSide = u * halfW + twist * v * 0.015;

        const px = anchor[0] + dirX * localR + sideX * localSide;
        const py = anchor[1] + localY;
        const pz = anchor[2] + dirZ * localR + sideZ * localSide;

        row.push(this.addVertex(px, py, pz, part, u, v, angle, unfurlDir, anchor));
      }
      grid.push(row);
    }

    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        this.addQuad(grid[iv][iu], grid[iv + 1][iu], grid[iv + 1][iu + 1], grid[iv][iu + 1]);
      }
    }
  }

  /**
   * Adds a smooth convex pollen/receptacle dome at flower center.
   */
  addCenterDome({ anchor, radius = 0.032, height = 0.02, rings = 3, segs = 10, part = 2.0 }) {
    const topIdx = this.addVertex(
      anchor[0],
      anchor[1] + height,
      anchor[2],
      part,
      0,
      1,
      0,
      0,
      anchor
    );
    const ringList = [];

    for (let r = 1; r <= rings; r++) {
      const t = r / rings;
      const rad = Math.sin(t * Math.PI * 0.5) * radius;
      const y = Math.cos(t * Math.PI * 0.5) * height;
      const ring = [];
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        ring.push(
          this.addVertex(
            anchor[0] + Math.cos(ang) * rad,
            anchor[1] + y,
            anchor[2] + Math.sin(ang) * rad,
            part,
            0,
            1.0 - t * 0.5,
            ang,
            0,
            anchor
          )
        );
      }
      ringList.push(ring);
    }

    for (let s = 0; s < segs; s++) {
      const nextS = (s + 1) % segs;
      this.addTriangle(topIdx, ringList[0][nextS], ringList[0][s]);
    }
    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const nextS = (s + 1) % segs;
        this.addQuad(
          ringList[r][s],
          ringList[r][nextS],
          ringList[r + 1][nextS],
          ringList[r + 1][s]
        );
      }
    }
  }

  toBufferGeometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(this.parts, 1));
    geometry.setAttribute('aPetalData', new THREE.Float32BufferAttribute(this.petalData, 4));
    geometry.setAttribute('aHeadAnchor', new THREE.Float32BufferAttribute(this.headAnchors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/**
 * 1. ROSE: Lush phyllotaxis spiral of 15 doubly-curved velvet petals + calyx + curved stem + leaves.
 */
export function createRoseGeometry() {
  const b = new MeshBuilder();
  const height = 0.50;
  const curveX = 0.032;
  const curveZ = 0.016;

  const anchor = b.addStem({
    height,
    baseRadius: 0.018,
    topRadius: 0.012,
    curveX,
    curveZ,
    segments: 5,
    radialSegs: 5,
  });

  // Three lush leaves grounding & framing the rose stem
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.24, height, curveX, curveZ),
    angle: 5.1,
    length: 0.17,
    maxWidth: 0.066,
    pitch: 0.45,
    droop: 0.3,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.46, height, curveX, curveZ),
    angle: 0.45,
    length: 0.165,
    maxWidth: 0.062,
    pitch: 0.5,
    droop: 0.28,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.68, height, curveX, curveZ),
    angle: 3.45,
    length: 0.14,
    maxWidth: 0.055,
    pitch: 0.46,
    droop: 0.24,
    anchor,
  });

  // 5 green sepals beneath bloom
  for (let i = 0; i < 5; i++) {
    b.addPetal({
      anchor,
      angle: (i / 5) * Math.PI * 2 + 0.3,
      tilt: 1.32,
      length: 0.065,
      width: 0.028,
      cup: 0.008,
      recurve: 0.015,
      baseRadius: 0.014,
      baseYOffset: -0.005,
      uSegs: 2,
      vSegs: 2,
      unfurlDir: 0.4,
      part: 0.0,
    });
  }

  // Golden-angle spiral petals from tight inner bud out to recurved outer petals
  const goldenAngle = 2.3999632;
  const petalCount = 15;
  for (let i = 0; i < petalCount; i++) {
    const t = i / (petalCount - 1); // 0 = innermost, 1 = outermost
    const angle = i * goldenAngle;
    const tilt = THREE.MathUtils.lerp(0.24, 0.98, Math.pow(t, 0.85));
    const length = THREE.MathUtils.lerp(0.088, 0.138, t);
    const width = THREE.MathUtils.lerp(0.068, 0.135, t);
    const cup = THREE.MathUtils.lerp(0.036, 0.024, t);
    const recurve = THREE.MathUtils.lerp(0.005, 0.032, t);
    const baseRadius = THREE.MathUtils.lerp(0.006, 0.028, t);
    const baseYOffset = THREE.MathUtils.lerp(0.014, -0.004, t);

    b.addPetal({
      anchor,
      angle,
      tilt,
      length,
      width,
      cup,
      recurve,
      twist: 0.35 * (1.0 - t * 0.5),
      baseRadius,
      baseYOffset,
      ruffle: t * 0.004,
      uSegs: 3,
      vSegs: 4,
      unfurlDir: 0.55 + t * 0.65,
      part: 1.0,
    });
  }

  return b.toBufferGeometry();
}

/**
 * 2. TULIP: Sculpted 6-petal chalice bloom (3 inner + 3 outer) + dark stamen core + sweeping ribbon leaves.
 */
export function createTulipGeometry() {
  const b = new MeshBuilder();
  const height = 0.46;
  const curveX = -0.022;
  const curveZ = 0.02;

  const anchor = b.addStem({
    height,
    baseRadius: 0.018,
    topRadius: 0.013,
    curveX,
    curveZ,
    segments: 5,
    radialSegs: 5,
  });

  // Broad sweeping basal tulip leaves
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.06, height, curveX, curveZ),
    angle: 1.1,
    length: 0.31,
    maxWidth: 0.072,
    pitch: 1.08,
    droop: 0.18,
    anchor,
    vSegs: 5,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.12, height, curveX, curveZ),
    angle: 4.1,
    length: 0.27,
    maxWidth: 0.064,
    pitch: 1.02,
    droop: 0.2,
    anchor,
    vSegs: 5,
  });

  // Inner stamen core
  b.addCenterDome({
    anchor: [anchor[0], anchor[1] + 0.015, anchor[2]],
    radius: 0.022,
    height: 0.045,
    rings: 2,
    segs: 6,
    part: 2.0,
  });

  // 3 inner cupped petals
  for (let i = 0; i < 3; i++) {
    b.addPetal({
      anchor,
      angle: (i / 3) * Math.PI * 2,
      tilt: 0.34,
      length: 0.17,
      width: 0.112,
      cup: 0.042,
      recurve: -0.008, // curves subtly inward at tip
      baseRadius: 0.014,
      uSegs: 4,
      vSegs: 5,
      unfurlDir: 0.9,
      part: 1.0,
    });
  }

  // 3 outer staggered chalice petals
  for (let i = 0; i < 3; i++) {
    b.addPetal({
      anchor,
      angle: (i / 3) * Math.PI * 2 + Math.PI / 3,
      tilt: 0.43,
      length: 0.175,
      width: 0.118,
      cup: 0.044,
      recurve: 0.006,
      baseRadius: 0.022,
      baseYOffset: -0.004,
      uSegs: 4,
      vSegs: 5,
      unfurlDir: 1.15,
      part: 1.0,
    });
  }

  return b.toBufferGeometry();
}

/**
 * 3. COSMOS: 8 wide fluted petals with delicately scalloped tips + golden pollen disc + tall slender stem.
 */
export function createCosmosGeometry() {
  const b = new MeshBuilder();
  const height = 0.58;
  const curveX = 0.038;
  const curveZ = -0.024;

  const anchor = b.addStem({
    height,
    baseRadius: 0.014,
    topRadius: 0.009,
    curveX,
    curveZ,
    segments: 5,
    radialSegs: 5,
  });

  // Lush foliage along cosmos stem
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.22, height, curveX, curveZ),
    angle: 2.3,
    length: 0.16,
    maxWidth: 0.045,
    pitch: 0.5,
    droop: 0.26,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.42, height, curveX, curveZ),
    angle: 0.9,
    length: 0.155,
    maxWidth: 0.04,
    pitch: 0.55,
    droop: 0.24,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.60, height, curveX, curveZ),
    angle: 3.8,
    length: 0.135,
    maxWidth: 0.036,
    pitch: 0.52,
    droop: 0.22,
    anchor,
  });

  // Golden center disk
  b.addCenterDome({
    anchor,
    radius: 0.032,
    height: 0.018,
    rings: 3,
    segs: 10,
    part: 2.0,
  });

  // 8 wide gently fluted petals angled upward slightly to catch sunset/moonlight
  const petalCount = 8;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2 + (i % 2) * 0.04;
    b.addPetal({
      anchor,
      angle,
      tilt: 1.15 + (i % 2) * 0.07,
      length: 0.125,
      width: 0.078,
      cup: 0.012,
      recurve: 0.014,
      baseRadius: 0.022,
      notch: 0.85,
      ruffle: 0.005,
      uSegs: 4,
      vSegs: 4,
      unfurlDir: -0.35, // lifts upward & opens when bloomed
      part: 1.0,
    });
  }

  return b.toBufferGeometry();
}

/**
 * 4. DAISY: 18 slender cambered ray petals in two staggered rings around a sunny golden button.
 */
export function createDaisyGeometry() {
  const b = new MeshBuilder();
  const height = 0.36;
  const curveX = -0.02;
  const curveZ = -0.018;

  const anchor = b.addStem({
    height,
    baseRadius: 0.014,
    topRadius: 0.009,
    curveX,
    curveZ,
    segments: 4,
    radialSegs: 5,
  });

  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.14, height, curveX, curveZ),
    angle: 0.6,
    length: 0.14,
    maxWidth: 0.048,
    pitch: 0.4,
    droop: 0.28,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.26, height, curveX, curveZ),
    angle: 2.4,
    length: 0.135,
    maxWidth: 0.045,
    pitch: 0.44,
    droop: 0.28,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.40, height, curveX, curveZ),
    angle: 5.0,
    length: 0.12,
    maxWidth: 0.04,
    pitch: 0.42,
    droop: 0.26,
    anchor,
  });

  b.addCenterDome({
    anchor,
    radius: 0.034,
    height: 0.024,
    rings: 3,
    segs: 10,
    part: 2.0,
  });

  const petalCount = 18;
  for (let i = 0; i < petalCount; i++) {
    const isOuter = i % 2 === 0;
    const angle = (i / petalCount) * Math.PI * 2;
    b.addPetal({
      anchor,
      angle,
      tilt: isOuter ? 1.38 : 1.24,
      length: isOuter ? 0.105 : 0.096,
      width: 0.026,
      cup: 0.004,
      recurve: 0.018,
      baseRadius: 0.024,
      baseYOffset: isOuter ? -0.002 : 0.002,
      uSegs: 2,
      vSegs: 3,
      unfurlDir: -0.32,
      part: 1.0,
    });
  }

  return b.toBufferGeometry();
}

/**
 * 5. LAVENDER / MEADOW SPIRE: Vertical rhythm of spiraling bell-florets up an aromatic stalk.
 */
export function createLavenderGeometry() {
  const b = new MeshBuilder();
  const height = 0.54;
  const curveX = 0.028;
  const curveZ = 0.024;

  const anchor = b.addStem({
    height,
    baseRadius: 0.014,
    topRadius: 0.008,
    curveX,
    curveZ,
    segments: 6,
    radialSegs: 5,
  });

  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.14, height, curveX, curveZ),
    angle: 0.6,
    length: 0.17,
    maxWidth: 0.032,
    pitch: 0.85,
    droop: 0.18,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.24, height, curveX, curveZ),
    angle: 3.7,
    length: 0.16,
    maxWidth: 0.028,
    pitch: 0.85,
    droop: 0.18,
    anchor,
  });
  b.addLeaf({
    origin: MeshBuilder.stemPoint(0.34, height, curveX, curveZ),
    angle: 2.1,
    length: 0.14,
    maxWidth: 0.026,
    pitch: 0.78,
    droop: 0.18,
    anchor,
  });

  const floretCount = 18;
  const goldenAngle = 2.39996;
  for (let i = 0; i < floretCount; i++) {
    const u = i / (floretCount - 1);
    const stemT = THREE.MathUtils.lerp(0.62, 1.0, u);
    const pt = MeshBuilder.stemPoint(stemT, height, curveX, curveZ);
    const ang = i * goldenAngle;
    const size = THREE.MathUtils.lerp(1.08, 0.62, u);

    b.addPetal({
      anchor: pt,
      angle: ang,
      tilt: 0.78 + (1.0 - u) * 0.25,
      length: 0.048 * size,
      width: 0.034 * size,
      cup: 0.014 * size,
      recurve: 0.005,
      baseRadius: 0.006,
      uSegs: 2,
      vSegs: 2,
      unfurlDir: 0.55,
      part: 1.0,
    });
  }

  return b.toBufferGeometry();
}
