import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

/**
 * Warm Christmas fairy lights between flowers, delicate glowing fairy-light
 * orb lanterns, scattered garden ornaments, and cozy foreground gift boxes.
 */
export default function ChristmasDecorations({ qualityPreset }) {
  const fairyMatRef = useRef();
  const gardenOrnamentsRef = useRef();
  const auraRefs = useRef([]);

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
            vec3 gold = vec3(1.0, 0.84, 0.52);
            vec3 warmWhite = vec3(1.0, 0.96, 0.88);
            vec3 rose = vec3(0.95, 0.60, 0.74);
            vec3 col = vTint > 0.80 ? rose : mix(gold, warmWhite, core);
            gl_FragColor = vec4(col * 1.24, (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // 2. Delicate warm-glowing fairy-light orb lanterns nestled naturally among the flowers
  const orbLanterns = useMemo(
    () =>
      [
        { x: -3.2, z: 12.2, h: 0.92, tiltX: 0.05, tiltZ: -0.04, phase: 0.0 },
        { x: 3.4, z: 9.8, h: 0.96, tiltX: -0.04, tiltZ: 0.06, phase: 1.1 },
        { x: -2.95, z: 1.85, h: 0.84, tiltX: 0.04, tiltZ: -0.05, phase: 2.3 },
        { x: 2.85, z: 0.85, h: 0.88, tiltX: -0.05, tiltZ: 0.03, phase: 3.2 },
        { x: -4.1, z: -3.8, h: 0.98, tiltX: 0.03, tiltZ: 0.04, phase: 4.1 },
        { x: 3.9, z: -2.4, h: 0.94, tiltX: -0.03, tiltZ: -0.05, phase: 5.0 },
        { x: -3.6, z: -9.5, h: 1.02, tiltX: 0.04, tiltZ: -0.03, phase: 1.7 },
        { x: 3.7, z: -12.8, h: 1.04, tiltX: -0.04, tiltZ: 0.04, phase: 2.9 },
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

  // Shared materials for delicate orb lanterns
  const stemMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#242029', roughness: 0.72, metalness: 0.32 }),
    []
  );
  const collarMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b5334', roughness: 0.42, metalness: 0.65 }),
    []
  );
  const orbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffe8bd',
        emissive: '#ffbe6b',
        emissiveIntensity: 1.42,
        roughness: 0.18,
        metalness: 0.05,
        toneMapped: false,
      }),
    []
  );
  const auraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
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
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float d = length(p);
            if (d > 1.0) discard;
            float core = exp(-d * d * 12.0) * 0.75;
            float halo = exp(-d * 3.8) * 0.34;
            float pulse = 0.92 + 0.08 * sin(uTime * 1.9);
            vec3 amber = vec3(1.0, 0.76, 0.42);
            vec3 cream = vec3(1.0, 0.94, 0.78);
            vec3 col = mix(amber, cream, exp(-d * d * 16.0));
            float edge = smoothstep(1.0, 0.15, d);
            gl_FragColor = vec4(col * (core + halo) * pulse * edge * 1.15, clamp((core + halo) * edge, 0.0, 1.0));
          }
        `,
      }),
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
  }, [ornamentCoords]);

  useEffect(() => {
    return () => {
      fairyGeom.dispose();
      fairyMat.dispose();
      stemMat.dispose();
      collarMat.dispose();
      orbMat.dispose();
      auraMat.dispose();
    };
  }, [fairyGeom, fairyMat, stemMat, collarMat, orbMat, auraMat]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    if (fairyMatRef.current) {
      fairyMatRef.current.uniforms.uTime.value = t;
    }
    auraMat.uniforms.uTime.value = t;
    // Billboard soft bloom aura planes toward active camera
    for (let i = 0; i < auraRefs.current.length; i++) {
      const mesh = auraRefs.current[i];
      if (mesh) {
        mesh.quaternion.copy(camera.quaternion);
      }
    }
  });

  // Cozy foreground small gift accent nestled beside a front-right orb lantern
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

      {/* Delicate Warm-Glowing Fairy-Light Orb Lanterns */}
      {orbLanterns.map((p, idx) => (
        <group key={idx} position={[p.x, p.y, p.z]} rotation={[p.tiltX, 0, p.tiltZ]}>
          {/* Slender dark tapered stem */}
          <mesh position={[0, p.h * 0.5, 0]} material={stemMat}>
            <cylinderGeometry args={[0.008, 0.015, p.h, 6]} />
          </mesh>
          {/* Subtle antique brass socket collar */}
          <mesh position={[0, p.h - 0.015, 0]} material={collarMat}>
            <cylinderGeometry args={[0.028, 0.018, 0.036, 8]} />
          </mesh>
          {/* Warm-amber glowing glass orb */}
          <mesh position={[0, p.h + 0.055, 0]} material={orbMat}>
            <sphereGeometry args={[0.068, 12, 12]} />
          </mesh>
          {/* Soft additive bloom aura sprite */}
          <mesh
            ref={(el) => {
              auraRefs.current[idx] = el;
            }}
            position={[0, p.h + 0.055, 0]}
            material={auraMat}
          >
            <planeGeometry args={[0.88, 0.88]} />
          </mesh>
        </group>
      ))}

      {/* Tasteful Small Gift Boxes nestled near foreground lantern */}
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
