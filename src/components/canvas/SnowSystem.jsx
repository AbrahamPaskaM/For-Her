import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

/**
 * Refined translucent falling snowflakes using soft NormalBlending
 * so flakes never blow out into giant glowing white spheres.
 */
export default function SnowSystem({
  snowEnabled,
  snowRevealRef,
  windIntensity,
  qualityPreset,
}) {
  const matRef = useRef();
  const count = qualityPreset.snowCount;
  const smoothEnableRef = useRef(snowEnabled ? 1 : 0);

  const geometry = useMemo(() => {
    const rng = mulberry32(202612);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase, y: fallSpeed, z: size, w: depthTint

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 56;
      positions[i * 3 + 1] = rng() * 24;
      positions[i * 3 + 2] = (rng() - 0.5) * 56;

      const sizeRoll = rng();
      const size = sizeRoll > 0.86 ? 0.95 + rng() * 0.45 : 0.45 + rng() * 0.55;
      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = 0.65 + rng() * 0.95 + (sizeRoll > 0.86 ? 0.25 : 0);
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
          uWind: { value: 0.42 },
          uOpacity: { value: 1 },
          uCameraAnchor: { value: new THREE.Vector3() },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;

          uniform float uTime;
          uniform float uWind;
          uniform float uOpacity;
          uniform vec3 uCameraAnchor;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vTint;

          void main() {
            vTint = aSeed.w;

            float boxW = 56.0;
            float boxH = 24.0;

            float fallDist = uTime * aSeed.y * 1.15;
            float windDrift = uTime * (0.38 + uWind * 1.55) * (0.7 + aSeed.y * 0.3);

            float flutterX = sin(uTime * 0.8 + aSeed.x) * (0.55 + uWind * 0.45);
            float flutterZ = cos(uTime * 0.68 + aSeed.x * 1.4) * 0.45;

            vec3 rel;
            rel.x = mod(position.x + windDrift + flutterX - uCameraAnchor.x + boxW * 0.5, boxW) - boxW * 0.5;
            rel.y = mod(position.y - fallDist - uCameraAnchor.y + boxH * 0.5, boxH) - boxH * 0.35;
            rel.z = mod(position.z + flutterZ - uCameraAnchor.z + boxW * 0.5, boxW) - boxW * 0.5;

            vec3 worldPos = uCameraAnchor + rel;

            vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
            float dist = -mv.z;

            // Gentle depth fade: hide very close lens flakes & melt into distant horizon fog
            float nearFade = smoothstep(1.2, 3.8, dist);
            float farFade = smoothstep(34.0, 9.0, dist);
            float topFade = smoothstep(boxH * 0.62, boxH * 0.4, rel.y);

            vAlpha = uOpacity * nearFade * farFade * topFade * (0.48 + 0.25 * aSeed.w);

            float rawSize = aSeed.z * uPixelRatio * (34.0 / max(dist, 1.8));
            gl_PointSize = clamp(rawSize, 1.5, 10.5);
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

            // Soft feathered translucent snowflake
            float soft = smoothstep(0.5, 0.08, d);
            soft = soft * soft;

            vec3 snowWhite = vec3(0.98, 0.96, 0.93); // soft #FFF9F2
            vec3 coolIce = vec3(0.84, 0.85, 0.94);
            vec3 col = mix(snowWhite, coolIce, vTint * 0.35);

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
      matRef.current.uniforms.uCameraAnchor.value.copy(camera.position);
    }
  });

  return (
    <points key={`snow-${count}`} geometry={geometry} frustumCulled={false}>
      <primitive object={material} ref={matRef} attach="material" />
    </points>
  );
}
