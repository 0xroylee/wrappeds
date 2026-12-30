import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_PHOTOS, mediaLimit, MIN_PHOTOS } from '../../core/timeline';
import { type Dictionary, fill } from '../../i18n';
import { readTimelineAudio, type TimelineAudio } from '../../media/timeline-audio';
import type { Hold } from '../../render/preview-player';
import type { Scene, TemplateId } from '../../templates/contract';
import { pairLabel } from '../../templates/pair-groups';
import { offered, templates } from '../../templates/registry';
import type { Photo } from '../editor-state';
import Icon from '../Icon';
import { type Adjustment, adjustedScene, atSpeed, controls, preset, reshuffle } from '../../templates/adjustments';
import { templateName } from '../template-names';
import AdjustmentSheet, { type Panel } from './AdjustmentSheet';
import css from './editor.module.css';
import { dismissSheet } from './EditorSheet';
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
      className="focus-inset pointer-events-auto grid size-11 place-items-center rounded-full"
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
  sceneFor,
  adjustment,
  onAdjust,
  onAudio,
  covered,
  percent,
  onAdd,
  onOpenPhotos,
  onOpenPairs,
  onEditTitle,
  onTemplate,
  onClose,
  onMake,
  onCancel,
}: {
  t: Dictionary;
  photos: readonly Photo[];
  scene: Scene;
  sceneFor: (id: TemplateId) => Scene;
  adjustment?: Adjustment;
  onAudio: (audio?: TimelineAudio) => void;
  onAdjust: (value: Adjustment) => void;
  /** A sheet, a text mode or an alert is in front. */
  covered: boolean;
  /** `null` unless an export is running. */
  percent: number | null;
  onAdd: () => void;
  onOpenPhotos: () => void;
  onOpenPairs: () => void;
  onEditTitle: () => void;
  onTemplate: (id: TemplateId) => void;
  onClose: (button: HTMLElement) => void;
  onMake: () => void;
  onCancel: () => void;
}) {
  const exporting = percent !== null;
  const audioInput = useRef<HTMLInputElement>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const audioRequest = useRef(0);
  useEffect(() => () => { audioRequest.current++; }, []);
  async function selectAudio(file: File) {
    const request = ++audioRequest.current;
    setLoadingAudio(true);
    setAudioError(false);
    try {
      const audio = await readTimelineAudio(file);
      if (audioRequest.current === request) onAudio(audio);
    } catch {
      if (audioRequest.current === request) setAudioError(true);
    } finally {
      if (audioRequest.current === request) setLoadingAudio(false);
    }
  }
  const missing = Math.max(0, MIN_PHOTOS - photos.length);
  const id = scene.templateId;
  const empty = id === 'pairs' ? scene.pairGroups?.findIndex(group => !group.length) ?? -1 : -1;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [original, compare] = useState(false);
  const [notice, setNotice] = useState(0);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const sheet = useRef<HTMLElement>(null);
  const spec = controls[id];
  const value = panel?.value ?? adjustment;
  const active = original ? undefined : value;
  const preview = useMemo(() => adjustedScene(scene, active), [scene, active]);
  const tpl = useMemo(() => atSpeed(templates[id], active?.speed), [id, active?.speed]);
  const count = fill(photos.some(p => p.motion) ? t.mediaCount : t.photoCount, photos.length);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(0), 1100);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function open(mode: Panel['mode'], button: HTMLButtonElement) {
    trigger.current = button;
    setPanel({ mode, value: adjustment ?? preset(id) });
  }

  function close(save: boolean) {
    if (!panel) return;
    dismissSheet(sheet.current, () => {
      if (save) onAdjust(panel.value);
      setPanel(null);
      requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
    });
  }

  function swipe(step: number) {
    if (panel || exporting || photos.length > MAX_PHOTOS) return;
    const index = offered.findIndex(item => item.id === id);
    onTemplate(offered[(index + step + offered.length) % offered.length]!.id);
  }
  const seconds = Math.round(tpl.durationFor(Math.max(photos.length, MIN_PHOTOS)));
  const hold: Hold = exporting ? 'frozen' : covered ? 'covered' : 'none';

  useEffect(() => {
    if (covered || exporting) return;
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && panel) close(false);
      if (panel || event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowRight') swipe(1);
      if (event.key === 'ArrowLeft') swipe(-1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const tooFew = (
    <>
      <div aria-hidden="true" className="absolute inset-0 bg-black" />
      <div aria-hidden="true" className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0.5 opacity-30">
        {photos.slice(0, 4).map((photo) => (
          // oxlint-disable-next-line nextjs/no-img-element -- the photo is a local blob URL, which next/image cannot optimise
          <img key={photo.id} src={photo.thumb} alt="" className="size-full min-h-0 object-cover" />
        ))}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <Icon name="image" className="size-8.5 opacity-85" />
        <p className="mt-2.5 text-base font-medium tabular-nums">{fill(t.needMoreToPreview, missing)}</p>
        <p className="mt-1 text-[13px] text-white/80">{id === 'timeline' ? t.timelineRange : t.range}</p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-4 flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-[15px] font-semibold text-black"
        >
          <Icon name="plus" className="size-4.5" />
          {t.pickMore}
        </button>
      </div>
    </>
  );

  return (
    <div inert={covered} aria-hidden={covered || undefined} className={css.editor}>
      <div className={css.frame} data-panel={panel?.mode} data-original={original || undefined}>
        <div className={css.stage}>
          <div className={css.movie}>
            {missing > 0 ? tooFew : (
              <PreviewCanvas t={t} scene={preview} tpl={tpl} photos={photos} hold={hold}
                onCompare={compare} onSwipe={swipe} />
            )}
            {exporting && <ExportOverlay t={t} percent={percent} />}
            {original && <span className={css.stamp}>{t.original}</span>}
            {!!notice && !original && <output className={css.stamp}>{t.shuffleDone}</output>}
          </div>
          {!exporting && !panel && (
            <div className={css.header}>
              <Tool label={t.closeEditor} onClick={onClose}><Icon name="cross" /></Tool>
              <button className={css.meta} type="button" onClick={onOpenPhotos} aria-label={count}>
                <strong>{templateName(t, id)}</strong>
                <span>{count}</span>
              </button>
              {id !== 'timeline' && <Tool label={t.titleTool} onClick={onEditTitle}><span className="text-xl">Aa</span></Tool>}
              <Tool label={t.photos} onClick={onOpenPhotos}><Icon name="squares" className="size-5" /></Tool>
              {photos.length < mediaLimit(id) && (
                <Tool label={t.addPhotos} onClick={onAdd}><Icon name="plus" /></Tool>
              )}
            </div>
          )}
        </div>
        <div className={css.dock} hidden={!!panel}>
          <TemplatePicker t={t} selected={id} sceneFor={sceneFor} photos={photos} disabled={exporting} onSelect={onTemplate} />
          {spec && (
            <div className={css.tools}>
              <button type="button" disabled={exporting || !!missing} onClick={e => open('tune', e.currentTarget)}>
                <Icon name="tune" />{t.adjust}
              </button>
              <button type="button" disabled={exporting || !!missing} onClick={e => open('speed', e.currentTarget)}
                aria-label={t.speed + ' ' + (value?.speed ?? 100) / 100 + '×'}>
                <Icon name="speed" />{(value?.speed ?? 100) / 100}×
              </button>
              {id === 'timeline' && (
                <>
                  <input ref={audioInput} type="file" hidden accept="audio/*,video/*" onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) void selectAudio(file);
                  }} />
                  <button type="button" disabled={exporting || loadingAudio} onClick={() => audioInput.current?.click()}>
                    <Icon name="music" />{loadingAudio ? '…' : t.audioFile}
                  </button>
                </>
              )}
              {id === 'pairs' && (
                <button type="button" disabled={exporting || !!missing} onClick={onOpenPairs}>
                  <Icon name="squares" />{t.pairGroups}
                </button>
              )}
              {spec.shuffle && (
                <button type="button" disabled={exporting || !!missing} onClick={() => {
                  onAdjust(reshuffle(id, value ?? preset(id)));
                  setNotice(n => n + 1);
                }}>
                  <Icon name="shuffle" />{t.shuffle}
                </button>
              )}
            </div>
          )}
          {id === 'timeline' && audioError && <p role="alert" className="px-4 pt-2 text-sm">{t.audioFailed}</p>}
          {scene.localAudio && !exporting && (
            <div className="flex items-center gap-2 px-4 text-sm text-kit-text-2">
              <span className="min-w-0 flex-1 truncate">{scene.localAudio.name}</span>
              <button type="button" disabled={loadingAudio} aria-label={t.removeAudio} className="grid place-items-center"
                onClick={() => { onAudio(undefined); setAudioError(false); }}><Icon name="cross" className="size-4" /></button>
            </div>
          )}
          <div className={css.bottom}>
            {exporting ? <ExportBar t={t} percent={percent} onCancel={onCancel} /> : (
              <>
                <span className={missing ? css.minimum : 'sr-only'} data-testid="duration">
                  {missing ? t.atLeast : fill(t.length, seconds)}
                </span>
                {!missing && empty >= 0 ? (
                  <button type="button" className={css.make} onClick={onOpenPairs}>
                    {pairLabel(t.monthNames.split(' '), empty)} · {t.addPhotos}
                  </button>
                ) : (
                  <button type="button" className={css.make} data-return="make" disabled={!!missing || loadingAudio} onClick={onMake}>
                    {missing ? fill(t.needMore, missing) : t.make}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {panel && <AdjustmentSheet hasCues={scene.localAudio?.cues} ref={sheet} t={t} panel={panel} id={id} seconds={tpl.durationFor(photos.length)}
          onChange={value => setPanel({ ...panel, value })} onClose={close} />}
      </div>
    </div>
  );
}
