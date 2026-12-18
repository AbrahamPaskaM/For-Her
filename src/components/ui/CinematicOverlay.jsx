import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

export default function CinematicOverlay({
  currentScene,
  heartExplodedCount,
  cinematicMode,
}) {
  const centerMsgRef = useRef(null);
  const chapterRef = useRef(null);
  const whisperRef = useRef(null);

  const chapter = GARDEN_CONFIG.story.chapters[currentScene] || GARDEN_CONFIG.story.chapters[1];
  const { mainTitle, secondaryTitle, supporting } = GARDEN_CONFIG.story.centerMessage;
  const explosionMsgs = GARDEN_CONFIG.story.heartExplosionMessages;
  const activeExplosionMsg =
    explosionMsgs[(Math.max(1, heartExplodedCount) - 1) % explosionMsgs.length];

  useEffect(() => {
    if (!centerMsgRef.current) return;
    gsap.fromTo(
      centerMsgRef.current,
      { opacity: 0, y: 18, filter: 'blur(6px)' },
      {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 1.8,
        delay: 0.35,
        ease: 'power2.out',
      }
    );
  }, []);

  useEffect(() => {
    if (!chapterRef.current) return;
    gsap.fromTo(
      chapterRef.current,
      { opacity: 0, y: 6 },
      { opacity: 1, y: 0, duration: 1.1, ease: 'power2.out' }
    );
  }, [currentScene]);

  useEffect(() => {
    if (heartExplodedCount === 0 || !whisperRef.current) return;
    gsap.killTweensOf(whisperRef.current);
    gsap.fromTo(
      whisperRef.current,
      { opacity: 0, y: 14, scale: 0.96 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.9,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(whisperRef.current, {
            opacity: 0,
            y: -10,
            duration: 1.5,
            delay: 3.4,
            ease: 'power2.inOut',
          });
        },
      }
    );
  }, [heartExplodedCount]);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 sm:px-8 transition-all duration-500 ${
        cinematicMode
          ? 'pt-5 sm:pt-8 pb-22 sm:pb-26'
          : 'pt-14 sm:pt-14 pb-28 sm:pb-26'
      }`}
    >
      {/* Subtle Top Chapter Eyebrow */}
      <div ref={chapterRef} className="flex max-w-[90vw] flex-col items-center text-center">
        <span className="font-sans-ui text-[9px] sm:text-[11px] tracking-[0.22em] sm:tracking-[0.28em] uppercase text-[#E8C98A]/85">
          {chapter.eyebrow}
        </span>
        <span className="mt-0.5 sm:mt-1 font-serif-display text-[11px] sm:text-sm italic text-[#FFF8F0]/65">
          {chapter.whisper}
        </span>
      </div>

      {/* Floating Romantic Heart-Explosion Message */}
      <div
        ref={whisperRef}
        className="opacity-0 max-w-[88vw] rounded-2xl sm:rounded-full border border-[#E8C98A]/30 bg-[#211633]/55 px-4 sm:px-5 py-1.5 sm:py-2 backdrop-blur-md text-center"
      >
        <p className="font-serif-display text-sm sm:text-xl italic tracking-wide text-[#FFF8F0] text-glow-heart">
          {activeExplosionMsg}
        </p>
      </div>

      {/* Center-Lower Romantic Christmas Message */}
      <div
        ref={centerMsgRef}
        className="opacity-0 mb-1 sm:mb-4 flex max-w-[92vw] sm:max-w-xl flex-col items-center text-center"
      >
        <h1 className="font-script text-[2.65rem] sm:text-6xl md:text-7xl leading-none text-[#FFF8F0] text-glow-heart">
          {mainTitle}
        </h1>
        <h2 className="mt-0.5 sm:mt-1 font-serif-display text-base sm:text-2xl md:text-3xl font-light tracking-[0.22em] sm:tracking-[0.26em] pl-[0.22em] sm:pl-[0.26em] uppercase text-[#E8C98A] text-glow-gold">
          {secondaryTitle}
        </h2>
        <p className="mt-1.5 sm:mt-2.5 max-w-xs sm:max-w-md font-serif-display text-xs sm:text-base md:text-lg italic leading-snug sm:leading-relaxed text-[#FFF8F0]/88 text-glow-warm">
          {supporting}
        </p>
      </div>
    </div>
  );
}
