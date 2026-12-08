import React, { useEffect, useRef, useCallback } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { MusicNoteIcon } from './MusicNoteIcon';

interface TimeSignatureSheetProps {
  isOpen: boolean;
  onClose: () => void;
  numerator: number;
  denominator: number;
  onNumeratorChange: (num: number) => void;
  onDenominatorChange: (den: number) => void;
}

const VALID_DENOMINATORS = [2, 4, 8, 16];

let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) {
    return cachedSupportsDisplayTransition;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

export const TimeSignatureSheet: React.FC<TimeSignatureSheetProps> = ({
  isOpen,
  onClose,
  numerator,
  denominator,
  onNumeratorChange,
  onDenominatorChange,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const closeTopLayer = useCallback(async (dialog: HTMLDialogElement | null) => {
    if (!dialog || !dialog.open) return;

    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 400)),
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }

    if (dialog.open) {
      dialog.close();
    }
  }, []);

  // Sync React isOpen prop with native <dialog> showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.removeAttribute('data-closing');
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      void closeTopLayer(dialog);
    }
  }, [isOpen, closeTopLayer]);

  // Native <dialog> close/cancel handling + closedBy Safari pointer fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      dialog.returnValue = '';
      onCloseRef.current();
    };

    const handleCancel = (event: Event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        void closeTopLayer(dialog);
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback for browsers lacking <dialog closedby="any"> (e.g. Safari)
    let cleanupClosedByFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };

      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };

      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          void closeTopLayer(dialog);
        }
        pressedOutside = false;
      };

      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupClosedByFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      cleanupClosedByFallback?.();
    };
  }, [closeTopLayer]);

  const handleNumeratorMinus = () => {
    if (numerator > 1) onNumeratorChange(numerator - 1);
  };

  const handleNumeratorPlus = () => {
    if (numerator < 32) onNumeratorChange(numerator + 1);
  };

  const handleDenominatorMinus = () => {
    const idx = VALID_DENOMINATORS.indexOf(denominator);
    if (idx > 0) onDenominatorChange(VALID_DENOMINATORS[idx - 1]);
  };

  const handleDenominatorPlus = () => {
    const idx = VALID_DENOMINATORS.indexOf(denominator);
    if (idx < VALID_DENOMINATORS.length - 1) onDenominatorChange(VALID_DENOMINATORS[idx + 1]);
  };

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!supportsTopLayerExit()) {
      e.preventDefault();
      void closeTopLayer(dialogRef.current);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="ts-dialog-title"
      className="ts-dialog select-none"
    >
      <div className="p-4.5 flex flex-col gap-3.5">
        {/* Header with h1 level heading and native form method=dialog close button */}
        <div className="flex items-center justify-between pb-2.5 border-b border-[#e5dfd3]">
          <div className="flex items-baseline gap-2">
            <h1
              id="ts-dialog-title"
              className="text-sm font-bold uppercase tracking-wider text-[#1f1e1b]"
            >
              Time Signature
            </h1>
            <span className="text-xs font-black text-[#2e684c] tabular-nums">
              ({numerator}/{denominator})
            </span>
          </div>

          <form method="dialog" onSubmit={handleFormSubmit}>
            <button
              type="submit"
              value="close"
              className="w-8 h-8 rounded-full flex items-center justify-center border border-[#ded8cb] bg-white hover:bg-[#ede8dc] active:scale-95 transition-all cursor-pointer"
              aria-label="Close time signature dialog"
            >
              <X className="w-3.5 h-3.5 text-[#1f1e1b]" aria-hidden="true" />
            </button>
          </form>
        </div>

        {/* Steppers for Beats and Subdivision */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* BEATS */}
          <div className="p-3 rounded-xl border border-[#ded8cb] bg-white flex flex-col items-center">
            <span className="text-[11px] font-bold uppercase tracking-wider mb-2 text-[#615c53]">
              Beats
            </span>
            <div className="flex items-center justify-between w-full">
              <button
                type="button"
                onClick={handleNumeratorMinus}
                disabled={numerator <= 1}
                className="w-10 h-10 rounded-full font-black text-lg flex items-center justify-center border border-[#ded8cb] bg-[#f4f1e8] hover:bg-[#eae5d8] text-[#1f1e1b] disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95 shadow-2xs"
                aria-label="Decrease beats"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-xl font-black text-[#1f1e1b] tabular-nums px-1.5">
                {numerator}
              </span>
              <button
                type="button"
                onClick={handleNumeratorPlus}
                disabled={numerator >= 32}
                className="w-10 h-10 rounded-full font-black text-lg flex items-center justify-center border border-[#ded8cb] bg-[#f4f1e8] hover:bg-[#eae5d8] text-[#1f1e1b] disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95 shadow-2xs"
                aria-label="Increase beats"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* SUBDIVISION */}
          <div className="p-3 rounded-xl border border-[#ded8cb] bg-white flex flex-col items-center">
            <div className="flex items-center gap-1 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#615c53]">
                Sub Div
              </span>
              <MusicNoteIcon
                type={denominator as 2 | 4 | 8 | 16}
                className="w-3 h-3.5 text-[#2e684c]"
              />
            </div>
            <div className="flex items-center justify-between w-full">
              <button
                type="button"
                onClick={handleDenominatorMinus}
                disabled={denominator <= VALID_DENOMINATORS[0]}
                className="w-10 h-10 rounded-full font-black text-lg flex items-center justify-center border border-[#ded8cb] bg-[#f4f1e8] hover:bg-[#eae5d8] text-[#1f1e1b] disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95 shadow-2xs"
                aria-label="Decrease subdivision"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-xl font-black text-[#1f1e1b] tabular-nums px-1.5">
                {denominator}
              </span>
              <button
                type="button"
                onClick={handleDenominatorPlus}
                disabled={denominator >= VALID_DENOMINATORS[VALID_DENOMINATORS.length - 1]}
                className="w-10 h-10 rounded-full font-black text-lg flex items-center justify-center border border-[#ded8cb] bg-[#f4f1e8] hover:bg-[#eae5d8] text-[#1f1e1b] disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95 shadow-2xs"
                aria-label="Increase subdivision"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
};
