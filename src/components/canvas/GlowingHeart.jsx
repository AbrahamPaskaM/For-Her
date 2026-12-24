import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getTerrainHeight, mulberry32 } from '../../utils/noise';

/**
 * Easy-to-edit romantic sky message revealed when clicking/tapping the sky heart.
 */
export const SKY_MESSAGE_TEXT = 'for you';

// Centered cleanly in the open night sky: clear of top header, upper-right moon, and left Christmas tree
export const HEART_WORLD_POS = new THREE.Vector3(2.4, 10.8, -50);
const TEXT_WORLD_CENTER = new THREE.Vector3(2.4, 10.4, -50);

const HEART_SCALE = 0.27;
const WANDER_DURATION = 3.0;         // seconds in Stage 1 before auto-morphing into Heart
const HEART_MORPH_DURATION = 3.8;    // seconds for WANDER -> HEART swirl landing
const TEXT_MORPH_DURATION = 3.4;     // seconds for HEART -> TEXT left-to-right writing
const TEXT_RETURN_DURATION = 2.9;    // seconds for TEXT -> HEART swirl return

// 5 smaller glowing accent hearts floating gracefully around the sky text
const ACCENT_HEARTS = [
  { ox: -6.4, oy: 3.9, oz: -1.4, scale: 0.072 },
  { ox: 6.5, oy: 3.4, oz: -1.0, scale: 0.068 },
  { ox: 0.2, oy: 4.8, oz: -2.4, scale: 0.056 },
  { ox: -4.9, oy: -3.5, oz: 1.2, scale: 0.058 },
  { ox: 5.5, oy: -3.1, oz: 0.8, scale: 0.064 },
];

function sampleHeartPoint(t, scale = HEART_SCALE) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  const x = 16 * s * s * s;
  const y = 13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * scale, y * scale];
}

/**
 * Generates an arc-length-uniform parameter lookup along the 2D parametric heart curve
 * so fairy dust sparkles evenly instead of clumping at the cleft and bottom tip.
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
    const target = (((fraction % 1) + 1) % 1) * totalLen;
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
 * Renders SKY_MESSAGE_TEXT onto an offscreen 2D canvas and samples evenly distributed
 * 3D glyph coordinates + normalized left-to-right writing delays (0..1).
 */
function sampleTextTargets(text, targetCount, seedNum = 2512) {
  const rng = mulberry32(seedNum);
  const outPositions = new Float32Array(targetCount * 3);
  const outDelays = new Float32Array(targetCount);

  if (typeof document === 'undefined' || targetCount <= 0) {
    return { positions: outPositions, delays: outDelays, width: 14, height: 5 };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 420;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { positions: outPositions, delays: outDelays, width: 14, height: 5 };
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "220px 'Great Vibes', 'Brush Script MT', cursive";
  ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.5);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const candidates = [];
  let minX = canvas.width;
  let maxX = 0;
  let minY = canvas.height;
  let maxY = 0;

  // Stride 2 px keeps sampling crisp and fast even for long phrases
  const stride = 2;
  for (let y = 0; y < canvas.height; y += stride) {
    const rowOff = y * canvas.width * 4;
    for (let x = 0; x < canvas.width; x += stride) {
      const alpha = img[rowOff + x * 4 + 3];
      if (alpha > 88) {
        candidates.push(x, y);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const pixelCount = candidates.length / 2;
  if (pixelCount === 0) {
    // Graceful fallback along a soft horizontal arc if canvas text is empty
    for (let i = 0; i < targetCount; i++) {
      const u = i / Math.max(1, targetCount - 1);
      outPositions[i * 3] = TEXT_WORLD_CENTER.x + (u - 0.5) * 12.0;
      outPositions[i * 3 + 1] = TEXT_WORLD_CENTER.y + Math.sin(u * Math.PI) * 0.8;
      outPositions[i * 3 + 2] = TEXT_WORLD_CENTER.z;
      outDelays[i] = u;
    }
    return { positions: outPositions, delays: outDelays, width: 12, height: 3 };
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  // Target width fits cleanly on both desktop 16:9 and portrait mobile 9:19
  const worldWidth = Math.min(14.8, Math.max(8.5, (spanX / spanY) * 4.4));
  const worldScale = worldWidth / spanX;
  const worldHeight = spanY * worldScale;

  for (let i = 0; i < targetCount; i++) {
    const pickIdx = Math.floor(rng() * pixelCount);
    const px = candidates[pickIdx * 2];
    const py = candidates[pickIdx * 2 + 1];

    const wx = TEXT_WORLD_CENTER.x + (px - midX) * worldScale + (rng() - 0.5) * 0.08;
    const wy = TEXT_WORLD_CENTER.y - (py - midY) * worldScale + (rng() - 0.5) * 0.08;
    const wz = TEXT_WORLD_CENTER.z + (rng() - 0.5) * 0.32;

    outPositions[i * 3] = wx;
    outPositions[i * 3 + 1] = wy;
    outPositions[i * 3 + 2] = wz;

    // Normalized left-to-right reveal progress (0 -> 1) with delicate random jitter
    const normX = THREE.MathUtils.clamp((px - minX) / spanX, 0, 1);
    outDelays[i] = THREE.MathUtils.clamp(normX * 0.90 + rng() * 0.10, 0, 1);
  }

  return { positions: outPositions, delays: outDelays, width: worldWidth, height: worldHeight };
}

/**
 * Builds the single unified GPU BufferGeometry shared by Stage 1 (WANDER),
 * Stage 2 (HEART), Stage 3 (TEXT), and the soft trailing afterimage passes.
 */
function buildUnifiedFireflyGeometry(count, textSamples) {
  const rng = mulberry32(9911);
  const getArcT = buildArcLengthTable(512);

  const wanderPos = new Float32Array(count * 3);
  const heartPos = new Float32Array(count * 3);
  const textPos = new Float32Array(count * 3);
  const curlAxis = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4); // x: delay/phase, y: size, z: colorMix, w: role
  const textDelay = new Float32Array(count);

  const textMainCount = Math.floor(count * 0.70);
  const accentCount = Math.floor(count * 0.22);
  const heartMainCount = Math.floor(count * 0.80);
  const heartOrbitCount = Math.floor(count * 0.12);

  const tempAxis = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    // Stage 1: Organic meadow origin rising gently across the night garden
    const wx = (rng() - 0.5) * 38.0 + 1.5;
    const wz = -14.0 - rng() * 44.0;
    const wy = getTerrainHeight(wx, wz) + 0.65 + rng() * 9.5;
    wanderPos[i * 3] = wx;
    wanderPos[i * 3 + 1] = wy;
    wanderPos[i * 3 + 2] = wz;

    // Stage 2: Heart target (80% organic fairy-dust heart contour, 12% orbiting halo, 8% ambient meadow)
    if (i < heartMainCount) {
      const u = (i + (rng() - 0.5) * 0.5) / heartMainCount;
      const t = getArcT(u);
      // Mix dense bright rim with subtle airy inner fairy dust scatter
      const layerPick = rng();
      let scaleMul = 1.0;
      let radialScatter = 0.0;
      let zScatter = 0.45;
      if (layerPick < 0.64) {
        scaleMul = 0.98 + rng() * 0.05;
        radialScatter = (rng() - 0.5) * 0.42;
      } else if (layerPick < 0.88) {
        scaleMul = 0.86 + rng() * 0.24;
        radialScatter = (rng() - 0.5) * 0.68;
        zScatter = 0.85;
      } else {
        scaleMul = 0.52 + rng() * 0.34;
        radialScatter = (rng() - 0.5) * 0.55;
        zScatter = 1.1;
      }
      const [px, py] = sampleHeartPoint(t, HEART_SCALE * scaleMul);
      const len = Math.hypot(px, py) || 1;
      heartPos[i * 3] = HEART_WORLD_POS.x + px + (px / len) * radialScatter;
      heartPos[i * 3 + 1] = HEART_WORLD_POS.y + py + (py / len) * radialScatter;
      heartPos[i * 3 + 2] = HEART_WORLD_POS.z + (rng() - 0.5) * zScatter;
    } else if (i < heartMainCount + heartOrbitCount) {
      const t = rng() * Math.PI * 2;
      const orbitScale = HEART_SCALE * (1.16 + rng() * 0.48);
      const [px, py] = sampleHeartPoint(t, orbitScale);
      heartPos[i * 3] = HEART_WORLD_POS.x + px + (rng() - 0.5) * 1.4;
      heartPos[i * 3 + 1] = HEART_WORLD_POS.y + py + (rng() - 0.5) * 1.2;
      heartPos[i * 3 + 2] = HEART_WORLD_POS.z + (rng() - 0.5) * 3.8;
    } else {
      const mx = (rng() - 0.5) * 34.0 + 1.0;
      const mz = -10.0 - rng() * 38.0;
      const my = getTerrainHeight(mx, mz) + 0.55 + rng() * 3.4;
      heartPos[i * 3] = mx;
      heartPos[i * 3 + 1] = my;
      heartPos[i * 3 + 2] = mz;
    }

    // Stage 3: Text target (70% cursive letters, 22% 5 floating accent hearts, 8% ambient meadow)
    let role = 1.0;
    if (i < textMainCount) {
      textPos[i * 3] = textSamples.positions[i * 3];
      textPos[i * 3 + 1] = textSamples.positions[i * 3 + 1];
      textPos[i * 3 + 2] = textSamples.positions[i * 3 + 2];
      textDelay[i] = textSamples.delays[i];
      role = 1.0;
    } else if (i < textMainCount + accentCount) {
      const accLocal = i - textMainCount;
      const hIdx = accLocal % ACCENT_HEARTS.length;
      const ah = ACCENT_HEARTS[hIdx];
      const u = Math.floor(accLocal / ACCENT_HEARTS.length) / Math.max(1, accentCount / ACCENT_HEARTS.length);
      const t = getArcT(u + rng() * 0.04);
      const [px, py] = sampleHeartPoint(t, ah.scale * (0.9 + rng() * 0.18));
      textPos[i * 3] = TEXT_WORLD_CENTER.x + ah.ox + px + (rng() - 0.5) * 0.14;
      textPos[i * 3 + 1] = TEXT_WORLD_CENTER.y + ah.oy + py + (rng() - 0.5) * 0.14;
      textPos[i * 3 + 2] = TEXT_WORLD_CENTER.z + ah.oz + (rng() - 0.5) * 0.25;
      // Accent hearts bloom outward gracefully across the writing sequence
      textDelay[i] = THREE.MathUtils.clamp(0.18 + (hIdx / ACCENT_HEARTS.length) * 0.72 + rng() * 0.08, 0, 1);
      role = 0.6;
    } else {
      const mx = (rng() - 0.5) * 34.0 + 1.0;
      const mz = -10.0 - rng() * 38.0;
      const my = getTerrainHeight(mx, mz) + 0.55 + rng() * 3.8;
      textPos[i * 3] = mx;
      textPos[i * 3 + 1] = my;
      textPos[i * 3 + 2] = mz;
      textDelay[i] = rng();
      role = 0.15;
    }

    // Random unit axis for varied swirling curl flights
    tempAxis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    curlAxis[i * 3] = tempAxis.x;
    curlAxis[i * 3 + 1] = tempAxis.y;
    curlAxis[i * 3 + 2] = tempAxis.z;

    const isBright = rng() > 0.84;
    seeds[i * 4] = rng(); // delay/phase 0..1
    seeds[i * 4 + 1] = isBright ? 1.15 + rng() * 0.55 : 0.52 + rng() * 0.62; // varied firefly sizes
    seeds[i * 4 + 2] = rng(); // color mix: pearl-white / pale gold / blush pink
    seeds[i * 4 + 3] = i >= heartMainCount + heartOrbitCount ? 0.15 : role;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(wanderPos, 3));
  geom.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos, 3));
  geom.setAttribute('aTextPos', new THREE.BufferAttribute(textPos, 3));
  geom.setAttribute('aCurlAxis', new THREE.BufferAttribute(curlAxis, 3));
  geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geom.setAttribute('aTextDelay', new THREE.BufferAttribute(textDelay, 1));
  return { geometry: geom, textMainCount };
}

function createFireflyChoreoMaterial(trailLag = 0.0, trailAlpha = 1.0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
      uTrailLag: { value: trailLag },
      uTrailAlpha: { value: trailAlpha },
      uHeartBlend: { value: 0 },
      uTextBlend: { value: 0 },
      uDirection: { value: 1 },
      uHover: { value: 0 },
      uBurstAge: { value: 99 },
      uEnabled: { value: 1 },
      uVisibility: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aHeartPos;
      attribute vec3 aTextPos;
      attribute vec3 aCurlAxis;
      attribute vec4 aSeed;
      attribute float aTextDelay;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uTrailLag;
      uniform float uTrailAlpha;
      uniform float uHeartBlend;
      uniform float uTextBlend;
      uniform float uDirection;
      uniform float uHover;
      uniform float uBurstAge;
      uniform float uEnabled;
      uniform float uVisibility;

      varying float vAlpha;
      varying float vHue;
      varying float vFlight;
      varying float vRole;

      // Smooth 3D sinusoidal / curl-like drift for WANDER & ambient meadow fireflies
      vec3 wanderOffset(float t, vec4 s) {
        float p = s.x * 6.2831853;
        float wx = sin(t * 0.44 + p) * 2.6 + sin(t * 0.89 + s.z * 9.0) * 1.0;
        float wy = sin(t * 0.36 + s.y * 7.0) * 1.5 + cos(t * 0.64 + p * 1.3) * 0.85;
        float wz = cos(t * 0.40 + p * 0.8) * 2.2 + sin(t * 0.72 + s.z * 6.0) * 0.85;
        return vec3(wx, wy, wz);
      }

      void main() {
        vHue = aSeed.z;
        vRole = aSeed.w;

        // Slight time/progress lag for trailing fairy-dust afterimage layers
        float t = uTime - uTrailLag * 1.65;
        float hBlend = clamp(uHeartBlend - uTrailLag * 0.75, 0.0, 1.0);
        float tBlend = clamp(uTextBlend - uDirection * uTrailLag * 0.72, 0.0, 1.0);

        vec3 wanderBase = position + wanderOffset(t, aSeed);

        // Calm, poised whole-shape float (~7.4s gentle cycle) — no synchronized radial pumping
        float slowFloat = sin(t * 0.85) * 0.18;
        vec3 heartCenter = vec3(2.4, 10.8, -50.0);
        vec3 textCenter = vec3(2.4, 10.4, -50.0);
        vec3 heartLanded = aHeartPos + vec3(0.0, slowFloat, 0.0);
        vec3 textLanded = aTextPos + vec3(0.0, slowFloat * 0.85, 0.0);

        if (vRole > 0.4) {
          // Independent asynchronous micro-orbit / gentle drift per firefly (speed 0.6..1.2)
          float phaseX = aSeed.x * 6.2831853 + aSeed.z * 3.14159;
          float phaseY = aSeed.z * 6.2831853 + aSeed.y * 2.13;
          float phaseZ = aSeed.x * 11.73 + aSeed.z * 5.21;
          float baseFreq = 0.6 + aSeed.x * 0.6;
          float driftTime = t * baseFreq * (1.0 + uHover * 0.45);
          float driftAmp = vRole > 0.8 ? 0.11 : 0.16;

          vec3 microDrift = vec3(
            sin(driftTime + phaseX) * driftAmp,
            cos(driftTime * 0.91 + phaseY) * driftAmp,
            sin(driftTime * 0.78 + phaseZ) * (driftAmp * 1.2)
          );
          heartLanded += microDrift;
          textLanded += microDrift * (vRole > 0.8 ? 0.65 : 1.05);

          // Occasional subtle spark rising softly off landed letters/hearts
          float liftSeed = fract(aSeed.x * 7.31 + t * 0.11);
          float lift = smoothstep(0.92, 1.0, liftSeed) * (vRole > 0.8 ? 1.05 : 0.65);
          textLanded.y += lift;
          textLanded.x += sin(t * 1.1 + phaseX) * lift * 0.3;
        } else {
          // Ambient meadow fireflies stay gently drifting throughout all stages
          vec3 ambDrift = wanderOffset(t * 0.85, aSeed) * 0.65;
          heartLanded += ambDrift;
          textLanded += ambDrift;
        }

        // Stage 1 -> Stage 2: wander -> curl -> land into Heart
        float delayH = aSeed.x * 0.42;
        float gH = clamp((hBlend - delayH) / (1.0 - 0.42), 0.0, 1.0);
        float easeH = gH * gH * (3.0 - 2.0 * gH);

        vec3 travelH = heartLanded - wanderBase;
        vec3 perpH = normalize(cross(travelH + vec3(0.001, 0.02, 0.0), aCurlAxis) + vec3(0.0, 0.001, 0.0));
        float curlEnvH = sin(gH * 3.14159265);
        float spinH = gH * 5.2 + aSeed.x * 6.2831853;
        vec3 curlH = (perpH * sin(spinH) + aCurlAxis * cos(spinH)) * curlEnvH * (vRole > 0.4 ? (2.6 + aSeed.z * 3.2) : 0.9);

        vec3 posAfterHeart = mix(wanderBase, heartLanded, easeH) + curlH;

        // Stage 2 -> Stage 3: staggered left-to-right writing swirl into "for you" + 5 accent hearts
        float gT = clamp((tBlend - aTextDelay * 0.54) / (1.0 - 0.54), 0.0, 1.0);
        float easeT = gT * gT * (3.0 - 2.0 * gT);

        vec3 travelT = textLanded - heartLanded;
        vec3 perpT = normalize(cross(travelT + vec3(0.02, 0.001, 0.0), aCurlAxis) + vec3(0.0, 0.0, 0.001));
        float curlEnvT = sin(gT * 3.14159265);
        float spinT = gT * 6.2831853 + aSeed.x * 6.2831853;
        vec3 curlT = (perpT * cos(spinT) + aCurlAxis * sin(spinT)) * curlEnvT * (vRole > 0.4 ? (2.1 + aSeed.z * 2.9) : 0.7);
        curlT.y += curlEnvT * (vRole > 0.4 ? (0.85 + aSeed.x * 1.1) : 0.25);

        vec3 pos = mix(posAfterHeart, textLanded, easeT) + curlT;

        // Brief radial sparkle expansion on every HEART <-> TEXT click
        float burstFlash = 0.0;
        if (uBurstAge >= 0.0 && uBurstAge < 1.8 && vRole > 0.4) {
          float bP = uBurstAge / 1.8;
          burstFlash = sin(min(uBurstAge / 0.35, 1.0) * 3.14159) * (1.0 - bP);
          vec3 dirOut = normalize(pos - mix(heartCenter, textCenter, tBlend) + vec3(0.001));
          pos += dirOut * burstFlash * (0.45 + aSeed.z * 0.85);
        }

        // Track mid-flight energy for extra bright comet sparkle & trail visibility
        vFlight = max(curlEnvH, curlEnvT);

        // Smooth completely asynchronous per-particle twinkle (no synchronized flashing)
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + aSeed.x * 1.5) + aSeed.x * 6.2831853 + aSeed.z * 3.14159);
        float roleVis = vRole > 0.8 ? 1.0 : (vRole > 0.4 ? 0.84 : 0.62);
        // Trailing layers shine brightest while swirling in flight, softening gently when landed
        float trailFade = uTrailLag < 0.001 ? 1.0 : mix(0.28, 1.0, vFlight);
        // Subtle warm brightness lift (~18%) on hover without pulsing
        vAlpha = uEnabled * uVisibility * uTrailAlpha * trailFade * twinkle * roleVis * (1.0 + uHover * 0.18 + burstFlash * 0.22);

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float sizeScale = aSeed.y * (1.0 + vFlight * 0.34);
        float trailShrink = uTrailLag < 0.001 ? 1.0 : (0.9 - uTrailLag * 2.2);
        float rawSize = sizeScale * trailShrink * uPixelRatio * (108.0 / max(-mv.z, 1.0));
        gl_PointSize = clamp(rawSize, 1.4, 11.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vHue;
      varying float vFlight;
      varying float vRole;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        float core = exp(-d * d * 32.0);
        float halo = exp(-d * 5.4) * 0.40;

        // Warm pearl-white, pale champagne gold, and blush-pink fairy dust palette
        vec3 pearlWhite = vec3(1.0, 0.97, 0.93);
        vec3 paleGold = vec3(1.0, 0.85, 0.56);
        vec3 blushPink = vec3(0.98, 0.62, 0.78);

        vec3 baseCol = vHue < 0.34
          ? mix(pearlWhite, paleGold, vHue / 0.34)
          : mix(paleGold, blushPink, (vHue - 0.34) / 0.66);

        // Hot luminous core pushes softly above 1.0 for dreamy UnrealBloomPass halation
        vec3 col = mix(baseCol, pearlWhite, core * (0.48 + vFlight * 0.24));
        float energy = (0.98 + vRole * 0.28 + vFlight * 0.36 + core * 0.32);

        gl_FragColor = vec4(col * energy, (core + halo) * vAlpha);
      }
    `,
  });
}

export default function GlowingHeart({
  giftOpened = true,
  replaySignal = 0,
  jumpToSceneSignal = null,
  nightProgressRef,
  particlesEnabled = true,
  qualityPreset,
  onHeartExplode,
}) {
  const [hovered, setHovered] = useState(false);

  // State machine refs: 'WANDER' -> 'HEART' <-> 'TEXT'
  const stageRef = useRef('WANDER');
  const stageElapsedRef = useRef(0);
  const heartBlendRef = useRef(0);
  const textBlendRef = useRef(0);
  const directionRef = useRef(1);
  const hoverLerpRef = useRef(0);
  const burstStartRef = useRef(-999);
  const currentTimeRef = useRef(0);
  const lastJumpNonceRef = useRef(0);

  const hitMeshRef = useRef();
  const auraMeshRef = useRef();
  const cueRingRef = useRef();
  const cueMatRef = useRef();
  const burstPointsRef = useRef();
  const hasInteractedRef = useRef(false);
  const tapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const isTouchDevice = useMemo(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false),
    []
  );

  const count = qualityPreset.skyFireflyCount || 3200;

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  // Build unified geometry synchronously with initial text sampling
  const { geometry, textMainCount } = useMemo(() => {
    const initialText = sampleTextTargets(SKY_MESSAGE_TEXT, Math.floor(count * 0.70));
    return buildUnifiedFireflyGeometry(count, initialText);
  }, [count]);

  // Ensure Google Font 'Great Vibes' is fully loaded before final high-fidelity canvas sampling
  useEffect(() => {
    let cancelled = false;
    async function resampleWithLoadedFont() {
      try {
        if (document.fonts?.load) {
          await document.fonts.load("220px 'Great Vibes'");
        }
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }
      } catch {
        // Fallback gracefully to system cursive if Font Loading API fails
      }
      if (cancelled) return;

      const updated = sampleTextTargets(SKY_MESSAGE_TEXT, textMainCount, 2512);
      const textAttr = geometry.attributes.aTextPos;
      const delayAttr = geometry.attributes.aTextDelay;
      if (textAttr && delayAttr) {
        textAttr.array.set(updated.positions, 0);
        delayAttr.array.set(updated.delays, 0);
        textAttr.needsUpdate = true;
        delayAttr.needsUpdate = true;
      }
    }
    resampleWithLoadedFont();
    return () => {
      cancelled = true;
    };
  }, [geometry, textMainCount]);

  // Shared GPU materials: crisp main firefly layer + soft trailing comet afterimage layers
  const materials = useMemo(() => {
    const list = [createFireflyChoreoMaterial(0.0, 1.0)];
    list.push(createFireflyChoreoMaterial(0.06, 0.42));
    if (qualityPreset.tier !== 'low') {
      list.push(createFireflyChoreoMaterial(0.125, 0.22));
    }
    return list;
  }, [qualityPreset.tier]);

  // Soft ambient pink-gold glow behind the landed sky heart/text
  const auraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uVisibility: { value: 0 },
          uHover: { value: 0 },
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
          varying vec2 vUv;

          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float glow = exp(-d * d * 4.5) * (0.14 + uHover * 0.03);
            vec3 col = mix(vec3(0.96, 0.58, 0.74), vec3(1.0, 0.84, 0.56), d * 0.55);
            gl_FragColor = vec4(col * glow * uVisibility, glow * uVisibility * smoothstep(1.0, 0.14, d));
          }
        `,
      }),
    []
  );

  // Brief celebratory sparkle burst on each click toggle (HEART <-> TEXT)
  const burstGeom = useMemo(() => {
    const bCount = Math.min(260, qualityPreset.burstCount || 220);
    const rng = mulberry32(5523);
    const positions = new Float32Array(bCount * 3);
    const velocities = new Float32Array(bCount * 3);
    const seeds = new Float32Array(bCount * 3);

    for (let i = 0; i < bCount; i++) {
      const ang = rng() * Math.PI * 2;
      const elev = (rng() - 0.5) * 1.4;
      const r = 0.6 + rng() * 3.8;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = Math.sin(ang) * r * 0.75;
      positions[i * 3 + 2] = (rng() - 0.5) * 0.9;

      const speed = 1.6 + rng() * 2.8;
      velocities[i * 3] = Math.cos(ang) * speed;
      velocities[i * 3 + 1] = Math.sin(ang) * speed + elev;
      velocities[i * 3 + 2] = (rng() - 0.5) * 1.2;

      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = 0.6 + rng() * 0.75;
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
          uAge: { value: 99 },
          uDuration: { value: 2.2 },
          uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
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
            float p = clamp(uAge / uDuration, 0.0, 1.0);
            if (uAge < 0.0 || p >= 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }
            float drag = 1.0 - exp(-uAge * 2.1);
            vec3 pos = position + aVelocity * drag;
            float fadeIn = smoothstep(0.0, 0.08, p);
            float fadeOut = 1.0 - smoothstep(0.32, 1.0, p);
            float twinkle = 0.7 + 0.3 * sin(uAge * 8.0 + aSeed.z * 5.0);
            vAlpha = fadeIn * fadeOut * twinkle * 0.75;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (105.0 / max(-mv.z, 1.0)) * (1.1 - p * 0.4), 1.6, 8.2);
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
            float halo = exp(-d * 5.4) * 0.32;
            vec3 pink = vec3(0.98, 0.62, 0.78);
            vec3 gold = vec3(1.0, 0.85, 0.56);
            vec3 pearl = vec3(1.0, 0.97, 0.93);
            vec3 col = mix(mix(pink, gold, vHue), pearl, core * 0.45);
            gl_FragColor = vec4(col * 1.25, (core + halo) * vAlpha);
          }
        `,
      }),
    []
  );

  // Clean GPU resource disposal
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    return () => {
      auraMat.dispose();
      burstGeom.dispose();
      burstMat.dispose();
    };
  }, [auraMat, burstGeom, burstMat]);

  // Reset full sequence to Stage 1 (WANDER) on OPEN MY GIFT or Replay
  useEffect(() => {
    if (!giftOpened) {
      stageRef.current = 'WANDER';
      stageElapsedRef.current = 0;
      heartBlendRef.current = 0;
      textBlendRef.current = 0;
      directionRef.current = 1;
      return;
    }
    stageRef.current = 'WANDER';
    stageElapsedRef.current = 0;
    heartBlendRef.current = 0;
    textBlendRef.current = 0;
    directionRef.current = 1;
  }, [giftOpened, replaySignal]);

  // Sync smoothly if user jumps directly between Chapter I / II / III
  useEffect(() => {
    if (!jumpToSceneSignal?.nonce || jumpToSceneSignal.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpToSceneSignal.nonce;
    if (jumpToSceneSignal.scene === 1) {
      stageRef.current = 'WANDER';
      stageElapsedRef.current = 0;
      heartBlendRef.current = 0;
      textBlendRef.current = 0;
      directionRef.current = 1;
    } else {
      stageRef.current = 'HEART';
      stageElapsedRef.current = 10;
      heartBlendRef.current = 1;
      textBlendRef.current = 0;
      directionRef.current = 1;
    }
  }, [jumpToSceneSignal]);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    currentTimeRef.current = t;

    if (giftOpened) {
      stageElapsedRef.current += dt;
    }

    // Automatic Stage 1 (WANDER) -> Stage 2 (HEART) progression ~3.0s into the garden
    if (stageRef.current === 'WANDER' && giftOpened && stageElapsedRef.current >= WANDER_DURATION) {
      stageRef.current = 'HEART';
      stageElapsedRef.current = 0;
    }

    if (stageRef.current === 'HEART') {
      heartBlendRef.current = Math.min(1, heartBlendRef.current + dt / HEART_MORPH_DURATION);
      textBlendRef.current = Math.max(0, textBlendRef.current - dt / TEXT_RETURN_DURATION);
    } else if (stageRef.current === 'TEXT') {
      heartBlendRef.current = 1;
      textBlendRef.current = Math.min(1, textBlendRef.current + dt / TEXT_MORPH_DURATION);
    } else {
      heartBlendRef.current = Math.max(0, heartBlendRef.current - dt * 1.4);
      textBlendRef.current = Math.max(0, textBlendRef.current - dt * 1.4);
    }

    hoverLerpRef.current = THREE.MathUtils.lerp(hoverLerpRef.current, hovered ? 1 : 0, dt * 4.5);

    const nightVis = giftOpened ? 0.72 + 0.28 * Math.max(nightProgressRef.current, 0.25) : 0.48;
    const burstAge = t - burstStartRef.current;
    const enabled = particlesEnabled ? 1.0 : 0.0;

    for (let i = 0; i < materials.length; i++) {
      const u = materials[i].uniforms;
      u.uTime.value = t;
      u.uHeartBlend.value = heartBlendRef.current;
      u.uTextBlend.value = textBlendRef.current;
      u.uDirection.value = directionRef.current;
      u.uHover.value = hoverLerpRef.current;
      u.uBurstAge.value = burstAge;
      u.uEnabled.value = enabled;
      u.uVisibility.value = nightVis;
    }

    const slowFloatY = Math.sin(t * 0.85) * 0.18;
    if (auraMeshRef.current) {
      auraMeshRef.current.quaternion.copy(camera.quaternion);
      auraMeshRef.current.position.lerpVectors(HEART_WORLD_POS, TEXT_WORLD_CENTER, textBlendRef.current);
      auraMeshRef.current.position.y += slowFloatY * THREE.MathUtils.lerp(1.0, 0.85, textBlendRef.current);
      const scaleX = THREE.MathUtils.lerp(16, 22, textBlendRef.current);
      const scaleY = THREE.MathUtils.lerp(15, 11, textBlendRef.current);
      auraMeshRef.current.scale.set(scaleX, scaleY, 1);
    }
    auraMat.uniforms.uVisibility.value = heartBlendRef.current * nightVis * enabled;
    auraMat.uniforms.uHover.value = hoverLerpRef.current;

    if (cueRingRef.current && cueMatRef.current) {
      const showCue = !hasInteractedRef.current && stageRef.current === 'HEART' && heartBlendRef.current > 0.85;
      cueRingRef.current.quaternion.copy(camera.quaternion);
      cueRingRef.current.position.copy(HEART_WORLD_POS);
      cueRingRef.current.position.y += slowFloatY;
      // Very gentle slow expanding invitation shimmer ring (~4.5s loop)
      const cycle = (t * 0.22) % 1.0;
      const s = THREE.MathUtils.lerp(4.8, 7.6, cycle);
      cueRingRef.current.scale.set(s, s, 1);
      cueMatRef.current.opacity = showCue ? Math.sin(cycle * Math.PI) * 0.22 : 0;
    }

    burstMat.uniforms.uAge.value = burstAge;

    if (burstPointsRef.current) {
      burstPointsRef.current.position.lerpVectors(HEART_WORLD_POS, TEXT_WORLD_CENTER, textBlendRef.current);
      burstPointsRef.current.position.y += slowFloatY * THREE.MathUtils.lerp(1.0, 0.85, textBlendRef.current);
    }

    // Align reliable raycast hit-mesh with whichever formation is currently active
    if (hitMeshRef.current) {
      hitMeshRef.current.position.lerpVectors(HEART_WORLD_POS, TEXT_WORLD_CENTER, textBlendRef.current);
      hitMeshRef.current.position.y += slowFloatY * THREE.MathUtils.lerp(1.0, 0.85, textBlendRef.current);
      hitMeshRef.current.scale.set(
        THREE.MathUtils.lerp(1.0, 1.38, textBlendRef.current),
        THREE.MathUtils.lerp(1.0, 0.72, textBlendRef.current),
        1
      );
    }
  });

  const handleToggleSkyFormation = (e) => {
    e.stopPropagation();
    const dx = e.clientX - tapStartRef.current.x;
    const dy = e.clientY - tapStartRef.current.y;
    const elapsed = performance.now() - tapStartRef.current.t;
    // Strict tap-vs-drag detection (< 10px travel and < 300ms) so swiping sky never toggles heart/text
    if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;

    hasInteractedRef.current = true;
    burstStartRef.current = currentTimeRef.current;

    if (stageRef.current === 'TEXT') {
      directionRef.current = -1;
      stageRef.current = 'HEART';
    } else {
      // Allow clicking from HEART (or even late WANDER) to swirl into the cursive sky text
      heartBlendRef.current = 1;
      directionRef.current = 1;
      stageRef.current = 'TEXT';
    }
    stageElapsedRef.current = 0;
    onHeartExplode?.();
  };

  return (
    <group>
      {/* Unified 3-stage GPU firefly Points + trailing afterimage layers (shared geometry) */}
      {materials.map((mat, idx) => (
        <points
          key={`sky-fireflies-${count}-${idx}`}
          geometry={geometry}
          material={mat}
          frustumCulled={false}
        />
      ))}

      {/* Soft ambient rose-gold aura behind landed heart / cursive text */}
      <mesh ref={auraMeshRef} position={HEART_WORLD_POS} material={auraMat}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      {/* Subtle invitation halo ring encouraging first click/tap on the heart */}
      <mesh ref={cueRingRef} position={HEART_WORLD_POS}>
        <ringGeometry args={[0.94, 1.0, 48]} />
        <meshBasicMaterial
          ref={cueMatRef}
          color="#E8C98A"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Brief sparkle burst centered on active formation when toggling HEART <-> TEXT */}
      <points
        ref={burstPointsRef}
        position={HEART_WORLD_POS}
        geometry={burstGeom}
        material={burstMat}
        frustumCulled={false}
      />

      {/* Reliable invisible raycast hit-mesh (expanded slightly on touch devices for effortless taps) */}
      <mesh
        ref={hitMeshRef}
        position={HEART_WORLD_POS}
        onPointerDown={(e) => {
          tapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={handleToggleSkyFormation}
      >
        <planeGeometry args={[isTouchDevice ? 16.8 : 13.5, isTouchDevice ? 13.5 : 11.0]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
