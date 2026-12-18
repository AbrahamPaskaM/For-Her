import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

export const HEART_WORLD_POS = new THREE.Vector3(3.4, 14.2, -50);

function sampleHeartPoint(t, scale = 0.29) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  const x = 16 * s * s * s;
  const y = 13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * scale, y * scale];
}

export default function GlowingHeart({
  nightProgressRef,
  heartFormProgressRef,
  qualityPreset,
  onHeartExplode,
}) {
  const groupRef = useRef();
  const heartMatRef = useRef();
  const auraMatRef = useRef();
  const auraMeshRef = useRef();
  const burstMatRef = useRef();
  const [hovered, setHovered] = useState(false);

  const hoverLerpRef = useRef(0);
  const explodeStartRef = useRef(-999);
  const currentTimeRef = useRef(0);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  // Refined 3-layer heart: crisp outline, delicate inner shimmer, and slow orbiting motes
  const heartGeom = useMemo(() => {
    const count = qualityPreset.heartNodes;
    const rng = mulberry32(9911);
    const positions = new Float32Array(count * 3);
    const scatterDirs = new Float32Array(count * 3);
    const startOffsets = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase, y: size, z: hueMix, w: role (0=inner, 0.5=orbit, 1=outline)

    const outlineEnd = Math.floor(count * 0.58);
    const innerEnd = Math.floor(count * 0.82);

    for (let i = 0; i < count; i++) {
      let role = 1.0;
      let hx = 0;
      let hy = 0;
      let hz = 0;

      if (i < outlineEnd) {
        role = 1.0; // Crisp outline
        const t = (i / outlineEnd) * Math.PI * 2 + (rng() - 0.5) * 0.025;
        const [px, py] = sampleHeartPoint(t, 0.295 + (rng() - 0.5) * 0.01);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.28;
      } else if (i < innerEnd) {
        role = 0.0; // Soft inner sparkle dust
        const t = rng() * Math.PI * 2;
        const [px, py] = sampleHeartPoint(t, 0.06 + Math.sqrt(rng()) * 0.21);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.9;
      } else {
        role = 0.5; // Orbiting halo motes
        const t = rng() * Math.PI * 2;
        const [px, py] = sampleHeartPoint(t, 0.34 + rng() * 0.05);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 1.4;
      }

      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = hz;

      // Scattered starting offsets before forming
      const ang = rng() * Math.PI * 2;
      const rad = 6 + rng() * 14;
      startOffsets[i * 3] = Math.cos(ang) * rad;
      startOffsets[i * 3 + 1] = Math.sin(ang) * rad * 0.75 + (rng() - 0.5) * 4;
      startOffsets[i * 3 + 2] = (rng() - 0.5) * 10;

      // Controlled outward scatter direction on click (returns gently to heart)
      const phi = Math.acos(2 * rng() - 1);
      const theta = rng() * Math.PI * 2;
      const speed = 3.5 + rng() * 5.2;
      scatterDirs[i * 3] = Math.sin(phi) * Math.cos(theta) * speed + hx * 0.45;
      scatterDirs[i * 3 + 1] = Math.cos(phi) * speed + hy * 0.45;
      scatterDirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed * 0.7;

      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = role > 0.8 ? 1.15 + rng() * 0.4 : role > 0.3 ? 0.85 + rng() * 0.45 : 0.65 + rng() * 0.4;
      seeds[i * 4 + 2] = rng();
      seeds[i * 4 + 3] = role;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aStartOffset', new THREE.BufferAttribute(startOffsets, 3));
    g.setAttribute('aScatterDir', new THREE.BufferAttribute(scatterDirs, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    return g;
  }, [qualityPreset.heartNodes]);

  const heartMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uFormProgress: { value: 0 },
          uExplodeAge: { value: 99 },
          uVisibility: { value: 1 },
          uHover: { value: 0 },
          uPulse: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aStartOffset;
          attribute vec3 aScatterDir;
          attribute vec4 aSeed;

          uniform float uTime;
          uniform float uFormProgress;
          uniform float uExplodeAge;
          uniform float uVisibility;
          uniform float uHover;
          uniform float uPulse;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vHue;
          varying float vRole;
          varying float vEnergy;

          void main() {
            vHue = aSeed.z;
            vRole = aSeed.w;

            float delay = aSeed.z * 0.32;
            float f = smoothstep(delay, 1.0, uFormProgress);
            float easeF = 1.0 - pow(1.0 - f, 3.0);

            // Gentle heartbeat pulse + soft click pre-expansion
            float clickExpand = 0.0;
            float explodeEnv = 0.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 4.4) {
              clickExpand = sin(min(uExplodeAge / 0.55, 1.0) * 3.14159) * 0.14;
              float outPhase = smoothstep(0.1, 1.25, uExplodeAge);
              float returnPhase = smoothstep(1.55, 4.3, uExplodeAge);
              explodeEnv = outPhase * (1.0 - returnPhase);
            }

            float beat = 1.0 + uPulse * 0.055 + uHover * 0.05 + clickExpand;
            vec3 targetPos = position * beat;

            // Orbiting particles trace subtle elliptical paths around the heart
            if (vRole > 0.35 && vRole < 0.7) {
              float orbAngle = uTime * (0.45 + aSeed.z * 0.35) + aSeed.x;
              targetPos.x += cos(orbAngle) * 0.85;
              targetPos.y += sin(orbAngle * 1.2) * 0.65;
              targetPos.z += sin(orbAngle) * 0.85;
            } else {
              targetPos.x += sin(uTime * 1.2 + aSeed.x) * 0.05;
              targetPos.y += cos(uTime * 1.1 + aSeed.x * 1.3) * 0.05;
            }

            float swirlAng = (1.0 - easeF) * 2.2;
            vec3 swirlPos = vec3(
              aStartOffset.x * cos(swirlAng) - aStartOffset.z * sin(swirlAng),
              aStartOffset.y,
              aStartOffset.x * sin(swirlAng) + aStartOffset.z * cos(swirlAng)
            );
            vec3 pos = mix(swirlPos, targetPos, easeF);

            if (explodeEnv > 0.001) {
              float swirl = uExplodeAge * 0.9 * explodeEnv;
              vec3 scatter = aScatterDir * explodeEnv;
              scatter.x += sin(swirl + aSeed.x) * 0.65 * explodeEnv;
              scatter.y += cos(swirl + aSeed.x) * 0.65 * explodeEnv;
              pos += scatter;
            }

            vEnergy = explodeEnv;
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + aSeed.x * 5.0);
            float roleAlpha = vRole > 0.8 ? 0.92 : (vRole > 0.3 ? 0.58 : 0.32);
            vAlpha = uVisibility * smoothstep(0.02, 0.25, uFormProgress) * twinkle * roleAlpha;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float rawSize = aSeed.y * uPixelRatio * (118.0 / max(-mv.z, 1.0)) * (0.9 + uHover * 0.2 + uPulse * 0.08 + explodeEnv * 0.2);
            gl_PointSize = clamp(rawSize, 2.0, 11.5);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vHue;
          varying float vRole;
          varying float vEnergy;

          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;

            float core = exp(-d * d * 32.0);
            float halo = exp(-d * 5.8) * 0.32;

            vec3 rose = vec3(0.85, 0.55, 0.67);   // #D98BAA
            vec3 gold = vec3(0.91, 0.79, 0.54);   // #E8C98A
            vec3 ivory = vec3(1.0, 0.976, 0.949); // #FFF9F2

            vec3 col = mix(rose, gold, vHue);
            col = mix(col, ivory, core * (0.45 + vRole * 0.2 + vEnergy * 0.15));

            gl_FragColor = vec4(col * (0.85 + vRole * 0.18 + vEnergy * 0.22), (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // Gentle soft ambient halo behind the heart (low intensity so no glare)
  const auraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uVisibility: { value: 1 },
          uHover: { value: 0 },
          uPulse: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uVisibility;
          uniform float uHover;
          uniform float uPulse;
          varying vec2 vUv;

          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float glow = exp(-d * d * 5.0) * (0.14 + uHover * 0.1 + uPulse * 0.04);
            vec3 col = mix(vec3(0.85, 0.55, 0.67), vec3(0.91, 0.79, 0.54), d * 0.6);
            gl_FragColor = vec4(col * glow * uVisibility, glow * uVisibility * smoothstep(1.0, 0.15, d));
          }
        `,
      }),
    []
  );

  // Controlled soft pink & champagne-gold burst on click (never obscures the sky)
  const burstGeom = useMemo(() => {
    const count = qualityPreset.burstCount;
    const rng = mulberry32(5523);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const t = rng() * Math.PI * 2;
      const [hx, hy] = sampleHeartPoint(t, 0.28);
      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = (rng() - 0.5) * 0.8;

      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const speed = 3.2 + rng() * 6.8;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed + 1.0;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed * 0.7;

      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = 0.7 + rng() * 0.9;
      seeds[i * 3 + 2] = rng() * Math.PI * 2;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return g;
  }, [qualityPreset.burstCount]);

  const burstMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAge: { value: 99.0 },
          uDuration: { value: 3.6 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aVelocity;
          attribute vec3 aSeed;

          uniform float uAge;
          uniform float uDuration;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vHue;

          void main() {
            vHue = aSeed.x;
            float progress = clamp(uAge / uDuration, 0.0, 1.0);
            if (uAge < 0.0 || progress >= 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }

            float drag = 1.0 - exp(-uAge * 1.6);
            vec3 pos = position + aVelocity * drag;
            pos.y -= 0.35 * uAge * uAge * 0.32;

            float twinkle = 0.65 + 0.35 * sin(uAge * 8.0 + aSeed.z * 5.0);
            float fadeIn = smoothstep(0.0, 0.08, progress);
            float fadeOut = 1.0 - smoothstep(0.32, 1.0, progress);
            vAlpha = fadeIn * fadeOut * twinkle * 0.72;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (115.0 / max(-mv.z, 1.0)) * (1.1 - progress * 0.45), 1.5, 9.5);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vHue;

          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;

            float core = exp(-d * d * 28.0);
            float halo = exp(-d * 5.5) * 0.3;
            vec3 rose = vec3(0.85, 0.55, 0.67);
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 ivory = vec3(1.0, 0.976, 0.949);
            vec3 col = mix(mix(rose, gold, vHue), ivory, core * 0.35);

            gl_FragColor = vec4(col * 0.95, (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    return () => {
      heartGeom.dispose();
      burstGeom.dispose();
      heartMat.dispose();
      auraMat.dispose();
      burstMat.dispose();
    };
  }, [heartGeom, burstGeom, heartMat, auraMat, burstMat]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    currentTimeRef.current = t;

    const formProgress = heartFormProgressRef?.current ?? 1.0;
    const visibility = 0.5 + 0.5 * Math.max(nightProgressRef.current, 0.35);

    hoverLerpRef.current = THREE.MathUtils.lerp(hoverLerpRef.current, hovered ? 1 : 0, dt * 6.0);

    const beatCycle = (t * 0.88) % 1.0;
    const pulse =
      Math.exp(-Math.pow((beatCycle - 0.14) * 14, 2)) +
      0.62 * Math.exp(-Math.pow((beatCycle - 0.3) * 14, 2));

    if (groupRef.current) {
      groupRef.current.position.y = HEART_WORLD_POS.y + Math.sin(t * 0.8) * 0.3;
      groupRef.current.rotation.y = Math.sin(t * 0.32) * 0.1;
    }

    if (auraMeshRef.current) {
      auraMeshRef.current.quaternion.copy(camera.quaternion);
    }

    if (heartMatRef.current) {
      heartMatRef.current.uniforms.uTime.value = t;
      heartMatRef.current.uniforms.uFormProgress.value = formProgress;
      heartMatRef.current.uniforms.uExplodeAge.value = t - explodeStartRef.current;
      heartMatRef.current.uniforms.uVisibility.value = visibility;
      heartMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      heartMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (auraMatRef.current) {
      auraMatRef.current.uniforms.uVisibility.value = visibility * formProgress;
      auraMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      auraMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (burstMatRef.current) {
      burstMatRef.current.uniforms.uAge.value = t - explodeStartRef.current;
    }
  });

  const handleHeartClick = (e) => {
    e.stopPropagation();
    if (e.delta > 8) return;
    if ((heartFormProgressRef?.current ?? 1) < 0.35) return;
    explodeStartRef.current = currentTimeRef.current;
    onHeartExplode?.();
  };

  return (
    <group ref={groupRef} position={HEART_WORLD_POS}>
      <points key={`heart-${qualityPreset.heartNodes}`} geometry={heartGeom} frustumCulled={false}>
        <primitive object={heartMat} ref={heartMatRef} attach="material" />
      </points>

      <mesh ref={auraMeshRef}>
        <planeGeometry args={[18, 18]} />
        <primitive object={auraMat} ref={auraMatRef} attach="material" />
      </mesh>

      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={handleHeartClick}
      >
        <sphereGeometry args={[6.4, 14, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <points key={`heart-burst-${qualityPreset.burstCount}`} geometry={burstGeom} frustumCulled={false}>
        <primitive object={burstMat} ref={burstMatRef} attach="material" />
      </points>
    </group>
  );
}
