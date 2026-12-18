import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function SkyAtmosphere({ nightProgressRef, qualityPreset }) {
  const matRef = useRef();

  const material = useMemo(() => {
    const s = GARDEN_CONFIG.atmosphere.sunset;
    const n = GARDEN_CONFIG.atmosphere.night;

    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uNightProgress: { value: 1 },
        uHighQuality: { value: qualityPreset?.skyHighQuality ? 1.0 : 0.0 },
        uSunDir: { value: new THREE.Vector3(0.28, 0.14, -0.95).normalize() },
        uMoonDir: { value: new THREE.Vector3(-12.5, 29.0, -108.0).normalize() },
        uSunsetZenith: { value: new THREE.Color(s.zenith) },
        uSunsetMid: { value: new THREE.Color(s.midSky) },
        uSunsetHorizon: { value: new THREE.Color(s.horizon) },
        uSunsetFog: { value: new THREE.Color(s.fogColor) },
        uNightZenith: { value: new THREE.Color(n.zenith) },
        uNightMid: { value: new THREE.Color(n.midSky) },
        uNightHorizon: { value: new THREE.Color(n.horizon) },
        uNightFog: { value: new THREE.Color(n.fogColor) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNightProgress;
        uniform float uHighQuality;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;

        uniform vec3 uSunsetZenith;
        uniform vec3 uSunsetMid;
        uniform vec3 uSunsetHorizon;
        uniform vec3 uSunsetFog;

        uniform vec3 uNightZenith;
        uniform vec3 uNightMid;
        uniform vec3 uNightHorizon;
        uniform vec3 uNightFog;

        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

        float fbmFast(vec2 p) {
          float v = 0.52 * noise(p);
          v += 0.30 * noise(p * 2.05 + vec2(13.1, 7.7));
          if (uHighQuality > 0.5) {
            v += 0.18 * noise(p * 4.15 + vec2(26.2, 15.4));
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.15, 1.0);
          float up = clamp(dir.y, 0.0, 1.0);

          vec3 sunsetCol = mix(uSunsetHorizon, uSunsetMid, smoothstep(0.0, 0.28, up));
          sunsetCol = mix(sunsetCol, uSunsetZenith, smoothstep(0.24, 0.85, up));

          float sunAlign = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunHalo = pow(sunAlign, 5.0) * 0.32 + pow(sunAlign, 20.0) * 0.35;
          sunsetCol += vec3(0.85, 0.55, 0.67) * sunHalo * (1.0 - smoothstep(0.0, 0.65, uNightProgress));

          // Deep Midnight Navy (#17152B) & Deep Violet (#302342) sky gradient
          vec3 nightCol = mix(uNightHorizon, uNightMid, smoothstep(0.0, 0.3, up));
          nightCol = mix(nightCol, uNightZenith, smoothstep(0.26, 0.84, up));

          vec3 skyCol = mix(sunsetCol, nightCol, uNightProgress);

          if (dir.y > 0.01) {
            vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.2;
            float baseNoise = fbmFast(cloudUV + vec2(uTime * 0.005, uTime * 0.002));

            // Subtle dreamy aurora ribbons (pine & rose)
            float auroraBand = smoothstep(0.08, 0.3, dir.y) * smoothstep(0.76, 0.3, dir.y);
            float wave1 = sin(dir.x * 4.2 + uTime * 0.2 + baseNoise * 2.8);
            float wave2 = cos(dir.x * 6.8 - uTime * 0.14 + dir.z * 2.0);
            float curtain = pow(clamp(0.5 + 0.5 * wave1, 0.0, 1.0), 2.5) * smoothstep(-0.3, 0.8, wave2);

            vec3 auroraPine = vec3(0.12, 0.42, 0.34);
            vec3 auroraRose = vec3(0.85, 0.55, 0.67);
            vec3 auroraCol = mix(auroraPine, auroraRose, smoothstep(0.25, 0.78, baseNoise));

            skyCol += auroraCol * curtain * auroraBand * 0.24 * smoothstep(0.25, 0.9, uNightProgress);

            // Soft atmospheric clouds
            float cloudMask = smoothstep(0.46, 0.82, baseNoise) * smoothstep(0.02, 0.22, dir.y);
            vec3 duskCloud = mix(vec3(0.74, 0.46, 0.58), vec3(0.90, 0.72, 0.70), pow(sunAlign, 2.0));
            vec3 nightCloud = mix(vec3(0.12, 0.10, 0.22), vec3(0.22, 0.16, 0.32), baseNoise);
            skyCol = mix(skyCol, mix(duskCloud, nightCloud, uNightProgress), cloudMask * mix(0.36, 0.28, uNightProgress));

            // Subtle milky-way stardust ribbon
            float band = exp(-pow((dir.x * 0.65 - dir.y * 0.55 + 0.08) * 3.4, 2.0));
            skyCol += vec3(0.18, 0.13, 0.30) * band * baseNoise * uNightProgress * 0.22;
          }

          float moonAlign = max(dot(dir, normalize(uMoonDir)), 0.0);
          skyCol += vec3(0.65, 0.58, 0.88) * pow(moonAlign, 10.0) * 0.16 * uNightProgress;

          vec3 horizonFog = mix(uSunsetFog, uNightFog, uNightProgress);
          float fogBlend = smoothstep(0.055, -0.02, h);
          skyCol = mix(skyCol, horizonFog, fogBlend);

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uHighQuality.value = qualityPreset?.skyHighQuality ? 1.0 : 0.0;
    }
  }, [qualityPreset?.skyHighQuality]);

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime;
      matRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
    }
  });

  return (
    <mesh>
      <sphereGeometry args={[260, 32, 20]} />
      <primitive object={material} ref={matRef} attach="material" />
    </mesh>
  );
}
