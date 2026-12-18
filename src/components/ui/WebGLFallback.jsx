import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function WebGLFallback({ reason }) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#17152B] via-[#302342] to-[#1E1734] px-6 text-center">
      <div className="pointer-events-none absolute top-1/3 h-80 w-80 rounded-full bg-[#A82E43]/18 blur-3xl" />

      <div className="relative z-10 max-w-lg rounded-3xl border border-[#E8C98A]/35 bg-[#17152B]/80 p-8 sm:p-10 backdrop-blur-xl shadow-2xl">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-[#E8C98A]/40 bg-[#C83E52]/20">
          <svg viewBox="0 0 80 80" className="h-10 w-10">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path
                key={deg}
                d="M40 40 C32 25, 34 12, 40 10 C46 12, 48 25, 40 40 Z"
                fill="#F5A9C8"
                fillOpacity="0.88"
                transform={`rotate(${deg} 40 40)`}
              />
            ))}
            <circle cx="40" cy="40" r="5" fill="#E8C98A" />
          </svg>
        </div>

        <h1 className="font-serif-display text-3xl sm:text-4xl font-light italic text-[#FFF8F0] text-glow-warm">
          {GARDEN_CONFIG.fallback.title}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#FFF8F0]/80">
          {reason || GARDEN_CONFIG.fallback.description}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-[#E8C98A]/75">
          {GARDEN_CONFIG.fallback.suggestion}
        </p>

        <div className="mt-8 font-script text-4xl text-[#F5A9C8]">
          {GARDEN_CONFIG.fallback.dedication}
        </div>
      </div>
    </div>
  );
}
