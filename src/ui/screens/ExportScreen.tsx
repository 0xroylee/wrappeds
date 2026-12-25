import type { Dictionary } from '../../i18n';
import CoverPreview from './CoverPreview';
import EditorFrame from './EditorFrame';

export default function ExportScreen({
  t,
  cover,
  percent,
  onCancel,
}: {
  t: Dictionary;
  cover: string;
  percent: number;
  onCancel: () => void;
}) {
  return (
    <EditorFrame
      preview={
        <>
          <CoverPreview t={t} src={cover} />
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-center">
            {/* The invisible widest value reserves the width, so nothing shifts while counting. */}
            <p className="grid text-[54px] font-extrabold tracking-tight tabular-nums">
              <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                100%
              </span>
              <span data-testid="percent" className="col-start-1 row-start-1 justify-self-center">
                {percent}%
              </span>
            </p>
            <h1 className="mt-1 text-base font-bold">{t.exporting}</h1>
            <p className="mt-1.5 text-[13px] leading-normal text-white/80">
              {t.keepOpen}
              <br />
              {t.dontSwitch}
            </p>
          </div>
        </>
      }
      bar={
        <>
          <button type="button" onClick={onCancel} className="h-11 px-1.5 text-base font-semibold">
            {t.cancel}
          </button>
          {/* In the make button's place and size. */}
          <div
            role="progressbar"
            aria-label={t.exporting}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="relative grid h-11.5 w-37 place-items-center overflow-hidden rounded-full bg-neutral-700 text-[15px] font-bold"
          >
            <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${percent}%` }} />
            <span className="relative">{t.making}</span>
          </div>
        </>
      }
    />
  );
}
