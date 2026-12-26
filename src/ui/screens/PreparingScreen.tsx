import { MAX_PHOTOS } from '../../core/timeline';
import type { Dictionary } from '../../i18n';
import type { Photo } from '../editor-state';
import DuskPage from '../Dusk';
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
    <DuskPage>
      <div className="relative flex h-13 items-center justify-center px-2">
        <button type="button" onClick={onCancel} className="absolute left-2 h-11 min-w-11 rounded-xl px-2 text-base hover:bg-cream/12">
          {t.cancel}
        </button>
        <p className="font-hand text-lg">{t.preparingTitle}</p>
      </div>
      <div data-testid="prepare-bar" className="h-0.5 bg-cream/20">
        <div className="h-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <div className="flex items-baseline justify-between px-4 py-4">
        <h1 className="font-hand text-2xl font-medium">{t.preparingHeading}</h1>
        {/* The invisible widest value reserves the width, so nothing shifts while counting. */}
        <p className="grid font-serif text-xl text-cream/86 tabular-nums">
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
            <li key={photo?.id ?? i} className="relative aspect-square bg-cream/10">
              {photo && (
                <>
                  {/* oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise */}
                  <img src={photo.thumb} alt="" className="size-full object-cover" />
                  <span className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-accent text-xs font-bold text-ink tabular-nums ring-[1.5px] ring-cream">
                    {i + 1}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p className="flex items-center justify-center gap-1.5 px-4 pt-6 text-[13px] text-cream/86">
        <Icon name="lock" className="size-4" />
        {t.preparingPrivacy}
      </p>
      <p className="px-4 pt-3 text-center text-[13px] text-cream/86">{t.preparingHint}</p>
      {/* Room for the meadow under the last line. */}
      <div aria-hidden="true" className="min-h-50 flex-1" />
    </DuskPage>
  );
}
