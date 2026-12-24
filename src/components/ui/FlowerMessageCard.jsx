import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Flower2, X } from 'lucide-react';

/**
 * Single floating romantic card shown when clicking a flower.
 * Replaces any active card cleanly so multiple cards never overlap.
 */
export default function FlowerMessageCard({ message, nonce, onClose }) {
  const cardRef = useRef(null);

  useEffect(() => {
    if (!message || !cardRef.current) return;
    gsap.killTweensOf(cardRef.current);
    gsap.fromTo(
      cardRef.current,
      { opacity: 0, y: 12, scale: 0.96 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.48,
        ease: 'power2.out',
      }
    );

    const timer = setTimeout(() => {
      if (!cardRef.current) {
        onClose?.();
        return;
      }
      gsap.to(cardRef.current, {
        opacity: 0,
        y: -8,
        duration: 0.55,
        ease: 'power2.inOut',
        onComplete: () => onClose?.(),
      });
    }, 4600);

    return () => {
      clearTimeout(timer);
    };
  }, [message, nonce, onClose]);

  if (!message) return null;

  return (
    <div
      ref={cardRef}
      className="pointer-events-auto relative flex max-w-[90vw] sm:max-w-sm items-center gap-2.5 rounded-2xl border border-[#E8C98A]/40 bg-[#17152B]/84 px-4 py-2.5 text-center backdrop-blur-xl shadow-[0_10px_30px_rgba(8,6,18,0.62)]"
    >
      <Flower2 className="h-4 w-4 shrink-0 text-[#D98BAA]" />
      <p className="font-serif-display text-[clamp(0.9rem,3.6vw,1.08rem)] italic leading-snug text-[#FFF9F2]">
        &ldquo;{message}&rdquo;
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close message"
        className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#FFF8F0]/55 hover:bg-white/10 hover:text-[#FFF9F2] transition cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
