/**
 * Deterministic PRNG and smooth 2D fBm terrain functions shared across
 * Terrain, FlowerField, GrassField, and CameraRig.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x, z, octaves = 3) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * (valueNoise2D(x * frequency, z * frequency) * 2.0 - 1.0);
    frequency *= 2.05;
    amplitude *= 0.48;
  }
  return value;
}

/**
 * Computes meadow ground elevation at world (x, z).
 * Gently rolling waves near the path, sweeping subtly upward toward the distant hills
 * so the flower horizon feels expansive and cinematic.
 */
export function getTerrainHeight(x, z) {
  const rolling =
    Math.sin(x * 0.045) * Math.cos(z * 0.04) * 1.15 +
    fbm2D(x * 0.028 + 3.1, z * 0.028 - 1.7, 3) * 1.45;

  // Subtle close-range organic snow/meadow swells for depth without blocking camera
  const microSwell = fbm2D(x * 0.14 - 1.2, z * 0.14 + 2.4, 2) * 0.22;

  // Keep central camera promenade softly cradled while side hills and horizon rise gracefully
  const distFromCenter = Math.hypot(x * 0.72, (z - 4) * 0.45);
  const bowlLift = Math.max(0, distFromCenter - 16) * 0.085;
  const farHill = Math.max(0, -z - 38) * 0.065;

  return rolling * 0.68 + microSwell + Math.min(bowlLift, 6.2) + Math.min(farHill, 5.5);
}

/**
 * Approximate ground surface normal for orienting stems/grass subtly along slopes.
 */
export function getTerrainNormal(x, z, target = [0, 1, 0]) {
  const eps = 0.4;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2.0 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  target[0] = nx / len;
  target[1] = ny / len;
  target[2] = nz / len;
  return target;
}
