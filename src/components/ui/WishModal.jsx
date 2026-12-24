import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';

const MAX_WISH_LEN = 120;

/**
 * Elegant Make-a-Wish modal with live character count, duplicate guard,
 * visible submission feedback, and session-only storage.
 */
export default function WishModal({ visible, onSubmit, onCancel }) {
  const [wishText, setWishText] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState('');
  const [justSent, setJustSent] = useState(false);

  if (!visible) return null;

  const trimmed = wishText.trim();
  const isDuplicate = trimmed.length > 0 && trimmed === lastSubmitted;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!trimmed || isDuplicate || justSent) return;
    setLastSubmitted(trimmed);
    setJustSent(true);
    setTimeout(() => {
      onSubmit?.(trimmed);
      setWishText('');
      setJustSent(false);
    }, 650);
  };

  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090714]/65 px-4 backdrop-blur-[5px]"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-[#E8C98A]/45 bg-[#17152B]/95 p-6 text-center shadow-[0_20px_60px_rgba(6,4,16,0.85)]"
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close wish input"
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-[#FFF8F0]/60 hover:bg-white/10 hover:text-[#FFF9F2] transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#E8C98A]/45 bg-[#E8C98A]/15">
          {justSent ? (
            <Check className="h-5 w-5 text-[#E8C98A]" />
          ) : (
            <Sparkles className="h-5 w-5 text-[#E8C98A]" />
          )}
        </div>

        <h3 className="font-script text-3xl text-[#FFF9F2]">
          {justSent ? 'Wish Released' : 'Make a Wish'}
        </h3>
        <p className="mt-1 font-serif-display text-sm italic text-[#FFF9F2]/78">
          {justSent
            ? 'Watch it streak across the winter sky.'
            : 'Whisper a wish to the shooting star.'}
        </p>

        <div className="relative mt-4">
          <input
            type="text"
            maxLength={MAX_WISH_LEN}
            value={wishText}
            onChange={(e) => setWishText(e.target.value)}
            placeholder="I wish for..."
            autoFocus
            disabled={justSent}
            className="w-full rounded-xl border border-[#E8C98A]/35 bg-[#0e0b1d]/90 px-4 py-2.5 pr-12 text-sm text-[#FFF9F2] placeholder:text-[#FFF8F0]/45 outline-none focus:border-[#E8C98A] disabled:opacity-60"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] tabular-nums text-[#E8C98A]/65">
            {wishText.length}/{MAX_WISH_LEN}
          </span>
        </div>

        {isDuplicate && (
          <p className="mt-2 text-[11px] text-[#F5A9C8]">
            You already sent that wish — write a new one!
          </p>
        )}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex min-h-[42px] flex-1 items-center justify-center rounded-full border border-white/15 bg-white/5 text-xs tracking-wider uppercase text-[#FFF8F0]/75 hover:bg-white/10 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!trimmed || isDuplicate || justSent}
            className="flex min-h-[42px] flex-[1.5] items-center justify-center gap-1.5 rounded-full border border-[#E8C98A]/55 bg-[#A82E43]/60 text-xs font-medium tracking-[0.14em] uppercase text-[#FFF9F2] transition hover:bg-[#A82E43]/85 disabled:opacity-40 cursor-pointer"
          >
            {justSent ? 'Sending...' : 'Send My Wish'}
          </button>
        </div>
      </form>
    </div>
  );
}
