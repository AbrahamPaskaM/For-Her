import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

function RuntimeGovernor({ onFirstFrame, onAutoDowngrade, giftOpened, qualityTier, nightProgressRef, windIntensity }) {
  const { gl, size } = useThree();
  const renderedFirstFrame = useRef(false);
  const fpsFrames = useRef(0);
  const fpsElapsed = useRef(0);
  const lowFpsStreak = useRef(0);
  const dprStepRef = useRef(0);

  useFrame((_, delta) => {
    if (!renderedFirstFrame.current) {
      renderedFirstFrame.current = true;
      onFirstFrame?.();
    }

    audioEngine.updateAtmosphere(windIntensity, nightProgressRef.current);

    if (!giftOpened) return;

    fpsFrames.current += 1;
    fpsElapsed.current += delta;
    if (fpsElapsed.current >= 2.0) {
      const fps = fpsFrames.current / fpsElapsed.current;
      const isMobileLike = qualityTier === 'low' || size.width < 768;

      // Rolling FPS safeguard: step down pixel ratio gently before reducing scene density
      if (fps < 28) {
        lowFpsStreak.current += 1;
        if (dprStepRef.current === 0 && gl.getPixelRatio() > 1.2) {
          dprStepRef.current = 1;
          gl.setPixelRatio(1.2);
        } else if (dprStepRef.current === 1 && gl.getPixelRatio() > 1.0) {
          dprStepRef.current = 2;
          gl.setPixelRatio(1.0);
        } else if (lowFpsStreak.current >= 2) {
          onAutoDowngrade?.();
          lowFpsStreak.current = 0;
        }
      } else if (!isMobileLike && fps < 38) {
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
 * Runs at half resolution on mobile ('bloom-half') to cut GPU fill-rate cost dramatically.
 */
function UnrealBloomPipeline({ qualityPreset }) {
  const { gl, scene, camera, size } = useThree();
  const mode = qualityPreset.postprocessing;
  const enabled = mode !== 'none';
  const isHalfRes = mode === 'bloom-half';

  const composerData = useMemo(() => {
    if (!enabled) return null;

    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);

    const strength = mode === 'full' ? 0.44 : mode === 'bloom-half' ? 0.26 : 0.36;
    const radius = mode === 'full' ? 0.64 : mode === 'bloom-half' ? 0.46 : 0.56;
    const threshold = mode === 'bloom-half' ? 0.90 : 0.84;

    const bloomW = isHalfRes ? Math.max(1, Math.floor(size.width * 0.5)) : size.width;
    const bloomH = isHalfRes ? Math.max(1, Math.floor(size.height * 0.5)) : size.height;

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomW, bloomH),
      strength,
      radius,
      threshold
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    return { composer, bloomPass };
  }, [enabled, isHalfRes, mode, gl, scene, camera]);

  useEffect(() => {
    if (!composerData) return;
    const maxDpr = isHalfRes ? 1.5 : 2.0;
    const pr = Math.min(gl.getPixelRatio(), window.devicePixelRatio || 1, maxDpr);
    composerData.composer.setPixelRatio(pr);
    composerData.composer.setSize(size.width, size.height);
    const bloomW = isHalfRes ? Math.max(1, Math.floor(size.width * 0.5)) : size.width;
    const bloomH = isHalfRes ? Math.max(1, Math.floor(size.height * 0.5)) : size.height;
    composerData.bloomPass.resolution.set(bloomW, bloomH);
  }, [composerData, isHalfRes, size.width, size.height]);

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
  atmospherePreset,
  cameraPreset,
  cameraPresetNonce,
  resetViewNonce,
  replaySignal,
  jumpToSceneSignal,
  windIntensity,
  snowEnabled,
  snowMode,
  particlesEnabled,
  treeLightsOn,
  treeLightColor,
  treeStarOn,
  treeSparkleNonce,
  letterOpen,
  activeGiftIdx,
  openedGiftIds,
  wishLaunchNonce,
  wishPaused,
  onTreeClick,
  onOpenGiftBox,
  onSecretStarUnlocked,
  onShootingStarClick,
  onSceneChange,
  onRevealStageChange,
  onDayNightSync,
  onHeartExplode,
  onFlowerMessage,
  onReady,
  onAutoDowngrade,
  onContextLost,
}) {
  const [isPageHidden, setIsPageHidden] = useState(
    () => (typeof document !== 'undefined' ? document.hidden : false)
  );
  const nightProgressRef = useRef(0.18);
  const treeLightProgressRef = useRef(0.12);
  const snowRevealRef = useRef(0.0);
  const heartFormProgressRef = useRef(0.0);
  const cursorPosRef = useRef(new THREE.Vector3(0, -100, 0));
  const cursorActiveRef = useRef(0);
  const flowerFieldRef = useRef(null);
  const bloomBurstQueueRef = useRef([]);

  const handleFlowerBloom = useCallback(({ position, color, withAudio, seed }) => {
    bloomBurstQueueRef.current.push({ position, color });
    if (withAudio) {
      audioEngine.playBloomChime(seed);
      onFlowerMessage?.();
    }
  }, [onFlowerMessage]);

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
    const handleVisibility = () => {
      const hidden = document.hidden;
      setIsPageHidden(hidden);
      if (hidden) {
        audioEngine.pauseForHidden();
      } else {
        audioEngine.resumeFromVisible();
      }
    };
    window.addEventListener('pointerleave', clearCursor);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pointerleave', clearCursor);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <Canvas
      frameloop={isPageHidden ? 'never' : 'always'}
      dpr={qualityPreset.dpr}
      camera={{ fov: 48, near: 0.12, far: 420, position: [14.0, 14.5, 24.0] }}
      gl={{
        antialias: qualityPreset.tier === 'high',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      onCreated={({ gl }) => {
        const cap = qualityPreset.tier === 'low' ? 1.5 : 2.0;
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
        const canvasEl = gl.domElement;
        const onLost = (e) => {
          e.preventDefault();
          onContextLost?.();
        };
        canvasEl.addEventListener('webglcontextlost', onLost, false);
      }}
      className="w-full h-full touch-none overscroll-none"
    >
      <color attach="background" args={['#0d0a1f']} />

      <hemisphereLight args={['#a995df', '#17152B', 0.85]} />
      <directionalLight position={[-10, 18, -28]} color="#e6dbf8" intensity={1.0} />
      <directionalLight position={[12, 8, 16]} color="#d98baa" intensity={0.35} />

      <Suspense fallback={null}>
        <RuntimeGovernor
          onFirstFrame={onReady}
          onAutoDowngrade={onAutoDowngrade}
          giftOpened={giftOpened}
          qualityTier={qualityPreset.tier}
          nightProgressRef={nightProgressRef}
          windIntensity={windIntensity}
        />

        <CameraRig
          giftOpened={giftOpened}
          cinematicMode={cinematicMode}
          manualNightTarget={manualNightTarget}
          atmospherePreset={atmospherePreset}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          resetViewNonce={resetViewNonce}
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
          onShootingStarClick={onShootingStarClick}
          wishLaunchNonce={wishLaunchNonce}
          wishPaused={wishPaused}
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
          lightsOn={treeLightsOn}
          lightColor={treeLightColor}
          starOn={treeStarOn}
          sparkleNonce={treeSparkleNonce}
          letterOpen={letterOpen}
          activeGiftIdx={activeGiftIdx}
          openedGiftIds={openedGiftIds}
          onTreeClick={onTreeClick}
          onOpenGiftBox={onOpenGiftBox}
          onSecretStarUnlocked={onSecretStarUnlocked}
        />

        <ChristmasDecorations qualityPreset={qualityPreset} />

        <SnowSystem
          snowEnabled={snowEnabled}
          snowMode={snowMode}
          snowRevealRef={snowRevealRef}
          windIntensity={windIntensity}
          qualityPreset={qualityPreset}
        />

        <FirefliesParticles
          nightProgressRef={nightProgressRef}
          particlesEnabled={particlesEnabled}
          windIntensity={windIntensity}
          cursorPosRef={cursorPosRef}
          cursorActiveRef={cursorActiveRef}
          qualityPreset={qualityPreset}
          bloomBurstQueueRef={bloomBurstQueueRef}
        />

        <GlowingHeart
          giftOpened={giftOpened}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          nightProgressRef={nightProgressRef}
          particlesEnabled={particlesEnabled}
          qualityPreset={qualityPreset}
          onHeartExplode={handleHeartExplodeInternal}
        />

        <UnrealBloomPipeline qualityPreset={qualityPreset} />
      </Suspense>
    </Canvas>
  );
}
