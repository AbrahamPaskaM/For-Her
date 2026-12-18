import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { GARDEN_CONFIG } from './config/gardenConfig';
import {
  checkWebGLSupport,
  detectQualityTier,
  QUALITY_PRESETS,
} from './utils/devicePerformance';
import { audioEngine } from './utils/audioEngine';
import LoadingScreen from './components/ui/LoadingScreen';
import OpeningVeil from './components/ui/OpeningVeil';
import CinematicOverlay, { HeartWhisperPill } from './components/ui/CinematicOverlay';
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
  const [giftOpened, setGiftOpened] = useState(false);
  const [revealStage, setRevealStage] = useState(0);

  const [cinematicMode, setCinematicMode] = useState(true);
  const [currentScene, setCurrentScene] = useState(1);
  const [isNight, setIsNight] = useState(true);
  const [manualNightTarget, setManualNightTarget] = useState(null);
  const [windIntensity, setWindIntensity] = useState(0.4);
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

    const timer = setTimeout(() => setMinDelayElapsed(true), 800);
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('resize', checkMobile);
      clearTimeout(timer);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleOpenGift = useCallback(() => {
    // Synchronously unlock Web Audio API inside the user gesture handler (iOS Safari requirement)
    audioEngine.unlock();
    setGiftOpened(true);
    setCinematicMode(true);
    setSoundEnabled(true);
    audioEngine.setEnabled(true);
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
    setCinematicMode((prev) => {
      if (prev) {
        setRevealStage((stage) => Math.max(stage, 2));
      }
      return !prev;
    });
  }, []);

  const handleReplay = useCallback(() => {
    setManualNightTarget(null);
    setIsNight(true);
    setCurrentScene(1);
    setRevealStage(0);
    setCinematicMode(true);
    setReplaySignal((n) => n + 1);
  }, []);

  const handleJumpScene = useCallback((sceneNum) => {
    setManualNightTarget(null);
    setCurrentScene(sceneNum);
    setRevealStage(2);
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
  const showOpening = !showLoading && !giftOpened;
  const showExperienceUI = !showLoading && giftOpened;

  return (
    <main className="relative h-screen supports-[height:100dvh]:h-dvh w-screen overflow-hidden overscroll-none bg-[#0d0a1f]">
      <Suspense fallback={null}>
        <GardenScene
          qualityPreset={qualityPreset}
          giftOpened={giftOpened}
          cinematicMode={cinematicMode}
          manualNightTarget={manualNightTarget}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          windIntensity={windIntensity}
          snowEnabled={snowEnabled}
          particlesEnabled={particlesEnabled}
          onSceneChange={setCurrentScene}
          onRevealStageChange={setRevealStage}
          onDayNightSync={setIsNight}
          onHeartExplode={handleHeartExplode}
          onReady={() => setSceneReady(true)}
          onAutoDowngrade={handleAutoDowngrade}
          onContextLost={() => setContextLost(true)}
        />
      </Suspense>

      {showExperienceUI && (
        <CinematicOverlay
          giftOpened={giftOpened}
          revealStage={revealStage}
          cinematicMode={cinematicMode}
        />
      )}

      {/* Unified Bottom HUD Flex Column: Quote Pill -> Hint Pill -> Control Dock (zero overlap on any screen height) */}
      {showExperienceUI && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 sm:gap-2.5 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <HeartWhisperPill heartExplodedCount={heartExplodedCount} />
          <InteractionHint isMobile={isMobile} cinematicMode={cinematicMode} inline />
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
            inlineBottom
          />
        </div>
      )}

      <OpeningVeil visible={showOpening} onOpenGift={handleOpenGift} />

      <LoadingScreen visible={showLoading} />
    </main>
  );
}
