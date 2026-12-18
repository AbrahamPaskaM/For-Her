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
    flowers: {
      rose: 950,
      tulip: 1050,
      cosmos: 1150,
      daisy: 1150,
      lavender: 700,
    },
    grassCount: 34000,
    starCount: 4500,
    snowCount: 2200,
    fireflyCount: 200,
    pollenCount: 220,
    fairyLightsCount: 240,
    treeLightsCount: 220,
    heartNodes: 640,
    burstCount: 1200,
    postprocessing: 'full',
  },
  medium: {
    tier: 'medium',
    label: 'Balanced',
    dpr: [1, 1.5],
    flowers: {
      rose: 540,
      tulip: 620,
      cosmos: 660,
      daisy: 660,
      lavender: 420,
    },
    grassCount: 18500,
    starCount: 2800,
    snowCount: 1350,
    fireflyCount: 130,
    pollenCount: 150,
    fairyLightsCount: 160,
    treeLightsCount: 155,
    heartNodes: 440,
    burstCount: 860,
    postprocessing: 'bloom',
  },
  low: {
    tier: 'low',
    label: 'Mobile / Eco',
    dpr: [1, 1.25],
    flowers: {
      rose: 240,
      tulip: 270,
      cosmos: 290,
      daisy: 290,
      lavender: 190,
    },
    grassCount: 7800,
    starCount: 1500,
    snowCount: 650,
    fireflyCount: 80,
    pollenCount: 85,
    fairyLightsCount: 95,
    treeLightsCount: 100,
    heartNodes: 280,
    burstCount: 540,
    postprocessing: 'minimal',
  },
};

export function detectQualityTier(webglInfo) {
  if (typeof window === 'undefined') return 'medium';

  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isSmallScreen = window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  const renderer = (webglInfo?.renderer || '').toLowerCase();

  const isSoftwareOrLowGPU =
    /swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 5|intel\(r\) hd graphics 4/i.test(renderer);

  if (isSmallScreen || isCoarsePointer || isSoftwareOrLowGPU || memory <= 2 || cores <= 2) {
    return 'low';
  }

  const isDedicatedGPU = /nvidia|geforce|rtx|gtx|radeon|rx |apple m|arc /i.test(renderer);
  if (isDedicatedGPU && cores >= 6 && memory >= 8 && window.innerWidth >= 1024) {
    return 'high';
  }

  return cores >= 8 && memory >= 8 && !isCoarsePointer ? 'high' : 'medium';
}
