import { useState } from 'react';
import {
  Bell,
  Camera,
  Compass,
  Film,
  HelpCircle,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  Music,
  RotateCcw,
  SkipBack,
  SkipForward,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Trees,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function ControlDock({
  soundEnabled,
  onToggleSound,
  musicVolume = 0.45,
  onChangeVolume,
  tracks = [],
  trackIndex = 0,
  onSelectTrack,
  onPrevTrack,
  onNextTrack,
  ambientWindEnabled = true,
  onToggleAmbientWind,
  bellSfxEnabled = true,
  onToggleBellSfx,
  snowMode = 'medium',
  onCycleSnowMode,
  atmospherePreset = 'night',
  onCycleAtmosphere,
  cinematicMode,
  onToggleCinematic,
  onSelectCameraPreset,
  onResetView,
  windIntensity,
  onChangeWind,
  particlesEnabled,
  onToggleParticles,
  onReplay,
  currentScene,
  onJumpScene,
  isFullscreen,
  onToggleFullscreen,
  qualityTier,
  onCycleQuality,
  onOpenTutorial,
  onOpenWish,
  onOpenTreeControls,
  inlineBottom = false,
}) {
  const [openMenu, setOpenMenu] = useState(null); // null | 'volume' | 'camera' | 'more'

  const toggleMenu = (name) => {
    setOpenMenu((prev) => (prev === name ? null : name));
  };

  const atmoIcon =
    atmospherePreset === 'sunset' ? (
      <Sunrise className="h-3.5 w-3.5 text-[#f0a26b]" />
    ) : atmospherePreset === 'twilight' ? (
      <Sun className="h-3.5 w-3.5 text-[#F5A9C8]" />
    ) : (
      <Moon className="h-3.5 w-3.5 text-[#E8C98A]" />
    );

  const atmoLabel =
    atmospherePreset === 'sunset' ? 'Sunset' : atmospherePreset === 'twilight' ? 'Twilight' : 'Night';

  const snowLabel =
    snowMode === 'off' ? 'Off' : snowMode === 'light' ? 'Light' : snowMode === 'magical' ? 'Magic' : 'Snow';

  return (
    <>
      {/* Top Exploration Bar (hidden cleanly in Cinematic Mode, respects notch safe-area) */}
      <div
        className={`fixed left-3 right-3 sm:left-4 sm:right-4 top-[max(0.75rem,env(safe-area-inset-top))] sm:top-[max(1rem,env(safe-area-inset-top))] z-30 flex items-center justify-between gap-2 pointer-events-none transition-all duration-700 ${
          cinematicMode ? 'opacity-0 -translate-y-3' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/78 px-2.5 sm:px-3 py-1 backdrop-blur-xl shadow-[0_6px_24px_rgba(12,10,24,0.5)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E8C98A] shadow-[0_0_8px_rgba(232,201,138,0.9)]" />
          <span className="font-sans-ui text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.18em] uppercase text-[#FFF8F0]/85">
            <span className="sm:hidden">Explore</span>
            <span className="hidden sm:inline">{GARDEN_CONFIG.ui.exploreBadge}</span>
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/78 p-0.5 sm:p-1 backdrop-blur-xl shadow-[0_6px_24px_rgba(12,10,24,0.5)]">
          {[1, 2, 3].map((sceneNum) => (
            <button
              key={sceneNum}
              type="button"
              onClick={() => onJumpScene(sceneNum)}
              title={`Jump to Chapter ${sceneNum}`}
              className={`h-6 w-6 rounded-full font-serif-display text-xs transition-all cursor-pointer ${
                currentScene === sceneNum
                  ? 'bg-[#A82E43]/60 text-[#FFF9F2] border border-[#E8C98A]/45'
                  : 'text-[#FFF9F2]/65 hover:text-[#FFF9F2] hover:bg-white/10'
              }`}
            >
              {sceneNum === 1 ? 'I' : sceneNum === 2 ? 'II' : 'III'}
            </button>
          ))}
          <div className="mx-0.5 h-3.5 w-px bg-[#E8C98A]/25" />
          <button
            type="button"
            onClick={onResetView}
            title="Reset camera view"
            className="flex h-6 items-center gap-1 rounded-full px-2 text-[10px] text-[#FFF8F0]/80 hover:bg-white/10 hover:text-[#E8C98A] transition cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
          <button
            type="button"
            onClick={onCycleQuality}
            title="Cycle graphics quality"
            className="hidden sm:flex h-6 items-center rounded-full px-2 text-[10px] tracking-wider uppercase text-[#FFF8F0]/65 hover:bg-white/10 hover:text-[#FFF8F0] transition cursor-pointer"
          >
            {qualityTier}
          </button>
        </div>
      </div>

      {/* Tap-outside backdrop to dismiss any open popover cleanly */}
      {openMenu !== null && (
        <div
          onClick={() => setOpenMenu(null)}
          className="fixed inset-0 z-10 pointer-events-auto"
          aria-hidden="true"
        />
      )}

      {/* Bottom Glassmorphic Dock + Sleek Expandable Popovers */}
      <div
        className={`${
          inlineBottom
            ? 'pointer-events-auto relative z-20 flex flex-col items-center gap-2 max-w-[96vw]'
            : 'fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[96vw]'
        }`}
      >
        {/* Expandable Music & Volume Popover */}
        {openMenu === 'volume' && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#E8C98A]/35 bg-[#17152B]/90 px-3.5 py-2.5 backdrop-blur-xl shadow-[0_8px_28px_rgba(12,10,24,0.65)]">
            {tracks.length > 0 && (
              <div className="flex w-full items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Previous song"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#FFF8F0]/75 hover:bg-white/10 hover:text-[#E8C98A] transition cursor-pointer"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <div className="flex flex-1 flex-col items-center text-center leading-tight">
                  <span className="max-w-[170px] truncate font-sans-ui text-[11px] font-medium text-[#FFF9F2]">
                    {tracks[trackIndex]?.title}
                  </span>
                  <span className="max-w-[170px] truncate font-sans-ui text-[9px] tracking-wider uppercase text-[#E8C98A]/80">
                    {tracks[trackIndex]?.artist}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Next song"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#FFF8F0]/75 hover:bg-white/10 hover:text-[#E8C98A] transition cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {tracks.length > 1 && (
              <div className="flex w-full items-center justify-center gap-1">
                {tracks.map((tr, i) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onSelectTrack?.(i)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] transition cursor-pointer whitespace-nowrap ${
                      i === trackIndex
                        ? 'bg-[#A82E43]/55 text-[#FFF9F2] border border-[#E8C98A]/40'
                        : 'text-[#FFF8F0]/60 hover:bg-white/10 hover:text-[#FFF9F2]'
                    }`}
                  >
                    {tr.title}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled && musicVolume > 0 ? 'Mute music' : 'Unmute music'}
                className="text-[#E8C98A] hover:text-[#FFF9F2] transition cursor-pointer"
              >
                {soundEnabled && musicVolume > 0 ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#FFF8F0]/70" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={soundEnabled ? musicVolume : 0}
                onChange={(e) => onChangeVolume?.(parseFloat(e.target.value))}
                aria-label="Music volume"
                className="garden-slider w-28 sm:w-32"
              />
              <span className="w-8 text-right font-sans-ui text-[10px] tabular-nums text-[#FFF8F0]/80">
                {Math.round((soundEnabled ? musicVolume : 0) * 100)}%
              </span>
            </div>
          </div>
        )}

        {/* Expandable Camera Presets Popover */}
        {openMenu === 'camera' && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl sm:rounded-full border border-[#E8C98A]/35 bg-[#17152B]/90 px-2.5 py-2 backdrop-blur-xl shadow-[0_10px_30px_rgba(12,10,24,0.7)]">
            <button
              type="button"
              onClick={() => { onSelectCameraPreset?.('garden'); setOpenMenu(null); }}
              className="min-h-[34px] rounded-full px-3 text-[11px] text-[#FFF9F2]/88 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
            >
              Main Garden
            </button>
            <button
              type="button"
              onClick={() => { onSelectCameraPreset?.('tree'); setOpenMenu(null); }}
              className="min-h-[34px] rounded-full px-3 text-[11px] text-[#FFF9F2]/88 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
            >
              Christmas Tree
            </button>
            <button
              type="button"
              onClick={() => { onSelectCameraPreset?.('heart'); setOpenMenu(null); }}
              className="min-h-[34px] rounded-full px-3 text-[11px] text-[#FFF9F2]/88 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
            >
              Romantic Heart
            </button>
            <button
              type="button"
              onClick={() => { onToggleCinematic?.(); setOpenMenu(null); }}
              className={`flex min-h-[34px] items-center gap-1 rounded-full border px-3 text-[11px] transition cursor-pointer whitespace-nowrap ${
                cinematicMode
                  ? 'border-[#F5A9C8]/40 bg-[#F5A9C8]/20 text-[#FFF9F2]'
                  : 'border-[#E8C98A]/35 bg-white/5 text-[#E8C98A]'
              }`}
            >
              {cinematicMode ? <Film className="h-3 w-3" /> : <Compass className="h-3 w-3" />}
              {cinematicMode ? 'Cinematic' : 'Explore'}
            </button>
            <button
              type="button"
              onClick={() => { onResetView?.(); setOpenMenu(null); }}
              className="flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 px-3 text-[11px] text-[#FFF8F0]/80 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              Reset View
            </button>
          </div>
        )}

        {/* Expandable MORE Interactions Popover */}
        {openMenu === 'more' && (
          <div className="w-[min(92vw,330px)] rounded-2xl border border-[#E8C98A]/35 bg-[#17152B]/92 p-3 backdrop-blur-xl shadow-[0_12px_36px_rgba(8,6,18,0.75)]">
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => { onOpenWish?.(); setOpenMenu(null); }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-[#FFF9F2] hover:bg-white/10 transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#E8C98A]" />
                Make a Wish
              </button>
              <button
                type="button"
                onClick={() => { onOpenTreeControls?.(); setOpenMenu(null); }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-[#FFF9F2] hover:bg-white/10 transition cursor-pointer"
              >
                <Trees className="h-3.5 w-3.5 text-[#E8C98A]" />
                Tree Lights
              </button>
              <button
                type="button"
                onClick={onToggleAmbientWind}
                className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 transition cursor-pointer ${
                  ambientWindEnabled
                    ? 'border-[#E8C98A]/40 bg-[#E8C98A]/15 text-[#FFF9F2]'
                    : 'border-white/10 bg-white/5 text-[#FFF8F0]/55'
                }`}
              >
                <Wind className="h-3.5 w-3.5" />
                Wind Sound
              </button>
              <button
                type="button"
                onClick={onToggleBellSfx}
                className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 transition cursor-pointer ${
                  bellSfxEnabled
                    ? 'border-[#E8C98A]/40 bg-[#E8C98A]/15 text-[#FFF9F2]'
                    : 'border-white/10 bg-white/5 text-[#FFF8F0]/55'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                Bell SFX
              </button>
              <button
                type="button"
                onClick={onToggleParticles}
                className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 transition cursor-pointer ${
                  particlesEnabled
                    ? 'border-[#F5A9C8]/40 bg-[#F5A9C8]/15 text-[#FFF9F2]'
                    : 'border-white/10 bg-white/5 text-[#FFF8F0]/55'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F5A9C8]" />
                Fireflies
              </button>
              <button
                type="button"
                onClick={() => { onOpenTutorial?.(); setOpenMenu(null); }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-[#FFF9F2] hover:bg-white/10 transition cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#E8C98A]" />
                Guide
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
              <label className="flex flex-1 items-center gap-2 text-[10px] text-[#FFF8F0]/75">
                <Wind className="h-3.5 w-3.5 shrink-0 text-[#E8C98A]" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={windIntensity}
                  onChange={(e) => onChangeWind(parseFloat(e.target.value))}
                  aria-label="Wind intensity"
                  className="garden-slider w-full"
                />
              </label>
              <button
                type="button"
                onClick={() => { onReplay?.(); setOpenMenu(null); }}
                className="flex min-h-[32px] items-center gap-1 rounded-full border border-[#E8C98A]/35 px-2.5 text-[10px] text-[#E8C98A] hover:bg-white/10 transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Replay
              </button>
            </div>
          </div>
        )}

        {/* Primary Minimal Glassmorphism Control Bar */}
        <div className="flex items-center gap-0.5 sm:gap-1 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/84 px-1.5 sm:px-2 py-1 backdrop-blur-xl shadow-[0_8px_28px_rgba(12,10,24,0.6)]">
          {/* Music Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            title={
              soundEnabled
                ? `Mute ${tracks[trackIndex]?.title || 'music'}`
                : `Play ${tracks[trackIndex]?.artist ? `${tracks[trackIndex].artist} — ` : ''}${tracks[trackIndex]?.title || 'music'}`
            }
            aria-label={soundEnabled ? 'Mute music' : 'Play music'}
            className={`flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-[#A82E43]/55 text-[#FFF9F2] border border-[#E8C98A]/40'
                : 'text-[#FFF9F2]/80 hover:bg-white/10'
            }`}
          >
            {soundEnabled && musicVolume > 0 ? (
              <Music className="h-3.5 w-3.5 text-[#E8C98A]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#FFF8F0]/70" />
            )}
            <span className={`h-1.5 w-1.5 rounded-full ${soundEnabled && musicVolume > 0 ? 'bg-[#E8C98A]' : 'bg-white/25'}`} />
            <span className="hidden sm:inline">Music</span>
          </button>

          {/* Volume Popover Toggle */}
          <button
            type="button"
            onClick={() => toggleMenu('volume')}
            title="Adjust music volume"
            aria-label="Adjust music volume"
            className={`flex min-h-[40px] min-w-[32px] sm:min-h-[30px] sm:min-w-[28px] items-center justify-center rounded-full transition cursor-pointer ${
              openMenu === 'volume' ? 'bg-[#E8C98A]/20 text-[#E8C98A]' : 'text-[#FFF8F0]/75 hover:bg-white/10'
            }`}
          >
            {soundEnabled && musicVolume > 0 ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-70" />}
          </button>

          {/* Snow Intensity Cycle (Off -> Light -> Medium -> Magical) */}
          <button
            type="button"
            onClick={onCycleSnowMode}
            title={`Snow: ${snowLabel} (click to cycle)`}
            className={`flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              snowMode !== 'off'
                ? 'bg-[#E8C98A]/18 text-[#FFF8F0] border border-[#E8C98A]/30'
                : 'text-[#FFF8F0]/60 hover:bg-white/10'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5 text-[#FFF8F0]" />
            <span>{snowLabel}</span>
          </button>

          {/* Atmosphere Cycle (Sunset -> Twilight -> Night) */}
          <button
            type="button"
            onClick={onCycleAtmosphere}
            title={`Atmosphere: ${atmoLabel} (click to cycle)`}
            className="flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] text-[#FFF8F0]/88 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
          >
            {atmoIcon}
            <span className="hidden sm:inline">{atmoLabel}</span>
          </button>

          {/* Camera Presets Popover */}
          <button
            type="button"
            onClick={() => toggleMenu('camera')}
            title="Camera presets & mode"
            className={`flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              openMenu === 'camera'
                ? 'bg-[#F5A9C8]/22 text-[#FFF9F2] border border-[#F5A9C8]/35'
                : 'text-[#FFF8F0]/85 hover:bg-white/10'
            }`}
          >
            <Camera className="h-3.5 w-3.5 text-[#F5A9C8]" />
            <span className="hidden sm:inline">Camera</span>
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="flex min-h-[40px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] items-center justify-center rounded-full text-[#FFF8F0]/80 hover:bg-white/10 hover:text-[#E8C98A] transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          {/* MORE Button */}
          <button
            type="button"
            onClick={() => toggleMenu('more')}
            title="More interactions & settings"
            aria-label="More interactions"
            className={`flex min-h-[40px] sm:min-h-[30px] items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              openMenu === 'more'
                ? 'bg-[#E8C98A]/22 text-[#E8C98A] border border-[#E8C98A]/35'
                : 'text-[#FFF8F0]/85 hover:bg-white/10'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">More</span>
          </button>
        </div>
      </div>
    </>
  );
}
