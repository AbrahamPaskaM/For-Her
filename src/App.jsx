import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GARDEN_CONFIG } from './config/gardenConfig';
import {
  checkWebGLSupport,
  detectQualityTier,
  QUALITY_PRESETS,
} from './utils/devicePerformance';
import { audioEngine, MUSIC_TRACKS } from './utils/audioEngine';
import LoadingScreen from './components/ui/LoadingScreen';
import OpeningVeil from './components/ui/OpeningVeil';
import CinematicOverlay, { HeartWhisperPill } from './components/ui/CinematicOverlay';
import ControlDock from './components/ui/ControlDock';
import InteractionHint from './components/ui/InteractionHint';
import WebGLFallback from './components/ui/WebGLFallback';
import FlowerMessageCard from './components/ui/FlowerMessageCard';
import GiftLetterModal from './components/ui/GiftLetterModal';
import TreeControlPanel from './components/ui/TreeControlPanel';
import WishModal from './components/ui/WishModal';
import InteractionTutorial from './components/ui/InteractionTutorial';

const GardenScene = lazy(() => import('./components/canvas/GardenScene'));
const SNOW_ORDER = ['light', 'medium', 'magical', 'off'];
const ATMO_ORDER = ['sunset', 'twilight', 'night'];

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
  const [manualNightTarget, setManualNightTarget] = useState(null);
  const [atmospherePreset, setAtmospherePreset] = useState('night');
  const [cameraPreset, setCameraPreset] = useState('garden');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [resetViewNonce, setResetViewNonce] = useState(0);

  const [windIntensity, setWindIntensity] = useState(0.4);
  const [snowMode, setSnowMode] = useState('medium');
  const snowEnabled = snowMode !== 'off';
  const [particlesEnabled, setParticlesEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.45);
  const [trackIndex, setTrackIndex] = useState(0);
  const [ambientWindEnabled, setAmbientWindEnabled] = useState(true);
  const [bellSfxEnabled, setBellSfxEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [replaySignal, setReplaySignal] = useState(0);
  const [jumpToSceneSignal, setJumpToSceneSignal] = useState({ scene: 1, nonce: 0 });
  const [heartExplodedCount, setHeartExplodedCount] = useState(0);

  // V4 interactive state
  const [flowerCard, setFlowerCard] = useState({ message: '', nonce: 0 });
  const lastFlowerIdxRef = useRef(-1);
  const [letterOpen, setLetterOpen] = useState(false);
  const [activeGiftIdx, setActiveGiftIdx] = useState(-1);
  const [openedGiftIds, setOpenedGiftIds] = useState([]);
  const [treePanelOpen, setTreePanelOpen] = useState(false);
  const [treeLightsOn, setTreeLightsOn] = useState(true);
  const [treeLightColor, setTreeLightColor] = useState('gold');
  const [treeStarOn, setTreeStarOn] = useState(true);
  const [treeSparkleNonce, setTreeSparkleNonce] = useState(0);
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [wishLaunchNonce, setWishLaunchNonce] = useState(0);
  const [floatingWish, setFloatingWish] = useState({ message: '', nonce: 0 });
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialShownOnce, setTutorialShownOnce] = useState(false);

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
    const unsubscribeTrack = audioEngine.onTrackChange(setTrackIndex);
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      window.removeEventListener('resize', checkMobile);
      clearTimeout(timer);
      unsubscribeTrack();
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleOpenGift = useCallback(() => {
    audioEngine.unlock();
    setGiftOpened(true);
    setCinematicMode(true);
    setSoundEnabled(true);
    audioEngine.setEnabled(true);
    if (!tutorialShownOnce) {
      setTutorialShownOnce(true);
      setTimeout(() => setTutorialOpen(true), 1200);
    }
  }, [tutorialShownOnce]);

  const handleToggleSound = useCallback(async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    await audioEngine.setEnabled(next);
  }, [soundEnabled]);

  const handleChangeVolume = useCallback((vol) => {
    setMusicVolume(vol);
    audioEngine.setVolume(vol);
    if (vol > 0 && !soundEnabled) {
      setSoundEnabled(true);
      audioEngine.setEnabled(true);
    }
  }, [soundEnabled]);

  const handleSelectTrack = useCallback((idx) => {
    setTrackIndex(idx);
    audioEngine.selectTrack(idx, true);
    if (!soundEnabled) {
      setSoundEnabled(true);
      audioEngine.setEnabled(true);
    }
  }, [soundEnabled]);

  const handleToggleAmbientWind = useCallback(() => {
    setAmbientWindEnabled((prev) => {
      const next = !prev;
      audioEngine.setAmbientWindEnabled(next);
      return next;
    });
  }, []);

  const handleToggleBellSfx = useCallback(() => {
    setBellSfxEnabled((prev) => {
      const next = !prev;
      audioEngine.setBellSfxEnabled(next);
      return next;
    });
  }, []);

  const handleCycleSnowMode = useCallback(() => {
    setSnowMode((curr) => SNOW_ORDER[(SNOW_ORDER.indexOf(curr) + 1) % SNOW_ORDER.length]);
  }, []);

  const handleCycleAtmosphere = useCallback(() => {
    setAtmospherePreset((curr) => {
      const next = ATMO_ORDER[(ATMO_ORDER.indexOf(curr) + 1) % ATMO_ORDER.length];
      setManualNightTarget(null);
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

  const handleSelectCameraPreset = useCallback((preset) => {
    setCinematicMode(false);
    setRevealStage((s) => Math.max(s, 2));
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleResetView = useCallback(() => {
    setCinematicMode(false);
    setCameraPreset('garden');
    setResetViewNonce((n) => n + 1);
  }, []);

  const handleReplay = useCallback(() => {
    setManualNightTarget(null);
    setAtmospherePreset('night');
    setCurrentScene(1);
    setRevealStage(0);
    setCinematicMode(true);
    setReplaySignal((n) => n + 1);
  }, []);

  const handleJumpScene = useCallback((sceneNum) => {
    setManualNightTarget(null);
    setAtmospherePreset('night');
    setCurrentScene(sceneNum);
    setRevealStage(2);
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

  const handleFlowerMessage = useCallback(() => {
    const msgs = GARDEN_CONFIG.story.flowerMessages;
    let nextIdx = Math.floor(Math.random() * msgs.length);
    if (msgs.length > 1 && nextIdx === lastFlowerIdxRef.current) {
      nextIdx = (nextIdx + 1) % msgs.length;
    }
    lastFlowerIdxRef.current = nextIdx;
    setFlowerCard((prev) => ({ message: msgs[nextIdx], nonce: prev.nonce + 1 }));
  }, []);

  const totalPersonalGifts = GARDEN_CONFIG.story.personalGifts.length;

  const markGiftOpened = useCallback((idx) => {
    setOpenedGiftIds((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }, []);

  const handleOpenGiftBox = useCallback((idx = 0) => {
    if (letterOpen) return;
    audioEngine.playBellChime(84);
    setActiveGiftIdx(idx);
    markGiftOpened(idx);
    setLetterOpen(true);
  }, [letterOpen, markGiftOpened]);

  const handleNavigateGift = useCallback((nextIdx) => {
    const clamped = Math.min(Math.max(0, nextIdx), totalPersonalGifts - 1);
    audioEngine.playBellChime(82 + clamped);
    setActiveGiftIdx(clamped);
    markGiftOpened(clamped);
  }, [totalPersonalGifts, markGiftOpened]);

  const handleCloseLetter = useCallback(() => {
    setLetterOpen(false);
    setActiveGiftIdx(-1);
  }, []);

  const handleSecretStarUnlocked = useCallback(() => {
    audioEngine.playBellChime(88);
    setFlowerCard((prev) => ({
      message: GARDEN_CONFIG.story.secretStarMessage,
      nonce: prev.nonce + 1,
    }));
  }, []);

  const handleSubmitWish = useCallback((text) => {
    setWishModalOpen(false);
    try {
      sessionStorage.setItem('christmas_garden_wish', text);
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
    audioEngine.playBellChime(86);
    setWishLaunchNonce((n) => n + 1);
    setFloatingWish((prev) => ({ message: `Wish sent: "${text}"`, nonce: prev.nonce + 1 }));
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
          atmospherePreset={atmospherePreset}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          resetViewNonce={resetViewNonce}
          replaySignal={replaySignal}
          jumpToSceneSignal={jumpToSceneSignal}
          windIntensity={windIntensity}
          snowEnabled={snowEnabled}
          snowMode={snowMode}
          particlesEnabled={particlesEnabled}
          treeLightsOn={treeLightsOn}
          treeLightColor={treeLightColor}
          treeStarOn={treeStarOn}
          treeSparkleNonce={treeSparkleNonce}
          letterOpen={letterOpen}
          activeGiftIdx={activeGiftIdx}
          openedGiftIds={openedGiftIds}
          wishLaunchNonce={wishLaunchNonce}
          wishPaused={wishModalOpen}
          onTreeClick={() => setTreePanelOpen((v) => !v)}
          onOpenGiftBox={handleOpenGiftBox}
          onSecretStarUnlocked={handleSecretStarUnlocked}
          onShootingStarClick={() => setWishModalOpen(true)}
          onSceneChange={setCurrentScene}
          onRevealStageChange={setRevealStage}
          onDayNightSync={() => {}}
          onHeartExplode={handleHeartExplode}
          onFlowerMessage={handleFlowerMessage}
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

      {showExperienceUI && (
        <TreeControlPanel
          visible={treePanelOpen}
          lightsOn={treeLightsOn}
          onToggleLights={() => setTreeLightsOn((v) => !v)}
          lightColor={treeLightColor}
          onChangeLightColor={setTreeLightColor}
          starOn={treeStarOn}
          onToggleStar={() => setTreeStarOn((v) => !v)}
          onTriggerSparkle={() => {
            audioEngine.playBellChime(86);
            setTreeSparkleNonce((n) => n + 1);
          }}
          onClose={() => setTreePanelOpen(false)}
        />
      )}

      {/* Unified Bottom HUD Flex Column: Cards -> Hint Pill -> Control Dock */}
      {showExperienceUI && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 sm:gap-2.5 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <FlowerMessageCard
            message={flowerCard.message || floatingWish.message}
            nonce={flowerCard.nonce + floatingWish.nonce}
            onClose={() => {
              setFlowerCard({ message: '', nonce: 0 });
              setFloatingWish({ message: '', nonce: 0 });
            }}
          />
          {!flowerCard.message && !floatingWish.message && (
            <HeartWhisperPill heartExplodedCount={heartExplodedCount} />
          )}
          <InteractionHint isMobile={isMobile} cinematicMode={cinematicMode} inline />
          <ControlDock
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            musicVolume={musicVolume}
            onChangeVolume={handleChangeVolume}
            tracks={MUSIC_TRACKS}
            trackIndex={trackIndex}
            onSelectTrack={handleSelectTrack}
            onPrevTrack={() => handleSelectTrack((trackIndex - 1 + MUSIC_TRACKS.length) % MUSIC_TRACKS.length)}
            onNextTrack={() => handleSelectTrack((trackIndex + 1) % MUSIC_TRACKS.length)}
            ambientWindEnabled={ambientWindEnabled}
            onToggleAmbientWind={handleToggleAmbientWind}
            bellSfxEnabled={bellSfxEnabled}
            onToggleBellSfx={handleToggleBellSfx}
            snowMode={snowMode}
            onCycleSnowMode={handleCycleSnowMode}
            atmospherePreset={atmospherePreset}
            onCycleAtmosphere={handleCycleAtmosphere}
            cinematicMode={cinematicMode}
            onToggleCinematic={handleToggleCinematic}
            onSelectCameraPreset={handleSelectCameraPreset}
            onResetView={handleResetView}
            windIntensity={windIntensity}
            onChangeWind={setWindIntensity}
            particlesEnabled={particlesEnabled}
            onToggleParticles={() => setParticlesEnabled((p) => !p)}
            onReplay={handleReplay}
            currentScene={currentScene}
            onJumpScene={handleJumpScene}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            qualityTier={qualityPreset.label}
            onCycleQuality={handleCycleQuality}
            onOpenTutorial={() => setTutorialOpen(true)}
            onOpenWish={() => setWishModalOpen(true)}
            onOpenTreeControls={() => setTreePanelOpen(true)}
            inlineBottom
          />
        </div>
      )}

      <GiftLetterModal
        visible={letterOpen}
        giftIndex={activeGiftIdx < 0 ? 0 : activeGiftIdx}
        totalGifts={totalPersonalGifts}
        allOpened={openedGiftIds.length >= totalPersonalGifts}
        onSelectPrev={() => handleNavigateGift(activeGiftIdx - 1)}
        onSelectNext={() => handleNavigateGift(activeGiftIdx + 1)}
        onClose={handleCloseLetter}
      />
      <WishModal
        visible={wishModalOpen}
        onSubmit={handleSubmitWish}
        onCancel={() => setWishModalOpen(false)}
      />
      <InteractionTutorial visible={tutorialOpen} onStart={() => setTutorialOpen(false)} />

      <OpeningVeil visible={showOpening} onOpenGift={handleOpenGift} />

      <LoadingScreen visible={showLoading} />
    </main>
  );
}
