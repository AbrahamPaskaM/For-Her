import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

/**
 * Creates a sculpted champagne-gold Christmas bell profile via LatheGeometry.
 */
function createBellGeometry() {
  const points = [
    new THREE.Vector2(0.01, 0.14),
    new THREE.Vector2(0.045, 0.13),
    new THREE.Vector2(0.072, 0.08),
    new THREE.Vector2(0.09, 0.02),
    new THREE.Vector2(0.125, -0.04),
    new THREE.Vector2(0.145, -0.065),
    new THREE.Vector2(0.11, -0.065),
    new THREE.Vector2(0.06, -0.04),
  ];
  return new THREE.LatheGeometry(points, 14);
}

/**
 * Creates a compact 5-pointed star ornament geometry.
 */
function createSmallStarGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.13 : 0.058;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geom.center();
  return geom;
}

/**
 * Subtle Christmas fairy lights between flowers, hanging bells, red ribbons,
 * golden stars, small gift boxes, and glowing ornaments.
 */
export default function ChristmasDecorations({ qualityPreset }) {
  const fairyMatRef = useRef();
  const gardenOrnamentsRef = useRef();
  const bellsRef = useRef();
  const starsRef = useRef();
  const ribbonsRef = useRef();

  // 1. Warm Christmas fairy light garlands weaving organically between foreground & mid flowers
  const fairyGeom = useMemo(() => {
    const count = qualityPreset.fairyLightsCount;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    const rng = mulberry32(8842);

    const strands = [
      { x0: -9.5, z0: 15.0, x1: 8.5, z1: 11.0, sag: 0.45, h: 0.95 },
      { x0: -11.0, z0: 5.5, x1: 10.5, z1: 2.0, sag: 0.55, h: 1.05 },
      { x0: -12.0, z0: -4.5, x1: 11.5, z1: -7.5, sag: 0.6, h: 1.15 },
      { x0: -9.0, z0: -14.0, x1: 9.0, z1: -16.0, sag: 0.5, h: 1.1 },
    ];

    for (let i = 0; i < count; i++) {
      const sIdx = i % strands.length;
      const st = strands[sIdx];
      const u = Math.floor(i / strands.length) / Math.max(1, Math.floor(count / strands.length));
      const wave = Math.sin(u * Math.PI * 3.0 + sIdx) * 1.15;

      const x = THREE.MathUtils.lerp(st.x0, st.x1, u);
      const z = THREE.MathUtils.lerp(st.z0, st.z1, u) + wave;
      const catenary = Math.sin(u * Math.PI) * st.sag;
      const y = getTerrainHeight(x, z) + st.h - catenary + (rng() - 0.5) * 0.14;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      seed[i * 3] = rng() * Math.PI * 2;
      seed[i * 3 + 1] = 0.8 + rng() * 0.9;
      seed[i * 3 + 2] = rng();
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    return g;
  }, [qualityPreset.fairyLightsCount]);

  const fairyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vAlpha;
          varying float vTint;

          void main() {
            vTint = aSeed.z;
            vec3 pos = position;
            pos.y += sin(uTime * 1.4 + aSeed.x) * 0.035;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float distFade = smoothstep(46.0, 8.0, -mv.z);
            float twinkle = 0.62 + 0.38 * sin(uTime * (2.0 + aSeed.y) + aSeed.x * 3.0);
            vAlpha = distFade * twinkle;
            gl_PointSize = aSeed.y * uPixelRatio * (135.0 / max(-mv.z, 1.0));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vTint;
          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float core = exp(-d * d * 24.0);
            float halo = exp(-d * 4.5) * 0.48;
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 warmWhite = vec3(1.0, 0.96, 0.88);
            vec3 rose = vec3(0.85, 0.55, 0.67);
            vec3 col = vTint > 0.78 ? rose : mix(gold, warmWhite, core);
            gl_FragColor = vec4(col * 0.92, (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // 2. Decorative garden shepherd posts + glowing baubles + bells + stars + ribbons
  const posts = useMemo(
    () => [
      { x: -3.2, z: 12.2, rot: 0.4 },
      { x: 3.4, z: 9.8, rot: -0.35 },
      { x: -4.1, z: 2.5, rot: 0.25 },
      { x: 3.9, z: -1.8, rot: -0.4 },
      { x: -3.6, z: -9.5, rot: 0.5 },
      { x: 3.7, z: -12.8, rot: -0.3 },
    ].map((p) => ({
      ...p,
      y: getTerrainHeight(p.x, p.z),
    })),
    []
  );

  const ornamentCoords = useMemo(() => {
    const rng = mulberry32(9051);
    const items = [];
    for (let i = 0; i < 34; i++) {
      const x = (rng() - 0.5) * 26;
      const z = -19 + rng() * 38;
      if (Math.abs(x) < 1.1 && z > 2) continue;
      const y = getTerrainHeight(x, z) + 0.14 + rng() * 0.48;
      items.push({ x, y, z, scale: 0.085 + rng() * 0.055, colorIdx: i % 3 });
    }
    return items;
  }, []);

  const bellGeometry = useMemo(() => createBellGeometry(), []);
  const starGeometry = useMemo(() => createSmallStarGeometry(), []);
  const bellDummy = useMemo(() => new THREE.Object3D(), []);
  const postMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#3c2f3e', roughness: 0.6, metalness: 0.4 }),
    []
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();

    // Populate scattered glowing garden ornaments
    if (gardenOrnamentsRef.current) {
      const palette = [
        new THREE.Color('#A82E43'),
        new THREE.Color('#E8C98A'),
        new THREE.Color('#D98BAA'),
      ];
      ornamentCoords.forEach((o, i) => {
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(o.scale);
        dummy.updateMatrix();
        gardenOrnamentsRef.current.setMatrixAt(i, dummy.matrix);
        gardenOrnamentsRef.current.setColorAt(i, palette[o.colorIdx]);
      });
      gardenOrnamentsRef.current.instanceMatrix.needsUpdate = true;
      if (gardenOrnamentsRef.current.instanceColor) {
        gardenOrnamentsRef.current.instanceColor.needsUpdate = true;
      }
    }

    // Populate hanging bells, golden stars & red ribbons on posts
    posts.forEach((p, i) => {
      if (bellsRef.current) {
        dummy.position.set(p.x + Math.cos(p.rot) * 0.24, p.y + 1.18, p.z + Math.sin(p.rot) * 0.24);
        dummy.rotation.set(0.06, p.rot, 0.08);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        bellsRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (starsRef.current) {
        dummy.position.set(p.x, p.y + 1.48, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(1.05);
        dummy.updateMatrix();
        starsRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ribbonsRef.current) {
        dummy.position.set(p.x + Math.cos(p.rot) * 0.16, p.y + 1.32, p.z + Math.sin(p.rot) * 0.16);
        dummy.rotation.set(0.25, p.rot + Math.PI * 0.5, 0.15);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        ribbonsRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (bellsRef.current) bellsRef.current.instanceMatrix.needsUpdate = true;
    if (starsRef.current) starsRef.current.instanceMatrix.needsUpdate = true;
    if (ribbonsRef.current) ribbonsRef.current.instanceMatrix.needsUpdate = true;
  }, [ornamentCoords, posts]);

  useEffect(() => {
    return () => {
      fairyGeom.dispose();
      fairyMat.dispose();
      bellGeometry.dispose();
      starGeometry.dispose();
      postMat.dispose();
    };
  }, [fairyGeom, fairyMat, bellGeometry, starGeometry, postMat]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (fairyMatRef.current) {
      fairyMatRef.current.uniforms.uTime.value = t;
    }

    // Gentle breeze sway on hanging bells (skip per-frame matrix uploads on mobile low tier)
    if (bellsRef.current && qualityPreset.tier !== 'low') {
      posts.forEach((p, i) => {
        bellDummy.position.set(p.x + Math.cos(p.rot) * 0.24, p.y + 1.18, p.z + Math.sin(p.rot) * 0.24);
        bellDummy.rotation.set(
          Math.sin(t * 1.4 + i) * 0.08,
          p.rot,
          Math.cos(t * 1.2 + i) * 0.1
        );
        bellDummy.scale.setScalar(1.0);
        bellDummy.updateMatrix();
        bellsRef.current.setMatrixAt(i, bellDummy.matrix);
      });
      bellsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Cozy foreground small gift accent beside a front-right lantern post
  const frontGiftPos = useMemo(
    () => [3.55, getTerrainHeight(3.55, 9.5), 9.5],
    []
  );

  return (
    <group>
      {/* Warm Christmas Fairy Lights between flowers */}
      <points key={`fairy-${qualityPreset.fairyLightsCount}`} geometry={fairyGeom} frustumCulled={false}>
        <primitive object={fairyMat} ref={fairyMatRef} attach="material" />
      </points>

      {/* Small Glowing Ornaments throughout the garden */}
      <instancedMesh ref={gardenOrnamentsRef} args={[undefined, undefined, ornamentCoords.length]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial
          roughness={0.22}
          metalness={0.62}
          emissive="#5e3a46"
          emissiveIntensity={0.22}
        />
      </instancedMesh>

      {/* Slender Pine-Bronze Posts */}
      {posts.map((p, idx) => (
        <group key={idx} position={[p.x, p.y, p.z]} rotation={[0, p.rot, 0]}>
          <mesh position={[0, 0.72, 0]} material={postMat}>
            <cylinderGeometry args={[0.02, 0.026, 1.44, 6]} />
          </mesh>
          <mesh position={[0.12, 1.36, 0]} rotation={[0, 0, -Math.PI * 0.35]} material={postMat}>
            <cylinderGeometry args={[0.012, 0.015, 0.32, 6]} />
          </mesh>
        </group>
      ))}

      {/* Hanging Golden Christmas Bells */}
      <instancedMesh ref={bellsRef} args={[bellGeometry, undefined, posts.length]}>
        <meshStandardMaterial
          color="#E8C98A"
          emissive="#E8C98A"
          emissiveIntensity={0.48}
          roughness={0.24}
          metalness={0.78}
        />
      </instancedMesh>

      {/* Golden Stars crowning posts */}
      <instancedMesh ref={starsRef} args={[starGeometry, undefined, posts.length]}>
        <meshStandardMaterial
          color="#E8C98A"
          emissive="#E8C98A"
          emissiveIntensity={0.65}
          roughness={0.25}
          metalness={0.65}
        />
      </instancedMesh>

      {/* Red Ribbons accenting posts */}
      <instancedMesh ref={ribbonsRef} args={[undefined, undefined, posts.length]}>
        <torusKnotGeometry args={[0.068, 0.018, 14, 5, 2, 3]} />
        <meshStandardMaterial
          color="#A82E43"
          emissive="#A82E43"
          emissiveIntensity={0.22}
          roughness={0.35}
        />
      </instancedMesh>

      {/* Tasteful Small Gift Boxes nestled near foreground lantern post */}
      <group position={frontGiftPos} rotation={[0, -0.32, 0]}>
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[0.34, 0.28, 0.34]} />
          <meshStandardMaterial color="#A82E43" roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.145, 0]}>
          <boxGeometry args={[0.355, 0.29, 0.06]} />
          <meshStandardMaterial color="#E8C98A" emissive="#E8C98A" emissiveIntensity={0.18} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.145, 0]}>
          <boxGeometry args={[0.06, 0.29, 0.355]} />
          <meshStandardMaterial color="#E8C98A" emissive="#E8C98A" emissiveIntensity={0.18} metalness={0.5} />
        </mesh>

        <mesh position={[0.32, 0.1, 0.16]} rotation={[0, 0.5, 0]}>
          <boxGeometry args={[0.24, 0.2, 0.24]} />
          <meshStandardMaterial color="#FFF9F2" roughness={0.4} />
        </mesh>
        <mesh position={[0.32, 0.105, 0.16]} rotation={[0, 0.5, 0]}>
          <boxGeometry args={[0.252, 0.21, 0.045]} />
          <meshStandardMaterial color="#A82E43" emissive="#A82E43" emissiveIntensity={0.18} />
        </mesh>
      </group>
    </group>
  );
}
