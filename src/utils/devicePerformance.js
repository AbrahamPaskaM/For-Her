/**
 * WebGL capability check and adaptive quality presets across desktop, mid-range, and mobile GPUs.
 */

export function checkWebGLSupport() {
  if (typeof window === 'undefined') {
    return { supported: false, webgl2: false, renderer: 'unknown' };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    const gl = gl2 || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');

    if (!gl) {
      return { supported: false, webgl2: false, renderer: 'none' };
    }

    let renderer = 'Generic WebGL';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || renderer;
    }

    return {
      supported: true,
      webgl2: Boolean(gl2),
      renderer,
    };
  } catch {
    return { supported: false, webgl2: false, renderer: 'error' };
  }
}

export const QUALITY_PRESETS = {
  high: {
    tier: 'high',
    label: 'High',
    dpr: [1, 2],
    terrainSegments: 128,
    skyHighQuality: true,
    flowers: {
      rose: 1150,
      tulip: 1200,
      cosmos: 1250,
      daisy: 1250,
      lavender: 750,
    },
    grassCount: 32000,
    starCount: 3800,
    snowCount: 2200,
    fireflyCount: 160,
    pollenCount: 160,
    fairyLightsCount: 220,
    treeLightsCount: 180,
    treeBoughsCount: 260,
    heartNodes: 340,
    skyFireflyCount: 4200,
    burstCount: 520,
    postprocessing: 'full',
  },
  medium: {
    tier: 'medium',
    label: 'Balanced',
    dpr: [1, 1.4],
    terrainSegments: 96,
    skyHighQuality: true,
    flowers: {
      rose: 680,
      tulip: 720,
      cosmos: 760,
      daisy: 760,
      lavender: 480,
    },
    grassCount: 18000,
    starCount: 2400,
    snowCount: 1350,
    fireflyCount: 110,
    pollenCount: 110,
    fairyLightsCount: 150,
    treeLightsCount: 140,
    treeBoughsCount: 210,
    heartNodes: 260,
    skyFireflyCount: 3200,
    burstCount: 380,
    postprocessing: 'bloom',
  },
  low: {
    tier: 'low',
    label: 'Mobile / Eco',
    dpr: [1, 1.5],
    terrainSegments: 56,
    skyHighQuality: false,
    flowers: {
      rose: 210,
      tulip: 220,
      cosmos: 220,
      daisy: 220,
      lavender: 135,
    },
    grassCount: 3800,
    starCount: 900,
    snowCount: 480,
    fireflyCount: 40,
    pollenCount: 40,
    fairyLightsCount: 68,
    treeLightsCount: 85,
    treeBoughsCount: 135,
    heartNodes: 190,
    skyFireflyCount: 1800,
    burstCount: 220,
    postprocessing: 'bloom-half',
  },
};

export function detectQualityTier(webglInfo) {
  if (typeof window === 'undefined') return 'medium';

  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const isMobileViewport = minDim < 768 || window.innerWidth < 768;
  const isHighDprNarrow = window.innerWidth < 900 && (window.devicePixelRatio || 1) >= 2;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  const renderer = (webglInfo?.renderer || '').toLowerCase();

  const isSoftwareOrLowGPU =
    /swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 5|intel\(r\) hd graphics 4/i.test(renderer);

  if (isMobileViewport || isCoarsePointer || isHighDprNarrow || isSoftwareOrLowGPU || memory <= 2 || cores <= 2) {
    return 'low';
  }

  const isDedicatedGPU = /nvidia|geforce|rtx|gtx|radeon|rx |apple m|arc /i.test(renderer);
  if (isDedicatedGPU && cores >= 6 && memory >= 8 && window.innerWidth >= 1024) {
    return 'high';
  }

  return cores >= 8 && memory >= 8 && !isCoarsePointer ? 'high' : 'medium';
}
