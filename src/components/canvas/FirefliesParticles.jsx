import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

const MAX_BLOOM_SPARKS = 240;

export default function FirefliesParticles({
  nightProgressRef,
  scene3ProgressRef,
  particlesEnabled,
  windIntensity,
  qualityPreset,
  bloomBurstQueueRef,
}) {
  const fireflyMatRef = useRef();
  const pollenMatRef = useRef();
  const gatherMatRef = useRef();
  const sparkPointsRef = useRef();

  // 1. Bioluminescent Fireflies (Scene 2 & Night)
  const fireflyGeom = useMemo(() => {
    const count = qualityPreset.fireflyCount;
    const rng = mulberry32(8192);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // phase, speed, size, colorMix

    for (let i = 0; i < count; i++) {
      const spreadX = (rng() - 0.5) * 70;
      const spreadZ = -48 + rng() * 76;
      const baseY = getTerrainHeight(spreadX, spreadZ) + 0.35 + rng() * 2.4;

      positions[i * 3] = spreadX;
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = spreadZ;

      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = 0.55 + rng() * 0.9;
      seeds[i * 4 + 2] = 0.7 + rng() * 0.9;
      seeds[i * 4 + 3] = rng();
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    return g;
  }, [qualityPreset.fireflyCount]);

  const fireflyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uNightProgress: { value: 0 },
          uWind: { value: 0.5 },
          uEnabled: { value: 1 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;
          uniform float uTime;
          uniform float uNightProgress;
          uniform float uWind;
          uniform float uEnabled;
          uniform float uPixelRatio;

          varying float vGlow;
          varying float vHue;

          void main() {
            vHue = aSeed.w;
            float t = uTime * aSeed.y;
            vec3 pos = position;

            // Organic wandering trajectories above flowers
            pos.x += sin(t * 0.7 + aSeed.x) * (1.2 + uWind * 0.8);
            pos.y += sin(t * 1.15 + aSeed.x * 1.7) * 0.45 + cos(t * 0.45 + aSeed.x) * 0.25;
            pos.z += cos(t * 0.65 + aSeed.x * 1.3) * 1.1;

            float pulse = smoothstep(0.15, 0.95, sin(uTime * (1.6 + aSeed.y * 0.8) + aSeed.x * 5.0) * 0.5 + 0.5);
            float appear = smoothstep(0.18, 0.72, uNightProgress);
            vGlow = pulse * appear * uEnabled;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float distFade = smoothstep(58.0, 12.0, -mv.z);
            vGlow *= distFade;

            gl_PointSize = aSeed.z * uPixelRatio * (135.0 / max(-mv.z, 1.0)) * (0.65 + 0.5 * pulse);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vGlow;
          varying float vHue;

          void main() {
            if (vGlow < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;

            float core = exp(-d * d * 28.0);
            float halo = exp(-d * 5.5) * 0.45;
            vec3 warmGold = vec3(1.0, 0.88, 0.42);
            vec3 limeFirefly = vec3(0.75, 1.0, 0.48);
            vec3 roseSpark = vec3(1.0, 0.68, 0.88);
            vec3 col = mix(mix(warmGold, limeFirefly, smoothstep(0.0, 0.65, vHue)), roseSpark, smoothstep(0.7, 1.0, vHue));

            gl_FragColor = vec4(col * (1.35 + core), (core + halo) * vGlow);
          }
        `,
      }),
    []
  );

  // 2. Warm Sunset Pollen & Magical Dust Motes
  const pollenGeom = useMemo(() => {
    const count = qualityPreset.pollenCount;
    const rng = mulberry32(3091);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 44;
      const z = -26 + rng() * 54;
      const y = getTerrainHeight(x, z) + 0.25 + rng() * 3.0;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      seeds[i * 3] = rng() * Math.PI * 2;
      seeds[i * 3 + 1] = 0.4 + rng() * 0.8;
      seeds[i * 3 + 2] = 0.6 + rng() * 1.1;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return g;
  }, [qualityPreset.pollenCount]);

  const pollenMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uNightProgress: { value: 0 },
          uWind: { value: 0.5 },
          uEnabled: { value: 1 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;
          uniform float uTime;
          uniform float uNightProgress;
          uniform float uWind;
          uniform float uEnabled;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vNight;

          void main() {
            vNight = uNightProgress;
            vec3 pos = position;
            float drift = uTime * (0.25 + uWind * 0.65);
            pos.x = mod(pos.x + drift * aSeed.y + 22.0, 44.0) - 22.0;
            pos.y += sin(uTime * 0.8 + aSeed.x) * 0.35;
            pos.z += cos(uTime * 0.5 + aSeed.x * 2.0) * 0.55;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float distFade = smoothstep(38.0, 4.0, -mv.z);
            float shimmer = 0.45 + 0.55 * sin(uTime * 1.9 + aSeed.x * 4.0);
            vAlpha = distFade * shimmer * uEnabled * mix(0.75, 0.38, uNightProgress);

            gl_PointSize = aSeed.z * uPixelRatio * (85.0 / max(-mv.z, 1.0));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vNight;

          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float soft = exp(-d * d * 18.0);
            vec3 dayCol = vec3(1.0, 0.82, 0.60);
            vec3 nightCol = vec3(0.84, 0.72, 1.0);
            gl_FragColor = vec4(mix(dayCol, nightCol, vNight) * 1.15, soft * vAlpha);
          }
        `,
      }),
    []
  );

  // 3. Scene 3 Gathering Magic Vortex Particles around center / heart
  const gatherGeom = useMemo(() => {
    const count = Math.round(qualityPreset.fireflyCount * 1.15);
    const rng = mulberry32(7104);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 2.0 + rng() * 14.0;
      const y = 1.5 + rng() * 18.0;
      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = -28 + Math.sin(ang) * rad * 0.7;

      seeds[i * 3] = rng() * Math.PI * 2;
      seeds[i * 3 + 1] = 0.5 + rng() * 1.2;
      seeds[i * 3 + 2] = rng();
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return g;
  }, [qualityPreset.fireflyCount]);

  const gatherMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uGatherProgress: { value: 0 },
          uEnabled: { value: 1 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;
          uniform float uTime;
          uniform float uGatherProgress;
          uniform float uEnabled;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vTint;

          void main() {
            vTint = aSeed.z;
            float angle = uTime * 0.28 * aSeed.y + aSeed.x;
            float pull = smoothstep(0.0, 1.0, uGatherProgress);

            // Spiral inward & upward toward the center above the meadow
            vec3 target = vec3(0.0, 14.5 + sin(angle) * 3.5, -42.0);
            vec3 swirl = vec3(cos(angle) * (4.0 + aSeed.z * 7.0), sin(uTime * 0.9 + aSeed.x) * 2.5, sin(angle) * 4.5);
            vec3 pos = mix(position, target + swirl, pull * 0.78);

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            vAlpha = pull * uEnabled * (0.45 + 0.55 * sin(uTime * 2.3 + aSeed.x * 3.0));
            gl_PointSize = (1.1 + aSeed.z * 1.4) * uPixelRatio * (160.0 / max(-mv.z, 1.0));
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
            float glow = exp(-d * d * 24.0);
            vec3 c1 = vec3(1.0, 0.68, 0.86);
            vec3 c2 = vec3(0.82, 0.74, 1.0);
            vec3 col = mix(c1, c2, vTint);
            gl_FragColor = vec4(col * 1.4, glow * vAlpha);
          }
        `,
      }),
    []
  );

  // 4. Interactive Click-to-Bloom Sparkle Pool (CPU-animated tiny ring buffer)
  const sparkPool = useMemo(() => {
    const positions = new Float32Array(MAX_BLOOM_SPARKS * 3);
    const colors = new Float32Array(MAX_BLOOM_SPARKS * 3);
    const velocities = new Float32Array(MAX_BLOOM_SPARKS * 3);
    const life = new Float32Array(MAX_BLOOM_SPARKS);
    const maxLife = new Float32Array(MAX_BLOOM_SPARKS);
    let cursor = 0;

    for (let i = 0; i < MAX_BLOOM_SPARKS; i++) {
      positions[i * 3 + 1] = -999;
      life[i] = 0;
      maxLife[i] = 1;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const spawn = (origin, hexColor) => {
      const col = new THREE.Color(hexColor || '#ffb3c6');
      for (let i = 0; i < 18; i++) {
        const idx = cursor;
        cursor = (cursor + 1) % MAX_BLOOM_SPARKS;

        const angle = Math.random() * Math.PI * 2;
        const speed = 0.25 + Math.random() * 0.65;
        positions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.14;
        positions[idx * 3 + 1] = origin.y + 0.06;
        positions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.14;

        velocities[idx * 3] = Math.cos(angle) * speed;
        velocities[idx * 3 + 1] = 0.55 + Math.random() * 0.95;
        velocities[idx * 3 + 2] = Math.sin(angle) * speed;

        colors[idx * 3] = THREE.MathUtils.lerp(col.r, 1.0, 0.45);
        colors[idx * 3 + 1] = THREE.MathUtils.lerp(col.g, 0.92, 0.45);
        colors[idx * 3 + 2] = THREE.MathUtils.lerp(col.b, 0.98, 0.45);

        maxLife[idx] = 0.9 + Math.random() * 0.7;
        life[idx] = maxLife[idx];
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    };

    return { geometry, positions, velocities, life, maxLife, spawn };
  }, []);

  const sparkMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.11,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  useEffect(() => {
    return () => {
      fireflyGeom.dispose();
      pollenGeom.dispose();
      gatherGeom.dispose();
      sparkPool.geometry.dispose();
    };
  }, [fireflyGeom, pollenGeom, gatherGeom, sparkPool.geometry]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const enabled = particlesEnabled ? 1.0 : 0.0;

    if (fireflyMatRef.current) {
      fireflyMatRef.current.uniforms.uTime.value = t;
      fireflyMatRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      fireflyMatRef.current.uniforms.uWind.value = windIntensity;
      fireflyMatRef.current.uniforms.uEnabled.value = enabled;
    }
    if (pollenMatRef.current) {
      pollenMatRef.current.uniforms.uTime.value = t;
      pollenMatRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      pollenMatRef.current.uniforms.uWind.value = windIntensity;
      pollenMatRef.current.uniforms.uEnabled.value = enabled;
    }
    if (gatherMatRef.current) {
      gatherMatRef.current.uniforms.uTime.value = t;
      gatherMatRef.current.uniforms.uGatherProgress.value = scene3ProgressRef.current;
      gatherMatRef.current.uniforms.uEnabled.value = enabled;
    }

    // Drain any queued click-to-bloom burst events
    while (bloomBurstQueueRef.current.length > 0) {
      const evt = bloomBurstQueueRef.current.shift();
      sparkPool.spawn(evt.position, evt.color);
    }

    // Animate active flower bloom sparks
    let anyAlive = false;
    const { positions, velocities, life } = sparkPool;
    for (let i = 0; i < MAX_BLOOM_SPARKS; i++) {
      if (life[i] > 0) {
        anyAlive = true;
        life[i] -= dt;
        velocities[i * 3 + 1] -= dt * 0.32; // soft floaty drift
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        if (life[i] <= 0) {
          positions[i * 3 + 1] = -999;
        }
      }
    }
    if (anyAlive && sparkPointsRef.current) {
      sparkPool.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <group>
      <points geometry={fireflyGeom} frustumCulled={false}>
        <primitive object={fireflyMat} ref={fireflyMatRef} attach="material" />
      </points>
      <points geometry={pollenGeom} frustumCulled={false}>
        <primitive object={pollenMat} ref={pollenMatRef} attach="material" />
      </points>
      <points geometry={gatherGeom} frustumCulled={false}>
        <primitive object={gatherMat} ref={gatherMatRef} attach="material" />
      </points>
      <points ref={sparkPointsRef} geometry={sparkPool.geometry} frustumCulled={false}>
        <primitive object={sparkMaterial} attach="material" />
      </points>
    </group>
  );
}
