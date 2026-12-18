import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { getMoonWorldPos } from './CelestialBodies';

// Three-stage atmospheric palette: golden dusk -> sunset -> deep midnight indigo / dark plum -> velvety dark violet horizon
const GOLDEN_ZENITH = new THREE.Color('#2c2147');
const GOLDEN_HORIZON = new THREE.Color('#e39362');

const SUNSET_ZENITH = new THREE.Color('#18112f');
const SUNSET_HORIZON = new THREE.Color('#a84d6c');

const NIGHT_ZENITH = new THREE.Color('#07081a');
const NIGHT_MID = new THREE.Color('#130c29');
const NIGHT_HORIZON = new THREE.Color('#1a102e');

const SUN_DIR = new THREE.Vector3(-0.35, 0.14, -0.92).normalize();

export default function SkyAtmosphere({ nightProgressRef, qualityPreset }) {
  const { scene, size } = useThree();
  const matRef = useRef();

  const tempFogColor = useMemo(() => new THREE.Color(), []);
  const tempMidHorizon = useMemo(() => new THREE.Color(), []);
  const moonDirVec = useMemo(() => new THREE.Vector3(), []);

  // Attach dynamic THREE.FogExp2 seamlessly matched to the current horizon sky color
  useEffect(() => {
    const fog = new THREE.FogExp2('#1a102e', 0.0138);
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useEffect(() => {
    if (matRef.current) {
      const aspect = size.width / Math.max(size.height, 1);
      getMoonWorldPos(aspect, moonDirVec).normalize();
      matRef.current.uniforms.uMoonDir.value.copy(moonDirVec);
    }
  }, [size.width, size.height, moonDirVec]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 1 },
        uHighQuality: { value: qualityPreset?.skyHighQuality ? 1.0 : 0.0 },
        uSunDir: { value: SUN_DIR.clone() },
        uMoonDir: { value: getMoonWorldPos(16 / 9, new THREE.Vector3()).normalize() },
        uGoldenZenith: { value: GOLDEN_ZENITH.clone() },
        uGoldenHorizon: { value: GOLDEN_HORIZON.clone() },
        uSunsetZenith: { value: SUNSET_ZENITH.clone() },
        uSunsetHorizon: { value: SUNSET_HORIZON.clone() },
        uNightZenith: { value: NIGHT_ZENITH.clone() },
        uNightMid: { value: NIGHT_MID.clone() },
        uNightHorizon: { value: NIGHT_HORIZON.clone() },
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
        uniform float uNight;
        uniform float uHighQuality;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;

        uniform vec3 uGoldenZenith;
        uniform vec3 uGoldenHorizon;
        uniform vec3 uSunsetZenith;
        uniform vec3 uSunsetHorizon;
        uniform vec3 uNightZenith;
        uniform vec3 uNightMid;
        uniform vec3 uNightHorizon;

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
          float up = clamp(dir.y, 0.0, 1.0);
          float h = clamp(dir.y, -0.15, 1.0);

          // 3-stage smooth sky progression: golden dusk (0.0) -> sunset (0.45) -> midnight (1.0)
          float t1 = smoothstep(0.0, 0.45, uNight);
          float t2 = smoothstep(0.45, 1.0, uNight);

          vec3 zenith = mix(mix(uGoldenZenith, uSunsetZenith, t1), uNightZenith, t2);
          vec3 horizon = mix(mix(uGoldenHorizon, uSunsetHorizon, t1), uNightHorizon, t2);

          // Rich three-band midnight gradient: velvety dark violet horizon -> dark plum mid -> deep midnight indigo zenith
          vec3 duskSky = mix(horizon, zenith, pow(up, 0.58));
          vec3 midnightBand = mix(uNightHorizon, uNightMid, smoothstep(0.0, 0.28, up));
          vec3 midnightSky = mix(midnightBand, uNightZenith, smoothstep(0.22, 0.86, up));
          vec3 skyCol = mix(duskSky, midnightSky, t2);

          // Warm golden-rose sunset scattering fading gently into midnight
          float sunAlign = max(dot(dir, normalize(uSunDir)), 0.0);
          float duskWarmth = (1.0 - smoothstep(0.2, 0.82, uNight));
          float sunGlow = pow(sunAlign, 4.5) * 0.34 + pow(sunAlign, 22.0) * 0.42;
          skyCol += vec3(1.0, 0.68, 0.52) * sunGlow * duskWarmth;

          if (dir.y > 0.01) {
            vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.15;
            float baseNoise = fbmFast(cloudUV + vec2(uTime * 0.005, uTime * 0.002));

            // Subtle winter aurora ribbon
            float auroraBand = smoothstep(0.08, 0.32, dir.y) * smoothstep(0.76, 0.32, dir.y);
            float wave1 = sin(dir.x * 4.2 + uTime * 0.18 + baseNoise * 2.8);
            float wave2 = cos(dir.x * 6.5 - uTime * 0.12 + dir.z * 2.0);
            float curtain = pow(clamp(0.5 + 0.5 * wave1, 0.0, 1.0), 2.5) * smoothstep(-0.3, 0.8, wave2);

            vec3 auroraPine = vec3(0.11, 0.44, 0.35);
            vec3 auroraRose = vec3(0.85, 0.55, 0.67);
            vec3 auroraCol = mix(auroraPine, auroraRose, smoothstep(0.25, 0.78, baseNoise));
            skyCol += auroraCol * curtain * auroraBand * 0.22 * smoothstep(0.35, 0.95, uNight);

            // Soft layered winter clouds
            float cloudMask = smoothstep(0.46, 0.82, baseNoise) * smoothstep(0.02, 0.22, dir.y);
            vec3 goldenCloud = mix(vec3(0.92, 0.65, 0.55), vec3(1.0, 0.82, 0.68), pow(sunAlign, 2.0));
            vec3 sunsetCloud = mix(vec3(0.76, 0.44, 0.58), vec3(0.92, 0.64, 0.66), pow(sunAlign, 2.0));
            vec3 nightCloud = mix(vec3(0.06, 0.05, 0.14), vec3(0.16, 0.11, 0.25), baseNoise);
            vec3 cloudColor = mix(mix(goldenCloud, sunsetCloud, t1), nightCloud, t2);
            skyCol = mix(skyCol, cloudColor, cloudMask * mix(0.36, 0.28, t2));

            // Subtle celestial stardust band at night
            float band = exp(-pow((dir.x * 0.65 - dir.y * 0.55 + 0.08) * 3.4, 2.0));
            skyCol += vec3(0.14, 0.10, 0.24) * band * baseNoise * t2 * 0.22;
          }

          // Gentle moonlit sky corona aligned with upper-right shader Moon
          float moonAlign = max(dot(dir, normalize(uMoonDir)), 0.0);
          skyCol += vec3(0.68, 0.60, 0.90) * pow(moonAlign, 10.0) * 0.20 * smoothstep(0.25, 0.9, uNight);

          // Exact horizon dissolve band matching dynamic THREE.FogExp2
          float horizonLock = smoothstep(0.06, -0.02, h);
          skyCol = mix(skyCol, horizon, horizonLock);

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
    const night = nightProgressRef.current;
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime;
      matRef.current.uniforms.uNight.value = night;
    }

    // Keep THREE.FogExp2 dynamically synchronized with exact horizon sky color
    if (scene.fog) {
      const t1 = THREE.MathUtils.smoothstep(night, 0.0, 0.45);
      const t2 = THREE.MathUtils.smoothstep(night, 0.45, 1.0);
      tempMidHorizon.copy(GOLDEN_HORIZON).lerp(SUNSET_HORIZON, t1);
      tempFogColor.copy(tempMidHorizon).lerp(NIGHT_HORIZON, t2);
      scene.fog.color.copy(tempFogColor);
      scene.fog.density = THREE.MathUtils.lerp(0.0142, 0.0138, t2);
    }
  });

  return (
    <mesh>
      <sphereGeometry args={[260, 32, 20]} />
      <primitive object={material} ref={matRef} attach="material" />
    </mesh>
  );
}
