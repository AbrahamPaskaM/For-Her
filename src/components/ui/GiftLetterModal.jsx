import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ChevronLeft, ChevronRight, Gift, Heart, Sparkles, Star } from 'lucide-react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

/**
 * Elegant personal Christmas letter card with warm ivory paper texture,
 * champagne-gold borders, subtle glowing heart & stars, Previous/Next navigation,
 * gift progress counter, and gentle heart particles after all 4 gifts are opened.
 */
export default function GiftLetterModal({
  visible,
  giftIndex = 0,
  totalGifts = 4,
  allOpened = false,
  onSelectPrev,
  onSelectNext,
  onClose,
}) {
  const backdropRef = useRef(null);
  const envelopeRef = useRef(null);
  const paperRef = useRef(null);
  const contentRef = useRef(null);

  const gifts = GARDEN_CONFIG.story.personalGifts || [];
  const gift = gifts[Math.min(Math.max(0, giftIndex), Math.max(0, gifts.length - 1))];
  const allCompleteMsg = GARDEN_CONFIG.story.allGiftsCompleteMessage;

  useEffect(() => {
    if (!visible) return;
    const tl = gsap.timeline();

    if (backdropRef.current) {
      tl.fromTo(
        backdropRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.35, ease: 'power2.out' },
        0
      );
    }
    if (envelopeRef.current) {
      tl.fromTo(
        envelopeRef.current,
        { opacity: 0, y: 18, scale: 0.95 },
        { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out' },
        0.04
      );
    }
    if (paperRef.current) {
      tl.fromTo(
        paperRef.current,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' },
        0.16
      );
    }
    if (contentRef.current) {
      tl.fromTo(
        contentRef.current.children,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.1, ease: 'power2.out' },
        0.28
      );
    }

    return () => tl.kill();
  }, [visible, giftIndex]);

  if (!visible || !gift) return null;

  const hasPrev = giftIndex > 0;
  const hasNext = giftIndex < totalGifts - 1;

  return (
    <div
      ref={backdropRef}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0719]/78 px-3.5 py-4 backdrop-blur-[6px]"
    >
      {/* Subtle floating heart particles after opening all 4 gifts */}
      {allOpened && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          {[14, 28, 46, 63, 78, 88].map((leftPct, i) => (
            <Heart
              key={i}
              className="absolute h-4 w-4 fill-[#D98BAA]/55 text-[#E8C98A]/60 animate-gentle-pulse"
              style={{
                left: `${leftPct}%`,
                top: `${16 + (i % 3) * 26}%`,
                animationDelay: `${i * 0.45}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Velvet dark-plum envelope frame */}
      <div
        ref={envelopeRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-[26px] border border-[#E8C98A]/55 bg-gradient-to-b from-[#331a2f] to-[#1b1227] p-2.5 sm:p-3.5 shadow-[0_28px_80px_rgba(6,4,16,0.92)]"
      >
        {/* Warm ivory letter paper with subtle grain texture */}
        <div
          ref={paperRef}
          className="relative rounded-[18px] border border-[#C9A66B]/70 px-5 py-6 sm:px-8 sm:py-7 text-center text-[#3A2430] shadow-inner"
          style={{
            backgroundImage:
              'radial-gradient(rgba(168, 128, 82, 0.06) 1px, transparent 0), linear-gradient(180deg, #FFFBF4 0%, #FAF1E2 55%, #F3E4CC 100%)',
            backgroundSize: '18px 18px, 100% 100%',
          }}
        >
          {/* Decorative corner flourishes */}
          <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 border-l border-t border-[#C9A66B]/75" />
          <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 border-r border-t border-[#C9A66B]/75" />
          <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b border-l border-[#C9A66B]/75" />
          <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b border-r border-[#C9A66B]/75" />

          {/* Small decorative stars */}
          <Star className="pointer-events-none absolute left-6 top-6 h-3 w-3 fill-[#E8C98A]/65 text-[#C9A66B]/75" />
          <Star className="pointer-events-none absolute right-6 top-6 h-3 w-3 fill-[#E8C98A]/65 text-[#C9A66B]/75" />

          {/* Wax-seal gift emblem */}
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#E8C98A] bg-[#8E2034] text-[#FFF9F2] shadow-[0_6px_18px_rgba(142,32,52,0.38)]">
            <Gift className="h-5 w-5" />
          </div>

          <div ref={contentRef}>
            {/* Progress indicator */}
            <p className="font-sans-ui text-[10px] font-medium tracking-[0.22em] uppercase text-[#8E6743]">
              Gift {giftIndex + 1} of {totalGifts}
            </p>

            {/* Title */}
            <h2 className="mt-1.5 font-script text-[clamp(2rem,7.2vw,2.65rem)] leading-tight text-[#8E2034]">
              {gift.title}
            </h2>

            {/* Subtle glowing heart & divider */}
            <div className="mx-auto my-3.5 flex items-center justify-center gap-2.5 text-[#C9A66B]">
              <span className="h-px w-12 bg-[#C9A66B]/55" />
              <Heart className="h-4 w-4 fill-[#D98BAA] text-[#A82E43] drop-shadow-[0_0_8px_rgba(217,139,170,0.65)]" />
              <span className="h-px w-12 bg-[#C9A66B]/55" />
            </div>

            {/* Verbatim personal Indonesian message */}
            <p className="mx-auto max-w-[34ch] sm:max-w-[40ch] font-serif-display text-[clamp(1.02rem,4vw,1.18rem)] leading-[1.72] text-[#3B2330]">
              {gift.message}
            </p>

            {/* Optional Polaroid Memory Photo (Gift 3 — Until We Meet) */}
            {gift.photo && (
              <figure className="relative mx-auto mt-5 max-w-[260px] sm:max-w-[285px] -rotate-[1.2deg] rounded-sm border border-[#D8C7AE]/80 bg-[#FFFDF9] p-2.5 pb-4 shadow-[0_10px_28px_rgba(58,36,48,0.18)]">
                {/* Tiny decorative champagne-gold washi tape */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[2deg] rounded-[2px] bg-[#E8C98A]/60 shadow-sm backdrop-blur-[1px]"
                />
                <div className="overflow-hidden rounded-[2px] bg-[#1e1524]">
                  <img
                    src={gift.photo.src}
                    alt={gift.photo.alt}
                    className="block h-auto w-full object-cover"
                    loading="eager"
                  />
                </div>
                <figcaption className="mt-2.5 px-1 font-serif-display text-[0.82rem] sm:text-[0.88rem] italic leading-snug text-[#5C3A45]">
                  {gift.photo.caption}
                </figcaption>
              </figure>
            )}

            {/* Final message shown once all 4 gifts have been opened */}
            {allOpened && (
              <div className="mx-auto mt-5 rounded-2xl border border-[#C9A66B]/55 bg-[#FFF9F2]/75 px-4 py-2.5">
                <p className="flex items-center justify-center gap-1.5 font-serif-display text-sm sm:text-base italic font-medium text-[#8E2034]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C9A66B] shrink-0" />
                  <span>{allCompleteMsg}</span>
                </p>
              </div>
            )}

            {/* Navigation: Previous Gift / Next Gift / Close Letter */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {hasPrev && (
                <button
                  type="button"
                  onClick={onSelectPrev}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#C9A66B]/75 bg-white/65 px-4 text-[11px] font-medium tracking-[0.12em] uppercase text-[#6E4539] transition hover:bg-white cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous Gift
                </button>
              )}

              {hasNext && (
                <button
                  type="button"
                  onClick={onSelectNext}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[#C9A66B]/85 bg-[#E8C98A]/35 px-4 text-[11px] font-medium tracking-[0.12em] uppercase text-[#5C362C] transition hover:bg-[#E8C98A]/55 cursor-pointer"
                >
                  Next Gift
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#8E2034] bg-[#8E2034] px-6 text-[11px] font-medium tracking-[0.16em] uppercase text-[#FFF9F2] shadow-[0_6px_18px_rgba(142,32,52,0.3)] transition hover:bg-[#731829] active:scale-[0.98] cursor-pointer"
              >
                Close Letter
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
