import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

// Center-right sky position cleanly separated from Moon (upper center-right) and upper-center typography
export const HEART_WORLD_POS = new THREE.Vector3(2.4, 11.2, -50);

function sampleHeartPoint(t, scale = 0.265) {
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

  // Mathematically accurate 3-layer heart:
  // 1) Continuous parametric heart outline (always recognizable!)
  // 2) Subtle inner heart contour particles
  // 3) Small secondary particles orbiting cleanly around the outer perimeter
  const heartGeom = useMemo(() => {
    const count = qualityPreset.heartNodes;
    const rng = mulberry32(9911);
    const positions = new Float32Array(count * 3);
    const scatterDirs = new Float32Array(count * 3);
    const formOffsets = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: phase/paramT, y: size, z: hueMix, w: role (0=inner, 0.5=orbit, 1=outline)

    const outlineEnd = Math.floor(count * 0.68);
    const innerEnd = Math.floor(count * 0.86);

    for (let i = 0; i < count; i++) {
      let role = 1.0;
      let hx = 0;
      let hy = 0;
      let hz = 0;
      let paramT = 0;

      if (i < outlineEnd) {
        role = 1.0; // Crisp continuous parametric outline
        paramT = (i / outlineEnd) * Math.PI * 2;
        const [px, py] = sampleHeartPoint(paramT, 0.265);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.12;
      } else if (i < innerEnd) {
        role = 0.0; // Delicate inner heart contour fill (keeps shape clear)
        paramT = rng() * Math.PI * 2;
        const [px, py] = sampleHeartPoint(paramT, 0.14 + Math.sqrt(rng()) * 0.105);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.45;
      } else {
        role = 0.5; // Secondary small particles orbiting gently outside perimeter
        paramT = ((i - innerEnd) / Math.max(1, count - innerEnd)) * Math.PI * 2;
        const [px, py] = sampleHeartPoint(paramT, 0.315 + rng() * 0.035);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.9;
      }

      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = hz;

      // Gentle expanded heart-shaped starting mist (so heart remains recognizable even while forming!)
      const mistScale = 1.42 + rng() * 0.28;
      formOffsets[i * 3] = hx * mistScale + (rng() - 0.5) * 0.8;
      formOffsets[i * 3 + 1] = hy * mistScale + (rng() - 0.5) * 0.8;
      formOffsets[i * 3 + 2] = hz + (rng() - 0.5) * 1.8;

      // Controlled outward burst direction along the heart's own radial outward vector
      const len = Math.hypot(hx, hy) || 1;
      const nx = hx / len;
      const ny = hy / len;
      // Keep outline particles close (~0.6..1.1m) so outline stays visible; inner/orbit scatter further (2.0..3.6m)
      const burstDist = role > 0.8 ? 0.55 + rng() * 0.55 : 2.0 + rng() * 1.8;
      scatterDirs[i * 3] = nx * burstDist + (rng() - 0.5) * 0.45;
      scatterDirs[i * 3 + 1] = ny * burstDist + (rng() - 0.5) * 0.45;
      scatterDirs[i * 3 + 2] = (rng() - 0.5) * 1.2;

      seeds[i * 4] = paramT;
      seeds[i * 4 + 1] = role > 0.8 ? 1.12 + rng() * 0.28 : role > 0.3 ? 0.72 + rng() * 0.3 : 0.68 + rng() * 0.28;
      seeds[i * 4 + 2] = rng();
      seeds[i * 4 + 3] = role;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aFormOffset', new THREE.BufferAttribute(formOffsets, 3));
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
          attribute vec3 aFormOffset;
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

            float delay = aSeed.z * 0.24;
            float f = smoothstep(delay, 1.0, uFormProgress);
            float easeF = 1.0 - pow(1.0 - f, 3.0);

            // Click pulse & smooth outward-then-reconstruct envelope
            float clickExpand = 0.0;
            float explodeEnv = 0.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 3.4) {
              clickExpand = sin(min(uExplodeAge / 0.45, 1.0) * 3.14159) * 0.09;
              float outPhase = smoothstep(0.05, 0.85, uExplodeAge);
              float returnPhase = smoothstep(1.05, 3.3, uExplodeAge);
              explodeEnv = outPhase * (1.0 - returnPhase);
            }

            float beat = 1.0 + uPulse * 0.048 + uHover * 0.045 + clickExpand;
            vec3 targetPos = position * beat;

            // Secondary particles gently orbit around the heart along its perimeter tangent
            if (vRole > 0.35 && vRole < 0.7) {
              float orb = uTime * (0.55 + aSeed.z * 0.3) + aSeed.x;
              vec2 tang = normalize(vec2(-position.y, position.x) + vec2(0.0001));
              targetPos.xy += tang * sin(orb) * 0.42;
              targetPos.z += cos(orb) * 0.42;
            } else {
              // Very subtle micro-shimmer (max 0.025m) so heart outline stays razor-crisp
              targetPos.x += sin(uTime * 1.4 + aSeed.x * 3.0) * 0.022;
              targetPos.y += cos(uTime * 1.3 + aSeed.x * 3.0) * 0.022;
            }

            vec3 pos = mix(aFormOffset, targetPos, easeF);

            if (explodeEnv > 0.001) {
              pos += aScatterDir * explodeEnv;
            }

            vEnergy = explodeEnv;
            float twinkle = 0.78 + 0.22 * sin(uTime * 2.2 + aSeed.x * 4.0);
            float roleAlpha = vRole > 0.8 ? 0.95 : (vRole > 0.3 ? 0.56 : 0.36);
            vAlpha = uVisibility * smoothstep(0.02, 0.25, uFormProgress) * twinkle * roleAlpha;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float rawSize = aSeed.y * uPixelRatio * (106.0 / max(-mv.z, 1.0)) * (0.92 + uHover * 0.18 + uPulse * 0.06 + explodeEnv * 0.14);
            gl_PointSize = clamp(rawSize, 2.0, 9.5);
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

            float core = exp(-d * d * 34.0);
            float halo = exp(-d * 6.0) * 0.28;

            vec3 pink = vec3(0.85, 0.55, 0.67);     // #D98BAA
            vec3 gold = vec3(0.91, 0.79, 0.54);     // #E8C98A
            vec3 warmWhite = vec3(1.0, 0.976, 0.949); // #FFF9F2

            vec3 col = vHue < 0.45 ? mix(pink, warmWhite, vHue / 0.45 * 0.35) : mix(pink, gold, (vHue - 0.45) / 0.55);
            col = mix(col, warmWhite, core * (0.4 + vRole * 0.18 + vEnergy * 0.15));

            gl_FragColor = vec4(col * (0.85 + vRole * 0.16 + vEnergy * 0.18), (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // Subtle soft aura behind heart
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
            float glow = exp(-d * d * 5.2) * (0.11 + uHover * 0.08 + uPulse * 0.03);
            vec3 col = mix(vec3(0.85, 0.55, 0.67), vec3(0.91, 0.79, 0.54), d * 0.55);
            gl_FragColor = vec4(col * glow * uVisibility, glow * uVisibility * smoothstep(1.0, 0.18, d));
          }
        `,
      }),
    []
  );

  // Controlled outward particle burst on click (stays compact and poetic)
  const burstGeom = useMemo(() => {
    const count = qualityPreset.burstCount;
    const rng = mulberry32(5523);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const t = rng() * Math.PI * 2;
      const [hx, hy] = sampleHeartPoint(t, 0.265);
      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = (rng() - 0.5) * 0.4;

      const len = Math.hypot(hx, hy) || 1;
      const speed = 2.2 + rng() * 3.8;
      velocities[i * 3] = (hx / len) * speed + (rng() - 0.5) * 1.4;
      velocities[i * 3 + 1] = (hy / len) * speed + (rng() - 0.5) * 1.4 + 0.5;
      velocities[i * 3 + 2] = (rng() - 0.5) * 2.2;

      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = 0.65 + rng() * 0.7;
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
          uDuration: { value: 2.8 },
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

            float drag = 1.0 - exp(-uAge * 1.85);
            vec3 pos = position + aVelocity * drag;
            pos.y -= 0.25 * uAge * uAge * 0.25;

            float twinkle = 0.7 + 0.3 * sin(uAge * 7.5 + aSeed.z * 5.0);
            float fadeIn = smoothstep(0.0, 0.08, progress);
            float fadeOut = 1.0 - smoothstep(0.35, 1.0, progress);
            vAlpha = fadeIn * fadeOut * twinkle * 0.65;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (98.0 / max(-mv.z, 1.0)) * (1.05 - progress * 0.4), 1.5, 8.0);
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

            float core = exp(-d * d * 30.0);
            float halo = exp(-d * 5.8) * 0.26;
            vec3 pink = vec3(0.85, 0.55, 0.67);
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 ivory = vec3(1.0, 0.976, 0.949);
            vec3 col = mix(mix(pink, gold, vHue), ivory, core * 0.32);

            gl_FragColor = vec4(col * 0.9, (core + halo) * vAlpha);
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
    const visibility = 0.55 + 0.45 * Math.max(nightProgressRef.current, 0.35);

    hoverLerpRef.current = THREE.MathUtils.lerp(hoverLerpRef.current, hovered ? 1 : 0, dt * 6.0);

    const beatCycle = (t * 0.85) % 1.0;
    const pulse =
      Math.exp(-Math.pow((beatCycle - 0.14) * 14, 2)) +
      0.58 * Math.exp(-Math.pow((beatCycle - 0.3) * 14, 2));

    if (groupRef.current) {
      groupRef.current.position.y = HEART_WORLD_POS.y + Math.sin(t * 0.75) * 0.22;
      // Keep heart facing gently toward meadow/camera with minimal yaw sway so silhouette stays clear
      groupRef.current.rotation.y = Math.sin(t * 0.28) * 0.06;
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
        <planeGeometry args={[15, 15]} />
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
        <sphereGeometry args={[5.8, 14, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <points key={`heart-burst-${qualityPreset.burstCount}`} geometry={burstGeom} frustumCulled={false}>
        <primitive object={burstMat} ref={burstMatRef} attach="material" />
      </points>
    </group>
  );
}
