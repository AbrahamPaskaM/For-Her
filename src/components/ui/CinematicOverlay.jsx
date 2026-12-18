import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

/**
 * Floating romantic quote pill displayed inside the unified bottom HUD flex stack
 * so it can never overlap the hint pill or control dock on any screen height.
 */
export function HeartWhisperPill({ heartExplodedCount }) {
  const whisperRef = useRef(null);
  const explosionMsgs = GARDEN_CONFIG.story.heartExplosionMessages;
  const activeExplosionMsg =
    explosionMsgs[(Math.max(1, heartExplodedCount) - 1) % explosionMsgs.length];

  useEffect(() => {
    if (heartExplodedCount === 0 || !whisperRef.current) return;
    gsap.killTweensOf(whisperRef.current);
    gsap.fromTo(
      whisperRef.current,
      { opacity: 0, y: 10, scale: 0.97 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.85,
        ease: 'power2.out',
        onComplete: () => {
          if (!whisperRef.current) return;
          gsap.to(whisperRef.current, {
            opacity: 0,
            y: -6,
            duration: 1.3,
            delay: 3.4,
            ease: 'power2.inOut',
          });
        },
      }
    );
  }, [heartExplodedCount]);

  if (heartExplodedCount === 0) return null;

  return (
    <div
      ref={whisperRef}
      className="opacity-0 pointer-events-none max-w-[92vw] sm:max-w-lg rounded-2xl sm:rounded-full border border-[#E8C98A]/35 bg-[#17152B]/72 px-4 sm:px-5 py-1.5 sm:py-2 backdrop-blur-md text-center shadow-[0_6px_24px_rgba(12,10,24,0.55)]"
    >
      <p className="font-serif-display text-[clamp(0.85rem,3.4vw,1.08rem)] italic leading-snug tracking-wide text-[#FFF9F2]">
        {activeExplosionMsg}
      </p>
    </div>
  );
}

export default function CinematicOverlay({
  giftOpened,
  revealStage,
  cinematicMode,
}) {
  const titleRef = useRef(null);
  const subRef = useRef(null);
  const supportRef = useRef(null);

  const { mainTitle, secondaryTitle, supporting } = GARDEN_CONFIG.story.centerMessage;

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

  if (!giftOpened) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col items-center px-4 sm:px-8 transition-all duration-500 ${
        cinematicMode
          ? 'pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-[max(2rem,env(safe-area-inset-top))]'
          : 'pt-[max(3.6rem,calc(env(safe-area-inset-top)+3rem))] sm:pt-[max(3.5rem,env(safe-area-inset-top))]'
      }`}
    >
      {/* Top-Center Sky Typography Band with smooth clamp() scaling so it never crowds the heart */}
      <div className="mx-auto flex max-w-[92vw] sm:max-w-xl flex-col items-center text-center">
        <h1
          ref={titleRef}
          className="opacity-0 font-script text-[clamp(2.35rem,9vw,4.5rem)] leading-[1.02] text-[#FFF9F2] drop-shadow-[0_2px_18px_rgba(23,21,43,0.92)]"
        >
          {mainTitle}
        </h1>
        <h2
          ref={subRef}
          className="opacity-0 mt-1 font-serif-display text-[clamp(0.9rem,3.6vw,1.5rem)] font-normal tracking-[0.24em] sm:tracking-[0.32em] pl-[0.24em] sm:pl-[0.32em] uppercase text-[#E8C98A] drop-shadow-[0_2px_14px_rgba(23,21,43,0.95)]"
        >
          {secondaryTitle}
        </h2>
        <p
          ref={supportRef}
          className="opacity-0 mt-1 sm:mt-1.5 max-w-[84vw] sm:max-w-md font-serif-display text-[clamp(0.75rem,3vw,1rem)] italic leading-snug text-[#FFF9F2]/90 drop-shadow-[0_2px_14px_rgba(12,8,24,0.98)]"
        >
          {supporting}
        </p>
      </div>
    </div>
  );
}
