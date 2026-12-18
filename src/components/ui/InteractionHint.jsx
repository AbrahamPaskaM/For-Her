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

  const hintText = isMobile ? GARDEN_CONFIG.ui.mobileHint : GARDEN_CONFIG.ui.desktopHint;

  return (
    <div
      className={`pointer-events-none fixed bottom-14 sm:bottom-16 left-1/2 z-20 -translate-x-1/2 w-max max-w-[92vw] px-3 text-center transition-all duration-1000 ${
        cinematicMode
          ? 'opacity-60'
          : dimmed
            ? 'opacity-55'
            : 'opacity-85'
      }`}
    >
      <p className="rounded-full border border-[#E8C98A]/25 bg-[#211633]/55 px-3.5 py-1 font-sans-ui text-[10px] sm:text-[11px] tracking-[0.12em] text-[#FFF8F0]/85 backdrop-blur-md">
        {hintText}
      </p>
    </div>
  );
}
