import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

const MOON_POS = new THREE.Vector3(-12.5, 29.0, -108);

function ShootingStars({ nightProgressRef }) {
  const matRef = useRef();
  const meteorCount = 3;

  const { geometry, meteors } = useMemo(() => {
    const indices = [];
    const meteorList = [];
    const rng = mulberry32(4499);

    for (let i = 0; i < meteorCount; i++) {
      const startPos = new THREE.Vector3(
        (rng() - 0.5) * 90,
        36 + rng() * 32,
        -115 - rng() * 30
      );
      const dir = new THREE.Vector3(
        0.55 + rng() * 0.4,
        -0.32 - rng() * 0.2,
        0.05
      ).normalize();

      meteorList.push({
        startPos,
        dir,
        timer: 2.5 + i * 4.5 + rng() * 2.5,
        duration: 1.1,
        cooldown: 7.5 + rng() * 5.5,
        active: false,
        age: 0,
      });

      const baseV = i * 4;
      indices.push(baseV, baseV + 1, baseV + 2, baseV + 1, baseV + 3, baseV + 2);
    }

    const posArr = new Float32Array(meteorCount * 4 * 3);
    const uvArr = new Float32Array(meteorCount * 4 * 2);
    const alphaArr = new Float32Array(meteorCount * 4);

    for (let i = 0; i < meteorCount; i++) {
      const b = i * 4;
      uvArr[b * 2] = 0; uvArr[b * 2 + 1] = 0;
      uvArr[(b + 1) * 2] = 0; uvArr[(b + 1) * 2 + 1] = 1;
      uvArr[(b + 2) * 2] = 1; uvArr[(b + 2) * 2 + 1] = 0;
      uvArr[(b + 3) * 2] = 1; uvArr[(b + 3) * 2 + 1] = 1;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));
    geom.setIndex(indices);

    return { geometry: geom, meteors: meteorList };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uNightProgress: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute float aAlpha;
          varying vec2 vUv;
          varying float vAlpha;
          void main() {
            vUv = uv;
            vAlpha = aAlpha;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uNightProgress;
          varying vec2 vUv;
          varying float vAlpha;

          void main() {
            if (vAlpha < 0.01) discard;
            float headGlow = pow(vUv.x, 2.8);
            float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
            float beam = pow(edge, 2.2) * headGlow;
            vec3 gold = vec3(0.91, 0.79, 0.54);
            vec3 ivory = vec3(1.0, 0.976, 0.949);
            vec3 col = mix(gold, ivory, headGlow);
            gl_FragColor = vec4(col * 1.15, beam * vAlpha * uNightProgress);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const posAttr = geometry.attributes.position;
    const alphaAttr = geometry.attributes.aAlpha;
    let dirty = false;

    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      if (!m.active) {
        m.timer -= dt;
        if (m.timer <= 0) {
          m.active = true;
          m.age = 0;
          const side = i % 2 === 0 ? -1 : 1;
          m.startPos.set(
            side * (15 + Math.random() * 45),
            34 + Math.random() * 28,
            -105 - Math.random() * 35
          );
          m.dir.set(-side * (0.65 + Math.random() * 0.35), -0.36 - Math.random() * 0.2, 0.04).normalize();
        }
      }

      const b = i * 4;
      if (m.active) {
        dirty = true;
        m.age += dt;
        const p = m.age / m.duration;
        if (p >= 1) {
          m.active = false;
          m.timer = m.cooldown + Math.random() * 5.0;
          for (let k = 0; k < 4; k++) alphaAttr.setX(b + k, 0);
        } else {
          const headDist = p * 54;
          const tailDist = Math.max(0, headDist - 16);
          const perpX = -m.dir.y * 0.16;
          const perpY = m.dir.x * 0.16;

          const hx = m.startPos.x + m.dir.x * headDist;
          const hy = m.startPos.y + m.dir.y * headDist;
          const hz = m.startPos.z + m.dir.z * headDist;

          const tx = m.startPos.x + m.dir.x * tailDist;
          const ty = m.startPos.y + m.dir.y * tailDist;
          const tz = m.startPos.z + m.dir.z * tailDist;

          posAttr.setXYZ(b, tx - perpX, ty - perpY, tz);
          posAttr.setXYZ(b + 1, tx + perpX, ty + perpY, tz);
          posAttr.setXYZ(b + 2, hx - perpX * 0.3, hy - perpY * 0.3, hz);
          posAttr.setXYZ(b + 3, hx + perpX * 0.3, hy + perpY * 0.3, hz);

          const fade = Math.sin(p * Math.PI);
          for (let k = 0; k < 4; k++) alphaAttr.setX(b + k, fade);
        }
      }
    }

    if (dirty) {
      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
    }
    if (matRef.current) {
      matRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
    }
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <primitive object={material} ref={matRef} attach="material" />
    </mesh>
  );
}

export default function CelestialBodies({ nightProgressRef, qualityPreset }) {
  const moonMatRef = useRef();
  const haloMatRef = useRef();
  const haloGroupRef = useRef();
  const starsMatRef = useRef();

  // Natural soft ivory Moon with subtle crater/maria shading and controlled glow (never whiteout)
  const moonMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uNightProgress: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vLocalPos;
        varying vec3 vViewDir;

        void main() {
          vLocalPos = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightProgress;
        varying vec3 vNormal;
        varying vec3 vLocalPos;
        varying vec3 vViewDir;

        float hash(vec3 p) {
          return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash(i);
          float n100 = hash(i + vec3(1, 0, 0));
          float n010 = hash(i + vec3(0, 1, 0));
          float n110 = hash(i + vec3(1, 1, 0));
          float n001 = hash(i + vec3(0, 0, 1));
          float n101 = hash(i + vec3(1, 0, 1));
          float n011 = hash(i + vec3(0, 1, 1));
          float n111 = hash(i + vec3(1, 1, 1));
          return mix(
            mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
            mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
            f.z
          );
        }

        float fbm3(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise3(p);
            p *= 2.15;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewDir);

          // Lunar maria and soft surface craters clearly visible against warm ivory base
          float mare = fbm3(vLocalPos * 2.6 + vec3(1.4, -0.6, 0.9));
          float craters = fbm3(vLocalPos * 10.0);
          float mariaDarkening = smoothstep(0.35, 0.72, mare) * 0.34 + craters * 0.14;

          // Natural 3D spherical lighting & soft limb falloff
          vec3 lightDir = normalize(vec3(0.45, 0.32, 0.84));
          float ndotl = clamp(dot(N, lightDir) * 0.6 + 0.5, 0.25, 1.0);
          float limb = pow(max(dot(N, V), 0.0), 0.52);
          float edgeGlow = pow(1.0 - max(dot(N, V), 0.0), 2.8);

          vec3 softIvory = vec3(0.95, 0.91, 0.86);  // warm natural ivory
          vec3 mariaSlate = vec3(0.76, 0.72, 0.78); // soft violet-grey maria
          vec3 surfaceCol = mix(softIvory, mariaSlate, mariaDarkening);

          float brightness = mix(0.48, 0.78, smoothstep(0.05, 0.85, uNightProgress));
          vec3 color = surfaceCol * ndotl * brightness + vec3(0.84, 0.78, 0.92) * edgeGlow * 0.18 * uNightProgress;

          float alpha = mix(0.42, 0.96, smoothstep(0.02, 0.55, uNightProgress)) * smoothstep(0.0, 0.16, limb);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });
  }, []);

  // Gentle atmospheric corona around Moon (controlled subtle glow)
  const haloMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uNightProgress: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightProgress;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float inner = exp(-d * d * 9.0) * 0.22;
          float outer = exp(-d * 3.4) * 0.12;
          float pulse = 0.95 + 0.05 * sin(uTime * 0.9);
          float strength = (inner + outer) * pulse * smoothstep(0.1, 0.85, uNightProgress);
          vec3 col = mix(vec3(0.96, 0.90, 0.86), vec3(0.68, 0.60, 0.88), d);
          gl_FragColor = vec4(col * strength, strength * smoothstep(1.0, 0.2, d));
        }
      `,
    });
  }, []);

  const starsGeometry = useMemo(() => {
    const count = qualityPreset.starCount;
    const rng = mulberry32(4219);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#FFF9F2'),
      new THREE.Color('#E8C98A'),
      new THREE.Color('#D98BAA'),
      new THREE.Color('#CBD5F8'),
    ];

    for (let i = 0; i < count; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(0.06 + rng() * 0.94);
      const r = 175 + rng() * 45;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[Math.floor(rng() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      const isBright = rng() > 0.88;
      seeds[i * 3] = rng() * Math.PI * 2;
      seeds[i * 3 + 1] = isBright ? 1.8 + rng() * 1.6 : 0.75 + rng() * 1.05;
      seeds[i * 3 + 2] = 0.08 + Math.pow(rng(), 0.85) * 0.62;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return geom;
  }, [qualityPreset.starCount]);

  const starsMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uNightProgress: { value: 1 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec3 aSeed;

        uniform float uTime;
        uniform float uNightProgress;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          float twinkle = 0.62 + 0.38 * sin(uTime * (1.25 + aSeed.y * 0.45) + aSeed.x * 3.0);
          float appear = smoothstep(aSeed.z, aSeed.z + 0.2, uNightProgress);

          float horizonFade = smoothstep(6.0, 38.0, position.y);
          vAlpha = appear * twinkle * horizonFade;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSeed.y * uPixelRatio * (150.0 / -mvPosition.z) * (0.4 + 0.6 * appear), 1.2, 6.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha < 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * d * 28.0);
          float crossGlow = exp(-abs(uv.x) * 20.0) * exp(-abs(uv.y) * 5.0)
                          + exp(-abs(uv.y) * 20.0) * exp(-abs(uv.x) * 5.0);
          float glow = clamp(core + crossGlow * 0.2, 0.0, 1.0);

          gl_FragColor = vec4(vColor * (0.9 + core * 0.3), glow * vAlpha);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => {
      starsGeometry.dispose();
    };
  }, [starsGeometry]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const night = nightProgressRef.current;

    if (moonMatRef.current) {
      moonMatRef.current.uniforms.uNightProgress.value = night;
      moonMatRef.current.uniforms.uTime.value = t;
    }
    if (haloMatRef.current) {
      haloMatRef.current.uniforms.uNightProgress.value = night;
      haloMatRef.current.uniforms.uTime.value = t;
    }
    if (haloGroupRef.current) {
      haloGroupRef.current.quaternion.copy(camera.quaternion);
    }
    if (starsMatRef.current) {
      starsMatRef.current.uniforms.uTime.value = t;
      starsMatRef.current.uniforms.uNightProgress.value = night;
    }
  });

  return (
    <group>
      <group position={MOON_POS}>
        <mesh>
          <sphereGeometry args={[7.2, 32, 32]} />
          <primitive object={moonMaterial} ref={moonMatRef} attach="material" />
        </mesh>
        <group ref={haloGroupRef}>
          <mesh>
            <planeGeometry args={[32, 32]} />
            <primitive object={haloMaterial} ref={haloMatRef} attach="material" />
          </mesh>
        </group>
      </group>

      <points key={`stars-${qualityPreset.starCount}`} geometry={starsGeometry} frustumCulled={false}>
        <primitive object={starsMaterial} ref={starsMatRef} attach="material" />
      </points>

      <ShootingStars nightProgressRef={nightProgressRef} />
    </group>
  );
}
