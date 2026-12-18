import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

/**
 * Optimized continuous GPU falling snow particle system.
 * Wraps seamlessly around the camera so snowfall never ends regardless of exploration.
 */
export default function SnowSystem({ snowEnabled, windIntensity, qualityPreset }) {
  const matRef = useRef();
  const count = qualityPreset.snowCount;
  const smoothEnableRef = useRef(snowEnabled ? 1 : 0);

  const geometry = useMemo(() => {
    const rng = mulberry32(202612);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase, y: fallSpeed, z: size, w: shimmer/tint

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 56;
      positions[i * 3 + 1] = rng() * 24;
      positions[i * 3 + 2] = (rng() - 0.5) * 56;

      const sizeRoll = rng();
      const size = sizeRoll > 0.88 ? 1.8 + rng() * 1.15 : 0.65 + rng() * 1.05;
      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = 0.75 + rng() * 1.15 + (sizeRoll > 0.88 ? 0.35 : 0);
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
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uWind: { value: 0.46 },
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
          varying float vSize;
          varying float vTint;
          varying float vAngle;

          void main() {
            vSize = aSeed.z;
            vTint = aSeed.w;
            vAngle = aSeed.x + uTime * (0.4 + aSeed.y * 0.25);

            float boxW = 56.0;
            float boxH = 24.0;

            float fallDist = uTime * aSeed.y * 1.25;
            float windDrift = uTime * (0.45 + uWind * 1.85) * (0.7 + aSeed.y * 0.3);

            // Organic fluttering path
            float flutterX = sin(uTime * 0.85 + aSeed.x) * (0.65 + uWind * 0.5);
            float flutterZ = cos(uTime * 0.72 + aSeed.x * 1.4) * 0.55;

            vec3 rel;
            rel.x = mod(position.x + windDrift + flutterX - uCameraAnchor.x + boxW * 0.5, boxW) - boxW * 0.5;
            rel.y = mod(position.y - fallDist - uCameraAnchor.y + boxH * 0.5, boxH) - boxH * 0.35;
            rel.z = mod(position.z + flutterZ - uCameraAnchor.z + boxW * 0.5, boxW) - boxW * 0.5;

            vec3 worldPos = uCameraAnchor + rel;

            vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
            float dist = -mv.z;

            // Natural depth fade: avoid near-plane pop and dissolve gracefully into far fog
            float nearFade = smoothstep(0.6, 2.8, dist);
            float farFade = smoothstep(32.0, 9.0, dist);
            float topFade = smoothstep(boxH * 0.62, boxH * 0.4, rel.y);

            vAlpha = uOpacity * nearFade * farFade * topFade * (0.52 + 0.48 * sin(uTime * 1.6 + aSeed.x * 3.0) * 0.35);

            gl_PointSize = aSeed.z * uPixelRatio * (92.0 / max(dist, 0.8));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vSize;
          varying float vTint;
          varying float vAngle;

          void main() {
            if (vAlpha < 0.01) discard;

            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;

            // Soft bokeh disc + subtle 6-point crystal sparkle for larger foreground flakes
            float softCircle = exp(-d * d * 14.0);
            float c = cos(vAngle);
            float s = sin(vAngle);
            vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
            float ang = atan(ruv.y, ruv.x);
            float crystal = pow(abs(cos(ang * 3.0)), 6.0) * exp(-d * 7.0) * smoothstep(1.2, 2.4, vSize);

            float intensity = clamp(softCircle + crystal * 0.42, 0.0, 1.0);

            vec3 snowWhite = vec3(1.0, 0.973, 0.941); // #FFF8F0
            vec3 goldTint = vec3(0.91, 0.79, 0.54);  // #E8C98A
            vec3 pinkTint = vec3(0.96, 0.66, 0.78);  // #F5A9C8
            vec3 tint = mix(snowWhite, mix(goldTint, pinkTint, vTint), 0.22);

            gl_FragColor = vec4(tint * (1.1 + crystal * 0.35), intensity * vAlpha);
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
    smoothEnableRef.current = THREE.MathUtils.lerp(
      smoothEnableRef.current,
      snowEnabled ? 1.0 : 0.0,
      dt * 4.0
    );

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
