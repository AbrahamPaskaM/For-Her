import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function LoadingScreen({ visible }) {
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#211633] px-6 text-center transition-opacity duration-1000 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
    >
      <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-[#C83E52]/18 blur-3xl animate-gentle-pulse" />

      <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
        <svg
          viewBox="0 0 120 120"
          className="h-24 w-24 drop-shadow-[0_0_24px_rgba(245,169,200,0.45)] animate-petal-unfold"
        >
          <defs>
            <linearGradient id="xmasPetalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFF8F0" />
              <stop offset="45%" stopColor="#F5A9C8" />
              <stop offset="100%" stopColor="#C83E52" />
            </linearGradient>
            <radialGradient id="xmasCoreGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF8F0" />
              <stop offset="100%" stopColor="#E8C98A" />
            </radialGradient>
          </defs>

          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              d="M60 60 C46 38, 48 16, 60 12 C72 16, 74 38, 60 60 Z"
              fill="url(#xmasPetalGrad)"
              fillOpacity="0.86"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
          {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((deg) => (
            <path
              key={deg}
              d="M60 60 C51 44, 52 26, 60 22 C68 26, 69 44, 60 60 Z"
              fill="#FFF8F0"
              fillOpacity="0.65"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
          <circle cx="60" cy="60" r="8" fill="url(#xmasCoreGrad)" />
        </svg>
      </div>

      <div className="mx-auto flex max-w-xs sm:max-w-md flex-col items-center text-center">
        <h1 className="w-full text-center font-serif-display text-2xl sm:text-3xl font-light tracking-[0.06em] pl-[0.06em] text-[#FFF8F0] text-glow-warm">
          {GARDEN_CONFIG.meta.loadingTitle}
        </h1>
        <p className="mt-2.5 w-full text-center font-sans-ui text-[10px] sm:text-xs leading-relaxed tracking-[0.18em] sm:tracking-[0.22em] pl-[0.18em] sm:pl-[0.22em] uppercase text-[#E8C98A]/75">
          {GARDEN_CONFIG.meta.loadingSubtitle}
        </p>
      </div>
    </div>
  );
}
