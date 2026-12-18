import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createGrassBladeGeometry, createGrassMaterial } from '../../three/grassShader';
import { GARDEN_CONFIG } from '../../config/gardenConfig';
import { fbm2D, getTerrainHeight, mulberry32 } from '../../utils/noise';

export default function GrassField({
  nightProgressRef,
  windIntensity,
  snowEnabled,
  cursorPosRef,
  cursorActiveRef,
  qualityPreset,
}) {
  const meshRef = useRef();
  const matRef = useRef();
  const count = qualityPreset.grassCount;

  const geometry = useMemo(() => {
    const geom = createGrassBladeGeometry();
    const rng = mulberry32(1337);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seeds[i * 3] = rng() * Math.PI * 2;
      seeds[i * 3 + 1] = 0.72 + rng() * 0.56;
      seeds[i * 3 + 2] = rng();
    }
    geom.setAttribute('aGrassSeed', new THREE.InstancedBufferAttribute(seeds, 3));
    return geom;
  }, [count]);
  const material = useMemo(
    () =>
      createGrassMaterial({
        sunsetFog: new THREE.Color(GARDEN_CONFIG.atmosphere.sunset.fogColor),
        nightFog: new THREE.Color(GARDEN_CONFIG.atmosphere.night.fogColor),
      }),
    []
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const rng = mulberry32(7331);
    const dummy = new THREE.Object3D();

    const patchRng = mulberry32(7331);
    const grassPatches = [];
    for (let p = 0; p < 22; p++) {
      grassPatches.push({
        x: (patchRng() - 0.5) * 24,
        z: -22 + patchRng() * 46,
        r: 1.8 + patchRng() * 2.5,
      });
    }

    // Midground center-left & lower-left foreground grass patches eliminating bare bluish-gray gaps
    const extraMidPatches = [
      { x: -3.2, z: -8.5, r: 3.6 },
      { x: -7.5, z: -12.5, r: 4.0 },
      { x: -1.8, z: -15.5, r: 3.8 },
      { x: -8.5, z: -19.5, r: 3.6 },
      { x: 1.5, z: -12.0, r: 3.4 },
      { x: -1.2, z: -22.5, r: 3.2 },
      { x: -1.4, z: 6.2, r: 1.6 },
      { x: 0.4, z: 6.4, r: 1.6 },
      { x: -0.2, z: 7.4, r: 1.2 },
    ];

    for (let i = 0; i < count; i++) {
      const fgRatio = qualityPreset.tier === 'low' ? 0.78 : 0.64;
      const isForeground = i < count * fgRatio;
      let x;
      let z;
      if (isForeground) {
        const pick = rng();
        if (pick < 0.24) {
          const patch = extraMidPatches[i % extraMidPatches.length];
          const ang = rng() * Math.PI * 2;
          const rad = Math.sqrt(rng()) * patch.r;
          x = patch.x + Math.cos(ang) * rad;
          z = patch.z + Math.sin(ang) * rad;
        } else if (pick < 0.70) {
          const patch = grassPatches[i % grassPatches.length];
          const ang = rng() * Math.PI * 2;
          const rad = Math.sqrt(rng()) * patch.r;
          x = patch.x + Math.cos(ang) * rad;
          z = patch.z + Math.sin(ang) * rad;
        } else {
          x = (rng() - 0.5) * (qualityPreset.tier === 'low' ? 26 : 36);
          z = -24 + rng() * 48;
        }
      } else {
        if (rng() < 0.20) {
          const patch = extraMidPatches[i % 6];
          const ang = rng() * Math.PI * 2;
          const rad = Math.sqrt(rng()) * patch.r * 1.4;
          x = patch.x + Math.cos(ang) * rad;
          z = patch.z + Math.sin(ang) * rad;
        } else {
          x = (rng() - 0.5) * 125;
          z = -90 + rng() * 130;
        }
      }

      const clump = fbm2D(x * 0.14, z * 0.14, 2);
      const y = getTerrainHeight(x, z);

      dummy.position.set(x, y - 0.035, z);
      dummy.rotation.set(
        (rng() - 0.5) * 0.34,
        rng() * Math.PI * 2,
        (rng() - 0.5) * 0.34
      );
      const s = (0.56 + rng() * 0.88) * (1.0 + clump * 0.28);
      const widthBoost = qualityPreset.tier === 'low' ? 1.04 : 0.96;
      dummy.scale.set((0.78 + rng() * 0.38) * widthBoost, s, 1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, qualityPreset.tier]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = clock.elapsedTime;
    matRef.current.uniforms.uWindIntensity.value = windIntensity;
    matRef.current.uniforms.uNightProgress.value = nightProgressRef.current;
    matRef.current.uniforms.uSnowEnabled.value = snowEnabled ? 1.0 : 0.25;
    matRef.current.uniforms.uCursorPos.value.lerp(cursorPosRef.current, 0.18);
    matRef.current.uniforms.uCursorActive.value = THREE.MathUtils.lerp(
      matRef.current.uniforms.uCursorActive.value,
      cursorActiveRef.current,
      0.12
    );
  });

  return (
    <instancedMesh
      key={`grass-${count}`}
      ref={meshRef}
      args={[geometry, null, count]}
      frustumCulled={false}
    >
      <primitive object={material} ref={matRef} attach="material" />
    </instancedMesh>
  );
}
