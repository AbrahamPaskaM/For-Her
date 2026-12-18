import * as THREE from 'three';

/**
 * Creates a tapered, naturally arched multi-segment grass blade geometry.
 */
export function createGrassBladeGeometry() {
  const segments = 4;
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];

  const baseWidth = 0.026;
  const height = 0.32;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = baseWidth * (1.0 - Math.pow(t, 1.05));
    const y = t * height;
    const curveZ = Math.pow(t, 1.65) * 0.125;

    if (i === segments) {
      positions.push(0, y, curveZ);
      uvs.push(0.5, 1.0);
      normals.push(0, 0.35, 0.94);
    } else {
      positions.push(-w * 0.5, y, curveZ);
      uvs.push(0.0, t);
      normals.push(-0.2, 0.2, 0.96);

      positions.push(w * 0.5, y, curveZ);
      uvs.push(1.0, t);
      normals.push(0.2, 0.2, 0.96);
    }
  }

  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }
  const lastPair = (segments - 1) * 2;
  const tip = segments * 2;
  indices.push(lastPair, tip, lastPair + 1);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

export function createGrassMaterial({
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
      uCursorPos: { value: new THREE.Vector3(0, -100, 0) },
      uCursorActive: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.28, 0.22, -0.93).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.18, 0.44, -0.88).normalize() },
      uTreeLightPos: { value: new THREE.Vector3(-5.3, 2.8, -22.5) },
      uSunsetFogColor: { value: sunsetFog.clone() },
      uNightFogColor: { value: nightFog.clone() },
      uFogDensity: { value: 0.0138 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aGrassSeed;

      uniform float uTime;
      uniform float uWindIntensity;
      uniform vec3 uCursorPos;
      uniform float uCursorActive;

      varying float vHeight;
      varying float vTint;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vHeight = uv.y;
        vTint = aGrassSeed.z;

        vec4 baseWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);

        float bend = uv.y * uv.y;
        float windAmp = 0.05 + uWindIntensity * 0.22;

        float phase = worldPos.x * 0.28 + worldPos.z * 0.21 - uTime * (1.4 + uWindIntensity * 1.5);
        float gust = sin(phase) * 0.65 + sin(phase * 2.4 + aGrassSeed.x) * 0.35;

        float swayX = (gust * windAmp * aGrassSeed.y + 0.04 * windAmp) * bend;
        float swayZ = cos(phase * 0.9 + aGrassSeed.x) * windAmp * 0.5 * bend;

        vec2 away = baseWorld.xz - uCursorPos.xz;
        float d = length(away);
        vec2 dir = away / max(d, 0.001);
        float push = smoothstep(2.1, 0.1, d) * uCursorActive * 0.26 * bend;

        worldPos.x += swayX + dir.x * push;
        worldPos.z += swayZ + dir.y * push;
        worldPos.y -= (swayX * swayX + swayZ * swayZ) * 0.35;

        mat3 worldMat = mat3(modelMatrix) * mat3(instanceMatrix);
        vNormal = normalize(worldMat * normal);
        vWorldPos = worldPos.xyz;

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightProgress;
      uniform float uSnowEnabled;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uTreeLightPos;
      uniform vec3 uSunsetFogColor;
      uniform vec3 uNightFogColor;
      uniform float uFogDensity;

      varying float vHeight;
      varying float vTint;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
        N = normalize(N + vec3(0.0, 0.0001, 0.0));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(mix(normalize(uSunDir), normalize(uMoonDir), uNightProgress));

        // Root-to-tip vertical gradient: deep midnight-pine shadow at base -> muted frosted sage/winter-teal at tips
        vec3 dayRoot = vec3(0.02, 0.065, 0.052);
        vec3 dayTip = mix(vec3(0.075, 0.22, 0.165), vec3(0.14, 0.28, 0.21), vTint);
        vec3 nightRoot = vec3(0.015, 0.045, 0.042);
        vec3 nightTip = mix(vec3(0.065, 0.19, 0.155), vec3(0.12, 0.25, 0.21), vTint);

        vec3 rootCol = mix(dayRoot, nightRoot, uNightProgress);
        vec3 tipCol = mix(dayTip, nightTip, uNightProgress);

        vec3 snowWhite = vec3(0.76, 0.78, 0.82);
        float tipGrad = pow(clamp(vHeight, 0.0, 1.0), 1.35);
        float frostMask = smoothstep(0.72, 0.99, vHeight) * smoothstep(0.60, 0.96, vTint) * 0.34 * uSnowEnabled;
        vec3 baseCol = mix(mix(rootCol, tipCol, tipGrad), snowWhite, frostMask);

        float wrap = clamp((dot(N, L) + 0.45) / 1.45, 0.0, 1.0);
        float sss = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0) * tipGrad * 0.42;
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 18.0) * tipGrad * 0.12;

        float treeDist = length(uTreeLightPos - vWorldPos);
        vec3 treeWarmth = vec3(0.91, 0.79, 0.54) * exp(-treeDist * 0.085) * 0.48;

        // Ground contact AO near the root so tufts sit richly inside winter shadow
        float rootAO = mix(0.32, 1.0, smoothstep(0.0, 0.65, vHeight));
        vec3 lightCol = mix(vec3(0.90, 0.62, 0.70), vec3(0.56, 0.52, 0.82), uNightProgress);
        vec3 ambientCol = mix(vec3(0.22, 0.15, 0.26), vec3(0.09, 0.07, 0.16), uNightProgress);

        vec3 lit = (baseCol * (ambientCol + lightCol * wrap + treeWarmth) + baseCol * lightCol * sss + lightCol * spec) * rootAO;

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
