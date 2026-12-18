import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Gift } from 'lucide-react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function OpeningVeil({ visible, onOpenGift }) {
  const containerRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    if (!visible || !cardRef.current) return;
    gsap.fromTo(
      cardRef.current,
      { opacity: 0, y: 16, filter: 'blur(6px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, ease: 'power2.out' }
    );
  }, [visible]);

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#17152B]/65 px-6 text-center backdrop-blur-[4px] transition-all duration-1200 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
    >
      <div
        ref={cardRef}
        className="mx-auto flex max-w-md flex-col items-center text-center"
      >
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-[#E8C98A]/40 bg-[#302342]/75 shadow-[0_0_24px_rgba(232,201,138,0.22)]">
          <Gift className="h-5 w-5 text-[#E8C98A]" />
        </div>

        <p className="font-serif-display text-2xl sm:text-3xl md:text-4xl font-light italic leading-snug tracking-wide text-[#FFF9F2] text-glow-warm">
          {GARDEN_CONFIG.story.opening.prompt}
        </p>

        <button
          type="button"
          onClick={onOpenGift}
          className="mt-7 group relative inline-flex items-center gap-2.5 rounded-full border border-[#E8C98A]/55 bg-[#302342]/80 px-7 py-3 font-serif-display text-base sm:text-lg tracking-[0.14em] uppercase text-[#FFF9F2] shadow-[0_8px_32px_rgba(16,12,32,0.65)] backdrop-blur-xl transition-all duration-300 hover:scale-[1.03] hover:border-[#E8C98A] hover:bg-[#A82E43]/65 active:scale-[0.98] cursor-pointer"
        >
          <span>{GARDEN_CONFIG.story.opening.buttonText}</span>
        </button>

        <span className="mt-4 font-sans-ui text-[10px] tracking-[0.2em] uppercase text-[#E8C98A]/65">
          Best experienced with sound on
        </span>
      </div>
    </div>
  );
}
