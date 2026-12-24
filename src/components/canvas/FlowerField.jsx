import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  createCosmosGeometry,
  createDaisyGeometry,
  createLavenderGeometry,
  createRoseGeometry,
  createTulipGeometry,
} from '../../three/flowerGeometries';
import { createFlowerMaterial } from '../../three/flowerMaterials';
import { GARDEN_CONFIG } from '../../config/gardenConfig';
import { fbm2D, getTerrainHeight, getTerrainNormal, mulberry32 } from '../../utils/noise';

const SPECIES_LIST = [
  { key: 'rose', build: createRoseGeometry, headHeight: 0.50, seed: 101 },
  { key: 'tulip', build: createTulipGeometry, headHeight: 0.46, seed: 202 },
  { key: 'cosmos', build: createCosmosGeometry, headHeight: 0.58, seed: 303 },
  { key: 'daisy', build: createDaisyGeometry, headHeight: 0.36, seed: 404 },
  { key: 'lavender', build: createLavenderGeometry, headHeight: 0.54, seed: 505 },
];

const FlowerField = forwardRef(function FlowerField(
  {
    nightProgressRef,
    windIntensity,
    snowEnabled,
    particlesEnabled,
    cursorPosRef,
    cursorActiveRef,
    qualityPreset,
    onFlowerBloom,
  },
  ref
) {
  const matRef = useRef();
  const meshRefs = useRef([]);
  const activeBloomsRef = useRef([]); // { speciesIdx, instanceId, elapsed, duration }
  const tapStartRef = useRef({ x: 0, y: 0, t: 0 });
  const isTouchDevice = useMemo(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false),
    []
  );
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const material = useMemo(
    () =>
      createFlowerMaterial({
        sunsetFog: new THREE.Color(GARDEN_CONFIG.atmosphere.sunset.fogColor),
        nightFog: new THREE.Color(GARDEN_CONFIG.atmosphere.night.fogColor),
      }),
    []
  );

  // Build geometries, per-instance transforms, colors, and spatial lookup per species
  const speciesData = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    const slopeNormal = new THREE.Vector3();
    const tiltQuat = new THREE.Quaternion();
    const yawQuat = new THREE.Quaternion();
    const dummy = new THREE.Object3D();
    const normalArr = [0, 1, 0];

    // Natural clustered botanical drift centers so foreground & mid-field never look sparse or boxy
    const driftRng = mulberry32(4242);
    const drifts = [];
    for (let d = 0; d < 28; d++) {
      const isNear = d < 18;
      drifts.push({
        x: isNear ? (driftRng() - 0.5) * 22 : (driftRng() - 0.5) * 76,
        z: isNear ? -20 + driftRng() * 41 : -78 + driftRng() * 105,
        r: isNear ? 2.4 + driftRng() * 3.0 : 5.0 + driftRng() * 7.0,
      });
    }

    // Dedicated midground anchors filling the sparse center-left patch between foreground bed and distant hills
    const midLeftDrifts = [
      { x: -3.2, z: -8.5, r: 3.1 },
      { x: -7.4, z: -12.5, r: 3.4 },
      { x: -1.6, z: -15.5, r: 3.2 },
      { x: -8.8, z: -19.0, r: 3.0 },
      { x: 1.4, z: -12.0, r: 2.9 },
      { x: -1.2, z: -22.0, r: 2.8 },
    ];

    // Hero foreground framing anchors positioned across lower-left, lower-right & near portrait mobile zone
    // (camera lands at [0, y+1.1, 9.8] on portrait mobile, [0, y+0.9, 6.2] on desktop)
    const heroForegroundAnchors = [
      // Desktop lower-left & bottom-center framing (z: 0.6..3.6)
      { x: -1.62, z: 3.15, sXZ: 1.24, sY: 0.92 },
      { x: -1.28, z: 3.55, sXZ: 1.18, sY: 0.86 },
      { x: -2.05, z: 2.45, sXZ: 1.28, sY: 0.96 },
      { x: -0.58, z: 2.95, sXZ: 1.18, sY: 0.88 },
      { x: 0.24, z: 3.08, sXZ: 1.14, sY: 0.84 },
      { x: -0.78, z: 1.95, sXZ: 1.22, sY: 0.94 },
      { x: 1.15, z: 3.12, sXZ: 1.20, sY: 0.90 },
      { x: -1.82, z: 1.45, sXZ: 1.22, sY: 0.94 },
      // Portrait mobile near-camera shorter fuller blooms filling the lower 30% above the bottom HUD
      { x: -0.82, z: 7.55, sXZ: 1.24, sY: 0.64 },
      { x: -0.26, z: 7.38, sXZ: 1.20, sY: 0.60 },
      { x: 0.38, z: 7.48, sXZ: 1.22, sY: 0.64 },
      { x: -1.18, z: 6.45, sXZ: 1.28, sY: 0.72 },
      { x: -0.45, z: 6.62, sXZ: 1.18, sY: 0.68 },
      { x: 0.16, z: 6.38, sXZ: 1.22, sY: 0.66 },
      { x: 0.86, z: 6.52, sXZ: 1.26, sY: 0.72 },
      { x: -1.35, z: 5.18, sXZ: 1.24, sY: 0.78 },
      { x: -0.52, z: 5.32, sXZ: 1.20, sY: 0.74 },
      { x: 0.28, z: 5.12, sXZ: 1.18, sY: 0.76 },
      { x: 1.05, z: 5.26, sXZ: 1.26, sY: 0.80 },
      { x: 0.68, z: 4.18, sXZ: 1.20, sY: 0.82 },
    ];

    // Near-zone foreground flower clusters for redistributing existing instances close to the camera
    const nearCameraDrifts = [
      { x: -0.95, z: 7.05, r: 1.35 },
      { x: 0.55, z: 7.15, r: 1.35 },
      { x: -0.15, z: 6.15, r: 1.55 },
      { x: -1.55, z: 5.45, r: 1.65 },
      { x: 1.25, z: 5.55, r: 1.65 },
      { x: -0.35, z: 4.45, r: 1.85 },
    ];

    return SPECIES_LIST.map((sp, sIdx) => {
      const count = qualityPreset.flowers[sp.key];
      const geometry = sp.build();
      const palette = GARDEN_CONFIG.palettes[sp.key].map((hex) => new THREE.Color(hex));
      const rng = mulberry32(sp.seed * 97 + 13);

      const matrices = new Float32Array(count * 16);
      const colors = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 3);
      const blooms = new Float32Array(count);
      const positions = [];

      for (let i = 0; i < count; i++) {
        const fgRatio = qualityPreset.tier === 'low' ? 0.76 : 0.64;
        const isForeground = i < count * fgRatio;
        let x;
        let z;
        let heroScaleXZ = 0;
        let heroScaleY = 0;
        let isNearZone = false;

        // First 4 instances of each species form balanced hero foreground blooms (including mobile near zone)
        const heroPerSpecies = 4;
        if (i < heroPerSpecies && i < count) {
          const hIdx = (sIdx * heroPerSpecies + i) % heroForegroundAnchors.length;
          const anchor = heroForegroundAnchors[hIdx];
          x = anchor.x + (rng() - 0.5) * 0.24;
          z = anchor.z + (rng() - 0.5) * 0.24;
          heroScaleXZ = anchor.sXZ;
          heroScaleY = anchor.sY;
          isNearZone = z > 4.2;
        } else if (isForeground) {
          const pick = rng();
          if (pick < 0.24) {
            // Redistribute a generous share into the near-camera mobile zone so bottom ~30% is lush with petals
            const drift = nearCameraDrifts[(i + sIdx) % nearCameraDrifts.length];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
            isNearZone = true;
          } else if (pick < 0.44) {
            // Fill the center-left midground transition zone near the Christmas tree
            const drift = midLeftDrifts[(i + sIdx) % midLeftDrifts.length];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else if (pick < 0.78) {
            const drift = drifts[(i + sIdx * 3) % 18];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else {
            x = (rng() - 0.5) * (qualityPreset.tier === 'low' ? 24 : 32);
            z = -22 + rng() * 45;
          }
          // Keep tiny camera lens pocket directly around desktop camera clear without hollowing mobile near bed
          if (Math.abs(x) < 0.55 && z > 8.6 && z < 11.2) {
            x += (x >= 0 ? 1 : -1) * (0.65 + rng() * 0.4);
          }
        } else {
          const pick = rng();
          if (pick < 0.20) {
            const drift = midLeftDrifts[(i + sIdx * 2) % midLeftDrifts.length];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r * 1.35;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else if (pick < 0.68) {
            const drift = drifts[18 + ((i + sIdx * 2) % 10)];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else {
            x = (rng() - 0.5) * 120;
            z = -90 + rng() * 128;
          }
        }

        // Natural clearing directly beneath the Christmas tree & wrapped presents (-5.3, -22.5)
        const treeDx = x - -5.3;
        const treeDz = z - -22.5;
        const treeDist = Math.hypot(treeDx, treeDz);
        const clearRadius = treeDz > 0 ? 3.85 : 3.25;
        if (treeDist < clearRadius) {
          const pushAngle = Math.atan2(treeDz, treeDx) || rng() * Math.PI * 2;
          x = -5.3 + Math.cos(pushAngle) * (clearRadius + rng() * 1.4);
          z = -22.5 + Math.sin(pushAngle) * (clearRadius + rng() * 1.4);
        }

        const patchNoise = fbm2D(x * 0.08 + sIdx * 7.3, z * 0.08 - sIdx * 5.1, 2);
        if (!isForeground && patchNoise < -0.35) {
          x += Math.cos(sIdx * 1.4) * 3.8;
          z += Math.sin(sIdx * 1.4) * 3.8;
        }

        const y = getTerrainHeight(x, z);
        getTerrainNormal(x, z, normalArr);
        slopeNormal.set(normalArr[0], normalArr[1], normalArr[2]).lerp(up, 0.72).normalize();

        tiltQuat.setFromUnitVectors(up, slopeNormal);
        yawQuat.setFromAxisAngle(up, rng() * Math.PI * 2);

        // Slightly reduced (~12%) hero foreground flower scale so blooms stay lush without obscuring gifts
        let scaleXZ;
        let scaleY;
        if (heroScaleXZ > 0) {
          scaleXZ = heroScaleXZ * 0.88;
          scaleY = heroScaleY * 0.88;
        } else if (isNearZone) {
          scaleXZ = (0.96 + rng() * 0.30) * 0.88;
          scaleY = (0.60 + rng() * 0.28) * 0.88;
        } else {
          const uniform = (0.74 + rng() * 0.34) * (isForeground ? 0.96 : 1.04);
          scaleXZ = uniform;
          scaleY = uniform;
        }
        dummy.position.set(x, y - (isNearZone ? 0.035 : 0.015), z);
        dummy.quaternion.copy(tiltQuat).multiply(yawQuat);
        dummy.rotateX((rng() - 0.5) * (isNearZone ? 0.24 : 0.16));
        dummy.rotateZ((rng() - 0.5) * (isNearZone ? 0.24 : 0.16));
        dummy.scale.set(scaleXZ, scaleY, scaleXZ);
        dummy.updateMatrix();
        dummy.matrix.toArray(matrices, i * 16);

        const baseCol = palette[Math.floor(rng() * palette.length)];
        const tintShift = 0.9 + rng() * 0.20;
        colors[i * 3] = Math.min(1, baseCol.r * tintShift);
        colors[i * 3 + 1] = Math.min(1, baseCol.g * tintShift);
        colors[i * 3 + 2] = Math.min(1, baseCol.b * tintShift);

        seeds[i * 3] = rng() * Math.PI * 2; // wind phase
        seeds[i * 3 + 1] = 0.78 + rng() * 0.45; // wind stiffness
        seeds[i * 3 + 2] = (heroScaleXZ > 0 || isNearZone) ? rng() * 0.34 : rng();

        blooms[i] = 0;

        positions.push({
          x,
          y,
          z,
          headY: y + sp.headHeight * scaleY,
          hex: `#${baseCol.getHexString()}`,
        });
      }

      geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
      geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
      const bloomAttr = new THREE.InstancedBufferAttribute(blooms, 1);
      bloomAttr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aBloom', bloomAttr);

      return {
        key: sp.key,
        count,
        geometry,
        matrices,
        blooms,
        bloomAttr,
        positions,
      };
    });
  }, [qualityPreset]);

  // Apply instance matrices once built
  useEffect(() => {
    speciesData.forEach((sp, idx) => {
      const mesh = meshRefs.current[idx];
      if (!mesh) return;
      mesh.instanceMatrix.array.set(sp.matrices);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [speciesData]);

  useEffect(() => {
    return () => {
      speciesData.forEach((sp) => sp.geometry.dispose());
    };
  }, [speciesData]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  const triggerBloomInstance = (speciesIdx, instanceId, withAudio = true) => {
    const sp = speciesData[speciesIdx];
    if (!sp || instanceId == null || instanceId < 0 || instanceId >= sp.count) return;

    const info = sp.positions[instanceId];
    // Reset or restart bloom animation on this flower
    const existing = activeBloomsRef.current.find(
      (b) => b.speciesIdx === speciesIdx && b.instanceId === instanceId
    );
    if (existing) {
      existing.elapsed = 0;
    } else {
      activeBloomsRef.current.push({
        speciesIdx,
        instanceId,
        elapsed: 0,
        duration: 2.6,
      });
    }

    onFlowerBloom?.({
      position: new THREE.Vector3(info.x, info.headY, info.z),
      color: info.hex,
      withAudio,
      seed: (instanceId % 12) / 12,
    });
  };

  useImperativeHandle(
    ref,
    () => ({
      triggerNearestFlowerAt(point) {
        const radius = isTouchDevice ? 1.55 : 1.15;
        let bestDistSq = radius * radius;
        let bestMatch = null;

        for (let sIdx = 0; sIdx < speciesData.length; sIdx++) {
          const pts = speciesData[sIdx].positions;
          for (let i = 0; i < pts.length; i++) {
            const dx = pts[i].x - point.x;
            const dz = pts[i].z - point.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestMatch = { sIdx, i };
            }
          }
        }

        if (bestMatch) {
          triggerBloomInstance(bestMatch.sIdx, bestMatch.i, true);
          return true;
        }
        return false;
      },
    }),
    [speciesData, isTouchDevice]
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.elapsedTime;
      matRef.current.uniforms.uWindIntensity.value = windIntensity;
      matRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
      matRef.current.uniforms.uSnowEnabled.value = snowEnabled ? 1.0 : 0.25;
      matRef.current.uniforms.uParticlesGlow.value = particlesEnabled ? 1.0 : 0.25;
      matRef.current.uniforms.uCursorPos.value.lerp(cursorPosRef.current, 0.22);
      matRef.current.uniforms.uCursorActive.value = THREE.MathUtils.lerp(
        matRef.current.uniforms.uCursorActive.value,
        cursorActiveRef.current,
        0.14
      );
    }

    // Update only actively blooming flower instances
    const active = activeBloomsRef.current;
    if (active.length > 0) {
      const touchedSpecies = new Set();
      for (let idx = active.length - 1; idx >= 0; idx--) {
        const item = active[idx];
        item.elapsed += dt;
        const p = Math.min(item.elapsed / item.duration, 1.0);
        const sp = speciesData[item.speciesIdx];

        // Smooth opening surge -> lingering luminous breath -> gentle settle
        let val = 0;
        if (p < 0.35) {
          const t = p / 0.35;
          val = 1.0 - Math.pow(1.0 - t, 3.0);
        } else {
          const t = (p - 0.35) / 0.65;
          val = Math.cos(t * Math.PI * 0.5) * 0.85 + Math.sin(t * Math.PI) * 0.22;
        }
        sp.blooms[item.instanceId] = Math.max(0, val);
        touchedSpecies.add(item.speciesIdx);

        if (p >= 1.0) {
          sp.blooms[item.instanceId] = 0;
          active.splice(idx, 1);
        }
      }

      touchedSpecies.forEach((sIdx) => {
        speciesData[sIdx].bloomAttr.needsUpdate = true;
      });
    }
  });

  return (
    <group>
      {speciesData.map((sp, sIdx) => (
        <instancedMesh
          key={`${sp.key}-${sp.count}`}
          ref={(el) => {
            meshRefs.current[sIdx] = el;
          }}
          args={[sp.geometry, material, sp.count]}
          frustumCulled={false}
          onPointerDown={(e) => {
            tapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            cursorPosRef.current.copy(e.point);
            cursorActiveRef.current = 1;
          }}
          onPointerMove={(e) => {
            cursorPosRef.current.copy(e.point);
            cursorActiveRef.current = 1;
          }}
          onPointerOut={() => {
            setHovered(false);
          }}
          onClick={(e) => {
            e.stopPropagation();
            const dx = e.clientX - tapStartRef.current.x;
            const dy = e.clientY - tapStartRef.current.y;
            const elapsed = performance.now() - tapStartRef.current.t;
            // Strict tap-vs-drag check (< 10px travel and < 300ms) so swiping never blooms flowers
            if (Math.hypot(dx, dy) >= 10 || elapsed >= 300 || e.delta >= 10) return;
            triggerBloomInstance(sIdx, e.instanceId, true);
          }}
        >
          {sIdx === 0 && <primitive object={material} ref={matRef} attach="material" />}
        </instancedMesh>
      ))}
    </group>
  );
});

export default FlowerField;
