import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

const MAX_BLOOM_SPARKS = 240;

function sampleMiniHeart(t, scale = 0.085) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  return [
    16 * s * s * s * scale,
    (13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale,
  ];
}

export default function FirefliesParticles({
  nightProgressRef,
  particlesEnabled,
  windIntensity,
  cursorPosRef,
  cursorActiveRef,
  qualityPreset,
  bloomBurstQueueRef,
}) {
  const pollenMatRef = useRef();
  const sparkPointsRef = useRef();
  const gardenFireflyMeshRef = useRef();
  const gatherStateRef = useRef({
    active: false,
    center: new THREE.Vector3(0, 1.8, 0),
    timer: 0,
    gatherCount: 0,
    brightIdx: -1,
    brightTimer: 0,
  });

  // 1. Interactive Garden Fireflies (react to cursor, brighten on click, gather to form a small glowing heart!)
  const gardenFireflies = useMemo(() => {
    const count = qualityPreset.tier === 'low' ? 24 : 36;
    const rng = mulberry32(4291);
    const items = [];
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 18;
      const z = -14 + rng() * 20;
      const y = getTerrainHeight(x, z) + 0.6 + rng() * 1.9;
      const [hx, hy] = sampleMiniHeart((i / count) * Math.PI * 2, 0.078);
      items.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        x,
        y,
        z,
        phase: rng() * Math.PI * 2,
        speed: 0.6 + rng() * 0.65,
        heartX: hx,
        heartY: hy,
      });
    }
    return items;
  }, [qualityPreset.tier]);

  const gfDummy = useMemo(() => new THREE.Object3D(), []);
  const gfGeom = useMemo(() => new THREE.SphereGeometry(0.055, 8, 8), []);
  const gfMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffe8a8',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  );

  // 2. Warm Sunset Pollen & Gentle Ambient Meadow Dust Motes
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
            vec3 nightCol = vec3(0.98, 0.78, 0.64);
            gl_FragColor = vec4(mix(dayCol, nightCol, vNight) * 1.12, soft * vAlpha * 0.72);
          }
        `,
      }),
    []
  );

  // 3. Interactive Click-to-Bloom Sparkle Pool (CPU-animated tiny ring buffer)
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
      pollenGeom.dispose();
      pollenMat.dispose();
      sparkPool.geometry.dispose();
      sparkMaterial.dispose();
      gfGeom.dispose();
      gfMat.dispose();
    };
  }, [pollenGeom, pollenMat, sparkPool.geometry, sparkMaterial, gfGeom, gfMat]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const enabled = particlesEnabled ? 1.0 : 0.0;

    if (pollenMatRef.current) {
      pollenMatRef.current.uniforms.uTime.value = t;
      pollenMatRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      pollenMatRef.current.uniforms.uWind.value = windIntensity;
      pollenMatRef.current.uniforms.uEnabled.value = enabled;
    }

    // Animate interactive garden fireflies (cursor reactivity + brief mini heart gather)
    if (gardenFireflyMeshRef.current) {
      const gs = gatherStateRef.current;
      if (gs.active) {
        gs.timer -= dt;
        if (gs.timer <= 0) {
          gs.active = false;
          gs.gatherCount = 0;
        }
      }
      if (gs.brightTimer > 0) gs.brightTimer -= dt;

      const cursor = cursorPosRef?.current;
      const cActive = cursorActiveRef?.current > 0.1;

      for (let i = 0; i < gardenFireflies.length; i++) {
        const f = gardenFireflies[i];
        let tx = f.baseX + Math.sin(t * f.speed + f.phase) * 0.9;
        let ty = f.baseY + Math.sin(t * f.speed * 1.3 + f.phase) * 0.38;
        let tz = f.baseZ + Math.cos(t * f.speed * 0.9 + f.phase) * 0.85;

        if (gs.active) {
          // Form a delicate small glowing heart above the flower bed
          tx = gs.center.x + f.heartX;
          ty = gs.center.y + f.heartY;
          tz = gs.center.z;
        } else if (cActive && cursor) {
          const dx = cursor.x - f.x;
          const dz = cursor.z - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 4.0) {
            tx += dx * 0.25;
            tz += dz * 0.25;
            ty += 0.25;
          }
        }

        const lerpK = Math.min(1, dt * (gs.active ? 3.2 : 1.9));
        f.x = THREE.MathUtils.lerp(f.x, tx, lerpK);
        f.y = THREE.MathUtils.lerp(f.y, ty, lerpK);
        f.z = THREE.MathUtils.lerp(f.z, tz, lerpK);

        const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + f.phase);
        const boost = i === gs.brightIdx && gs.brightTimer > 0 ? 1.9 : gs.active ? 1.25 : 1.0;
        const s = enabled * twinkle * boost * (0.65 + 0.35 * nightProgressRef.current);

        gfDummy.position.set(f.x, f.y, f.z);
        gfDummy.scale.setScalar(Math.max(0.001, s));
        gfDummy.updateMatrix();
        gardenFireflyMeshRef.current.setMatrixAt(i, gfDummy.matrix);
      }
      gardenFireflyMeshRef.current.instanceMatrix.needsUpdate = true;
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

  const handleFireflyClick = (e) => {
    e.stopPropagation();
    if (e.delta > 10) return;
    const gs = gatherStateRef.current;
    gs.brightIdx = e.instanceId ?? 0;
    gs.brightTimer = 1.6;
    gs.gatherCount += 1;

    // Sparkle feedback on the clicked firefly
    bloomBurstQueueRef.current.push({
      position: e.point.clone(),
      color: '#ffd98e',
    });

    // When enough fireflies gather (3 taps), briefly form a small glowing heart above the flowers
    if (gs.gatherCount >= 3) {
      gs.active = true;
      gs.center.set(e.point.x, Math.max(e.point.y + 1.1, 2.2), e.point.z);
      gs.timer = 4.2;
      gs.gatherCount = 0;
    }
  };

  return (
    <group>
      <instancedMesh
        ref={gardenFireflyMeshRef}
        args={[gfGeom, gfMat, gardenFireflies.length]}
        frustumCulled={false}
        onClick={handleFireflyClick}
      />
      <points geometry={pollenGeom} frustumCulled={false}>
        <primitive object={pollenMat} ref={pollenMatRef} attach="material" />
      </points>
      <points ref={sparkPointsRef} geometry={sparkPool.geometry} frustumCulled={false}>
        <primitive object={sparkMaterial} attach="material" />
      </points>
    </group>
  );
}
