import * as THREE from 'three';

export function createFlowerMaterial({
  sunsetColor = new THREE.Color('#f2a6b8'),
  moonColor = new THREE.Color('#e8dcff'),
  sunsetFog = new THREE.Color('#3B2344'),
  nightFog = new THREE.Color('#1a102e'),
} = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWindIntensity: { value: 0.46 },
      uNightProgress: { value: 1 },
      uSnowEnabled: { value: 1.0 },
      uParticlesGlow: { value: 1.0 },
      uCursorPos: { value: new THREE.Vector3(0, -100, 0) },
      uCursorActive: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.28, 0.22, -0.93).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.18, 0.44, -0.88).normalize() },
      uTreeLightPos: { value: new THREE.Vector3(-5.3, 2.8, -22.5) },
      uSunColor: { value: sunsetColor.clone() },
      uMoonColor: { value: moonColor.clone() },
      uSunsetFogColor: { value: sunsetFog.clone() },
      uNightFogColor: { value: nightFog.clone() },
      uFogDensity: { value: 0.0138 },
    },
    vertexShader: /* glsl */ `
      attribute float aPart;
      attribute vec4 aPetalData;
      attribute vec3 aHeadAnchor;
      attribute vec3 aColor;
      attribute vec3 aSeed;
      attribute float aBloom;

      uniform float uTime;
      uniform float uWindIntensity;
      uniform float uNightProgress;
      uniform vec3 uCursorPos;
      uniform float uCursorActive;

      varying float vPart;
      varying vec4 vPetalData;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      varying float vBloom;
      varying float vHoverGlow;
      varying float vSeed;
      varying float vSnowTrait;

      void main() {
        vPart = aPart;
        vPetalData = aPetalData;
        vColor = aColor;
        vLocalY = position.y;
        vBloom = aBloom;
        vSeed = aSeed.x;
        vSnowTrait = aSeed.z;

        vec3 localPos = position;
        vec3 localNormal = normal;

        vec4 baseWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float cursorDist = length(baseWorld.xz - uCursorPos.xz);
        float hoverProx = smoothstep(1.35, 0.12, cursorDist) * uCursorActive;
        vHoverGlow = hoverProx;

        // Per-petal bloom unfurling around head anchor
        if (aPart > 0.5 && aPart < 1.5) {
          float activeBloom = clamp(aBloom + hoverProx * 0.24, 0.0, 1.35);
          if (activeBloom > 0.001) {
            vec3 rel = localPos - aHeadAnchor;
            float angle = aPetalData.z;
            vec3 outDir = vec3(cos(angle), 0.0, sin(angle));
            float tipFactor = smoothstep(0.05, 0.95, aPetalData.y);
            float theta = activeBloom * 0.44 * aPetalData.w * tipFactor;

            float r = dot(rel.xz, outDir.xz);
            float h = rel.y;
            vec3 tang = rel - outDir * r - vec3(0.0, h, 0.0);

            float c = cos(theta);
            float s = sin(theta);
            float r2 = r * c + h * s;
            float h2 = -r * s + h * c;

            float expand = 1.0 + activeBloom * 0.15 * tipFactor;
            localPos = aHeadAnchor + (outDir * r2 + tang) * expand + vec3(0.0, h2 * (1.0 + activeBloom * 0.06), 0.0);

            float nr = dot(localNormal.xz, outDir.xz);
            float nh = localNormal.y;
            vec3 nTang = localNormal - outDir * nr - vec3(0.0, nh, 0.0);
            localNormal = normalize(outDir * (nr * c + nh * s) + nTang + vec3(0.0, -nr * s + nh * c, 0.0));
          }
        }

        vec4 worldPosition = modelMatrix * instanceMatrix * vec4(localPos, 1.0);

        // Multi-octave winter breeze wave scaled cleanly for 0.5m stems
        float windStrength = 0.03 + uWindIntensity * 0.14;
        float heightFactor = clamp(position.y / 0.55, 0.0, 1.2);
        float bendCurve = heightFactor * heightFactor;

        float wavePhase = worldPosition.x * 0.24 + worldPosition.z * 0.18 - uTime * (1.15 + uWindIntensity * 1.35);
        float gust = sin(wavePhase) * 0.65 + sin(wavePhase * 2.13 + aSeed.x) * 0.35;
        float headFlutter = sin(uTime * (2.6 + uWindIntensity * 2.0) + aSeed.x * 2.0 + aPetalData.z) * 0.014 * aPetalData.y;

        float swayX = (gust * windStrength * aSeed.y + 0.035 * windStrength) * bendCurve;
        float swayZ = (cos(wavePhase * 0.85 + aSeed.x * 0.7) * windStrength * 0.55 * aSeed.y) * bendCurve;

        vec2 awayFromCursor = baseWorld.xz - uCursorPos.xz;
        float awayLen = max(length(awayFromCursor), 0.001);
        vec2 pushDir = awayFromCursor / awayLen;
        float pushStrength = smoothstep(2.3, 0.15, cursorDist) * uCursorActive * 0.24 * bendCurve;

        worldPosition.x += swayX + pushDir.x * pushStrength + headFlutter;
        worldPosition.z += swayZ + pushDir.y * pushStrength + headFlutter * 0.6;
        worldPosition.y -= (swayX * swayX + swayZ * swayZ) * 0.28;

        mat3 worldMat = mat3(modelMatrix) * mat3(instanceMatrix);
        vNormal = normalize(worldMat * localNormal);
        vWorldPos = worldPosition.xyz;

        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightProgress;
      uniform float uSnowEnabled;
      uniform float uParticlesGlow;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uTreeLightPos;
      uniform vec3 uSunColor;
      uniform vec3 uMoonColor;
      uniform vec3 uSunsetFogColor;
      uniform vec3 uNightFogColor;
      uniform float uFogDensity;

      varying float vPart;
      varying vec4 vPetalData;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vLocalY;
      varying float vBloom;
      varying float vHoverGlow;
      varying float vSeed;
      varying float vSnowTrait;

      void main() {
        vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
        N = normalize(N + vec3(0.0, 0.0001, 0.0));
        vec3 V = normalize(cameraPosition - vWorldPos);

        vec3 sunL = normalize(uSunDir);
        vec3 moonL = normalize(uMoonDir);
        vec3 L = normalize(mix(sunL, moonL, uNightProgress));

        vec3 keyColor = mix(uSunColor * 1.18, uMoonColor * 1.05, uNightProgress);
        vec3 skyAmbient = mix(vec3(0.36, 0.24, 0.42), vec3(0.22, 0.16, 0.34), uNightProgress);
        vec3 groundBounce = mix(vec3(0.16, 0.12, 0.20), vec3(0.10, 0.08, 0.17), uNightProgress);

        // Warm golden spill from the Christmas tree in middle distance
        vec3 toTree = uTreeLightPos - vWorldPos;
        float treeDist = length(toTree);
        float treeFalloff = exp(-treeDist * 0.075) * 0.82;
        vec3 treeWarmth = vec3(0.91, 0.79, 0.54) * treeFalloff * max(dot(N, normalize(toTree)) * 0.5 + 0.5, 0.25);

        float ndotl = dot(N, L);
        float wrapDiff = clamp((ndotl + 0.48) / 1.48, 0.0, 1.0);
        float hemi = N.y * 0.5 + 0.5;
        vec3 ambient = mix(groundBounce, skyAmbient, hemi);

        float sss = pow(clamp(dot(V, -L), 0.0, 1.0), 2.8) * 0.62 + pow(1.0 - abs(dot(N, V)), 2.2) * 0.22;
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 22.0) * 0.14;

        vec3 baseAlbedo;
        float translucency = 0.0;
        vec3 emissive = vec3(0.0);

        vec3 snowWhite = vec3(0.98, 0.96, 0.94); // #FFF9F2

        if (vPart < 0.5) {
          // Pine-green winter stems & leaves (#174C35) with subtle snow on selected leaves
          float heightAO = smoothstep(-0.04, 0.32, vLocalY);
          vec3 deepPine = vec3(0.055, 0.18, 0.13);
          vec3 pineLeaf = vec3(0.09, 0.30, 0.21); // #174C35
          baseAlbedo = mix(deepPine, pineLeaf, clamp(vPetalData.y * 0.7 + heightAO * 0.4, 0.0, 1.0));

          float leafSnow = smoothstep(0.52, 0.92, N.y) * smoothstep(0.50, 0.92, vSnowTrait) * 0.44 * uSnowEnabled;
          baseAlbedo = mix(baseAlbedo, snowWhite, leafSnow);
          translucency = 0.26;
        } else if (vPart < 1.5) {
          // Petals: rich velvet heart to luminous edge
          float v = vPetalData.y;
          float u = vPetalData.x;
          float vein = sin(u * 16.0 + v * 4.0) * 0.025 * v;
          vec3 deepHeart = vColor * vec3(0.58, 0.45, 0.54);
          vec3 softEdge = mix(vColor * 1.1, snowWhite, 0.16);
          baseAlbedo = mix(deepHeart, softEdge, smoothstep(0.05, 0.95, v)) + vein;

          // Subtle snow dusting ONLY on selected petal rims so colorful blooms stay vivid
          float petalSnowMask = smoothstep(0.55, 0.94, N.y) * smoothstep(0.62, 0.98, v) * smoothstep(0.65, 0.98, vSnowTrait);
          baseAlbedo = mix(baseAlbedo, snowWhite, petalSnowMask * 0.34 * uSnowEnabled);
          translucency = 0.82;

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);
          float bloomPulse = vBloom * (0.65 + 0.35 * sin(uTime * 4.5 + vSeed));
          vec3 glowTint = mix(vec3(0.95, 0.56, 0.72), vec3(1.0, 0.84, 0.56), 0.38);
          emissive += glowTint * (bloomPulse * (0.68 + fresnel * 0.85) + vHoverGlow * 0.36 * (0.4 + fresnel));

          // Staggered organic dusk-to-night ignition per flower instance
          float ignite = smoothstep(0.0, 1.0, (uNightProgress - 0.15 - vSnowTrait * 0.45) / 0.33);
          float coreGlow = pow(1.0 - clamp(v, 0.0, 1.0), 1.85);
          float rimGlow = smoothstep(0.62, 1.0, v) * (0.28 + fresnel * 0.55);
          float perFlowerVar = 0.78 + 0.42 * fract(sin(vSeed * 19.7 + vSnowTrait * 41.3) * 43758.5453);

          // Soft pearlescent attenuation so white daisies/cosmos keep crisp petals without glare hotspots
          float isNearWhite = smoothstep(0.58, 0.90, min(vColor.r, min(vColor.g, vColor.b)));
          float pearlAtten = mix(1.0, 0.28, isNearWhite);
          baseAlbedo *= mix(1.0, 0.74, isNearWhite);
          vec3 roseLum = vec3(0.98, 0.48, 0.66);
          vec3 coralLum = vec3(1.0, 0.62, 0.54);
          vec3 goldLum = vec3(1.0, 0.86, 0.54);
          vec3 pearlLum = vec3(1.0, 0.95, 0.92);
          vec3 innerTone = vSnowTrait < 0.35
            ? mix(roseLum, coralLum, vSnowTrait / 0.35)
            : (vSnowTrait < 0.7 ? mix(coralLum, goldLum, (vSnowTrait - 0.35) / 0.35) : mix(goldLum, pearlLum, (vSnowTrait - 0.7) / 0.3));
          vec3 petalGlowCol = mix(vColor * 1.18, innerTone, 0.48);

          // Subtle breathing inner glow — white flowers glow softly like pearls with clear petal edges
          float breathe = 0.92 + 0.08 * sin(uTime * 1.35 + vSeed * 2.0);
          emissive += petalGlowCol * ignite * perFlowerVar * breathe * pearlAtten * (coreGlow * 0.42 + rimGlow * 0.22 + 0.08) * (0.72 + 0.28 * uParticlesGlow);
        } else {
          float domeGrad = smoothstep(0.4, 1.0, vPetalData.y);
          float grain = 0.92 + 0.08 * sin(vPetalData.z * 24.0 + vPetalData.y * 30.0);
          baseAlbedo = mix(vec3(0.66, 0.48, 0.18), vec3(0.98, 0.84, 0.54), domeGrad) * grain;
          translucency = 0.22;
          float igniteCore = smoothstep(0.0, 1.0, (uNightProgress - 0.15 - vSnowTrait * 0.45) / 0.33);
          emissive += vec3(1.08, 0.88, 0.56) * (0.28 + igniteCore * 0.68 + vBloom * 0.45 + vHoverGlow * 0.28);
        }

        vec3 lit = baseAlbedo * (ambient + keyColor * wrapDiff + treeWarmth)
                 + baseAlbedo * keyColor * sss * translucency
                 + keyColor * spec * (vPart > 0.5 ? 1.0 : 0.35)
                 + emissive;

        float dist = length(cameraPosition - vWorldPos);
        float fogDensity = mix(uFogDensity * 1.08, uFogDensity, uNightProgress);
        float mistHeight = exp(-max(vWorldPos.y, 0.0) * 0.22);
        float fogFactor = clamp(1.0 - exp(-pow(dist * fogDensity, 1.55) * (0.85 + 0.28 * mistHeight)), 0.0, 1.0);

        vec3 fogColor = mix(uSunsetFogColor, uNightFogColor, uNightProgress);
        gl_FragColor = vec4(mix(lit, fogColor, fogFactor), 1.0);
      }
    `,
  });
}
