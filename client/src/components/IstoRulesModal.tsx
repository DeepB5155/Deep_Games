import { useEffect } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface IstoRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function IstoRulesModal({ open, onClose }: IstoRulesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="isto-rules-title"
        className="ludo-glass max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[#161a27]/95 p-5 text-left shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e3b34a]/40 bg-[#e3b34a]/15 text-[#f3d078]">
              <HelpCircle className="h-5 w-5" />
            </span>
            <div>
              <h2 id="isto-rules-title" className="font-display text-lg font-extrabold text-[#eef0f8]">
                How to Play Isto
              </h2>
              <p className="text-[11px] font-semibold text-[#f3d078]">5×5 Grid · 4 Cowrie Shells (Kodi)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Isto rules"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#9aa0b5] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#cfd4e6]">
          <section className="rounded-2xl border border-white/10 bg-[#0b0d16]/70 p-3.5">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#f3d078]">
              1. 4 Cowrie Shells (Throws)
            </h3>
            <ul className="mt-1.5 space-y-1">
              <li>
                <span className="font-bold text-white">1, 2, or 3 mouths up</span> → Move 1, 2, or 3 squares
              </li>
              <li>
                <span className="font-bold text-[#f3d078]">4 mouths up = 4</span> → Move 4 +{' '}
                <span className="font-semibold text-[#4cc38a]">Bonus Roll!</span>
              </li>
              <li>
                <span className="font-bold text-[#f3d078]">0 mouths up (all upside-down) = 8</span> → Move 8 +{' '}
                <span className="font-semibold text-[#4cc38a]">Bonus Roll!</span>
              </li>
              <li>
                <span className="font-bold text-[#f3d078]">Multi-Throw Choice:</span> After throwing{' '}
                <span className="font-bold text-white">4</span> or <span className="font-bold text-white">8</span>, tap the cowries to throw again (e.g. <span className="font-bold text-white">4, 8, 2</span>) and click any throw chip on your player card to move in any order.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#0b0d16]/70 p-3.5">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#f3d078]">
              2. Board Path &amp; Goal
            </h3>
            <ul className="mt-1.5 space-y-1">
              <li>All tokens start ready on your crossed (<span className="font-bold text-white">×</span>) home house — move on any throw.</li>
              <li>
                Travel <span className="font-bold text-white">counter-clockwise</span> around the outer 16 squares.
              </li>
              <li>
                Turn at your colored arrow into the <span className="font-bold text-white">clockwise</span> inner 3×3 loop and enter the Center Star (<span className="font-bold text-[#f3d078]">★</span>) with an exact throw.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#0b0d16]/70 p-3.5">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#f3d078]">
              3. Cut 1 to Unlock Inner Ring
            </h3>
            <ul className="mt-1.5 space-y-1">
              <li>
                You must <span className="font-bold text-white">capture (cut) at least 1 opponent token</span> before entering the inner ring (<span className="rounded bg-white/10 px-1 py-0.5 text-[10px] font-bold">Cut 1</span> → <span className="rounded bg-[#30a46c]/20 px-1 py-0.5 text-[10px] font-bold text-[#4cc38a]">Open</span>).
              </li>
              <li>
                <span className="font-bold text-white">Loop Until Cut:</span> Before your lock opens, kukdi that pass your entry square keep looping around the outer track for another round until you cut an opponent!
              </li>
              <li>
                Capturing sends that token back to its <span className="font-bold text-white">×</span> start house and gives you a{' '}
                <span className="font-semibold text-[#4cc38a]">Bonus Roll!</span> (Reaching Center ★ also gives a bonus roll.)
              </li>
              <li>
                <span className="font-bold text-white">Safe Houses (×):</span> The 4 crossed starting squares are safe.
              </li>
              <li>
                <span className="font-bold text-white">Safe Pairs (Jodi):</span> Having <span className="font-bold text-white">2 or more kukdi</span> of the same color on any square makes them safe — opponents can share the square without cutting. If one kukdi leaves and only <span className="font-bold text-white">1</span> remains, it can be cut on the next landing.
              </li>
            </ul>
          </section>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="ludo-gold-cta mt-5 flex h-11 w-full items-center justify-center rounded-2xl text-sm font-bold"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
