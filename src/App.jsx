import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { GARDEN_CONFIG } from './config/gardenConfig';
import {
  checkWebGLSupport,
  detectQualityTier,
  QUALITY_PRESETS,
} from './utils/devicePerformance';
import { audioEngine } from './utils/audioEngine';
import LoadingScreen from './components/ui/LoadingScreen';
import CinematicOverlay from './components/ui/CinematicOverlay';
import ControlDock from './components/ui/ControlDock';
import InteractionHint from './components/ui/InteractionHint';
import WebGLFallback from './components/ui/WebGLFallback';

const GardenScene = lazy(() => import('./components/canvas/GardenScene'));

export default function App() {
  const webglInfo = useMemo(() => checkWebGLSupport(), []);
  const [contextLost, setContextLost] = useState(false);

  const [qualityTier, setQualityTier] = useState(() => detectQualityTier(webglInfo));
  const qualityPreset = QUALITY_PRESETS[qualityTier];

  const [sceneReady, setSceneReady] = useState(false);
  const [minDelayElapsed, setMinDelayElapsed] = useState(false);

  const [cinematicMode, setCinematicMode] = useState(true);
  const [currentScene, setCurrentScene] = useState(1);
  const [isNight, setIsNight] = useState(true);
  const [manualNightTarget, setManualNightTarget] = useState(null);
  const [windIntensity, setWindIntensity] = useState(0.42);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [particlesEnabled, setParticlesEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [replaySignal, setReplaySignal] = useState(0);
  const [jumpToSceneSignal, setJumpToSceneSignal] = useState({ scene: 1, nonce: 0 });
  const [heartExplodedCount, setHeartExplodedCount] = useState(0);

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    document.title = GARDEN_CONFIG.meta.title;
    const checkMobile = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsMobile(coarse || window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    const timer = setTimeout(() => setMinDelayElapsed(true), 850);
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('resize', checkMobile);
      clearTimeout(timer);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleSound = useCallback(async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    await audioEngine.setEnabled(next);
  }, [soundEnabled]);

  const handleToggleDayNight = useCallback(() => {
    setIsNight((prev) => {
      const next = !prev;
      setManualNightTarget(next);
      return next;
    });
  }, []);

  const handleToggleCinematic = useCallback(() => {
    setCinematicMode((prev) => !prev);
  }, []);

  const handleReplay = useCallback(() => {
    setManualNightTarget(null);
    setIsNight(true);
    setCurrentScene(1);
    setCinematicMode(true);
    setReplaySignal((n) => n + 1);
  }, []);

  const handleJumpScene = useCallback((sceneNum) => {
    setManualNightTarget(null);
    setCurrentScene(sceneNum);
    setIsNight(true);
    setJumpToSceneSignal((prev) => ({ scene: sceneNum, nonce: prev.nonce + 1 }));
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection if blocked by browser
    }
  }, []);

  const handleAutoDowngrade = useCallback(() => {
    setQualityTier((curr) => (curr === 'high' ? 'medium' : curr === 'medium' ? 'low' : 'low'));
  }, []);

  const handleCycleQuality = useCallback(() => {
    setQualityTier((curr) => (curr === 'high' ? 'medium' : curr === 'medium' ? 'low' : 'high'));
  }, []);

  const handleHeartExplode = useCallback(() => {
    setHeartExplodedCount((c) => c + 1);
  }, []);

  if (!webglInfo.supported || contextLost) {
    return (
      <WebGLFallback
        reason={
          contextLost
            ? 'Your graphics context was interrupted. Reload the page to re-enter the Christmas Love Garden.'
            : undefined
        }
      />
    );
  }

  const showLoading = !(sceneReady && minDelayElapsed);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#211633]">
      <Suspense fallback={null}>
        <GardenScene
          qualityPreset={qualityPreset}
          cinematicMode={cinematicMode}
          manualNightTarget={manualNightTarget}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          windIntensity={windIntensity}
          snowEnabled={snowEnabled}
          particlesEnabled={particlesEnabled}
          onSceneChange={setCurrentScene}
          onDayNightSync={setIsNight}
          onHeartExplode={handleHeartExplode}
          onReady={() => setSceneReady(true)}
          onAutoDowngrade={handleAutoDowngrade}
          onContextLost={() => setContextLost(true)}
        />
      </Suspense>

      {!showLoading && (
        <CinematicOverlay
          currentScene={currentScene}
          heartExplodedCount={heartExplodedCount}
          cinematicMode={cinematicMode}
        />
      )}

      {!showLoading && (
        <InteractionHint isMobile={isMobile} cinematicMode={cinematicMode} />
      )}

      {!showLoading && (
        <ControlDock
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          snowEnabled={snowEnabled}
          onToggleSnow={() => setSnowEnabled((s) => !s)}
          isNight={isNight}
          onToggleDayNight={handleToggleDayNight}
          windIntensity={windIntensity}
          onChangeWind={setWindIntensity}
          particlesEnabled={particlesEnabled}
          onToggleParticles={() => setParticlesEnabled((p) => !p)}
          cinematicMode={cinematicMode}
          onToggleCinematic={handleToggleCinematic}
          onReplay={handleReplay}
          currentScene={currentScene}
          onJumpScene={handleJumpScene}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          qualityTier={qualityPreset.label}
          onCycleQuality={handleCycleQuality}
        />
      )}

      <LoadingScreen visible={showLoading} />
    </main>
  );
}
