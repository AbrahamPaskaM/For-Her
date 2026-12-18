import { Suspense, useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { EffectComposer, Bloom, DepthOfField, Vignette } from '@react-three/postprocessing';
import SkyAtmosphere from './SkyAtmosphere';
import CelestialBodies from './CelestialBodies';
import Terrain from './Terrain';
import GrassField from './GrassField';
import FlowerField from './FlowerField';
import FirefliesParticles from './FirefliesParticles';
import SnowSystem from './SnowSystem';
import ChristmasTree from './ChristmasTree';
import ChristmasDecorations from './ChristmasDecorations';
import GlowingHeart from './GlowingHeart';
import CameraRig from './CameraRig';
import { audioEngine } from '../../utils/audioEngine';

function RuntimeGovernor({ onFirstFrame, onAutoDowngrade, nightProgressRef, windIntensity }) {
  const renderedFirstFrame = useRef(false);
  const fpsFrames = useRef(0);
  const fpsElapsed = useRef(0);
  const lowFpsStreak = useRef(0);

  useFrame((_, delta) => {
    if (!renderedFirstFrame.current) {
      renderedFirstFrame.current = true;
      onFirstFrame?.();
    }

    audioEngine.updateAtmosphere(windIntensity, nightProgressRef.current);

    fpsFrames.current += 1;
    fpsElapsed.current += delta;
    if (fpsElapsed.current >= 2.0) {
      const fps = fpsFrames.current / fpsElapsed.current;
      if (fps < 40) {
        lowFpsStreak.current += 1;
        if (lowFpsStreak.current >= 2) {
          onAutoDowngrade?.();
          lowFpsStreak.current = 0;
        }
      } else {
        lowFpsStreak.current = 0;
      }
      fpsFrames.current = 0;
      fpsElapsed.current = 0;
    }
  });

  return null;
}

function PostEffects({ qualityPreset }) {
  if (qualityPreset.postprocessing === 'none') {
    return null;
  }

  if (qualityPreset.postprocessing === 'minimal') {
    return (
      <EffectComposer multisampling={0}>
        <Bloom
          intensity={0.68}
          luminanceThreshold={0.78}
          luminanceSmoothing={0.28}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.22} darkness={0.44} />
      </EffectComposer>
    );
  }

  if (qualityPreset.postprocessing === 'bloom') {
    return (
      <EffectComposer multisampling={0}>
        <Bloom
          intensity={0.82}
          luminanceThreshold={0.74}
          luminanceSmoothing={0.32}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.22} darkness={0.46} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0}>
      <DepthOfField
        focusDistance={18}
        focusRange={38}
        bokehScale={1.2}
        resolutionScale={0.65}
      />
      <Bloom
        intensity={0.88}
        luminanceThreshold={0.72}
        luminanceSmoothing={0.34}
        mipmapBlur
      />
      <Vignette eskil={false} offset={0.2} darkness={0.48} />
    </EffectComposer>
  );
}

export default function GardenScene({
  qualityPreset,
  cinematicMode,
  manualNightTarget,
  replaySignal,
  jumpToSceneSignal,
  windIntensity,
  snowEnabled,
  particlesEnabled,
  onSceneChange,
  onDayNightSync,
  onHeartExplode,
  onReady,
  onAutoDowngrade,
  onContextLost,
}) {
  const nightProgressRef = useRef(0.85);
  const scene3ProgressRef = useRef(1);
  const cursorPosRef = useRef(new THREE.Vector3(0, -100, 0));
  const cursorActiveRef = useRef(0);
  const flowerFieldRef = useRef(null);
  const bloomBurstQueueRef = useRef([]);

  const handleFlowerBloom = useCallback(({ position, color, withAudio, seed }) => {
    bloomBurstQueueRef.current.push({ position, color });
    if (withAudio) {
      audioEngine.playBloomChime(seed);
    }
  }, []);

  const handleGroundClick = useCallback((point) => {
    flowerFieldRef.current?.triggerNearestFlowerAt(point);
  }, []);

  const handleHeartExplodeInternal = useCallback(() => {
    audioEngine.playHeartExplosion();
    onHeartExplode?.();
  }, [onHeartExplode]);

  useEffect(() => {
    const clearCursor = () => {
      cursorActiveRef.current = 0;
    };
    window.addEventListener('pointerleave', clearCursor);
    return () => window.removeEventListener('pointerleave', clearCursor);
  }, []);

  return (
    <Canvas
      dpr={qualityPreset.dpr}
      camera={{ fov: 50, near: 0.12, far: 420, position: [0.45, 1.8, 20.5] }}
      gl={{
        antialias: qualityPreset.tier === 'high',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      onCreated={({ gl }) => {
        const canvasEl = gl.domElement;
        const onLost = (e) => {
          e.preventDefault();
          onContextLost?.();
        };
        canvasEl.addEventListener('webglcontextlost', onLost, false);
      }}
      className="w-full h-full touch-none"
    >
      <color attach="background" args={['#211633']} />

      {/* Soft lighting for PBR ornaments, gifts, ribbons, bells, and Christmas tree */}
      <hemisphereLight args={['#b99ef5', '#211633', 0.95]} />
      <directionalLight position={[-10, 18, -28]} color="#e8dcff" intensity={1.15} />
      <directionalLight position={[12, 8, 16]} color="#f5a9c8" intensity={0.45} />

      <Suspense fallback={null}>
        <RuntimeGovernor
          onFirstFrame={onReady}
          onAutoDowngrade={onAutoDowngrade}
          nightProgressRef={nightProgressRef}
          windIntensity={windIntensity}
        />

        <CameraRig
          cinematicMode={cinematicMode}
          manualNightTarget={manualNightTarget}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          nightProgressRef={nightProgressRef}
          scene3ProgressRef={scene3ProgressRef}
          onSceneChange={onSceneChange}
          onDayNightSync={onDayNightSync}
        />

        <SkyAtmosphere nightProgressRef={nightProgressRef} qualityPreset={qualityPreset} />

        <CelestialBodies
          nightProgressRef={nightProgressRef}
          qualityPreset={qualityPreset}
        />

        <Terrain
          nightProgressRef={nightProgressRef}
          snowEnabled={snowEnabled}
          cursorPosRef={cursorPosRef}
          cursorActiveRef={cursorActiveRef}
          qualityPreset={qualityPreset}
          onGroundClick={handleGroundClick}
        />

        <GrassField
          nightProgressRef={nightProgressRef}
          windIntensity={windIntensity}
          snowEnabled={snowEnabled}
          cursorPosRef={cursorPosRef}
          cursorActiveRef={cursorActiveRef}
          qualityPreset={qualityPreset}
        />

        <FlowerField
          ref={flowerFieldRef}
          nightProgressRef={nightProgressRef}
          windIntensity={windIntensity}
          snowEnabled={snowEnabled}
          particlesEnabled={particlesEnabled}
          cursorPosRef={cursorPosRef}
          cursorActiveRef={cursorActiveRef}
          qualityPreset={qualityPreset}
          onFlowerBloom={handleFlowerBloom}
        />

        <ChristmasTree
          nightProgressRef={nightProgressRef}
          snowEnabled={snowEnabled}
          qualityPreset={qualityPreset}
        />

        <ChristmasDecorations qualityPreset={qualityPreset} />

        <SnowSystem
          snowEnabled={snowEnabled}
          windIntensity={windIntensity}
          qualityPreset={qualityPreset}
        />

        <FirefliesParticles
          nightProgressRef={nightProgressRef}
          scene3ProgressRef={scene3ProgressRef}
          particlesEnabled={particlesEnabled}
          windIntensity={windIntensity}
          qualityPreset={qualityPreset}
          bloomBurstQueueRef={bloomBurstQueueRef}
        />

        <GlowingHeart
          nightProgressRef={nightProgressRef}
          qualityPreset={qualityPreset}
          replaySignal={replaySignal}
          onHeartExplode={handleHeartExplodeInternal}
        />

        <PostEffects qualityPreset={qualityPreset} />
      </Suspense>
    </Canvas>
  );
}
