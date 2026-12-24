import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { mulberry32 } from '../../utils/noise';

// Responsive upper-right Moon placement: generous breathing room from sky heart and top header text on all viewports
export function getMoonWorldPos(aspect = 16 / 9, target = new THREE.Vector3()) {
  const x = THREE.MathUtils.clamp(aspect * 27.0, 22.0, 49.0);
  const y = aspect < 0.8 ? 46.0 : 42.0;
  return target.set(x, y, -108);
}

export const MOON_WORLD_POS = new THREE.Vector3(48.0, 42.0, -108);

function ShootingStars({ nightProgressRef, onShootingStarClick, wishLaunchNonce = 0, wishPaused = false }) {
  const matRef = useRef();
  const hitRefs = useRef([]);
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
            gl_FragColor = vec4(col * 1.1, beam * vAlpha * smoothstep(0.45, 0.9, uNightProgress));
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

  useEffect(() => {
    if (wishLaunchNonce <= 0) return;
    const m = meteors[0];
    if (!m) return;
    m.active = true;
    m.age = 0;
    m.duration = 2.0;
    m.startPos.set(-34, 42, -96);
    m.dir.set(0.86, -0.34, 0.06).normalize();
  }, [wishLaunchNonce, meteors]);

  useFrame((_, delta) => {
    const dt = wishPaused ? 0 : Math.min(delta, 0.05);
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
          if (hitRefs.current[i]) {
            hitRefs.current[i].position.set(hx, hy, hz);
            hitRefs.current[i].visible = true;
          }
        }
      } else if (hitRefs.current[i]) {
        hitRefs.current[i].visible = false;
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
    <group>
      <mesh geometry={geometry} frustumCulled={false}>
        <primitive object={material} ref={matRef} attach="material" />
      </mesh>
      {/* Clickable hit-spheres tracking active shooting stars for Make a Wish */}
      {meteors.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            hitRefs.current[i] = el;
          }}
          visible={false}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 12) return;
            onShootingStarClick?.();
          }}
        >
          <sphereGeometry args={[4.5, 8, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function CelestialBodies({
  nightProgressRef,
  qualityPreset,
  onShootingStarClick,
  wishLaunchNonce = 0,
  wishPaused = false,
}) {
  const { size } = useThree();
  const moonBillboardRef = useRef();
  const moonMatRef = useRef();
  const starsMatRef = useRef();
  const aspect = size.width / Math.max(size.height, 1);

  const moonPos = useMemo(() => {
    const v = new THREE.Vector3();
    return getMoonWorldPos(aspect, v);
  }, [aspect]);

  // Pure smooth shader glowing Moon (bright soft-white core + wide pale-gold/lavender atmospheric halo, zero craters)
  const moonMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uNight: { value: 1 },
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
        uniform float uNight;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;

          // Smooth bright soft-white disc (no rocky/crater texture)
          float disc = smoothstep(0.24, 0.165, d);
          float limbSoft = smoothstep(0.255, 0.04, d);
          float innerHalo = exp(-d * d * 9.5) * 0.40;
          float midHalo = exp(-d * 4.0) * 0.22;
          float wideHalo = exp(-d * 2.4) * 0.12;
          float breathe = 0.96 + 0.04 * sin(uTime * 0.65);

          vec3 coreCol = vec3(1.02, 0.99, 0.94);    // gently radiant ivory core (reduced excessive bloom)
          vec3 haloGold = vec3(0.98, 0.88, 0.72);   // smooth pale-gold inner atmosphere
          vec3 haloLav = vec3(0.66, 0.56, 0.90);    // soft lavender outer sky scatter

          vec3 haloColor = mix(haloGold, haloLav, smoothstep(0.20, 0.86, d));
          vec3 col = coreCol * disc * (0.82 + 0.26 * limbSoft)
                   + haloColor * (innerHalo + midHalo + wideHalo) * breathe;

          float vis = mix(0.28, 1.0, smoothstep(0.22, 0.82, uNight));
          float edgeFade = smoothstep(1.0, 0.12, d);
          float alpha = clamp((disc * 0.96 + (innerHalo + midHalo + wideHalo) * 0.85) * edgeFade * vis, 0.0, 1.0);
          gl_FragColor = vec4(col * vis * edgeFade, alpha);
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
      seeds[i * 3 + 2] = 0.25 + Math.pow(rng(), 0.85) * 0.62;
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

          gl_FragColor = vec4(vColor * (0.95 + core * 0.32), glow * vAlpha);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => {
      starsGeometry.dispose();
      moonMaterial.dispose();
      starsMaterial.dispose();
    };
  }, [starsGeometry, moonMaterial, starsMaterial]);

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const night = nightProgressRef.current;

    if (moonMatRef.current) {
      moonMatRef.current.uniforms.uNight.value = night;
      moonMatRef.current.uniforms.uTime.value = t;
    }
    if (moonBillboardRef.current) {
      moonBillboardRef.current.quaternion.copy(camera.quaternion);
    }
    if (starsMatRef.current) {
      starsMatRef.current.uniforms.uTime.value = t;
      starsMatRef.current.uniforms.uNightProgress.value = night;
    }
  });

  return (
    <group>
      {/* Radiant Shader Glowing Moon (smooth soft-white disc + wide pale-gold/lavender halo) */}
      <mesh ref={moonBillboardRef} position={moonPos}>
        <planeGeometry args={[52, 52]} />
        <primitive object={moonMaterial} ref={moonMatRef} attach="material" />
      </mesh>

      <points key={`stars-${qualityPreset.starCount}`} geometry={starsGeometry} frustumCulled={false}>
        <primitive object={starsMaterial} ref={starsMatRef} attach="material" />
      </points>

      <ShootingStars
        nightProgressRef={nightProgressRef}
        onShootingStarClick={onShootingStarClick}
        wishLaunchNonce={wishLaunchNonce}
        wishPaused={wishPaused}
      />
    </group>
  );
}
