import { MAX_PHOTOS } from '../../core/timeline';
import type { Dictionary } from '../../i18n';
import type { Photo } from '../editor-state';
import Icon from '../Icon';

/** `done` and `total` count this video's photos, the ones already there included. */
export default function PreparingScreen({
  t,
  photos,
  done,
  total,
  onCancel,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  done: number;
  total: number;
  onCancel: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <div className="relative flex h-13 items-center justify-center px-2">
        <button type="button" onClick={onCancel} className="absolute left-2 h-11 min-w-11 px-2 text-base">
          {t.cancel}
        </button>
        <p className="font-bold">{t.preparingTitle}</p>
      </div>
      <div className="h-0.5 bg-fill">
        <div className="h-full bg-black transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <div className="flex items-baseline justify-between px-4 py-4">
        <h1 className="text-[22px] font-extrabold tracking-tight">{t.preparingHeading}</h1>
        {/* The invisible widest value reserves the width, so nothing shifts while counting. */}
        <p className="grid text-base font-semibold text-neutral-400 tabular-nums">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1">
            {MAX_PHOTOS} / {MAX_PHOTOS}
          </span>
          <span data-testid="prepare-count" className="col-start-1 row-start-1 justify-self-end">
            {done} / {total}
          </span>
        </p>
      </div>
      <ol className="grid grid-cols-4 gap-0.5">
        {Array.from({ length: total }, (_, i) => {
          const photo = photos[i];
          return (
            <li key={photo?.id ?? i} className="relative aspect-square bg-fill">
              {photo && (
                <>
                  <img src={photo.thumb} alt="" className="size-full object-cover" />
                  <span className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-accent text-xs font-bold text-white tabular-nums ring-[1.5px] ring-white">
                    {i + 1}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p className="flex items-center justify-center gap-1.5 px-4 pt-6 text-[13px] text-neutral-400">
        <Icon name="lock" className="size-4" />
        {t.preparingPrivacy}
      </p>
      <p className="px-4 pt-3 pb-6 text-center text-[13px] text-neutral-400">{t.preparingHint}</p>
    </div>
  );
}
