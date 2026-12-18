import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

export const TREE_BASE_POS = [-6.2, getTerrainHeight(-6.2, -22.5), -22.5];

/**
 * Builds a single fluted, organic pine bough tier geometry with drooping branch tips.
 */
function createPineTierGeometry(radius, height, radialSegs = 28, heightSegs = 6) {
  const geom = new THREE.ConeGeometry(radius, height, radialSegs, heightSegs, true);
  geom.translate(0, height * 0.5, 0);

  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = 1.0 - y / height; // 0 = top, 1 = outer skirt tip
    const ang = Math.atan2(z, x);

    // Fluted branch lobes & natural downward bough droop
    const lobe = 1.0 + 0.14 * Math.sin(ang * 9.0) * t + 0.07 * Math.cos(ang * 15.0) * t;
    const droop = Math.pow(t, 1.8) * 0.22 * (0.65 + 0.35 * Math.sin(ang * 9.0));
    pos.setXYZ(i, x * lobe, y - droop, z * lobe);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a faceted 3D 5-pointed star geometry for the tree topper.
 */
function createStarGeometry(outerR = 0.48, innerR = 0.21, depth = 0.14) {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geom.center();
  return geom;
}

function GiftBox({ position, rotationY = 0, size = [0.65, 0.52, 0.65], boxColor, ribbonColor }) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Box body */}
      <mesh position={[0, h * 0.5, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={boxColor} roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Lid slightly wider */}
      <mesh position={[0, h * 0.92, 0]}>
        <boxGeometry args={[w * 1.06, h * 0.2, d * 1.06]} />
        <meshStandardMaterial color={boxColor} roughness={0.38} metalness={0.1} />
      </mesh>
      {/* Cross ribbons */}
      <mesh position={[0, h * 0.52, 0]}>
        <boxGeometry args={[w * 1.07, h * 1.02, d * 0.16]} />
        <meshStandardMaterial
          color={ribbonColor}
          emissive={ribbonColor}
          emissiveIntensity={0.22}
          roughness={0.28}
          metalness={0.55}
        />
      </mesh>
      <mesh position={[0, h * 0.52, 0]}>
        <boxGeometry args={[w * 0.16, h * 1.02, d * 1.07]} />
        <meshStandardMaterial
          color={ribbonColor}
          emissive={ribbonColor}
          emissiveIntensity={0.22}
          roughness={0.28}
          metalness={0.55}
        />
      </mesh>
      {/* Ribbon bow */}
      <mesh position={[-w * 0.14, h * 1.08, 0]} rotation={[0.3, 0, 0.45]}>
        <torusGeometry args={[w * 0.13, 0.028, 8, 18]} />
        <meshStandardMaterial
          color={ribbonColor}
          emissive={ribbonColor}
          emissiveIntensity={0.28}
          roughness={0.25}
          metalness={0.55}
        />
      </mesh>
      <mesh position={[w * 0.14, h * 1.08, 0]} rotation={[-0.3, 0, -0.45]}>
        <torusGeometry args={[w * 0.13, 0.028, 8, 18]} />
        <meshStandardMaterial
          color={ribbonColor}
          emissive={ribbonColor}
          emissiveIntensity={0.28}
          roughness={0.25}
          metalness={0.55}
        />
      </mesh>
    </group>
  );
}

export default function ChristmasTree({ nightProgressRef, snowEnabled, qualityPreset }) {
  const boughMatRef = useRef();
  const lightsMatRef = useRef();
  const starHaloMatRef = useRef();
  const starHaloRef = useRef();
  const starMeshRef = useRef();
  const ornamentsRef = useRef();

  const treeHeight = 8.4;

  // 8 tiered pine boughs
  const tiers = useMemo(() => {
    const specs = [
      { y: 0.75, r: 2.75, h: 2.1 },
      { y: 1.7, r: 2.42, h: 1.95 },
      { y: 2.65, r: 2.08, h: 1.85 },
      { y: 3.6, r: 1.74, h: 1.7 },
      { y: 4.5, r: 1.42, h: 1.55 },
      { y: 5.35, r: 1.1, h: 1.38 },
      { y: 6.15, r: 0.8, h: 1.2 },
      { y: 6.9, r: 0.5, h: 1.05 },
    ];
    return specs.map((s) => ({
      ...s,
      geometry: createPineTierGeometry(s.r, s.h),
    }));
  }, []);

  const pineMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          uNightProgress: { value: 1 },
          uSnowEnabled: { value: 1 },
          uNightFogColor: { value: new THREE.Color('#1e1431') },
          uSunsetFogColor: { value: new THREE.Color('#4a2748') },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uNightProgress;
          uniform float uSnowEnabled;
          uniform vec3 uNightFogColor;
          uniform vec3 uSunsetFogColor;

          varying vec3 vNormal;
          varying vec3 vWorldPos;

          void main() {
            vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
            vec3 L = normalize(vec3(-0.2, 0.5, -0.85));
            float diff = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);

            vec3 pineDark = vec3(0.04, 0.16, 0.12);
            vec3 pineRich = vec3(0.09, 0.30, 0.227); // #174C3A
            vec3 snowWhite = vec3(1.0, 0.973, 0.941); // #FFF8F0

            float snowCap = smoothstep(0.35, 0.85, N.y) * 0.72 * uSnowEnabled;
            vec3 base = mix(mix(pineDark, pineRich, diff), snowWhite, snowCap);

            // Warm candlelight glow radiating from tree lights
            vec3 warmGlow = vec3(0.91, 0.79, 0.54) * 0.32;
            vec3 lit = base * (vec3(0.28, 0.22, 0.36) + warmGlow + vec3(0.45, 0.42, 0.7) * diff * 0.55);

            float dist = length(cameraPosition - vWorldPos);
            float fogFactor = clamp(1.0 - exp(-pow(dist * 0.0125, 1.55)), 0.0, 1.0);
            vec3 fogColor = mix(uSunsetFogColor, uNightFogColor, uNightProgress);
            gl_FragColor = vec4(mix(lit, fogColor, fogFactor), 1.0);
          }
        `,
      }),
    []
  );

  // Spiraling golden fairy lights along tree bough contours
  const { lightsGeom, ornamentData } = useMemo(() => {
    const lightCount = qualityPreset.treeLightsCount;
    const rng = mulberry32(1225);

    const lPos = new Float32Array(lightCount * 3);
    const lSeed = new Float32Array(lightCount * 3);

    for (let i = 0; i < lightCount; i++) {
      const u = i / lightCount;
      const y = 0.95 + u * (treeHeight - 1.35);
      const radius = THREE.MathUtils.lerp(2.68, 0.32, Math.pow(u, 0.92)) + (rng() - 0.5) * 0.16;
      const theta = u * Math.PI * 16 + (rng() - 0.5) * 0.35;

      lPos[i * 3] = Math.cos(theta) * radius;
      lPos[i * 3 + 1] = y;
      lPos[i * 3 + 2] = Math.sin(theta) * radius;

      lSeed[i * 3] = rng() * Math.PI * 2;
      lSeed[i * 3 + 1] = 1.2 + rng() * 1.4;
      lSeed[i * 3 + 2] = rng();
    }

    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    lg.setAttribute('aSeed', new THREE.BufferAttribute(lSeed, 3));

    // Red & Champagne Gold ornaments
    const ornCount = 44;
    const ornList = [];
    for (let i = 0; i < ornCount; i++) {
      const u = 0.08 + (i / ornCount) * 0.84;
      const y = 1.05 + u * (treeHeight - 1.65);
      const radius = THREE.MathUtils.lerp(2.55, 0.38, u) * 0.96;
      const theta = i * 2.39996;
      ornList.push({
        pos: [Math.cos(theta) * radius, y, Math.sin(theta) * radius],
        scale: 0.11 + (i % 3) * 0.025,
        isRed: i % 2 === 0,
      });
    }

    return { lightsGeom: lg, ornamentData: ornList };
  }, [qualityPreset.treeLightsCount]);

  useEffect(() => {
    const mesh = ornamentsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const redCol = new THREE.Color('#C83E52');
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
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vGlow;
          varying float vHue;

          void main() {
            vHue = aSeed.z;
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + aSeed.y) + aSeed.x * 4.0);
            vGlow = twinkle;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSeed.y * uPixelRatio * (190.0 / max(-mv.z, 1.0));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vGlow;
          varying float vHue;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float core = exp(-d * d * 24.0);
            float halo = exp(-d * 4.8) * 0.55;
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 warmWhite = vec3(1.0, 0.94, 0.78);
            vec3 pinkAccent = vec3(0.96, 0.66, 0.78);
            vec3 col = vHue > 0.86 ? pinkAccent : mix(gold, warmWhite, core);
            gl_FragColor = vec4(col * 1.9, (core + halo) * vGlow);
          }
        `,
      }),
    []
  );

  const starGeometry = useMemo(() => createStarGeometry(0.46, 0.2, 0.12), []);
  const starHaloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec2 uv = vUv - 0.5;
            float d = length(uv) * 2.0;
            float glow = exp(-d * d * 7.0) * 0.85 + exp(-d * 3.0) * 0.25;
            float rays = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 5.0)
                        + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 5.0)) * 0.5;
            float pulse = 0.88 + 0.12 * sin(uTime * 2.4);
            vec3 col = vec3(1.0, 0.88, 0.58) * (glow + rays) * pulse;
            gl_FragColor = vec4(col, clamp((glow + rays) * smoothstep(1.0, 0.15, d), 0.0, 1.0));
          }
        `,
      }),
    []
  );

  useEffect(() => {
    return () => {
      tiers.forEach((t) => t.geometry.dispose());
      pineMaterial.dispose();
      lightsGeom.dispose();
      lightsMat.dispose();
      starGeometry.dispose();
      starHaloMat.dispose();
    };
  }, [tiers, pineMaterial, lightsGeom, lightsMat, starGeometry, starHaloMat]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    if (boughMatRef.current) {
      boughMatRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      boughMatRef.current.uniforms.uSnowEnabled.value = snowEnabled ? 1.0 : 0.25;
    }
    if (lightsMatRef.current) {
      lightsMatRef.current.uniforms.uTime.value = t;
    }
    if (starHaloMatRef.current) {
      starHaloMatRef.current.uniforms.uTime.value = t;
    }
    if (starHaloRef.current) {
      starHaloRef.current.quaternion.copy(camera.quaternion);
    }
    if (starMeshRef.current) {
      starMeshRef.current.rotation.y = Math.sin(t * 0.6) * 0.28;
    }
  });

  return (
    <group position={TREE_BASE_POS}>
      {/* Trunk */}
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.24, 0.36, 1.5, 10]} />
        <meshStandardMaterial color="#3b261e" roughness={0.9} />
      </mesh>

      {/* Tiered Pine Boughs */}
      {tiers.map((tier, idx) => (
        <mesh key={idx} position={[0, tier.y, 0]} geometry={tier.geometry}>
          <primitive object={pineMaterial} ref={idx === 0 ? boughMatRef : undefined} attach="material" />
        </mesh>
      ))}

      {/* Warm Golden Fairy Lights */}
      <points key={`tree-lights-${qualityPreset.treeLightsCount}`} geometry={lightsGeom}>
        <primitive object={lightsMat} ref={lightsMatRef} attach="material" />
      </points>

      {/* Red & Champagne Gold Ornaments */}
      <instancedMesh ref={ornamentsRef} args={[undefined, undefined, ornamentData.length]}>
        <sphereGeometry args={[1, 14, 14]} />
        <meshStandardMaterial
          roughness={0.22}
          metalness={0.68}
          emissive="#4a2818"
          emissiveIntensity={0.45}
        />
      </instancedMesh>

      {/* Glowing Tree Topper Star + Warm Light */}
      <group position={[0, 8.22, 0]}>
        <mesh ref={starMeshRef} geometry={starGeometry}>
          <meshStandardMaterial
            color="#E8C98A"
            emissive="#E8C98A"
            emissiveIntensity={2.1}
            roughness={0.2}
            metalness={0.6}
          />
        </mesh>
        <mesh ref={starHaloRef}>
          <planeGeometry args={[3.8, 3.8]} />
          <primitive object={starHaloMat} ref={starHaloMatRef} attach="material" />
        </mesh>
      </group>

      {/* Gentle Warm Candlelight Radiating Onto Nearby Meadow */}
      <pointLight position={[0, 3.4, 0.6]} color="#E8C98A" intensity={6.5} distance={19} decay={1.6} />

      {/* Gift Boxes Nestled Underneath */}
      <GiftBox position={[-1.25, 0, 1.35]} rotationY={0.35} size={[0.78, 0.56, 0.72]} boxColor="#C83E52" ribbonColor="#E8C98A" />
      <GiftBox position={[1.15, 0, 1.48]} rotationY={-0.42} size={[0.66, 0.48, 0.66]} boxColor="#FFF8F0" ribbonColor="#C83E52" />
      <GiftBox position={[0.08, 0, 1.75]} rotationY={0.14} size={[0.88, 0.42, 0.68]} boxColor="#211633" ribbonColor="#E8C98A" />
      <GiftBox position={[-0.55, 0, 1.92]} rotationY={-0.25} size={[0.48, 0.42, 0.48]} boxColor="#E8C98A" ribbonColor="#C83E52" />
      <GiftBox position={[1.75, 0, 0.55]} rotationY={0.65} size={[0.58, 0.5, 0.54]} boxColor="#C83E52" ribbonColor="#FFF8F0" />
    </group>
  );
}
