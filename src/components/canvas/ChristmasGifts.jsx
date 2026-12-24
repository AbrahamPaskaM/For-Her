import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../../utils/noise';

/**
 * Generates a single arched 3D ribbon bow loop using CatmullRomCurve3 + TubeGeometry.
 */
function createBowLoopGeometry(radius = 0.14, height = 0.11, tubeR = 0.022) {
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(radius * 0.55, height * 1.15, 0.015),
      new THREE.Vector3(radius * 1.15, height * 0.85, 0),
      new THREE.Vector3(radius * 1.0, height * 0.15, -0.012),
      new THREE.Vector3(0, 0, 0),
    ],
    false
  );
  const g = new THREE.TubeGeometry(curve, 18, tubeR, 8, false);
  g.scale(1.0, 1.0, 1.45); // slight flat satin ribbon feel
  return g;
}

/**
 * Generates a gently draping ribbon tail resting softly across the gift lid.
 */
function createBowTailGeometry(length = 0.24, width = 0.042) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.008, 0),
    new THREE.Vector3(length * 0.42, 0.024, 0.02),
    new THREE.Vector3(length * 0.78, -0.006, 0.05),
    new THREE.Vector3(length, -0.028, 0.07),
  ]);
  const g = new THREE.TubeGeometry(curve, 12, width * 0.34, 6, false);
  g.scale(1.0, 0.38, 1.25);
  return g;
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(8, 5, 16, 0.62)');
    grad.addColorStop(0.55, 'rgba(8, 5, 16, 0.28)');
    grad.addColorStop(1, 'rgba(8, 5, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function GiftSparkleBurst({ triggerNonce }) {
  const matRef = useRef();
  const startTimeRef = useRef(-999);
  const clockRef = useRef(0);

  const geom = useMemo(() => {
    const count = 42;
    const rng = mulberry32(7731);
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.05 + rng() * 0.2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.05 + rng() * 0.1;
      pos[i * 3 + 2] = Math.sin(a) * r;
      vel[i * 3] = Math.cos(a) * (0.28 + rng() * 0.45);
      vel[i * 3 + 1] = 0.55 + rng() * 0.95;
      vel[i * 3 + 2] = Math.sin(a) * (0.28 + rng() * 0.45);
      seed[i * 2] = rng();
      seed[i * 2 + 1] = 0.75 + rng() * 0.85;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    return g;
  }, []);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAge: { value: 99 },
          uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aVel;
          attribute vec2 aSeed;
          uniform float uAge;
          uniform float uPixelRatio;
          varying float vAlpha;
          varying float vStar;
          void main() {
            vStar = aSeed.x;
            float p = clamp(uAge / 2.2, 0.0, 1.0);
            if (uAge < 0.0 || p >= 1.0) {
              vAlpha = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }
            float drag = 1.0 - exp(-uAge * 1.9);
            vec3 pos = position + aVel * drag;
            float fade = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.4, 1.0, p));
            vAlpha = fade * (0.72 + 0.28 * sin(uAge * 10.0 + aSeed.x * 14.0));
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(aSeed.y * uPixelRatio * (88.0 / max(-mv.z, 1.0)), 2.0, 9.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vStar;
          void main() {
            if (vAlpha < 0.01) discard;
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float core = exp(-d * d * 30.0);
            float crossStar = (exp(-abs(uv.x) * 22.0) * exp(-abs(uv.y) * 5.0)
                             + exp(-abs(uv.y) * 22.0) * exp(-abs(uv.x) * 5.0)) * step(0.65, vStar) * 0.45;
            vec3 gold = vec3(1.0, 0.87, 0.56);
            vec3 ivory = vec3(1.0, 0.97, 0.90);
            vec3 col = mix(gold, ivory, core * 0.45);
            gl_FragColor = vec4(col * 1.18, (core + crossStar) * vAlpha);
          }
        `,
      }),
    []
  );

  useEffect(() => {
    if (triggerNonce > 0) {
      startTimeRef.current = clockRef.current;
    }
  }, [triggerNonce]);

  useEffect(() => {
    return () => {
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  useFrame(({ clock }) => {
    clockRef.current = clock.elapsedTime;
    if (matRef.current) {
      matRef.current.uniforms.uAge.value = clock.elapsedTime - startTimeRef.current;
    }
  });

  return (
    <points geometry={geom} frustumCulled={false}>
      <primitive object={mat} ref={matRef} attach="material" />
    </points>
  );
}

function DetailedGiftBox({
  giftLabel,
  position,
  rotationY = 0,
  size,
  boxColor,
  ribbonColor,
  trimColor = null,
  roughness = 0.55,
  metalness = 0.05,
  ribbonRoughness = 0.24,
  ribbonMetalness = 0.6,
  isActiveOpen,
  wasOpened,
  locked,
  shadowTex,
  onClickGift,
}) {
  const [w, h, d] = size;
  const lidH = h * 0.24;
  const lidW = w + 0.052;
  const lidD = d + 0.052;
  const ribW = Math.max(0.068, w * 0.145);
  const ribThick = 0.014;

  const groupRef = useRef();
  const lidPivotRef = useRef();
  const bowGroupRef = useRef();
  const innerGlowMatRef = useRef();
  const innerLightRef = useRef();
  const boxMatRef = useRef();
  const openProgressRef = useRef(0);
  const hoverRef = useRef(0);
  const tapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const [hovered, setHovered] = useState(false);
  const [burstNonce, setBurstNonce] = useState(0);

  // Reusable sculpted geometries with clean disposal
  const geoms = useMemo(() => {
    const body = new RoundedBoxGeometry(w, h, d, 3, 0.028);
    const lid = new RoundedBoxGeometry(lidW, lidH, lidD, 3, 0.026);
    const innerCavity = new THREE.BoxGeometry(w - 0.06, 0.02, d - 0.06);
    const bowLoop = createBowLoopGeometry(Math.max(0.09, w * 0.19), Math.max(0.07, h * 0.18), Math.max(0.016, ribW * 0.22));
    const bowTail = createBowTailGeometry(Math.max(0.15, w * 0.30), ribW * 0.85);
    const knot = new THREE.SphereGeometry(Math.max(0.032, ribW * 0.42), 12, 10);
    knot.scale(1.15, 0.85, 1.0);
    return { body, lid, innerCavity, bowLoop, bowTail, knot };
  }, [w, h, d, lidW, lidH, lidD, ribW]);

  const mats = useMemo(() => {
    const box = new THREE.MeshStandardMaterial({
      color: boxColor,
      roughness,
      metalness,
      emissive: boxColor,
      emissiveIntensity: 0.08,
    });
    const ribbon = new THREE.MeshStandardMaterial({
      color: ribbonColor,
      roughness: ribbonRoughness,
      metalness: ribbonMetalness,
      emissive: ribbonColor,
      emissiveIntensity: 0.16,
    });
    const trim = trimColor
      ? new THREE.MeshStandardMaterial({
          color: trimColor,
          roughness: 0.25,
          metalness: 0.72,
          emissive: trimColor,
          emissiveIntensity: 0.18,
        })
      : null;
    const innerGlow = new THREE.MeshBasicMaterial({
      color: '#ffe4a8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { box, ribbon, trim, innerGlow };
  }, [boxColor, ribbonColor, trimColor, roughness, metalness, ribbonRoughness, ribbonMetalness]);

  useEffect(() => {
    if (isActiveOpen) {
      setBurstNonce((n) => n + 1);
    }
  }, [isActiveOpen]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useEffect(() => {
    return () => {
      Object.values(geoms).forEach((g) => g.dispose());
      mats.box.dispose();
      mats.ribbon.dispose();
      mats.trim?.dispose();
      mats.innerGlow.dispose();
    };
  }, [geoms, mats]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    hoverRef.current = THREE.MathUtils.lerp(hoverRef.current, hovered && !isActiveOpen ? 1 : 0, dt * 6.0);

    const targetOpen = isActiveOpen ? 1 : 0;
    const speed = isActiveOpen ? 1.8 : 2.6;
    openProgressRef.current = THREE.MathUtils.lerp(openProgressRef.current, targetOpen, Math.min(1, dt * speed));
    const p = openProgressRef.current;

    // Step 1: gentle hover lift & warm highlight
    if (groupRef.current) {
      const floatY = hoverRef.current * (0.045 + Math.sin(clock.elapsedTime * 3.0) * 0.012);
      groupRef.current.position.y = floatY;
    }
    if (boxMatRef.current) {
      boxMatRef.current.emissiveIntensity = 0.08 + hoverRef.current * 0.16 + p * 0.12;
    }

    // Step 2: Bow loosens, lifts, and fades gracefully before lid swings open
    const bowP = THREE.MathUtils.smoothstep(p, 0.0, 0.45);
    if (bowGroupRef.current) {
      bowGroupRef.current.position.y = lidH * 0.5 + ribThick + bowP * 0.24;
      bowGroupRef.current.rotation.y = bowP * 0.65;
      bowGroupRef.current.scale.setScalar(Math.max(0.001, 1.0 - bowP * 0.92));
      bowGroupRef.current.visible = bowP < 0.96;
    }

    // Step 3: Separate beveled lid hinges cleanly backward around its rear edge
    const lidP = THREE.MathUtils.smoothstep(p, 0.22, 0.95);
    if (lidPivotRef.current) {
      lidPivotRef.current.rotation.x = -lidP * 1.18;
    }

    // Step 4: Warm champagne-gold glow emanates from inside the open box
    if (innerGlowMatRef.current) {
      innerGlowMatRef.current.opacity = lidP * 0.78;
    }
    if (innerLightRef.current) {
      innerLightRef.current.intensity = lidP * 2.2;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Grounded contact shadow disc so present never floats or looks pasted */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[Math.max(w, d) * 0.88, 24]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      <group
        ref={groupRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onPointerDown={(e) => {
          tapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (locked) return;
          const dx = e.clientX - tapStartRef.current.x;
          const dy = e.clientY - tapStartRef.current.y;
          const elapsed = performance.now() - tapStartRef.current.t;
          if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;
          onClickGift?.();
        }}
      >
        {/* Main Beveled Gift Body */}
        <mesh
          ref={(el) => {
            if (el) boxMatRef.current = el.material;
          }}
          position={[0, h * 0.5, 0]}
          geometry={geoms.body}
          material={mats.box}
        />

        {/* Flush Body Vertical Satin Ribbon Bands (X and Z wrap) */}
        <mesh position={[0, h * 0.5, 0]} material={mats.ribbon}>
          <boxGeometry args={[w + ribThick * 2, h + 0.004, ribW]} />
        </mesh>
        <mesh position={[0, h * 0.5, 0]} material={mats.ribbon}>
          <boxGeometry args={[ribW, h + 0.004, d + ribThick * 2]} />
        </mesh>

        {/* Optional Decorative Gold Collar Trim (Small Forest-Green Present) */}
        {mats.trim && (
          <mesh position={[0, h * 0.14, 0]} material={mats.trim}>
            <boxGeometry args={[w + ribThick * 2.4, 0.032, d + ribThick * 2.4]} />
          </mesh>
        )}

        {/* Warm interior light revealed once lid hinges open */}
        <mesh
          position={[0, h - 0.02, 0]}
          geometry={geoms.innerCavity}
          material={mats.innerGlow}
          ref={(el) => {
            if (el) innerGlowMatRef.current = el.material;
          }}
        />
        <pointLight ref={innerLightRef} position={[0, h + 0.08, 0]} color="#ffd98e" intensity={0} distance={4.5} decay={2} />

        {/* Separate Slightly Oversized Beveled Lid Hinged at Rear Edge */}
        <group ref={lidPivotRef} position={[0, h * 0.94, -lidD * 0.5]}>
          <group position={[0, lidH * 0.18, lidD * 0.5]}>
            <mesh geometry={geoms.lid} material={mats.box} />

            {/* Flush Lid Cross Ribbons */}
            <mesh material={mats.ribbon}>
              <boxGeometry args={[lidW + ribThick * 2, lidH + ribThick * 1.4, ribW]} />
            </mesh>
            <mesh material={mats.ribbon}>
              <boxGeometry args={[ribW, lidH + ribThick * 1.4, lidD + ribThick * 2]} />
            </mesh>

            {/* Decorative lid edge band for luxury wrapping detail */}
            {mats.trim && (
              <mesh position={[0, -lidH * 0.34, 0]} material={mats.trim}>
                <boxGeometry args={[lidW + ribThick * 2.4, 0.024, lidD + ribThick * 2.4]} />
              </mesh>
            )}

            {/* Sculpted 3D Ribbon Bow (Knot + 4 Curved Satin Loops + 2 Draping Tails) */}
            <group ref={bowGroupRef} position={[0, lidH * 0.5 + ribThick, 0]}>
              <mesh geometry={geoms.knot} material={mats.ribbon} position={[0, 0.02, 0]} />

              {/* 4 graceful angled bow loops */}
              {[0, Math.PI, Math.PI * 0.52, -Math.PI * 0.48].map((ang, i) => (
                <mesh
                  key={i}
                  geometry={geoms.bowLoop}
                  material={mats.ribbon}
                  rotation={[i >= 2 ? 0.14 : -0.06, ang, 0.08]}
                  scale={i >= 2 ? [0.84, 0.84, 0.84] : [1.0, 1.0, 1.0]}
                />
              ))}

              {/* 2 draping satin ribbon tails */}
              <mesh geometry={geoms.bowTail} material={mats.ribbon} rotation={[0, -0.58, 0]} position={[0.02, 0.005, 0.01]} />
              <mesh geometry={geoms.bowTail} material={mats.ribbon} rotation={[0, -2.52, 0]} position={[-0.02, 0.005, 0.01]} />
            </group>
          </group>
        </group>

        {/* Soft Champagne-Gold Particles & Tiny Stars on Opening */}
        <group position={[0, h + 0.04, 0]}>
          <GiftSparkleBurst triggerNonce={burstNonce} />
        </group>

        {/* Subtle Hover Indicator */}
        {hovered && !isActiveOpen && (
          <Html position={[0, h + lidH + 0.42, 0]} center pointerEvents="none" zIndexRange={[16, 0]}>
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#E8C98A]/60 bg-[#17152B]/86 px-3 py-1 font-sans-ui text-[10px] tracking-[0.16em] uppercase text-[#FFF9F2] backdrop-blur-md shadow-[0_6px_18px_rgba(8,6,18,0.65)]">
              {wasOpened ? `${giftLabel} · Open Again` : `${giftLabel} · Open Gift`}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

/**
 * Four distinct luxury wrapped 3D Christmas presents arranged naturally
 * forward of the tree trunk so all four are clearly visible and clickable.
 */
export default function ChristmasGifts({
  letterOpen = false,
  activeGiftIdx = -1,
  openedGiftIds = [],
  onOpenGiftBox,
}) {
  const [openingIdx, setOpeningIdx] = useState(-1);
  const revealTimerRef = useRef(null);
  const shadowTex = useMemo(() => createContactShadowTexture(), []);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [shadowTex]);

  // Keep 3D open lid synchronized when navigating Previous / Next inside the letter
  useEffect(() => {
    if (letterOpen && activeGiftIdx >= 0) {
      setOpeningIdx(activeGiftIdx);
    } else if (!letterOpen && openingIdx !== -1 && revealTimerRef.current === null) {
      const t = setTimeout(() => setOpeningIdx(-1), 200);
      return () => clearTimeout(t);
    }
  }, [letterOpen, activeGiftIdx, openingIdx]);

  const handleClickGift = (idx) => {
    if (openingIdx !== -1 || letterOpen) return;
    setOpeningIdx(idx);
    // Open the letter card only after the bow unties & lid hinges open (~840ms)
    revealTimerRef.current = setTimeout(() => {
      revealTimerRef.current = null;
      onOpenGiftBox?.(idx);
    }, 840);
  };

  const gifts = [
    // Gift 1 — Thank You, Babe (large center-left burgundy-red velvet + champagne-gold satin ribbon)
    {
      giftLabel: 'Gift 1',
      position: [-0.36, 0, 2.08],
      rotationY: 0.14,
      size: [0.80, 0.68, 0.80],
      boxColor: '#8B1E32',
      ribbonColor: '#E8C98A',
      roughness: 0.72,
      metalness: 0.05,
      ribbonRoughness: 0.24,
      ribbonMetalness: 0.62,
    },
    // Gift 2 — Still With You (medium left ivory-cream smooth wrap + champagne-gold ribbon)
    {
      giftLabel: 'Gift 2',
      position: [-1.48, 0, 1.72],
      rotationY: 0.34,
      size: [0.64, 0.54, 0.62],
      boxColor: '#F5EADF',
      ribbonColor: '#E2BE78',
      roughness: 0.44,
      metalness: 0.06,
      ribbonRoughness: 0.26,
      ribbonMetalness: 0.58,
    },
    // Gift 3 — Until We Meet (medium-right forest-green + deep-red satin ribbon + gold trim)
    {
      giftLabel: 'Gift 3',
      position: [0.74, 0, 1.98],
      rotationY: -0.24,
      size: [0.58, 0.50, 0.58],
      boxColor: '#164B37',
      ribbonColor: '#A82E43',
      trimColor: '#E8C98A',
      roughness: 0.54,
      metalness: 0.07,
      ribbonRoughness: 0.26,
      ribbonMetalness: 0.45,
    },
    // Gift 4 — One Day, Together (small far-right deep midnight-plum velvet + rose-gold satin ribbon)
    {
      giftLabel: 'Gift 4',
      position: [1.62, 0, 1.60],
      rotationY: -0.44,
      size: [0.48, 0.42, 0.48],
      boxColor: '#3A234E',
      ribbonColor: '#E5A3BD',
      trimColor: '#E8C98A',
      roughness: 0.62,
      metalness: 0.08,
      ribbonRoughness: 0.26,
      ribbonMetalness: 0.55,
    },
  ];

  return (
    <group>
      {gifts.map((g, idx) => (
        <DetailedGiftBox
          key={idx}
          {...g}
          isActiveOpen={openingIdx === idx}
          wasOpened={openedGiftIds.includes(idx)}
          locked={openingIdx !== -1 || letterOpen}
          shadowTex={shadowTex}
          onClickGift={() => handleClickGift(idx)}
        />
      ))}
    </group>
  );
}
