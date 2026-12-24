import { Sparkles, Star, Trees, X } from 'lucide-react';

const COLOR_OPTIONS = [
  { key: 'gold', label: 'Warm Gold', swatch: '#E8C98A' },
  { key: 'pink', label: 'Pink', swatch: '#F5A9C8' },
  { key: 'multi', label: 'Multicolor', swatch: 'linear-gradient(135deg,#e04c65,#e8c98a,#5cd6a0)' },
];

/**
 * Minimal glassmorphic panel opened when clicking the Christmas tree.
 * Displays crisp ON/OFF badges and visible selected light color rings.
 */
export default function TreeControlPanel({
  visible,
  lightsOn,
  onToggleLights,
  lightColor,
  onChangeLightColor,
  starOn,
  onToggleStar,
  onTriggerSparkle,
  onClose,
}) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-auto fixed left-3 right-3 sm:left-5 sm:right-auto top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] sm:top-auto sm:bottom-24 z-40 mx-auto sm:mx-0 w-auto max-w-xs sm:w-68 rounded-2xl border border-[#E8C98A]/45 bg-[#17152B]/90 p-4 backdrop-blur-xl shadow-[0_14px_40px_rgba(8,6,18,0.75)]"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trees className="h-4 w-4 text-[#E8C98A]" />
          <span className="font-sans-ui text-xs font-medium tracking-[0.14em] uppercase text-[#FFF9F2]">
            Tree Lights
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tree controls"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#FFF8F0]/65 hover:bg-white/10 hover:text-[#FFF9F2] transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleLights}
            aria-pressed={lightsOn}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
              lightsOn
                ? 'border-[#E8C98A]/65 bg-[#E8C98A]/22 text-[#FFF9F2] shadow-[0_0_12px_rgba(232,201,138,0.18)]'
                : 'border-white/10 bg-white/5 text-[#FFF8F0]/55'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${lightsOn ? 'bg-[#E8C98A]' : 'bg-white/30'}`} />
            Lights {lightsOn ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onToggleStar}
            aria-pressed={starOn}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
              starOn
                ? 'border-[#E8C98A]/65 bg-[#E8C98A]/22 text-[#FFF9F2] shadow-[0_0_12px_rgba(232,201,138,0.18)]'
                : 'border-white/10 bg-white/5 text-[#FFF8F0]/55'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${starOn ? 'text-[#E8C98A] fill-[#E8C98A]/40' : 'text-white/40'}`} />
            Star {starOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <div>
          <p className="mb-1.5 font-sans-ui text-[10px] tracking-[0.16em] uppercase text-[#FFF8F0]/60">
            Light Color
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {COLOR_OPTIONS.map((opt) => {
              const selected = lightColor === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeLightColor(opt.key)}
                  aria-pressed={selected}
                  className={`flex min-h-[42px] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-1 text-[10px] transition cursor-pointer ${
                    selected
                      ? 'border-[#E8C98A] bg-white/14 text-[#FFF9F2] ring-1 ring-[#E8C98A]/40'
                      : 'border-white/10 bg-white/5 text-[#FFF8F0]/60 hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`h-3.5 w-3.5 rounded-full border ${selected ? 'border-[#FFF9F2]' : 'border-white/30'}`}
                    style={{ background: opt.swatch }}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onTriggerSparkle}
          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#F5A9C8]/45 bg-[#A82E43]/42 text-xs font-medium text-[#FFF9F2] transition hover:bg-[#A82E43]/68 active:scale-[0.98] cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#E8C98A]" />
          Magical Sparkle
        </button>
      </div>
    </div>
  );
}
