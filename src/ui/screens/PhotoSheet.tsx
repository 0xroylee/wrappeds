import { MAX_PHOTOS } from '../../core/timeline';
import { type Dictionary, fill } from '../../i18n';
import type { Photo } from '../editor-state';
import Icon from '../Icon';

export default function PhotoSheet({
  t,
  photos,
  onAdd,
  onRemove,
  onClose,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  onAdd: () => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-20 flex justify-center bg-black/50">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.photos}
        className="mt-16 flex w-full max-w-md flex-col rounded-t-2xl bg-white text-black"
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-neutral-300" />
        <div className="flex items-center justify-between pr-2 pl-4">
          <h2 className="text-[17px] font-extrabold">
            {t.photos}
            <span className="ml-1.5 text-[15px] font-normal text-neutral-400 tabular-nums">
              {fill(t.photosCount, photos.length)}
            </span>
          </h2>
          <button type="button" onClick={onClose} className="h-11 px-2 text-base font-bold">
            {t.sheetDone}
          </button>
        </div>
        <p className="px-4 pb-2.5 text-[13px] text-neutral-400">{t.sheetHint}</p>
        <ol className="grid min-h-0 flex-1 grid-cols-4 content-start gap-1 overflow-y-auto px-4 pb-8">
          {photos.length < MAX_PHOTOS && (
            <li className="aspect-square">
              <button
                type="button"
                onClick={onAdd}
                className="flex size-full flex-col items-center justify-center gap-1 rounded-lg bg-fill text-xs font-semibold text-neutral-700"
              >
                <Icon name="plus" />
                {t.addPhotos}
              </button>
            </li>
          )}
          {photos.map((photo, i) => (
            <li key={photo.id} data-testid="photo-tile" data-name={photo.name} className="relative aspect-square">
              <img src={photo.thumb} alt="" className="size-full rounded-lg object-cover outline-1 -outline-offset-1 outline-black/10" />
              <span className="absolute top-1 right-1 grid size-5.5 place-items-center rounded-full bg-accent text-xs font-bold text-white tabular-nums ring-[1.5px] ring-white">
                {i + 1}
              </span>
              {/* A 44px hit area around a 22px mark. */}
              <button
                type="button"
                aria-label={fill(t.removePhoto, i + 1)}
                onClick={() => onRemove(photo.id)}
                className="absolute -top-1.5 -left-1.5 grid size-11 place-items-center"
              >
                <span className="grid size-5.5 place-items-center rounded-full bg-black/55 text-white">
                  <Icon name="cross" className="size-3 stroke-3" />
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
