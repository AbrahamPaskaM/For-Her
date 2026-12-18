import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { mulberry32 } from '../../utils/noise';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export const HEART_WORLD_POS = new THREE.Vector3(2.1, 16.0, -52);

function sampleHeartPoint(t, scale = 0.36) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  const x = 16 * s * s * s;
  const y = 13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * scale, y * scale];
}

export default function GlowingHeart({
  nightProgressRef,
  qualityPreset,
  replaySignal,
  onHeartExplode,
}) {
  const groupRef = useRef();
  const heartMatRef = useRef();
  const auraMatRef = useRef();
  const auraMeshRef = useRef();
  const emitMatRef = useRef();
  const burstMatRef = useRef();
  const labelWrapRef = useRef();
  const lastLabelState = useRef({ opacity: -1, scale: -1 });
  const [hovered, setHovered] = useState(false);

  const hoverLerpRef = useRef(0);
  const formStartRef = useRef(null);
  const explodeStartRef = useRef(-999);
  const currentTimeRef = useRef(0);

  const toHeartVec = useMemo(() => new THREE.Vector3(), []);
  const camDirVec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  // Reset gradual formation animation on replay
  useEffect(() => {
    formStartRef.current = null;
  }, [replaySignal]);

  // 1. Giant Animated Heart Particles (bright glowing outline + soft inner particles + scatter/return targets)
  const heartGeom = useMemo(() => {
    const count = qualityPreset.heartNodes;
    const rng = mulberry32(9911);
    const positions = new Float32Array(count * 3);
    const scatterDirs = new Float32Array(count * 3);
    const startOffsets = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase, y: size, z: colorMix, w: isOutline

    for (let i = 0; i < count; i++) {
      const isOutline = i < count * 0.68;
      const t = isOutline
        ? (i / (count * 0.68)) * Math.PI * 2 + (rng() - 0.5) * 0.04
        : rng() * Math.PI * 2;
      const fillScale = isOutline ? 0.365 + (rng() - 0.5) * 0.016 : 0.08 + Math.sqrt(rng()) * 0.275;
      const [hx, hy] = sampleHeartPoint(t, fillScale);
      const hz = (rng() - 0.5) * (isOutline ? 0.45 : 1.5);

      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = hz;

      // Initial cosmic positions before gradually gathering into the heart
      const ang = rng() * Math.PI * 2;
      const rad = 8 + rng() * 18;
      startOffsets[i * 3] = Math.cos(ang) * rad;
      startOffsets[i * 3 + 1] = Math.sin(ang) * rad * 0.75 + (rng() - 0.5) * 6;
      startOffsets[i * 3 + 2] = (rng() - 0.5) * 14;

      // Explosion scatter velocity direction (radiates outward then returns smoothly)
      const phi = Math.acos(2 * rng() - 1);
      const theta = rng() * Math.PI * 2;
      const speed = 7 + rng() * 12;
      scatterDirs[i * 3] = Math.sin(phi) * Math.cos(theta) * speed + hx * 0.7;
      scatterDirs[i * 3 + 1] = Math.cos(phi) * speed + hy * 0.7;
      scatterDirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      seeds[i * 4] = rng() * Math.PI * 2;
      seeds[i * 4 + 1] = isOutline ? 1.75 + rng() * 0.95 : 0.95 + rng() * 1.0;
      seeds[i * 4 + 2] = rng();
      seeds[i * 4 + 3] = isOutline ? 1.0 : 0.5;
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
          varying float vOutline;
          varying float vEnergy;

          void main() {
            vHue = aSeed.z;
            vOutline = aSeed.w;

            // Gradual staggered gathering from scattered golden/pink stardust into heart
            float delay = aSeed.z * 0.35;
            float f = smoothstep(delay, 1.0, uFormProgress);
            float easeF = 1.0 - pow(1.0 - f, 3.0);

            float beat = 1.0 + uPulse * 0.085 + uHover * 0.08;
            vec3 targetPos = position * beat;
            targetPos.x += sin(uTime * 1.4 + aSeed.x) * 0.09;
            targetPos.y += cos(uTime * 1.2 + aSeed.x * 1.3) * 0.09;

            // Spiral curl while forming
            float swirlAng = (1.0 - easeF) * 2.6;
            vec3 swirlPos = vec3(
              aStartOffset.x * cos(swirlAng) - aStartOffset.z * sin(swirlAng),
              aStartOffset.y,
              aStartOffset.x * sin(swirlAng) + aStartOffset.z * cos(swirlAng)
            );
            vec3 pos = mix(swirlPos, targetPos, easeF);

            // Click explosion: scatter outward (~0..2.2s) then slowly return (~2.2..5.4s)
            float explodeEnv = 0.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 5.4) {
              float outPhase = smoothstep(0.0, 1.5, uExplodeAge);
              float returnPhase = smoothstep(1.9, 5.3, uExplodeAge);
              explodeEnv = outPhase * (1.0 - returnPhase);
              float swirl = uExplodeAge * 1.1 * explodeEnv;
              vec3 scatter = aScatterDir * explodeEnv;
              scatter.x += sin(swirl + aSeed.x) * 1.2 * explodeEnv;
              scatter.y += cos(swirl + aSeed.x) * 1.2 * explodeEnv;
              pos += scatter;
            }

            vEnergy = explodeEnv;
            float twinkle = 0.68 + 0.32 * sin(uTime * 2.8 + aSeed.x * 5.0);
            vAlpha = uVisibility * smoothstep(0.02, 0.25, uFormProgress) * twinkle * (0.65 + 0.35 * aSeed.w);

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = aSeed.y * uPixelRatio * (310.0 / max(-mv.z, 1.0)) * (0.8 + uHover * 0.3 + uPulse * 0.14 + explodeEnv * 0.35);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vHue;
          varying float vOutline;
          varying float vEnergy;

          void main() {
            if (vAlpha < 0.01) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;

            float core = exp(-d * d * 24.0);
            float halo = exp(-d * 4.2) * 0.52;

            vec3 gold = vec3(0.91, 0.79, 0.54); // #E8C98A
            vec3 pink = vec3(0.96, 0.66, 0.78); // #F5A9C8
            vec3 snow = vec3(1.0, 0.973, 0.941); // #FFF8F0

            vec3 col = mix(gold, pink, vHue);
            col = mix(col, snow, core * (0.45 + vOutline * 0.28 + vEnergy * 0.3));

            gl_FragColor = vec4(col * (1.5 + vOutline * 0.35 + vEnergy * 0.5), (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // 2. Continuous Sparkling Particle Emitter from Heart Outline
  const emitGeom = useMemo(() => {
    const count = Math.round(qualityPreset.heartNodes * 0.45);
    const rng = mulberry32(6161);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const t = rng() * Math.PI * 2;
      const [hx, hy] = sampleHeartPoint(t, 0.36);
      pos[i * 3] = hx;
      pos[i * 3 + 1] = hy;
      pos[i * 3 + 2] = (rng() - 0.5) * 0.8;

      seed[i * 4] = rng(); // cycle offset 0..1
      seed[i * 4 + 1] = 0.28 + rng() * 0.35; // cycle speed
      seed[i * 4 + 2] = (rng() - 0.5) * 2.5; // drift x
      seed[i * 4 + 3] = 0.8 + rng() * 1.4; // drift y + hue
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    return g;
  }, [qualityPreset.heartNodes]);

  const emitMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uFormProgress: { value: 0 },
          uVisibility: { value: 1 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;
          uniform float uTime;
          uniform float uFormProgress;
          uniform float uVisibility;
          uniform float uPixelRatio;

          varying float vAlpha;
          varying float vHue;

          void main() {
            vHue = fract(aSeed.w * 3.7);
            float life = fract(uTime * aSeed.y + aSeed.x);
            vec3 pos = position;
            vec2 radial = normalize(position.xy + vec2(0.0001));
            pos.xy += radial * (life * 2.6);
            pos.x += aSeed.z * life;
            pos.y += aSeed.w * life * 0.85;

            float env = sin(life * 3.14159);
            vAlpha = env * uVisibility * smoothstep(0.55, 1.0, uFormProgress) * 0.85;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = (1.1 + (1.0 - life) * 1.3) * uPixelRatio * (210.0 / max(-mv.z, 1.0));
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
            float g = exp(-d * d * 22.0);
            vec3 col = mix(vec3(0.91, 0.79, 0.54), vec3(0.96, 0.66, 0.78), vHue);
            gl_FragColor = vec4(col * 1.6, g * vAlpha);
          }
        `,
      }),
    []
  );

  // 3. Soft Radiant Aura behind Heart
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
            float glow = exp(-d * d * 4.5) * (0.28 + uHover * 0.2 + uPulse * 0.1);
            vec3 col = mix(vec3(0.96, 0.66, 0.78), vec3(0.91, 0.79, 0.54), d * 0.65);
            gl_FragColor = vec4(col * glow * uVisibility, glow * uVisibility * smoothstep(1.0, 0.1, d));
          }
        `,
      }),
    []
  );

  // 4. Extra Starburst Explosion Sparks on Click
  const burstGeom = useMemo(() => {
    const count = qualityPreset.burstCount;
    const rng = mulberry32(5523);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const t = rng() * Math.PI * 2;
      const [hx, hy] = sampleHeartPoint(t, 0.34);
      positions[i * 3] = hx * (0.65 + rng() * 0.35);
      positions[i * 3 + 1] = hy * (0.65 + rng() * 0.35);
      positions[i * 3 + 2] = (rng() - 0.5) * 1.4;

      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const speed = 5.5 + rng() * 13.5;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed + 2.0;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = 0.9 + rng() * 1.7;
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
          uDuration: { value: 4.8 },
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

            float drag = 1.0 - exp(-uAge * 1.35);
            vec3 pos = position + aVelocity * drag;
            pos.y -= 0.45 * uAge * uAge * 0.42;
            float swirl = uAge * 0.65;
            pos.x += sin(swirl + aSeed.z) * 0.8 * progress;
            pos.z += cos(swirl + aSeed.z) * 0.8 * progress;

            float twinkle = 0.65 + 0.35 * sin(uAge * 10.0 + aSeed.z * 5.0);
            float fadeIn = smoothstep(0.0, 0.06, progress);
            float fadeOut = 1.0 - smoothstep(0.35, 1.0, progress);
            vAlpha = fadeIn * fadeOut * twinkle;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = aSeed.y * uPixelRatio * (280.0 / max(-mv.z, 1.0)) * (1.25 - progress * 0.5);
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

            float core = exp(-d * d * 22.0);
            float halo = exp(-d * 4.5) * 0.45;
            vec3 pink = vec3(0.96, 0.66, 0.78);
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 snow = vec3(1.0, 0.973, 0.941);
            vec3 col = mix(mix(pink, gold, vHue), snow, core * 0.45);

            gl_FragColor = vec4(col * (1.7 + core), (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    return () => {
      heartGeom.dispose();
      emitGeom.dispose();
      burstGeom.dispose();
      heartMat.dispose();
      emitMat.dispose();
      auraMat.dispose();
      burstMat.dispose();
    };
  }, [heartGeom, emitGeom, burstGeom, heartMat, emitMat, auraMat, burstMat]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    currentTimeRef.current = t;

    if (formStartRef.current === null) {
      formStartRef.current = t;
    }

    const formProgress = Math.min((t - formStartRef.current) / 3.4, 1.0);
    const visibility = 0.42 + 0.58 * Math.max(nightProgressRef.current, 0.35);

    hoverLerpRef.current = THREE.MathUtils.lerp(hoverLerpRef.current, hovered ? 1 : 0, dt * 6.0);

    // Organic lub-dub heartbeat curve
    const beatCycle = (t * 0.92) % 1.0;
    const pulse =
      Math.exp(-Math.pow((beatCycle - 0.14) * 14, 2)) +
      0.65 * Math.exp(-Math.pow((beatCycle - 0.3) * 14, 2));

    if (groupRef.current) {
      groupRef.current.position.y = HEART_WORLD_POS.y + Math.sin(t * 0.85) * 0.38;
      groupRef.current.rotation.y = Math.sin(t * 0.35) * 0.12;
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

    if (emitMatRef.current) {
      emitMatRef.current.uniforms.uTime.value = t;
      emitMatRef.current.uniforms.uFormProgress.value = formProgress;
      emitMatRef.current.uniforms.uVisibility.value = visibility;
    }

    if (auraMatRef.current) {
      auraMatRef.current.uniforms.uVisibility.value = visibility * formProgress;
      auraMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      auraMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (burstMatRef.current) {
      burstMatRef.current.uniforms.uAge.value = t - explodeStartRef.current;
    }

    // Smoothly fade in "I LOVE YOU" inside/below heart & hide if camera looks away (throttled DOM writes for mobile FPS)
    if (labelWrapRef.current) {
      camera.getWorldDirection(camDirVec);
      toHeartVec.copy(HEART_WORLD_POS).sub(camera.position).normalize();
      const inFront = camDirVec.dot(toHeartVec) > 0.18 ? 1 : 0;
      const textFade = smoothstepJs(0.45, 0.95, formProgress) * inFront;
      const prev = lastLabelState.current;
      if (Math.abs(textFade - prev.opacity) > 0.02) {
        prev.opacity = textFade;
        labelWrapRef.current.style.opacity = textFade.toFixed(2);
      }
      if (qualityPreset.tier !== 'low') {
        const sc = 1 + pulse * 0.032;
        if (Math.abs(sc - prev.scale) > 0.004) {
          prev.scale = sc;
          labelWrapRef.current.style.transform = `scale(${sc.toFixed(3)})`;
        }
      }
    }
  });

  const handleHeartClick = (e) => {
    e.stopPropagation();
    if (e.delta > 8) return;
    explodeStartRef.current = currentTimeRef.current;
    onHeartExplode?.();
  };

  return (
    <group ref={groupRef} position={HEART_WORLD_POS}>
      {/* Giant Animated Particle Heart */}
      <points key={`heart-${qualityPreset.heartNodes}`} geometry={heartGeom} frustumCulled={false}>
        <primitive object={heartMat} ref={heartMatRef} attach="material" />
      </points>

      {/* Continuous Emitted Sparkles */}
      <points key={`heart-emit-${qualityPreset.heartNodes}`} geometry={emitGeom} frustumCulled={false}>
        <primitive object={emitMat} ref={emitMatRef} attach="material" />
      </points>

      {/* Luminous Rose-Gold Aura */}
      <mesh ref={auraMeshRef}>
        <planeGeometry args={[24, 24]} />
        <primitive object={auraMat} ref={auraMatRef} attach="material" />
      </mesh>

      {/* "I LOVE YOU" + "Merry Christmas, My Love." centered inside the Heart */}
      <Html
        position={[0, -0.85, 0]}
        center
        pointerEvents="none"
        zIndexRange={[15, 0]}
      >
        <div
          ref={labelWrapRef}
          className="pointer-events-none select-none flex flex-col items-center text-center whitespace-nowrap transition-opacity duration-500"
          style={{ opacity: 0 }}
        >
          <span className="font-serif-display text-sm sm:text-xl md:text-2xl lg:text-3xl font-medium tracking-[0.2em] sm:tracking-[0.28em] pl-[0.2em] sm:pl-[0.28em] text-[#FFF8F0] text-glow-heart">
            {GARDEN_CONFIG.story.heartText.primary}
          </span>
          <span className="mt-0.5 sm:mt-1 font-serif-display text-[10px] sm:text-xs md:text-sm italic tracking-[0.08em] sm:tracking-[0.12em] text-[#E8C98A] text-glow-gold">
            {GARDEN_CONFIG.story.heartText.secondary}
          </span>
        </div>
      </Html>

      {/* Generous Clickable Hit Sphere */}
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={handleHeartClick}
      >
        <sphereGeometry args={[7.8, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Starburst Click Explosion */}
      <points key={`heart-burst-${qualityPreset.burstCount}`} geometry={burstGeom} frustumCulled={false}>
        <primitive object={burstMat} ref={burstMatRef} attach="material" />
      </points>
    </group>
  );
}

function smoothstepJs(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
