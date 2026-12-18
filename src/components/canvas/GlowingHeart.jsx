import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { mulberry32 } from '../../utils/noise';

// Center-right sky position cleanly separated from Moon (upper center-right) and upper-center typography
export const HEART_WORLD_POS = new THREE.Vector3(2.4, 11.2, -50);

const HEART_SCALE = 0.265;
const HEART_CLICK_TEXT_DURATION = 4.4;

function sampleHeartPoint(t, scale = HEART_SCALE) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  const x = 16 * s * s * s;
  const y = 13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * scale, y * scale];
}

/**
 * Generates an arc-length-uniform parameter table for the 2D parametric heart curve
 * so particles are evenly spaced instead of bunching at the top cleft and bottom tip.
 */
function buildArcLengthTable(samples = 512) {
  const ts = new Float32Array(samples + 1);
  const cumLen = new Float32Array(samples + 1);
  let prev = sampleHeartPoint(0, 1);

  for (let i = 1; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const curr = sampleHeartPoint(t, 1);
    ts[i] = t;
    cumLen[i] = cumLen[i - 1] + Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    prev = curr;
  }

  const totalLen = cumLen[samples];
  return (fraction) => {
    const target = ((fraction % 1) + 1) % 1 * totalLen;
    let lo = 0;
    let hi = samples;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const i0 = Math.max(0, lo - 1);
    const span = cumLen[lo] - cumLen[i0] || 1;
    const alpha = (target - cumLen[i0]) / span;
    return ts[i0] + (ts[lo] - ts[i0]) * alpha;
  };
}

/**
 * Builds a closed luminous ribbon along the exact 2D parametric heart curve
 * for the subtle additive glow trail underneath the firefly particles.
 */
function createHeartRibbonGeometry(segments = 192, halfWidth = 0.22) {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const t = u * Math.PI * 2;
    const [x, y] = sampleHeartPoint(t, HEART_SCALE);

    // Numerical tangent & outward normal in XY plane
    const eps = 0.004;
    const [x2, y2] = sampleHeartPoint(t + eps, HEART_SCALE);
    const [x0, y0] = sampleHeartPoint(t - eps, HEART_SCALE);
    const tx = x2 - x0;
    const ty = y2 - y0;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = ty / tLen;
    const ny = -tx / tLen;

    const vIdx = i * 2;
    positions[vIdx * 3] = x - nx * halfWidth;
    positions[vIdx * 3 + 1] = y - ny * halfWidth;
    positions[vIdx * 3 + 2] = -0.04;

    positions[(vIdx + 1) * 3] = x + nx * halfWidth;
    positions[(vIdx + 1) * 3 + 1] = y + ny * halfWidth;
    positions[(vIdx + 1) * 3 + 2] = -0.04;

    uvs[vIdx * 2] = u;
    uvs[vIdx * 2 + 1] = 0.0;
    uvs[(vIdx + 1) * 2] = u;
    uvs[(vIdx + 1) * 2 + 1] = 1.0;

    if (i < segments) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

export default function GlowingHeart({
  nightProgressRef,
  heartFormProgressRef,
  qualityPreset,
  onHeartExplode,
}) {
  const groupRef = useRef();
  const heartMatRef = useRef();
  const ribbonMatRef = useRef();
  const auraMatRef = useRef();
  const auraMeshRef = useRef();
  const burstMatRef = useRef();
  const loveLabelRef = useRef();
  const lastLabelOpacityRef = useRef(-1);
  const [hovered, setHovered] = useState(false);

  const hoverLerpRef = useRef(0);
  const explodeStartRef = useRef(-999);
  const currentTimeRef = useRef(0);
  const camDirVec = useMemo(() => new THREE.Vector3(), []);
  const toHeartVec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const ribbonGeom = useMemo(() => createHeartRibbonGeometry(192, 0.28), []);
  const ribbonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uFormProgress: { value: 0 },
          uExplodeAge: { value: 99 },
          uVisibility: { value: 1 },
          uHover: { value: 0 },
          uPulse: { value: 0 },
        },
        vertexShader: /* glsl */ `
          uniform float uFormProgress;
          uniform float uExplodeAge;
          uniform float uHover;
          uniform float uPulse;
          varying vec2 vUv;
          varying float vFormFade;

          void main() {
            vUv = uv;
            float easeF = 1.0 - pow(1.0 - clamp(uFormProgress, 0.0, 1.0), 3.0);
            float formScale = mix(1.22, 1.0, easeF);
            float clickExpand = 0.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 3.6) {
              clickExpand = sin(min(uExplodeAge / 0.5, 1.0) * 3.14159) * 0.11;
            }
            float beat = (1.0 + uPulse * 0.05 + uHover * 0.045 + clickExpand) * formScale;
            vFormFade = mix(0.22, 1.0, easeF);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position * beat, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uExplodeAge;
          uniform float uVisibility;
          uniform float uHover;
          uniform float uPulse;
          varying vec2 vUv;
          varying float vFormFade;

          void main() {
            float across = abs(vUv.y - 0.5) * 2.0;
            float coreTrail = exp(-across * across * 24.0);
            float softWash = exp(-across * across * 4.5) * 0.42;

            // Gentle traveling golden-pink shimmer along the curve
            float chaseA = 0.5 + 0.5 * sin(vUv.x * 6.28318 * 2.0 - uTime * 1.15);
            float chaseB = 0.5 + 0.5 * sin(vUv.x * 6.28318 * 3.0 + uTime * 0.72);
            float shimmer = 0.76 + 0.24 * (chaseA * 0.65 + chaseB * 0.35);

            float scatterDim = 1.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 3.4) {
              float dip = smoothstep(0.05, 0.55, uExplodeAge) * (1.0 - smoothstep(1.1, 3.2, uExplodeAge));
              scatterDim = 1.0 - dip * 0.55;
            }

            vec3 rose = vec3(0.96, 0.56, 0.74);
            vec3 gold = vec3(1.0, 0.84, 0.56);
            vec3 warmWhite = vec3(1.0, 0.96, 0.92);
            vec3 col = mix(rose, gold, chaseA * 0.58);
            col = mix(col, warmWhite, coreTrail * 0.42);

            float strength = (coreTrail * 0.62 + softWash * 0.38) * shimmer * (0.95 + uPulse * 0.22 + uHover * 0.35);
            float alpha = strength * uVisibility * vFormFade * scatterDim;
            gl_FragColor = vec4(col * strength * 1.15 * uVisibility * vFormFade * scatterDim, clamp(alpha, 0.0, 1.0));
          }
        `,
      }),
    []
  );

  // Denser stable base particle array along the mathematically defined 2D heart curve:
  // - 70% arc-length-uniform luminous outline (continuously visible)
  // - 16% subtle inner heart contour particles
  // - 14% secondary particles orbiting along the outer heart curve in GLSL
  const heartGeom = useMemo(() => {
    const count = Math.round(qualityPreset.heartNodes * 1.45);
    const rng = mulberry32(9911);
    const getArcT = buildArcLengthTable(512);

    const positions = new Float32Array(count * 3);
    const scatterDirs = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // x: paramT, y: size, z: hueMix, w: role (0=inner, 0.5=orbit, 1=outline)

    const outlineEnd = Math.floor(count * 0.70);
    const innerEnd = Math.floor(count * 0.86);

    for (let i = 0; i < count; i++) {
      let role = 1.0;
      let paramT = 0;
      let hx = 0;
      let hy = 0;
      let hz = 0;

      if (i < outlineEnd) {
        role = 1.0;
        paramT = getArcT((i + (rng() - 0.5) * 0.35) / outlineEnd);
        const [px, py] = sampleHeartPoint(paramT, HEART_SCALE);
        // Subtle feathering around the exact outline for a rich glowing firefly ribbon
        const jitter = (rng() - 0.5) * 0.14;
        const len = Math.hypot(px, py) || 1;
        hx = px + (px / len) * jitter;
        hy = py + (py / len) * jitter;
        hz = (rng() - 0.5) * 0.16;
      } else if (i < innerEnd) {
        role = 0.0;
        const innerIdx = i - outlineEnd;
        const innerCount = Math.max(1, innerEnd - outlineEnd);
        paramT = getArcT((innerIdx / innerCount) + 0.013);
        const innerScale = HEART_SCALE * (0.58 + (innerIdx % 3) * 0.11);
        const [px, py] = sampleHeartPoint(paramT, innerScale);
        hx = px;
        hy = py;
        hz = (rng() - 0.5) * 0.25;
      } else {
        role = 0.5;
        const orbIdx = i - innerEnd;
        const orbCount = Math.max(1, count - innerEnd);
        paramT = (orbIdx / orbCount) * Math.PI * 2;
        const [px, py] = sampleHeartPoint(paramT, HEART_SCALE * 1.15);
        hx = px;
        hy = py;
        hz = 0;
      }

      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = hz;

      // Controlled outward radial scatter vector on click (never breaks heart shape)
      const len = Math.hypot(hx, hy) || 1;
      const nx = hx / len;
      const ny = hy / len;
      const radius = role > 0.8 ? 0.38 + rng() * 0.42 : 1.1 + rng() * 1.25;
      scatterDirs[i * 3] = nx * radius;
      scatterDirs[i * 3 + 1] = ny * radius;
      scatterDirs[i * 3 + 2] = (rng() - 0.5) * 0.6;

      seeds[i * 4] = paramT;
      seeds[i * 4 + 1] = role > 0.8 ? 1.25 + rng() * 0.55 : role > 0.3 ? 0.85 + rng() * 0.35 : 0.82 + rng() * 0.32;
      seeds[i * 4 + 2] = rng();
      seeds[i * 4 + 3] = role;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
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

            // Gentle formation converges from a slightly expanded exact heart (1.22x -> 1.0x)
            float f = smoothstep(aSeed.z * 0.18, 1.0, uFormProgress);
            float easeF = 1.0 - pow(1.0 - f, 3.0);
            float formScale = mix(1.22, 1.0, easeF);

            // Click pulse & smooth controlled scatter-then-reconstruct envelope
            float clickExpand = 0.0;
            float explodeEnv = 0.0;
            if (uExplodeAge >= 0.0 && uExplodeAge < 3.6) {
              clickExpand = sin(min(uExplodeAge / 0.5, 1.0) * 3.14159) * 0.11;
              float outPhase = smoothstep(0.04, 0.72, uExplodeAge);
              float returnPhase = smoothstep(0.95, 3.4, uExplodeAge);
              explodeEnv = outPhase * (1.0 - returnPhase);
            }

            float beat = (1.0 + uPulse * 0.05 + uHover * 0.045 + clickExpand) * formScale;
            vec3 pos;

            if (vRole > 0.35 && vRole < 0.7) {
              // Secondary particles continuously orbit along the exact 2D parametric heart curve
              float ot = aSeed.x + uTime * (0.26 + aSeed.z * 0.12);
              float os = sin(ot);
              float oc = cos(ot);
              float ox = 16.0 * os * os * os;
              float oy = 13.0 * oc - 5.0 * cos(2.0 * ot) - 2.0 * cos(3.0 * ot) - cos(4.0 * ot);
              float oScale = 0.265 * (1.14 + 0.04 * sin(uTime * 0.9 + aSeed.x * 2.0));
              pos = vec3(ox * oScale, oy * oScale, sin(ot * 2.0 + uTime * 0.5) * 0.28) * beat;
            } else {
              // Stable base position with tiny controlled shimmer (max 0.018m)
              pos = position * beat;
              pos.x += sin(uTime * 1.4 + aSeed.x * 3.0) * 0.018;
              pos.y += cos(uTime * 1.25 + aSeed.x * 3.0) * 0.018;
            }

            if (explodeEnv > 0.001) {
              pos += aScatterDir * explodeEnv;
            }

            vEnergy = explodeEnv;
            float twinkle = 0.78 + 0.22 * sin(uTime * (2.2 + aSeed.z * 1.1) + aSeed.x * 4.0);
            float roleAlpha = vRole > 0.8 ? 1.0 : (vRole > 0.3 ? 0.72 : 0.52);
            // Keep outline softly visible even before full formation so heart never disappears
            float formAlpha = mix(0.32, 1.0, easeF);
            vAlpha = uVisibility * formAlpha * twinkle * roleAlpha;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float rawSize = aSeed.y * uPixelRatio * (132.0 / max(-mv.z, 1.0)) * (0.96 + uHover * 0.18 + uPulse * 0.10 + explodeEnv * 0.16);
            gl_PointSize = clamp(rawSize, 2.6, 12.0);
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

            float core = exp(-d * d * 28.0);
            float halo = exp(-d * 5.2) * 0.38;

            vec3 pink = vec3(0.96, 0.56, 0.74);      // luminous romantic rose
            vec3 gold = vec3(1.0, 0.84, 0.54);       // warm champagne gold
            vec3 warmWhite = vec3(1.0, 0.98, 0.94);  // #FFF9F2

            vec3 col = vHue < 0.48 ? mix(pink, warmWhite, (vHue / 0.48) * 0.36) : mix(pink, gold, (vHue - 0.48) / 0.52);
            col = mix(col, warmWhite, core * (0.46 + vRole * 0.22 + vEnergy * 0.16));

            // Push luminous firefly cores slightly above 1.0 for dreamy UnrealBloomPass halation
            gl_FragColor = vec4(col * (1.18 + vRole * 0.30 + vEnergy * 0.22), (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // Subtle pink & champagne-gold soft aura behind heart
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
            float glow = exp(-d * d * 4.4) * (0.19 + uHover * 0.10 + uPulse * 0.05);
            vec3 col = mix(vec3(0.95, 0.56, 0.72), vec3(0.98, 0.83, 0.55), d * 0.52);
            gl_FragColor = vec4(col * glow * uVisibility, glow * uVisibility * smoothstep(1.0, 0.14, d));
          }
        `,
      }),
    []
  );

  // Controlled outward particle burst on click (stays compact and poetic)
  const burstGeom = useMemo(() => {
    const count = qualityPreset.burstCount;
    const rng = mulberry32(5523);
    const getArcT = buildArcLengthTable(256);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const t = getArcT(rng());
      const [hx, hy] = sampleHeartPoint(t, HEART_SCALE);
      positions[i * 3] = hx;
      positions[i * 3 + 1] = hy;
      positions[i * 3 + 2] = (rng() - 0.5) * 0.3;

      const len = Math.hypot(hx, hy) || 1;
      const speed = 1.8 + rng() * 2.9;
      velocities[i * 3] = (hx / len) * speed + (rng() - 0.5) * 0.9;
      velocities[i * 3 + 1] = (hy / len) * speed + (rng() - 0.5) * 0.9 + 0.35;
      velocities[i * 3 + 2] = (rng() - 0.5) * 1.4;

      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = 0.6 + rng() * 0.65;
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
          uDuration: { value: 2.6 },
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

            float drag = 1.0 - exp(-uAge * 1.9);
            vec3 pos = position + aVelocity * drag;
            pos.y -= 0.2 * uAge * uAge * 0.22;

            float twinkle = 0.72 + 0.28 * sin(uAge * 7.5 + aSeed.z * 5.0);
            float fadeIn = smoothstep(0.0, 0.08, progress);
            float fadeOut = 1.0 - smoothstep(0.35, 1.0, progress);
            vAlpha = fadeIn * fadeOut * twinkle * 0.62;

            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (96.0 / max(-mv.z, 1.0)) * (1.05 - progress * 0.4), 1.5, 7.5);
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
            float halo = exp(-d * 5.8) * 0.25;
            vec3 pink = vec3(0.86, 0.55, 0.68);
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
      ribbonGeom.dispose();
      burstGeom.dispose();
      heartMat.dispose();
      ribbonMat.dispose();
      auraMat.dispose();
      burstMat.dispose();
    };
  }, [heartGeom, ribbonGeom, burstGeom, heartMat, ribbonMat, auraMat, burstMat]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    currentTimeRef.current = t;

    const formProgress = heartFormProgressRef?.current ?? 1.0;
    const visibility = 0.6 + 0.4 * Math.max(nightProgressRef.current, 0.35);
    const explodeAge = t - explodeStartRef.current;

    hoverLerpRef.current = THREE.MathUtils.lerp(hoverLerpRef.current, hovered ? 1 : 0, dt * 6.0);

    const beatCycle = (t * 0.85) % 1.0;
    const pulse =
      Math.exp(-Math.pow((beatCycle - 0.14) * 14, 2)) +
      0.58 * Math.exp(-Math.pow((beatCycle - 0.3) * 14, 2));

    if (groupRef.current) {
      groupRef.current.position.y = HEART_WORLD_POS.y + Math.sin(t * 0.72) * 0.18;
      // Minimal yaw keeps the 2D heart silhouette unmistakably clear at all times
      groupRef.current.rotation.y = Math.sin(t * 0.25) * 0.04;
    }

    if (auraMeshRef.current) {
      auraMeshRef.current.quaternion.copy(camera.quaternion);
    }

    if (heartMatRef.current) {
      heartMatRef.current.uniforms.uTime.value = t;
      heartMatRef.current.uniforms.uFormProgress.value = formProgress;
      heartMatRef.current.uniforms.uExplodeAge.value = explodeAge;
      heartMatRef.current.uniforms.uVisibility.value = visibility;
      heartMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      heartMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (ribbonMatRef.current) {
      ribbonMatRef.current.uniforms.uTime.value = t;
      ribbonMatRef.current.uniforms.uFormProgress.value = formProgress;
      ribbonMatRef.current.uniforms.uExplodeAge.value = explodeAge;
      ribbonMatRef.current.uniforms.uVisibility.value = visibility;
      ribbonMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      ribbonMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (auraMatRef.current) {
      auraMatRef.current.uniforms.uVisibility.value = visibility * Math.max(0.35, formProgress);
      auraMatRef.current.uniforms.uHover.value = hoverLerpRef.current;
      auraMatRef.current.uniforms.uPulse.value = pulse;
    }

    if (burstMatRef.current) {
      burstMatRef.current.uniforms.uAge.value = explodeAge;
    }

    // Display "I LOVE YOU" beneath the heart smoothly after click
    if (loveLabelRef.current) {
      let labelAlpha = 0;
      if (explodeAge >= 0 && explodeAge < HEART_CLICK_TEXT_DURATION) {
        const fadeIn = Math.min(1, explodeAge / 0.45);
        const fadeOut = 1 - THREE.MathUtils.smoothstep(explodeAge, HEART_CLICK_TEXT_DURATION - 1.1, HEART_CLICK_TEXT_DURATION);
        camera.getWorldDirection(camDirVec);
        toHeartVec.copy(HEART_WORLD_POS).sub(camera.position).normalize();
        const inFront = camDirVec.dot(toHeartVec) > 0.15 ? 1 : 0;
        labelAlpha = fadeIn * fadeOut * inFront;
      }
      if (Math.abs(labelAlpha - lastLabelOpacityRef.current) > 0.02) {
        lastLabelOpacityRef.current = labelAlpha;
        loveLabelRef.current.style.opacity = labelAlpha.toFixed(2);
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
      {/* Subtle additive luminous ribbon trail beneath the firefly heart particles */}
      <mesh geometry={ribbonGeom} frustumCulled={false}>
        <primitive object={ribbonMat} ref={ribbonMatRef} attach="material" />
      </mesh>

      <points key={`heart-${qualityPreset.heartNodes}`} geometry={heartGeom} frustumCulled={false}>
        <primitive object={heartMat} ref={heartMatRef} attach="material" />
      </points>

      <mesh ref={auraMeshRef}>
        <planeGeometry args={[17, 17]} />
        <primitive object={auraMat} ref={auraMatRef} attach="material" />
      </mesh>

      {/* "I LOVE YOU" revealed smoothly beneath the heart when clicked */}
      <Html
        position={[0, -5.2, 0]}
        center
        pointerEvents="none"
        zIndexRange={[18, 0]}
      >
        <div
          ref={loveLabelRef}
          className="pointer-events-none select-none whitespace-nowrap text-center"
          style={{ opacity: 0 }}
        >
          <span className="font-serif-display text-sm sm:text-lg md:text-xl font-medium tracking-[0.26em] pl-[0.26em] text-[#FFF9F2] text-glow-heart">
            I LOVE YOU
          </span>
        </div>
      </Html>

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
