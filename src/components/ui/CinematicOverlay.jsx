import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function CinematicOverlay({
  giftOpened,
  revealStage,
  heartExplodedCount,
  cinematicMode,
}) {
  const titleRef = useRef(null);
  const subRef = useRef(null);
  const supportRef = useRef(null);
  const whisperRef = useRef(null);

  const { mainTitle, secondaryTitle, supporting } = GARDEN_CONFIG.story.centerMessage;
  const explosionMsgs = GARDEN_CONFIG.story.heartExplosionMessages;
  const activeExplosionMsg =
    explosionMsgs[(Math.max(1, heartExplodedCount) - 1) % explosionMsgs.length];

  // Step 6 of opening sequence: "Merry Christmas" fades in cleanly
  useEffect(() => {
    if (!giftOpened || revealStage < 1 || !titleRef.current) return;
    gsap.fromTo(
      titleRef.current,
      { opacity: 0, y: 14, filter: 'blur(5px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.8, ease: 'power2.out' }
    );
  }, [giftOpened, revealStage >= 1]);

  // Step 7 of opening sequence: "I LOVE YOU" & supporting message fade in underneath
  useEffect(() => {
    if (!giftOpened || revealStage < 2 || !subRef.current || !supportRef.current) return;
    gsap.fromTo(
      subRef.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 1.5, ease: 'power2.out' }
    );
    gsap.fromTo(
      supportRef.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 1.6, delay: 0.5, ease: 'power2.out' }
    );
  }, [giftOpened, revealStage >= 2]);

  // Floating romantic message triggered when heart is clicked
  useEffect(() => {
    if (heartExplodedCount === 0 || !whisperRef.current) return;
    gsap.killTweensOf(whisperRef.current);
    gsap.fromTo(
      whisperRef.current,
      { opacity: 0, y: 12, scale: 0.97 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.9,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(whisperRef.current, {
            opacity: 0,
            y: -8,
            duration: 1.4,
            delay: 3.5,
            ease: 'power2.inOut',
          });
        },
      }
    );
  }, [heartExplodedCount]);

  if (!giftOpened) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 sm:px-8 transition-all duration-500 ${
        cinematicMode
          ? 'pt-6 sm:pt-9 pb-20 sm:pb-24'
          : 'pt-14 sm:pt-14 pb-28 sm:pb-24'
      }`}
    >
      {/* Top-Center Sky Typography Band: positioned cleanly above Tree, Moon, Heart, and Flowers */}
      <div className="mx-auto flex max-w-[92vw] sm:max-w-xl flex-col items-center text-center">
        <h1
          ref={titleRef}
          className="opacity-0 font-script text-[2.75rem] sm:text-6xl md:text-7xl leading-none text-[#FFF9F2] drop-shadow-[0_2px_18px_rgba(23,21,43,0.9)]"
        >
          {mainTitle}
        </h1>
        <h2
          ref={subRef}
          className="opacity-0 mt-1 sm:mt-1.5 font-serif-display text-base sm:text-xl md:text-2xl font-normal tracking-[0.26em] sm:tracking-[0.32em] pl-[0.26em] sm:pl-[0.32em] uppercase text-[#E8C98A] drop-shadow-[0_2px_14px_rgba(23,21,43,0.95)]"
        >
          {secondaryTitle}
        </h2>
        <p
          ref={supportRef}
          className="opacity-0 mt-1.5 sm:mt-2 max-w-xs sm:max-w-md font-serif-display text-xs sm:text-sm md:text-base italic leading-snug text-[#FFF9F2]/88 drop-shadow-[0_2px_12px_rgba(23,21,43,0.95)]"
        >
          {supporting}
        </p>
      </div>

      {/* Floating Romantic Heart-Explosion Message positioned cleanly above bottom dock */}
      <div
        ref={whisperRef}
        className="opacity-0 max-w-[88vw] rounded-2xl sm:rounded-full border border-[#E8C98A]/35 bg-[#17152B]/65 px-4 sm:px-5 py-1.5 sm:py-2 backdrop-blur-md text-center shadow-[0_6px_24px_rgba(12,10,24,0.55)]"
      >
        <p className="font-serif-display text-sm sm:text-lg italic tracking-wide text-[#FFF9F2]">
          {activeExplosionMsg}
        </p>
      </div>
    </div>
  );
}
