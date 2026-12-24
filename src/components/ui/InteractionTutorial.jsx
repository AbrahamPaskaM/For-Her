import { Sparkles } from 'lucide-react';
import { GARDEN_CONFIG } from '../../config/gardenConfig';

/**
 * First-visit interaction discovery modal (star Easter egg intentionally undisclosed).
 */
export default function InteractionTutorial({ visible, onStart }) {
  if (!visible) return null;
  const { title, subtitle, items, buttonText } = GARDEN_CONFIG.story.tutorial;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090714]/60 px-4 backdrop-blur-[5px]">
      <div className="w-full max-w-sm sm:max-w-md rounded-3xl border border-[#E8C98A]/45 bg-gradient-to-b from-[#201733]/95 to-[#141025]/95 p-6 sm:p-7 text-center shadow-[0_24px_70px_rgba(6,4,16,0.85)]">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#E8C98A]/40 bg-[#E8C98A]/12">
          <Sparkles className="h-5 w-5 text-[#E8C98A]" />
        </div>

        <h2 className="font-serif-display text-2xl sm:text-[1.75rem] font-medium leading-snug text-[#FFF9F2]">
          {title}
        </h2>
        <p className="mt-1.5 font-serif-display text-sm sm:text-base italic text-[#E8C98A]/90">
          {subtitle}
        </p>

        <ul className="mx-auto mt-5 space-y-2 text-left text-xs sm:text-sm text-[#FFF9F2]/88 max-w-xs">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E8C98A]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onStart}
          className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-full border border-[#E8C98A]/60 bg-[#A82E43]/50 px-7 py-2 font-sans-ui text-xs font-medium tracking-[0.18em] uppercase text-[#FFF9F2] transition hover:border-[#E8C98A] hover:bg-[#A82E43]/75 active:scale-[0.98] cursor-pointer"
        >
          {buttonText}
        </button>
      </div>
    </div>
  );
}
