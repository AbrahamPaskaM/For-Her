import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

/**
 * Refined subtle snowfall: predominantly fine small snowflakes with
 * natural wind gust variation, soft opacity, and atmospheric depth fade.
 */
export default function SnowSystem({
  snowEnabled,
  snowMode = 'medium',
  snowRevealRef,
  windIntensity,
  qualityPreset,
}) {
  const matRef = useRef();
  const count = qualityPreset.snowCount;
  const smoothEnableRef = useRef(snowEnabled ? 1 : 0);
  const modeDensity = snowMode === 'light' ? 0.48 : snowMode === 'magical' ? 1.0 : 0.84;
  const modeSpeed = snowMode === 'light' ? 0.78 : snowMode === 'magical' ? 1.18 : 1.0;
  const modeSize = snowMode === 'light' ? 0.88 : snowMode === 'magical' ? 1.12 : 1.0;

  const geometry = useMemo(() => {
    const rng = mulberry32(202612);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase, y: fallSpeed, z: size, w: depthTint

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 56;
      positions[i * 3 + 1] = rng() * 24;
      positions[i * 3 + 2] = (rng() - 0.5) * 56;

      // Predominantly small delicate flakes (88% fine, 12% soft medium)
      const sizeRoll = rng();
      const size = sizeRoll > 0.88 ? 0.68 + rng() * 0.24 : 0.30 + rng() * 0.36;
      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = 0.55 + rng() * 0.85 + (sizeRoll > 0.88 ? 0.2 : 0);
      seeds[i * 4 + 2] = size;
      seeds[i * 4 + 3] = rng();
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uWind: { value: 0.4 },
          uOpacity: { value: 1 },
          uDensity: { value: 0.84 },
          uSpeedMul: { value: 1.0 },
          uSizeMul: { value: 1.0 },
          uCameraAnchor: { value: new THREE.Vector3() },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;

          uniform float uTime;
          uniform float uWind;
          uniform float uOpacity;
          uniform float uDensity;
          uniform float uSpeedMul;
          uniform float uSizeMul;
          uniform vec3 uCameraAnchor;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vTint;

          void main() {
            vTint = aSeed.w;
            if (aSeed.w > uDensity) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }

            float boxW = 56.0;
            float boxH = 24.0;

            float fallDist = uTime * aSeed.y * 1.05 * uSpeedMul;
            // Natural wind gust variation across the garden
            float gustMod = 0.72 + 0.38 * sin(uTime * 0.35 + position.z * 0.08);
            float windDrift = uTime * (0.34 + uWind * 1.45) * gustMod * (0.65 + aSeed.y * 0.3);

            float flutterX = sin(uTime * 0.85 + aSeed.x) * (0.5 + uWind * 0.45)
                           + sin(uTime * 1.7 + aSeed.x * 2.1) * 0.16;
            float flutterZ = cos(uTime * 0.65 + aSeed.x * 1.4) * 0.4;

            vec3 rel;
            rel.x = mod(position.x + windDrift + flutterX - uCameraAnchor.x + boxW * 0.5, boxW) - boxW * 0.5;
            rel.y = mod(position.y - fallDist - uCameraAnchor.y + boxH * 0.5, boxH) - boxH * 0.35;
            rel.z = mod(position.z + flutterZ - uCameraAnchor.z + boxW * 0.5, boxW) - boxW * 0.5;

            vec3 worldPos = uCameraAnchor + rel;

            vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
            float dist = -mv.z;

            // Gentle depth fade so flakes feel airy rather than bright orbs near camera
            float nearFade = smoothstep(1.6, 4.4, dist);
            float farFade = smoothstep(32.0, 9.5, dist);
            float topFade = smoothstep(boxH * 0.62, boxH * 0.4, rel.y);

            vAlpha = uOpacity * nearFade * farFade * topFade * (0.34 + 0.20 * aSeed.w);

            float rawSize = aSeed.z * uSizeMul * uPixelRatio * (26.0 / max(dist, 2.0));
            gl_PointSize = clamp(rawSize, 1.2, 6.2);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vTint;

          void main() {
            if (vAlpha < 0.01) discard;

            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;

            float soft = smoothstep(0.5, 0.1, d);
            soft = soft * soft;

            // Controlled soft ivory/cool-ice tones (reduced excessive brightness)
            vec3 snowIvory = vec3(0.84, 0.82, 0.84);
            vec3 coolIce = vec3(0.70, 0.72, 0.84);
            vec3 col = mix(snowIvory, coolIce, vTint * 0.4);

            gl_FragColor = vec4(col, soft * vAlpha);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = (snowEnabled ? 1.0 : 0.0) * (snowRevealRef?.current ?? 1.0);
    smoothEnableRef.current = THREE.MathUtils.lerp(smoothEnableRef.current, target, dt * 4.0);

    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime;
      matRef.current.uniforms.uWind.value = windIntensity;
      matRef.current.uniforms.uOpacity.value = smoothEnableRef.current;
      matRef.current.uniforms.uDensity.value = modeDensity;
      matRef.current.uniforms.uSpeedMul.value = modeSpeed;
      matRef.current.uniforms.uSizeMul.value = modeSize;
      matRef.current.uniforms.uCameraAnchor.value.copy(camera.position);
    }
  });

  return (
    <points key={`snow-${count}`} geometry={geometry} frustumCulled={false}>
      <primitive object={material} ref={matRef} attach="material" />
    </points>
  );
}
