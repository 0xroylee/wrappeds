import type { ReactNode } from 'react';
import { MAX_PHOTOS, MIN_PHOTOS } from '../../core/timeline';
import { type Dictionary, fill } from '../../i18n';
import type { Hold } from '../../render/preview-player';
import type { Scene, TemplateId } from '../../templates/contract';
import { templates } from '../../templates/registry';
import type { Photo } from '../editor-state';
import Icon from '../Icon';
import EditorFrame from './EditorFrame';
import { ExportBar, ExportOverlay } from './ExportScreen';
import PreviewCanvas from './PreviewCanvas';
import TemplatePicker from './TemplatePicker';

/** An icon alone: a word under it would reach the template's heading. The hit area is 44 px. */
function Tool({ label, onClick, children }: { label: string; onClick: (button: HTMLElement) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => onClick(event.currentTarget)}
      className="focus-inset pointer-events-auto grid size-11 place-items-center rounded-full drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)] hover:bg-black/40"
    >
      {children}
    </button>
  );
}

/** The editor. It stays in place under an export, so the preview and the button do not move. */
export default function EditorScreen({
  t,
  photos,
  scene,
  covered,
  percent,
  onAdd,
  onOpenPhotos,
  onEditTitle,
  onTemplate,
  onClose,
  onMake,
  onCancel,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  scene: Scene;
  /** A sheet, a text mode or an alert is in front. */
  covered: boolean;
  /** `null` unless an export is running. */
  percent: number | null;
  onAdd: () => void;
  onOpenPhotos: () => void;
  onEditTitle: () => void;
  onTemplate: (id: TemplateId) => void;
  onClose: (button: HTMLElement) => void;
  onMake: () => void;
  onCancel: () => void;
}) {
  const exporting = percent !== null;
  const missing = Math.max(0, MIN_PHOTOS - photos.length);
  const tpl = templates[scene.templateId];
  const seconds = Math.round(tpl.durationFor(Math.max(photos.length, MIN_PHOTOS)));
  const hold: Hold = exporting ? 'frozen' : covered ? 'covered' : 'none';

  const tooFew = (
    <>
      <div aria-hidden="true" className="dusk-box absolute inset-0" />
      <div aria-hidden="true" className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0.5 opacity-30">
        {photos.slice(0, 4).map((photo) => (
          // oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise
          <img key={photo.id} src={photo.thumb} alt="" className="size-full min-h-0 object-cover" />
        ))}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <Icon name="image" className="size-8.5 opacity-85" />
        <p className="mt-2.5 font-hand text-xl font-medium tabular-nums">{fill(t.needMoreToPreview, missing)}</p>
        <p className="mt-1 text-[13px] text-white/80">{t.range}</p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-4 flex h-11 items-center gap-1.5 rounded-full bg-cream px-4 text-[15px] font-bold text-ink hover:bg-cream-hi active:scale-[0.96]"
        >
          <Icon name="plus" className="size-4.5" />
          {t.pickMore}
        </button>
      </div>
    </>
  );

  const preview = (
    <>
      {missing > 0 ? tooFew : <PreviewCanvas t={t} scene={scene} tpl={tpl} photos={photos} hold={hold} />}
      {exporting ? (
        <ExportOverlay t={t} percent={percent} />
      ) : (
        // As high as they go: the templates' headings begin a little further down.
        <div className="pointer-events-none absolute inset-x-1 top-0.5 flex justify-between">
          <Tool label={t.closeEditor} onClick={onClose}>
            <Icon name="cross" className="size-5" />
          </Tool>
          <div className="flex">
            <Tool label={t.titleTool} onClick={onEditTitle}>
              {/* A line box as low as the icons beside it: a taller one reaches the heading in the preview. */}
              <span aria-hidden="true" className="font-serif text-[21px] leading-4.5">
                Aa
              </span>
            </Tool>
            <Tool label={t.photos} onClick={onOpenPhotos}>
              <Icon name="squares" className="size-5" />
            </Tool>
            {photos.length < MAX_PHOTOS && (
              <Tool label={t.addPhotos} onClick={onAdd}>
                <Icon name="plus" className="size-5" />
              </Tool>
            )}
          </div>
        </div>
      )}
    </>
  );

  const bar = exporting ? (
    <ExportBar t={t} percent={percent} onCancel={onCancel} />
  ) : (
    <>
      <button type="button" onClick={onOpenPhotos} className="flex h-12 items-center gap-2.5 rounded-xl text-left hover:bg-cream/10">
        <span aria-hidden="true" className="relative h-10.5 w-10">
          {photos.slice(0, 2).map((photo, i) => (
            // oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise
            <img
              key={photo.id}
              src={photo.thumb}
              alt=""
              className={`absolute h-9.5 w-7.5 rounded-md object-cover ring-[1.5px] ring-black ${i ? 'top-0.5 left-2 rotate-6' : 'top-1 left-0 -rotate-6'}`}
            />
          ))}
          <span className="absolute -right-1 bottom-0 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-ink tabular-nums">
            {photos.length}
          </span>
        </span>
        <span>
          <span className="block font-hand text-lg leading-6 tabular-nums">{fill(photos.some((p) => p.motion) ? t.mediaCount : t.photoCount, photos.length)}</span>
          <span data-testid="duration" className="block text-[13px] leading-4.5 text-cream/78 tabular-nums">
            {missing > 0 ? t.atLeast : fill(t.length, seconds)}
          </span>
        </span>
      </button>
      <button
        type="button"
        data-return="make"
        disabled={missing > 0}
        onClick={onMake}
        className="flex h-11.5 w-37 items-center justify-center gap-0.5 rounded-full bg-cream text-base font-bold text-ink shadow-[0_8px_22px_rgb(246_183_101/0.25)] tabular-nums enabled:hover:bg-cream-hi active:scale-[0.96] disabled:bg-cream/15 disabled:text-cream/70 disabled:shadow-none"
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
    </>
  );

  return (
    <div inert={covered} aria-hidden={covered || undefined} className="enter-screen dusk-editor fixed inset-0 flex justify-center">
      <EditorFrame
        preview={preview}
        picker={<TemplatePicker t={t} selected={scene.templateId} disabled={exporting} onSelect={onTemplate} />}
        bar={bar}
      />
    </div>
  );
}
