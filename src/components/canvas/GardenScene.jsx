import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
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

/**
 * Three.js EffectComposer + UnrealBloomPass + OutputPass pipeline.
 * Bypassed cleanly on mobile/low tier so mobile FPS remains smooth.
 */
function UnrealBloomPipeline({ qualityPreset }) {
  const { gl, scene, camera, size } = useThree();
  const enabled = qualityPreset.postprocessing !== 'none';

  const composerData = useMemo(() => {
    if (!enabled) return null;

    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);

    const strength = qualityPreset.postprocessing === 'full' ? 0.54 : 0.42;
    const radius = qualityPreset.postprocessing === 'full' ? 0.70 : 0.60;
    const threshold = 0.78;

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      strength,
      radius,
      threshold
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    return { composer, bloomPass };
  }, [enabled, gl, scene, camera, qualityPreset.postprocessing]);

  useEffect(() => {
    if (!composerData) return;
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    composerData.composer.setPixelRatio(pr);
    composerData.composer.setSize(size.width, size.height);
    composerData.bloomPass.resolution.set(size.width, size.height);
  }, [composerData, size.width, size.height]);

  useEffect(() => {
    return () => {
      composerData?.composer?.dispose();
    };
  }, [composerData]);

  useFrame(() => {
    if (composerData) {
      composerData.composer.render();
    }
  }, 1);

  return null;
}

export default function GardenScene({
  qualityPreset,
  giftOpened,
  cinematicMode,
  manualNightTarget,
  replaySignal,
  jumpToSceneSignal,
  windIntensity,
  snowEnabled,
  particlesEnabled,
  onSceneChange,
  onRevealStageChange,
  onDayNightSync,
  onHeartExplode,
  onReady,
  onAutoDowngrade,
  onContextLost,
}) {
  const nightProgressRef = useRef(0.18);
  const treeLightProgressRef = useRef(0.12);
  const snowRevealRef = useRef(0.0);
  const heartFormProgressRef = useRef(0.0);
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
      camera={{ fov: 48, near: 0.12, far: 420, position: [14.0, 14.5, 24.0] }}
      gl={{
        antialias: qualityPreset.tier === 'high',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      onCreated={({ gl }) => {
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        const canvasEl = gl.domElement;
        const onLost = (e) => {
          e.preventDefault();
          onContextLost?.();
        };
        canvasEl.addEventListener('webglcontextlost', onLost, false);
      }}
      className="w-full h-full touch-none"
    >
      <color attach="background" args={['#0d0a1f']} />

      <hemisphereLight args={['#a995df', '#17152B', 0.85]} />
      <directionalLight position={[-10, 18, -28]} color="#e6dbf8" intensity={1.0} />
      <directionalLight position={[12, 8, 16]} color="#d98baa" intensity={0.35} />

      <Suspense fallback={null}>
        <RuntimeGovernor
          onFirstFrame={onReady}
          onAutoDowngrade={onAutoDowngrade}
          nightProgressRef={nightProgressRef}
          windIntensity={windIntensity}
        />

        <CameraRig
          giftOpened={giftOpened}
          cinematicMode={cinematicMode}
          manualNightTarget={manualNightTarget}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          nightProgressRef={nightProgressRef}
          treeLightProgressRef={treeLightProgressRef}
          snowRevealRef={snowRevealRef}
          heartFormProgressRef={heartFormProgressRef}
          onSceneChange={onSceneChange}
          onRevealStageChange={onRevealStageChange}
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
          treeLightProgressRef={treeLightProgressRef}
          snowEnabled={snowEnabled}
          qualityPreset={qualityPreset}
        />

        <ChristmasDecorations qualityPreset={qualityPreset} />

        <SnowSystem
          snowEnabled={snowEnabled}
          snowRevealRef={snowRevealRef}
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
          heartFormProgressRef={heartFormProgressRef}
          qualityPreset={qualityPreset}
          onHeartExplode={handleHeartExplodeInternal}
        />

        <UnrealBloomPipeline qualityPreset={qualityPreset} />
      </Suspense>
    </Canvas>
  );
}
