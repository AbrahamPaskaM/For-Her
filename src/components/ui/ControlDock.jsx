import {
  Compass,
  Film,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sun,
  VolumeX,
  Wind,
} from 'lucide-react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function ControlDock({
  soundEnabled,
  onToggleSound,
  snowEnabled,
  onToggleSnow,
  isNight,
  onToggleDayNight,
  windIntensity,
  onChangeWind,
  particlesEnabled,
  onToggleParticles,
  cinematicMode,
  onToggleCinematic,
  onReplay,
  currentScene,
  onJumpScene,
  isFullscreen,
  onToggleFullscreen,
  qualityTier,
  onCycleQuality,
}) {
  return (
    <>
      {/* Top Exploration Bar (hidden cleanly in Cinematic Mode) */}
      <div
        className={`fixed top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-30 flex items-center justify-between gap-2 pointer-events-none transition-all duration-700 ${
          cinematicMode ? 'opacity-0 -translate-y-3' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/75 px-2.5 sm:px-3 py-1 backdrop-blur-xl shadow-[0_6px_24px_rgba(12,10,24,0.5)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E8C98A] shadow-[0_0_8px_rgba(232,201,138,0.9)]" />
          <span className="font-sans-ui text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.18em] uppercase text-[#FFF8F0]/85">
            <span className="sm:hidden">Explore</span>
            <span className="hidden sm:inline">{GARDEN_CONFIG.ui.exploreBadge}</span>
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/75 p-0.5 sm:p-1 backdrop-blur-xl shadow-[0_6px_24px_rgba(12,10,24,0.5)]">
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
            onClick={onReplay}
            title="Replay cinematic sequence"
            className="flex h-6 items-center gap-1 rounded-full px-2 text-[11px] text-[#E8C98A] hover:bg-white/10 transition cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Replay</span>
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

      {/* Bottom Floating Dark-Purple & Champagne-Gold Glass Controls */}
      <div className="fixed bottom-3 sm:bottom-5 left-1/2 z-30 -translate-x-1/2 flex flex-col-reverse sm:flex-row items-center gap-1.5 sm:gap-2 max-w-[94vw] pb-[env(safe-area-inset-bottom)]">
        {/* Secondary Environment Controls (stacked cleanly above primary bar on mobile when Explore is active) */}
        <div
          className={`flex items-center gap-2 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/75 px-3 py-1 backdrop-blur-xl shadow-[0_8px_28px_rgba(12,10,24,0.55)] transition-all duration-500 origin-bottom sm:origin-right ${
            cinematicMode
              ? 'opacity-0 scale-90 pointer-events-none max-h-0 sm:max-h-12 max-w-0 py-0 px-0 border-0 overflow-hidden'
              : 'opacity-100 scale-100 pointer-events-auto max-h-12'
          }`}
        >
          <button
            type="button"
            onClick={onToggleDayNight}
            title={isNight ? 'Switch to Winter Dusk' : 'Switch to Midnight Night'}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[#FFF8F0]/85 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
          >
            {isNight ? (
              <Moon className="h-3.5 w-3.5 text-[#E8C98A]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#F5A9C8]" />
            )}
            <span className="hidden sm:inline">{isNight ? 'Midnight' : 'Dusk'}</span>
          </button>

          <div className="h-3.5 w-px bg-[#E8C98A]/25" />

          <label
            className="flex items-center gap-1.5 text-[11px] text-[#FFF8F0]/80 cursor-pointer"
            title="Wind intensity"
          >
            <Wind className="h-3.5 w-3.5 text-[#E8C98A]/85 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={windIntensity}
              onChange={(e) => onChangeWind(parseFloat(e.target.value))}
              aria-label="Wind intensity"
              className="garden-slider w-16 sm:w-18"
            />
          </label>

          <div className="h-3.5 w-px bg-[#E8C98A]/25" />

          <button
            type="button"
            onClick={onToggleParticles}
            title={particlesEnabled ? 'Hide fairy sparkles' : 'Show fairy sparkles'}
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              particlesEnabled
                ? 'bg-[#F5A9C8]/20 text-[#FFF8F0]'
                : 'text-[#FFF8F0]/55 hover:bg-white/10'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#F5A9C8]" />
            <span className="hidden sm:inline">Sparkles</span>
          </button>
        </div>

        {/* Compact Primary Christmas Control Capsule */}
        <div className="flex items-center gap-1 rounded-full border border-[#E8C98A]/35 bg-[#17152B]/78 px-2 py-1 backdrop-blur-xl shadow-[0_8px_28px_rgba(12,10,24,0.55)]">
          {/* Music Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute Christmas piano' : 'Play romantic Christmas piano'}
            aria-label={soundEnabled ? 'Mute Christmas piano' : 'Play romantic Christmas piano'}
            className={`flex h-8 sm:h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-[#A82E43]/55 text-[#FFF9F2] border border-[#E8C98A]/40'
                : 'text-[#FFF9F2]/80 hover:bg-white/10 hover:text-[#FFF9F2]'
            }`}
          >
            {soundEnabled ? (
              <Music className="h-3.5 w-3.5 text-[#E8C98A]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#FFF8F0]/75" />
            )}
            <span>Music</span>
          </button>

          {/* Snow Toggle */}
          <button
            type="button"
            onClick={onToggleSnow}
            title={snowEnabled ? 'Pause snowfall' : 'Enable snowfall'}
            aria-label={snowEnabled ? 'Pause snowfall' : 'Enable snowfall'}
            className={`flex h-8 sm:h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              snowEnabled
                ? 'bg-[#E8C98A]/18 text-[#FFF8F0] border border-[#E8C98A]/35'
                : 'text-[#FFF8F0]/65 hover:bg-white/10 hover:text-[#FFF8F0]'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5 text-[#FFF8F0]" />
            <span>Snow</span>
          </button>

          {/* Cinematic Mode Toggle */}
          <button
            type="button"
            onClick={onToggleCinematic}
            title={cinematicMode ? 'Switch to Free Explore & Controls' : 'Resume Cinematic Mode'}
            className={`flex h-8 sm:h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] transition cursor-pointer whitespace-nowrap ${
              cinematicMode
                ? 'bg-[#F5A9C8]/20 text-[#FFF8F0] border border-[#F5A9C8]/35'
                : 'text-[#FFF8F0]/85 hover:bg-white/10'
            }`}
          >
            {cinematicMode ? (
              <>
                <Film className="h-3.5 w-3.5 text-[#F5A9C8]" />
                <span>Cinematic</span>
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5 text-[#E8C98A]" />
                <span>Explore</span>
              </>
            )}
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[#FFF8F0]/80 hover:bg-white/10 hover:text-[#E8C98A] transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </>
  );
}
