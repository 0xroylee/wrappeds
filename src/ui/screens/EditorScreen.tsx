import type { ReactNode } from 'react';
import { WATERMARK_TEXT } from '../../config/brand';
import { MIN_PHOTOS } from '../../core/timeline';
import { type Dictionary, fill } from '../../i18n';
import { templates } from '../../templates/registry';
import type { Photo } from '../editor-state';
import Icon from '../Icon';

/** The minimal editor: a still cover, the photo count and the make button. */
export default function EditorScreen({
  t,
  photos,
  onAdd,
  onOpenPhotos,
  onMake,
  status,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  onAdd: () => void;
  onOpenPhotos: () => void;
  onMake: () => void;
  status: ReactNode;
}) {
  const missing = Math.max(0, MIN_PHOTOS - photos.length);
  const seconds = Math.round(templates.flash.durationFor(Math.max(photos.length, MIN_PHOTOS)));

  return (
    <div className="fixed inset-0 flex justify-center bg-black text-white">
      <div className="flex w-full max-w-md flex-col gap-3 px-4 pt-3 pb-5">
        <div className="flex min-h-0 flex-1 justify-center">
          <div className="relative aspect-9/16 h-full max-w-full overflow-hidden rounded-2xl bg-neutral-900">
            {missing > 0 ? (
              <>
                <div aria-hidden="true" className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0.5 opacity-40">
                  {photos.slice(0, 4).map((photo) => (
                    <img key={photo.id} src={photo.thumb} alt="" className="size-full min-h-0 object-cover" />
                  ))}
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <Icon name="image" className="size-8.5 opacity-85" />
                  <p className="mt-2.5 text-lg font-extrabold tabular-nums">{fill(t.needMoreToPreview, missing)}</p>
                  <p className="mt-1 text-[13px] text-white/80">{t.range}</p>
                  <button
                    type="button"
                    onClick={onAdd}
                    className="mt-4 flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-[15px] font-bold text-black active:scale-[0.96]"
                  >
                    <Icon name="plus" className="size-4.5" />
                    {t.pickMore}
                  </button>
                </div>
              </>
            ) : (
              <>
                <img src={photos[0]!.thumb} alt="" className="size-full object-cover" />
                <div className="absolute inset-0 bg-linear-to-b from-black/40 via-transparent to-black/60" />
                <div className="absolute bottom-10 left-4">
                  <p className="font-display text-3xl">{t.videoTitle}</p>
                  <p className="text-[13px] text-white/80">{t.videoSubtitle}</p>
                </div>
                <p className="absolute right-3 bottom-3 text-[10px] font-semibold text-white/75">{WATERMARK_TEXT}</p>
              </>
            )}
          </div>
        </div>

        {status}

        <div className="flex h-12 shrink-0 items-center justify-between">
          <button type="button" onClick={onOpenPhotos} className="flex h-12 items-center gap-2.5 text-left">
            <span aria-hidden="true" className="relative h-10.5 w-10">
              {photos.slice(0, 2).map((photo, i) => (
                <img
                  key={photo.id}
                  src={photo.thumb}
                  alt=""
                  className={`absolute h-9.5 w-7.5 rounded-md object-cover ring-[1.5px] ring-black ${i ? 'top-0.5 left-2 rotate-6' : 'top-1 left-0 -rotate-6'}`}
                />
              ))}
            </span>
            <span>
              <span className="block text-sm font-semibold tabular-nums">{fill(t.photoCount, photos.length)}</span>
              <span className="block text-xs text-neutral-400 tabular-nums">
                {missing > 0 ? t.atLeast : fill(t.length, seconds)}
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={missing > 0}
            onClick={onMake}
            className="flex h-11.5 w-37 items-center justify-center gap-0.5 rounded-full bg-white text-base font-bold text-black tabular-nums active:scale-[0.96] disabled:bg-neutral-700 disabled:text-neutral-400"
          >
            {missing > 0 ? (
              fill(t.needMore, missing)
            ) : (
              <>
                {t.make}
                <Icon name="chevronRight" className="size-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
