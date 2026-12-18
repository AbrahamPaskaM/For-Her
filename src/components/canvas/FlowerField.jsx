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

    // Hero foreground framing anchors positioned cleanly along lower-left & bottom-center viewport edges
    // (camera lands at [0, y+0.9, 6.2] looking toward [-0.35, 5.4, -36.0])
    const heroForegroundAnchors = [
      // Lower-left lush framing cluster
      { x: -1.62, z: 3.15, s: 1.24 },
      { x: -1.28, z: 3.55, s: 1.18 },
      { x: -2.05, z: 2.45, s: 1.28 },
      { x: -1.12, z: 2.75, s: 1.14 },
      { x: -2.55, z: 1.85, s: 1.26 },
      { x: -1.82, z: 1.45, s: 1.20 },
      { x: -3.15, z: 1.15, s: 1.22 },
      { x: -1.45, z: 0.65, s: 1.16 },
      // Bottom-center lush framing blooms (kept low enough to never block center view)
      { x: -0.58, z: 2.95, s: 1.16 },
      { x: -0.18, z: 3.22, s: 1.14 },
      { x: 0.24, z: 3.08, s: 1.12 },
      { x: -0.78, z: 1.95, s: 1.20 },
      { x: 0.08, z: 2.15, s: 1.15 },
      { x: -0.42, z: 1.05, s: 1.18 },
      { x: 0.62, z: 2.65, s: 1.14 },
      { x: -2.28, z: 3.02, s: 1.22 },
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
        let heroScale = 0;

        // First 3-4 instances of each species form balanced hero foreground blooms on lower-left & bottom-center
        const heroPerSpecies = sIdx < 1 ? 4 : 3;
        if (i < heroPerSpecies && i < count) {
          const hIdx = (sIdx * 3 + i) % heroForegroundAnchors.length;
          const anchor = heroForegroundAnchors[hIdx];
          x = anchor.x + (rng() - 0.5) * 0.28;
          z = anchor.z + (rng() - 0.5) * 0.28;
          heroScale = anchor.s;
        } else if (isForeground) {
          const pick = rng();
          if (pick < 0.22) {
            // Fill the center-left midground transition zone near the Christmas tree
            const drift = midLeftDrifts[(i + sIdx) % midLeftDrifts.length];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else if (pick < 0.72) {
            const drift = drifts[(i + sIdx * 3) % 18];
            const ang = rng() * Math.PI * 2;
            const rad = Math.sqrt(rng()) * drift.r;
            x = drift.x + Math.cos(ang) * rad;
            z = drift.z + Math.sin(ang) * rad;
          } else {
            x = (rng() - 0.5) * (qualityPreset.tier === 'low' ? 24 : 32);
            z = -22 + rng() * 45;
          }
          // Keep narrow camera lens corridor clear only directly in front of lens
          if (Math.abs(x) < 0.85 && z > 3.6 && z < 23) {
            x += (x >= 0 ? 1 : -1) * (0.95 + rng() * 0.55);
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
        if (treeDist < 3.25) {
          const pushAngle = Math.atan2(treeDz, treeDx) || rng() * Math.PI * 2;
          x = -5.3 + Math.cos(pushAngle) * (3.25 + rng() * 1.4);
          z = -22.5 + Math.sin(pushAngle) * (3.25 + rng() * 1.4);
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

        // Harmonious natural scales, with slightly larger hero blooms framing lower-left & bottom-center
        const scale = heroScale > 0
          ? heroScale
          : (0.74 + rng() * 0.34) * (isForeground ? 1.0 : 1.06);
        dummy.position.set(x, y - 0.015, z);
        dummy.quaternion.copy(tiltQuat).multiply(yawQuat);
        dummy.rotateX((rng() - 0.5) * 0.16);
        dummy.rotateZ((rng() - 0.5) * 0.16);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        dummy.matrix.toArray(matrices, i * 16);

        const baseCol = palette[Math.floor(rng() * palette.length)];
        const tintShift = 0.9 + rng() * 0.22;
        colors[i * 3] = Math.min(1, baseCol.r * tintShift);
        colors[i * 3 + 1] = Math.min(1, baseCol.g * tintShift);
        colors[i * 3 + 2] = Math.min(1, baseCol.b * tintShift);

        seeds[i * 3] = rng() * Math.PI * 2; // wind phase
        seeds[i * 3 + 1] = 0.78 + rng() * 0.45; // wind stiffness
        seeds[i * 3 + 2] = heroScale > 0 ? rng() * 0.32 : rng(); // hero blooms ignite softly early & glow warmly

        blooms[i] = 0;

        positions.push({
          x,
          y,
          z,
          headY: y + sp.headHeight * scale,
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
        let bestDistSq = 1.15 * 1.15;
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
    [speciesData]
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
            if (e.delta > 6) return;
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
