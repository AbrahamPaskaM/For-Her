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
        uMoonDir: { value: new THREE.Vector3(-11.0, 31.5, -108.0).normalize() },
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
          float sunHalo = pow(sunAlign, 5.0) * 0.38 + pow(sunAlign, 22.0) * 0.45;
          sunsetCol += vec3(0.96, 0.66, 0.78) * sunHalo * (1.0 - smoothstep(0.0, 0.65, uNightProgress));

          vec3 nightCol = mix(uNightHorizon, uNightMid, smoothstep(0.0, 0.28, up));
          nightCol = mix(nightCol, uNightZenith, smoothstep(0.24, 0.82, up));

          vec3 skyCol = mix(sunsetCol, nightCol, uNightProgress);

          if (dir.y > 0.01) {
            vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.2;
            float baseNoise = fbmFast(cloudUV + vec2(uTime * 0.006, uTime * 0.002));

            // Flowing Christmas Aurora curtains
            float auroraBand = smoothstep(0.06, 0.28, dir.y) * smoothstep(0.75, 0.28, dir.y);
            float wave1 = sin(dir.x * 4.5 + uTime * 0.22 + baseNoise * 3.0);
            float wave2 = cos(dir.x * 7.2 - uTime * 0.16 + dir.z * 2.2);
            float curtain = pow(clamp(0.5 + 0.5 * wave1, 0.0, 1.0), 2.4) * smoothstep(-0.3, 0.8, wave2);

            vec3 auroraPine = vec3(0.14, 0.55, 0.42);
            vec3 auroraPink = vec3(0.96, 0.66, 0.78);
            vec3 auroraCol = mix(auroraPine, auroraPink, smoothstep(0.25, 0.78, baseNoise));

            skyCol += auroraCol * curtain * auroraBand * 0.33 * smoothstep(0.25, 0.9, uNightProgress);

            // Soft winter clouds
            float cloudMask = smoothstep(0.46, 0.82, baseNoise) * smoothstep(0.02, 0.22, dir.y);
            vec3 duskCloud = mix(vec3(0.84, 0.52, 0.65), vec3(0.96, 0.78, 0.74), pow(sunAlign, 2.0));
            vec3 nightCloud = mix(vec3(0.15, 0.10, 0.25), vec3(0.28, 0.19, 0.38), baseNoise);
            skyCol = mix(skyCol, mix(duskCloud, nightCloud, uNightProgress), cloudMask * mix(0.4, 0.32, uNightProgress));

            // Subtle celestial stardust ribbon
            float band = exp(-pow((dir.x * 0.65 - dir.y * 0.55 + 0.08) * 3.4, 2.0));
            skyCol += vec3(0.22, 0.15, 0.36) * band * baseNoise * uNightProgress * 0.28;
          }

          float moonAlign = max(dot(dir, normalize(uMoonDir)), 0.0);
          skyCol += vec3(0.78, 0.70, 1.0) * pow(moonAlign, 9.0) * 0.24 * uNightProgress;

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
