import { useEffect, useState } from 'react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function InteractionHint({ isMobile, cinematicMode, inline = false }) {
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
      className={`pointer-events-none max-w-[94vw] text-center transition-opacity duration-700 ${
        inline ? 'relative z-10' : 'fixed bottom-16 left-1/2 z-20 -translate-x-1/2'
      } ${
        cinematicMode
          ? 'opacity-70'
          : dimmed
            ? 'opacity-60'
            : 'opacity-90'
      }`}
    >
      <p className="inline-block rounded-full border border-[#E8C98A]/25 bg-[#120e24]/72 px-3 sm:px-3.5 py-1 font-sans-ui text-[clamp(0.6rem,2.4vw,0.7rem)] leading-none tracking-[0.06em] sm:tracking-[0.12em] text-[#FFF9F2]/88 backdrop-blur-md shadow-[0_4px_16px_rgba(8,6,18,0.45)]">
        {hintText}
      </p>
    </div>
  );
}
