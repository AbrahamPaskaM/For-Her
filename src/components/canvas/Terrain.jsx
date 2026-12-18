import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight } from '../../utils/noise';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function Terrain({
  nightProgressRef,
  snowEnabled,
  cursorPosRef,
  cursorActiveRef,
  qualityPreset,
  onGroundClick,
}) {
  const materialRef = useRef();
  const tapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const segments = qualityPreset?.terrainSegments || 96;

  const geometry = useMemo(() => {
    const size = 340;
    const geom = new THREE.PlaneGeometry(size, size, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getTerrainHeight(x, z));
    }
    geom.computeVertexNormals();
    return geom;
  }, [segments]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uNightProgress: { value: 1 },
        uSnowEnabled: { value: 1 },
        uSunsetFogColor: { value: new THREE.Color(GARDEN_CONFIG.atmosphere.sunset.fogColor) },
        uNightFogColor: { value: new THREE.Color(GARDEN_CONFIG.atmosphere.night.fogColor) },
        uFogDensity: { value: 0.0138 },
        uSunDir: { value: new THREE.Vector3(0.28, 0.22, -0.93).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.18, 0.44, -0.88).normalize() },
        uTreeLightPos: { value: new THREE.Vector3(-5.3, 2.8, -22.5) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vNormal;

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
        uniform vec3 uSunsetFogColor;
        uniform vec3 uNightFogColor;
        uniform float uFogDensity;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uTreeLightPos;

        varying vec3 vWorldPos;
        varying vec3 vNormal;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 N = normalize(vNormal);
          vec3 L = normalize(mix(normalize(uSunDir), normalize(uMoonDir), uNightProgress));
          float diff = clamp(dot(N, L) * 0.65 + 0.35, 0.0, 1.0);

          float patchTex = noise(vWorldPos.xz * 0.28) * 0.6 + noise(vWorldPos.xz * 1.15) * 0.4;
          float snowField = noise(vWorldPos.xz * 0.11 + 4.2) * 0.65 + noise(vWorldPos.xz * 0.38 - 2.1) * 0.35;
          float snowDrift = smoothstep(0.38, 0.72, snowField) * smoothstep(0.62, 0.94, N.y);

          // Rich pine-moss soil blended with cozy nocturnal winter snowdrifts
          vec3 pineGround = mix(vec3(0.035, 0.095, 0.075), vec3(0.065, 0.15, 0.11), patchTex);
          vec3 snowShadow = vec3(0.18, 0.15, 0.28); // deep velvety-violet snow shadow
          vec3 snowLit = vec3(0.56, 0.53, 0.66);    // softly subdued moonlit snow highlights
          vec3 snowPatch = mix(snowShadow, snowLit, diff * 0.72 + patchTex * 0.28);
          // Subtle ambient-occlusion darkening beneath the dense foreground flower & grass bed
          float fgBedAO = 1.0 - smoothstep(13.0, 2.0, abs(vWorldPos.z - 2.0)) * smoothstep(14.0, 2.5, abs(vWorldPos.x)) * 0.46;
          vec3 base = mix(pineGround, snowPatch, snowDrift * 0.62 * uSnowEnabled) * fgBedAO;

          // Warm golden Christmas reflections around the tree and foreground fairy light corridor
          float treeDist = length(uTreeLightPos.xz - vWorldPos.xz);
          vec3 treeSpill = vec3(0.91, 0.79, 0.54) * exp(-treeDist * 0.11) * 0.62;
          float pathLights = exp(-abs(vWorldPos.x) * 0.12) * smoothstep(24.0, 2.0, abs(vWorldPos.z + 2.0)) * 0.18;
          vec3 fairySpill = vec3(0.91, 0.79, 0.54) * pathLights;

          vec3 light = mix(vec3(0.84, 0.56, 0.68), vec3(0.50, 0.45, 0.76), uNightProgress);
          vec3 lit = base * (vec3(0.24, 0.18, 0.32) + light * diff + treeSpill + fairySpill);

          float dist = length(cameraPosition - vWorldPos);
          float fogDensity = mix(uFogDensity * 1.08, uFogDensity, uNightProgress);
          float mistHeight = exp(-max(vWorldPos.y, 0.0) * 0.22);
          float fogFactor = clamp(1.0 - exp(-pow(dist * fogDensity, 1.55) * (0.85 + 0.28 * mistHeight)), 0.0, 1.0);

          vec3 fogColor = mix(uSunsetFogColor, uNightFogColor, uNightProgress);
          gl_FragColor = vec4(mix(lit, fogColor, fogFactor), 1.0);
        }
      `,
    });
  }, []);

  useFrame(() => {
    if (materialRef.current) {
      materialRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      materialRef.current.uniforms.uSnowEnabled.value = snowEnabled ? 1.0 : 0.25;
    }
  });

  return (
    <mesh
      geometry={geometry}
      onPointerMove={(e) => {
        cursorPosRef.current.copy(e.point);
        cursorActiveRef.current = 1;
      }}
      onPointerOut={() => {
        cursorActiveRef.current = 0;
      }}
      onPointerDown={(e) => {
        tapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
      }}
      onClick={(e) => {
        const dx = e.clientX - tapStartRef.current.x;
        const dy = e.clientY - tapStartRef.current.y;
        const elapsed = performance.now() - tapStartRef.current.t;
        if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;
        onGroundClick?.(e.point);
      }}
    >
      <primitive object={material} ref={materialRef} attach="material" />
    </mesh>
  );
}
