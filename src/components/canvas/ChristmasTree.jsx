import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';
import ChristmasGifts from './ChristmasGifts';

export const TREE_BASE_POS = [-5.3, getTerrainHeight(-5.3, -22.5), -22.5];

/**
 * Builds a single 3D compound evergreen pine bough spray extending along +Z (0 -> 1).
 * Contains multiple fanned, V-creased pine needle clusters so instanced tiers create
 * organic jagged branch silhouettes rather than smooth cones.
 */
function createPineBoughGeometry() {
  const positions = [];
  const tips = [];
  const indices = [];

  const addVertex = (x, y, z, tip) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    tips.push(tip);
    return idx;
  };

  const addNeedleLeaflet = (ox, oy, oz, yaw, pitch, len, width, baseTip, endTip) => {
    const dirX = Math.sin(yaw) * Math.cos(pitch);
    const dirY = Math.sin(pitch);
    const dirZ = Math.cos(yaw) * Math.cos(pitch);
    const sideX = Math.cos(yaw);
    const sideZ = -Math.sin(yaw);

    const p0 = addVertex(ox, oy, oz, baseTip);
    const midZ = oz + dirZ * len * 0.55;
    const midX = ox + dirX * len * 0.55;
    const midY = oy + dirY * len * 0.55;

    // Slight V-fold camber for realistic pine spray catchlight
    const pL = addVertex(midX - sideX * width * 0.5, midY + width * 0.14, midZ - sideZ * width * 0.5, (baseTip + endTip) * 0.55);
    const pR = addVertex(midX + sideX * width * 0.5, midY + width * 0.14, midZ + sideZ * width * 0.5, (baseTip + endTip) * 0.55);
    const pTip = addVertex(ox + dirX * len, oy + dirY * len - len * 0.08, oz + dirZ * len, endTip);

    indices.push(p0, pL, pTip, p0, pTip, pR);
  };

  // Central drooping spine shoots + paired lateral needle sub-sprays
  const pairs = 6;
  for (let i = 0; i < pairs; i++) {
    const u = i / (pairs - 1);
    const z = u * 0.72;
    const droop = -u * u * 0.16;
    const sprayLen = THREE.MathUtils.lerp(0.46, 0.24, u);
    const sprayW = THREE.MathUtils.lerp(0.24, 0.14, u);

    // Left & right fanning lateral sprays
    addNeedleLeaflet(0, droop, z, -0.68, 0.12 - u * 0.18, sprayLen, sprayW, u * 0.55, Math.min(1, u * 0.55 + 0.42));
    addNeedleLeaflet(0, droop, z, 0.68, 0.12 - u * 0.18, sprayLen, sprayW, u * 0.55, Math.min(1, u * 0.55 + 0.42));

    // Upper tufted pine crown shoots for lush volumetric depth
    if (i > 0) {
      addNeedleLeaflet(0, droop + 0.02, z, (i % 2 === 0 ? 0.25 : -0.25), 0.34 - u * 0.2, sprayLen * 0.85, sprayW * 0.85, u * 0.6, Math.min(1, u * 0.6 + 0.38));
    }
  }
  // Terminal apex pine frond
  addNeedleLeaflet(0, -0.15, 0.66, 0.0, -0.08, 0.36, 0.2, 0.7, 1.0);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('aTip', new THREE.Float32BufferAttribute(tips, 1));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Faceted 3D 5-pointed star geometry for tree topper.
 */
function createStarGeometry(outerR = 0.42, innerR = 0.18, depth = 0.12) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 2,
  });
  geom.center();
  return geom;
}

export default function ChristmasTree({
  nightProgressRef,
  treeLightProgressRef,
  snowEnabled,
  qualityPreset,
  lightsOn = true,
  lightColor = 'gold',
  starOn = true,
  sparkleNonce = 0,
  letterOpen = false,
  activeGiftIdx = -1,
  openedGiftIds = [],
  onTreeClick,
  onOpenGiftBox,
  onSecretStarUnlocked,
}) {
  const boughsRef = useRef();
  const pineMatRef = useRef();
  const lightsMatRef = useRef();
  const starHaloMatRef = useRef();
  const starHaloRef = useRef();
  const starMeshRef = useRef();
  const starMatRef = useRef();
  const ornamentsRef = useRef();
  const pointLightRef = useRef();
  const burstMatRef = useRef();
  const sparkleBurstStartRef = useRef(-999);
  const currentTimeRef = useRef(0);
  const starClicksRef = useRef(0);
  const [starBoost, setStarBoost] = useState(0);
  const treeTapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const starTapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const colorWeightsRef = useRef(new THREE.Vector3(1, 0, 0));

  const treeHeight = 8.4;
  const boughCount = qualityPreset.treeBoughsCount || 210;

  const boughGeometry = useMemo(() => createPineBoughGeometry(), []);

  // Rich dark-green pine foliage shader with subtle tip-only frost and warm inner candlelight
  const pineMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          uNightProgress: { value: 1 },
          uTreeLight: { value: 1 },
          uSnowEnabled: { value: 1 },
          uNightFogColor: { value: new THREE.Color('#1a102e') },
          uSunsetFogColor: { value: new THREE.Color('#3B2344') },
        },
        vertexShader: /* glsl */ `
          attribute float aTip;
          varying float vTip;
          varying vec3 vNormal;
          varying vec3 vWorldPos;

          void main() {
            vTip = aTip;
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            mat3 nm = mat3(modelMatrix) * mat3(instanceMatrix);
            vNormal = normalize(nm * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uNightProgress;
          uniform float uTreeLight;
          uniform float uSnowEnabled;
          uniform vec3 uNightFogColor;
          uniform vec3 uSunsetFogColor;

          varying float vTip;
          varying vec3 vNormal;
          varying vec3 vWorldPos;

          void main() {
            vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
            N = normalize(N + vec3(0.0, 0.0001, 0.0));
            vec3 L = normalize(vec3(-0.22, 0.52, -0.82));
            float diff = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);

            // Rich dark evergreen pine (#174C35) deepening cleanly toward trunk interior
            vec3 innerShadow = vec3(0.025, 0.095, 0.068);
            vec3 pineMid = vec3(0.065, 0.23, 0.165);
            vec3 pineTip = vec3(0.115, 0.34, 0.24); // #174C35 family

            vec3 foliage = mix(innerShadow, mix(pineMid, pineTip, diff), smoothstep(0.05, 0.85, vTip));

            // Delicate snow dusting ONLY on outer upper needle tips (never white cones)
            vec3 snowWhite = vec3(1.0, 0.976, 0.949); // #FFF9F2
            float tipFrost = smoothstep(0.74, 0.98, vTip) * smoothstep(0.42, 0.92, N.y) * 0.32 * uSnowEnabled;
            vec3 base = mix(foliage, snowWhite, tipFrost);

            // Progressive warm golden candlelight glow from the tree's fairy lights
            vec3 warmGlow = vec3(0.91, 0.79, 0.54) * (0.14 + 0.28 * vTip) * uTreeLight;
            vec3 ambient = vec3(0.18, 0.15, 0.28);
            vec3 moonFill = vec3(0.42, 0.40, 0.68) * diff * 0.48;
            vec3 lit = base * (ambient + moonFill) + base * warmGlow;

            float dist = length(cameraPosition - vWorldPos);
            float fogFactor = clamp(1.0 - exp(-pow(dist * 0.0138, 1.55)), 0.0, 1.0);
            vec3 fogColor = mix(uSunsetFogColor, uNightFogColor, uNightProgress);
            gl_FragColor = vec4(mix(lit, fogColor, fogFactor), 1.0);
          }
        `,
      }),
    []
  );

  // Populate layered pine boughs across 12 staggered whorls
  useEffect(() => {
    const mesh = boughsRef.current;
    if (!mesh) return;
    const rng = mulberry32(2512);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < boughCount; i++) {
      const u = i / Math.max(1, boughCount - 1); // 0 = bottom skirt, 1 = crown apex
      const y = 0.85 + u * (treeHeight - 1.25) + (rng() - 0.5) * 0.22;
      const maxLen = THREE.MathUtils.lerp(2.75, 0.42, Math.pow(u, 0.86));
      const yaw = i * 2.39996 + (rng() - 0.5) * 0.4;
      const pitch = THREE.MathUtils.lerp(0.24, -0.18, u) + (rng() - 0.5) * 0.16;

      // Offset slightly outward from trunk center so branches overlap organically
      const rOffset = THREE.MathUtils.lerp(0.18, 0.04, u);
      dummy.position.set(Math.sin(yaw) * rOffset, y, Math.cos(yaw) * rOffset);
      dummy.rotation.set(pitch, yaw, (rng() - 0.5) * 0.24);
      const lenScale = maxLen * (0.88 + rng() * 0.26);
      const widthScale = THREE.MathUtils.lerp(1.55, 0.55, u) * (0.88 + rng() * 0.24);
      dummy.scale.set(widthScale, widthScale * 0.9, lenScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boughCount]);

  // Spiraling warm golden fairy lights + small crimson & champagne-gold ornaments
  const { lightsGeom, ornamentData } = useMemo(() => {
    const lightCount = qualityPreset.treeLightsCount;
    const rng = mulberry32(1225);

    const lPos = new Float32Array(lightCount * 3);
    const lSeed = new Float32Array(lightCount * 4); // x: phase, y: size, z: hue, w: normalized height

    for (let i = 0; i < lightCount; i++) {
      const u = i / lightCount;
      const y = 0.95 + u * (treeHeight - 1.35);
      const radius = THREE.MathUtils.lerp(2.52, 0.34, Math.pow(u, 0.88)) + (rng() - 0.5) * 0.18;
      const theta = u * Math.PI * 16 + (rng() - 0.5) * 0.35;

      lPos[i * 3] = Math.cos(theta) * radius;
      lPos[i * 3 + 1] = y;
      lPos[i * 3 + 2] = Math.sin(theta) * radius;

      lSeed[i * 4] = rng() * Math.PI * 2;
      lSeed[i * 4 + 1] = 0.85 + rng() * 0.75;
      lSeed[i * 4 + 2] = rng();
      lSeed[i * 4 + 3] = u;
    }

    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    lg.setAttribute('aSeed', new THREE.BufferAttribute(lSeed, 4));

    const ornCount = 46;
    const ornList = [];
    for (let i = 0; i < ornCount; i++) {
      const u = 0.07 + (i / ornCount) * 0.84;
      const y = 1.0 + u * (treeHeight - 1.65);
      const radius = THREE.MathUtils.lerp(2.42, 0.36, Math.pow(u, 0.88)) * (0.86 + (i % 3) * 0.06);
      const theta = i * 2.39996;
      ornList.push({
        pos: [Math.cos(theta) * radius, y, Math.sin(theta) * radius],
        scale: 0.095 + (i % 3) * 0.018,
        isRed: i % 2 === 0,
      });
    }

    return { lightsGeom: lg, ornamentData: ornList };
  }, [qualityPreset.treeLightsCount]);

  useEffect(() => {
    const mesh = ornamentsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const redCol = new THREE.Color('#A82E43');
    const goldCol = new THREE.Color('#E8C98A');

    ornamentData.forEach((o, i) => {
      dummy.position.set(o.pos[0], o.pos[1], o.pos[2]);
      dummy.scale.setScalar(o.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, o.isRed ? redCol : goldCol);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ornamentData]);

  const lightsMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uTreeLight: { value: 1 },
          uColorWeights: { value: new THREE.Vector3(1, 0, 0) }, // smooth blend: x=gold, y=pink, z=multi
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;
          uniform float uTime;
          uniform float uTreeLight;
          uniform float uPixelRatio;
          varying float vGlow;
          varying float vHue;

          void main() {
            vHue = aSeed.z;
            float progressiveReveal = smoothstep(aSeed.w * 0.72, aSeed.w * 0.72 + 0.28, uTreeLight);
            float twinkle = 0.68 + 0.32 * sin(uTime * (2.0 + aSeed.y) + aSeed.x * 4.0);
            vGlow = twinkle * progressiveReveal;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (110.0 / max(-mv.z, 1.0)), 2.0, 14.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColorWeights;
          varying float vGlow;
          varying float vHue;
          void main() {
            if (vGlow < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float core = exp(-d * d * 28.0);
            float halo = exp(-d * 5.2) * 0.42;
            vec3 gold = vec3(0.95, 0.80, 0.50);
            vec3 warmAmber = vec3(1.0, 0.90, 0.68);
            vec3 roseTint = vec3(0.96, 0.58, 0.76);
            vec3 pineTeal = vec3(0.42, 0.90, 0.68);
            vec3 rubyRed = vec3(0.96, 0.36, 0.46);
            vec3 colGold = vHue > 0.88 ? roseTint : mix(gold, warmAmber, core);
            vec3 colPink = mix(roseTint, vec3(1.0, 0.86, 0.92), core * 0.55);
            vec3 colMulti = vHue < 0.33 ? rubyRed : (vHue < 0.66 ? gold : pineTeal);
            vec3 col = colGold * uColorWeights.x + colPink * uColorWeights.y + colMulti * uColorWeights.z;
            gl_FragColor = vec4(col * 1.28, (core + halo) * vGlow);
          }
        `,
      }),
    []
  );

  const starGeometry = useMemo(() => createStarGeometry(0.42, 0.18, 0.12), []);
  const starHaloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uTreeLight: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uTreeLight;
          varying vec2 vUv;
          void main() {
            vec2 uv = vUv - 0.5;
            float d = length(uv) * 2.0;
            float glow = exp(-d * d * 8.0) * 0.52 + exp(-d * 3.5) * 0.18;
            float rays = (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.5)
                        + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.5)) * 0.36;
            float pulse = 0.88 + 0.12 * sin(uTime * 2.2);
            float vis = smoothstep(0.6, 1.0, uTreeLight);
            vec3 col = vec3(0.95, 0.83, 0.58) * (glow + rays) * pulse * vis;
            gl_FragColor = vec4(col, clamp((glow + rays) * smoothstep(1.0, 0.18, d) * vis, 0.0, 1.0));
          }
        `,
      }),
    []
  );

  // Magical golden particle sparkle burst (lightweight on mobile)
  const sparkleBurstGeom = useMemo(() => {
    const bCount = qualityPreset.tier === 'low' ? 68 : 112;
    const rng = mulberry32(1299);
    const pos = new Float32Array(bCount * 3);
    const vel = new Float32Array(bCount * 3);
    const seed = new Float32Array(bCount * 2);
    for (let i = 0; i < bCount; i++) {
      const ang = rng() * Math.PI * 2;
      const h = 1.0 + rng() * 6.5;
      const r = 0.4 + rng() * 2.2;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = h;
      pos[i * 3 + 2] = Math.sin(ang) * r;
      vel[i * 3] = Math.cos(ang) * (0.8 + rng() * 1.8);
      vel[i * 3 + 1] = 0.8 + rng() * 2.2;
      vel[i * 3 + 2] = Math.sin(ang) * (0.8 + rng() * 1.8);
      seed[i * 2] = rng();
      seed[i * 2 + 1] = 0.7 + rng() * 0.9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    return g;
  }, [qualityPreset.tier]);

  const sparkleBurstMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAge: { value: 99 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aVel;
          attribute vec2 aSeed;
          uniform float uAge;
          uniform float uPixelRatio;
          varying float vAlpha;
          void main() {
            float p = clamp(uAge / 2.6, 0.0, 1.0);
            if (uAge < 0.0 || p >= 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }
            float drag = 1.0 - exp(-uAge * 1.6);
            vec3 pos = position + aVel * drag;
            float fade = smoothstep(0.0, 0.1, p) * (1.0 - smoothstep(0.35, 1.0, p));
            vAlpha = fade * (0.65 + 0.35 * sin(uAge * 8.0 + aSeed.x * 12.0));
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (115.0 / max(-mv.z, 1.0)), 1.6, 9.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float glow = exp(-d * d * 24.0) + exp(-d * 5.0) * 0.35;
            gl_FragColor = vec4(vec3(1.0, 0.87, 0.56) * 1.35, glow * vAlpha);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    if (sparkleNonce > 0) {
      sparkleBurstStartRef.current = currentTimeRef.current;
    }
  }, [sparkleNonce]);

  useEffect(() => {
    return () => {
      boughGeometry.dispose();
      pineMaterial.dispose();
      lightsGeom.dispose();
      lightsMat.dispose();
      starGeometry.dispose();
      starHaloMat.dispose();
      sparkleBurstGeom.dispose();
      sparkleBurstMat.dispose();
    };
  }, [boughGeometry, pineMaterial, lightsGeom, lightsMat, starGeometry, starHaloMat, sparkleBurstGeom, sparkleBurstMat]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    currentTimeRef.current = t;
    const baseTreeLight = treeLightProgressRef?.current ?? 1.0;
    const activeLights = lightsOn ? baseTreeLight : 0.0;
    const activeStar = starOn ? baseTreeLight : 0.0;

    // Smoothly transition fairy light color palette instead of snapping
    const targetW = colorWeightsRef.current;
    targetW.set(
      THREE.MathUtils.lerp(targetW.x, lightColor === 'gold' ? 1 : 0, dt * 4.2),
      THREE.MathUtils.lerp(targetW.y, lightColor === 'pink' ? 1 : 0, dt * 4.2),
      THREE.MathUtils.lerp(targetW.z, lightColor === 'multi' ? 1 : 0, dt * 4.2)
    );

    if (pineMatRef.current) {
      pineMatRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      pineMatRef.current.uniforms.uTreeLight.value = activeLights;
      pineMatRef.current.uniforms.uSnowEnabled.value = snowEnabled ? 1.0 : 0.2;
    }
    if (lightsMatRef.current) {
      lightsMatRef.current.uniforms.uTime.value = t;
      lightsMatRef.current.uniforms.uTreeLight.value = activeLights;
      lightsMatRef.current.uniforms.uColorWeights.value.copy(targetW);
    }
    if (starHaloMatRef.current) {
      starHaloMatRef.current.uniforms.uTime.value = t;
      starHaloMatRef.current.uniforms.uTreeLight.value = activeStar * (1.0 + starBoost * 0.65);
    }
    if (starHaloRef.current) {
      starHaloRef.current.quaternion.copy(camera.quaternion);
    }
    if (starMeshRef.current) {
      starMeshRef.current.rotation.y = Math.sin(t * 0.55) * 0.24;
    }
    if (starMatRef.current) {
      starMatRef.current.emissiveIntensity = activeStar * (1.35 + starBoost * 1.1);
    }
    if (pointLightRef.current) {
      pointLightRef.current.intensity = lightsOn ? 1.2 + baseTreeLight * 4.8 : 0.25;
      pointLightRef.current.color.set(
        lightColor === 'pink' ? '#F5A9C8' : '#E8C98A'
      );
    }
    if (burstMatRef.current) {
      burstMatRef.current.uniforms.uAge.value = t - sparkleBurstStartRef.current;
    }
  });

  const handleGiftSelect = (idx) => {
    sparkleBurstStartRef.current = currentTimeRef.current;
    onOpenGiftBox?.(idx);
  };

  const handleStarClick = (e) => {
    e.stopPropagation();
    const dx = e.clientX - starTapStartRef.current.x;
    const dy = e.clientY - starTapStartRef.current.y;
    const elapsed = performance.now() - starTapStartRef.current.t;
    if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;

    starClicksRef.current += 1;
    sparkleBurstStartRef.current = currentTimeRef.current;
    if (starClicksRef.current >= 5) {
      starClicksRef.current = 0;
      setStarBoost(1);
      onSecretStarUnlocked?.();
      setTimeout(() => setStarBoost(0), 6500);
    }
  };

  return (
    <group position={TREE_BASE_POS}>
      {/* Tree scaled ~14% smaller for cleaner vertical separation from sky typography */}
      <group scale={0.86}>
        {/* Natural Trunk */}
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.22, 0.35, 1.8, 10]} />
          <meshStandardMaterial color="#38231a" roughness={0.92} />
        </mesh>

        {/* Dark Inner Pine Silhouette Column (also acts as clean click target to open tree controls) */}
        <mesh
          position={[0, 4.1, 0]}
          onPointerDown={(e) => {
            treeTapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
          }}
          onClick={(e) => {
            e.stopPropagation();
            const dx = e.clientX - treeTapStartRef.current.x;
            const dy = e.clientY - treeTapStartRef.current.y;
            const elapsed = performance.now() - treeTapStartRef.current.t;
            if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;
            onTreeClick?.();
          }}
        >
          <coneGeometry args={[2.1, 6.6, 12]} />
          <meshStandardMaterial color="#092218" roughness={0.95} />
        </mesh>

        {/* Layered Instanced Pine Bough Foliage */}
        <instancedMesh
          key={`tree-boughs-${boughCount}`}
          ref={boughsRef}
          args={[boughGeometry, null, boughCount]}
          frustumCulled={false}
        >
          <primitive object={pineMaterial} ref={pineMatRef} attach="material" />
        </instancedMesh>

        {/* Warm Golden / Pink / Multicolor Fairy Lights */}
        <points key={`tree-lights-${qualityPreset.treeLightsCount}`} geometry={lightsGeom}>
          <primitive object={lightsMat} ref={lightsMatRef} attach="material" />
        </points>

        {/* Red & Champagne Gold Ornaments */}
        <instancedMesh ref={ornamentsRef} args={[undefined, undefined, ornamentData.length]}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshStandardMaterial
            roughness={0.22}
            metalness={0.68}
            emissive="#3a2016"
            emissiveIntensity={0.22}
          />
        </instancedMesh>

        {/* Glowing Golden Star Topper (Secret Easter Egg: click 5 times) */}
        <group
          position={[0, 8.22, 0]}
          onPointerDown={(e) => {
            starTapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
          }}
          onClick={handleStarClick}
        >
          <mesh ref={starMeshRef} geometry={starGeometry}>
            <meshStandardMaterial
              ref={starMatRef}
              color="#E8C98A"
              emissive="#E8C98A"
              emissiveIntensity={1.25}
              roughness={0.24}
              metalness={0.62}
            />
          </mesh>
          <mesh ref={starHaloRef}>
            <planeGeometry args={[2.8, 2.8]} />
            <primitive object={starHaloMat} ref={starHaloMatRef} attach="material" />
          </mesh>
          {/* Generous invisible hit sphere for star clicks/taps */}
          <mesh>
            <sphereGeometry args={[0.9, 8, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>

        {/* Magical Sparkle Burst */}
        <points geometry={sparkleBurstGeom} frustumCulled={false}>
          <primitive object={sparkleBurstMat} ref={burstMatRef} attach="material" />
        </points>
      </group>

      {/* Subtle Warm Fill Light improving dark pine branch & gift visibility */}
      <pointLight ref={pointLightRef} position={[0.4, 3.0, 2.2]} color="#E8C98A" intensity={6.6} distance={24} decay={1.55} />
      <pointLight position={[-1.8, 2.2, 3.6]} color="#f5d4a0" intensity={1.8} distance={10} decay={1.8} />

      {/* Four Sculpted, Luxury Wrapped 3D Christmas Presents Clearly Visible Underneath */}
      <ChristmasGifts
        letterOpen={letterOpen}
        activeGiftIdx={activeGiftIdx}
        openedGiftIds={openedGiftIds}
        onOpenGiftBox={handleGiftSelect}
      />
    </group>
  );
}
