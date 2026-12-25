import type { Dictionary } from '../../i18n';

/** Laid over the frozen preview while the video is made. */
export function ExportOverlay({ t, percent }: { t: Dictionary; percent: number }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-center">
      {/* The invisible widest value reserves the width, so nothing shifts while counting. */}
      <p className="grid font-serif text-[64px] tabular-nums">
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          100%
        </span>
        <span data-testid="percent" className="col-start-1 row-start-1 justify-self-center">
          {percent}%
        </span>
      </p>
      <h1 className="mt-1 font-hand text-lg font-medium">{t.exporting}</h1>
      <p className="mt-1.5 text-[13px] leading-normal text-white/80">
        {t.keepOpen}
        <br />
        {t.dontSwitch}
      </p>
    </div>
  );
}

export function ExportBar({ t, percent, onCancel }: { t: Dictionary; percent: number; onCancel: () => void }) {
  return (
    <>
      <button type="button" data-return="cancel-export" onClick={onCancel} className="h-11 rounded-xl px-1.5 text-base font-semibold hover:bg-cream/12">
        {t.cancel}
      </button>
      {/* In the make button's place and size. */}
      <div
        role="progressbar"
        aria-label={t.exporting}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="relative grid h-11.5 w-37 place-items-center overflow-hidden rounded-full bg-navy text-[15px] font-bold text-cream ring-1 ring-cream/45 ring-inset"
      >
        <span>{t.making}</span>
        {/* The amber fill, with the words again in ink, cut off where it ends: legible on both sides of the edge. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-accent text-ink"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          {t.making}
        </span>
      </div>
    </>
  );
}
