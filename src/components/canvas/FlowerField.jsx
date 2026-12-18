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
  { key: 'rose', build: createRoseGeometry, headHeight: 0.72, seed: 101 },
  { key: 'tulip', build: createTulipGeometry, headHeight: 0.68, seed: 202 },
  { key: 'cosmos', build: createCosmosGeometry, headHeight: 0.86, seed: 303 },
  { key: 'daisy', build: createDaisyGeometry, headHeight: 0.54, seed: 404 },
  { key: 'lavender', build: createLavenderGeometry, headHeight: 0.82, seed: 505 },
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

    return SPECIES_LIST.map((sp, sIdx) => {
      const count = qualityPreset.flowers[sp.key];
      const geometry = sp.build();
      const palette = GARDEN_CONFIG.palettes[sp.key].map((hex) => new THREE.Color(hex));
      const rng = mulberry32(sp.seed * 97 + 13);

      const matrices = new Float32Array(count * 16);
      const colors = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 3);
      const blooms = new Float32Array(count);
      const positions = []; // lightweight lookup for proximity ground clicks

      for (let i = 0; i < count; i++) {
        // 58% dense foreground/mid-field around camera journey, 42% sweeping horizon meadow
        const isForeground = i < count * 0.58;
        let x;
        let z;

        if (isForeground) {
          // Dense romantic drifts along [-20, 20] x [-28, 30]
          x = (rng() - 0.5) * 40;
          z = -28 + rng() * 58;
          // Push flowers just slightly off the exact lens center track so none block camera directly
          if (Math.abs(x) < 0.72 && z > -2 && z < 26) {
            x += (x >= 0 ? 1 : -1) * (0.72 + rng() * 0.45);
          }
        } else {
          x = (rng() - 0.5) * 145;
          z = -98 + rng() * 142;
        }

        // Leave a subtle natural clearing right beneath the Christmas tree & gift boxes (-6.2, -22.5)
        const treeDx = x - -6.2;
        const treeDz = z - -22.5;
        const treeDist = Math.hypot(treeDx, treeDz);
        if (treeDist < 3.4) {
          const pushAngle = Math.atan2(treeDz, treeDx) || rng() * Math.PI * 2;
          x = -6.2 + Math.cos(pushAngle) * (3.4 + rng() * 1.6);
          z = -22.5 + Math.sin(pushAngle) * (3.4 + rng() * 1.6);
        }

        // Organic botanical patchiness: slightly bias species clustering using shifted noise
        const patchNoise = fbm2D(x * 0.08 + sIdx * 7.3, z * 0.08 - sIdx * 5.1, 2);
        if (!isForeground && patchNoise < -0.35) {
          // Nudge into a richer nearby drift
          x += Math.cos(sIdx * 1.4) * 4.5;
          z += Math.sin(sIdx * 1.4) * 4.5;
        }

        const y = getTerrainHeight(x, z);
        getTerrainNormal(x, z, normalArr);
        slopeNormal.set(normalArr[0], normalArr[1], normalArr[2]).lerp(up, 0.72).normalize();

        tiltQuat.setFromUnitVectors(up, slopeNormal);
        yawQuat.setFromAxisAngle(up, rng() * Math.PI * 2);

        const scale = (0.78 + rng() * 0.48) * (isForeground ? 1.0 : 1.08);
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
        seeds[i * 3 + 2] = rng();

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
