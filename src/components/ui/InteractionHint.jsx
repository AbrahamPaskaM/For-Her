import { useEffect, useState } from 'react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function InteractionHint({ isMobile, cinematicMode }) {
  const [dimmed, setDimmed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDimmed(true), 14000);
    const wake = () => setDimmed(false);
    window.addEventListener('pointerdown', wake, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', wake);
    };
  }, []);

  // Hide hint when mobile Explore controls stack vertically so they never collide
  if (isMobile && !cinematicMode) {
    return null;
  }

  const hintText = isMobile ? GARDEN_CONFIG.ui.mobileHint : GARDEN_CONFIG.ui.desktopHint;

  return (
    <div
      className={`pointer-events-none fixed bottom-[3.65rem] sm:bottom-[4.3rem] left-1/2 z-20 -translate-x-1/2 max-w-[92vw] text-center transition-all duration-1000 pb-[env(safe-area-inset-bottom)] ${
        cinematicMode
          ? 'opacity-60'
          : dimmed
            ? 'opacity-55'
            : 'opacity-85'
      }`}
    >
      <p className="inline-block whitespace-nowrap rounded-full border border-[#E8C98A]/25 bg-[#211633]/55 px-3 sm:px-3.5 py-0.5 sm:py-1 font-sans-ui text-[10px] sm:text-[11px] tracking-[0.08em] sm:tracking-[0.12em] text-[#FFF8F0]/85 backdrop-blur-md">
        {hintText}
      </p>
    </div>
  );
}
