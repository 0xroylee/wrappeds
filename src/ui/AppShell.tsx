'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { mediaLimit, MIN_PHOTOS } from '../core/timeline';
import { dictionaries, type Locale } from '../i18n';
import type { TimelineAudio } from '../media/timeline-audio';
import { BitmapCache } from '../media/bitmap-cache';
import { calibrateColorRange } from '../media/color-range';
import { EncoderError, exportVideo, probeExport } from '../media/exporter';
import { blobOfTier, isVideo, ingestFiles } from '../media/photo-pipeline';
import { reportExport } from '../platform/counter';
import { keepScreenAwake } from '../platform/wake-lock';
import { adjustedScene, atSpeed } from '../templates/adjustments';
import type { TemplateId } from '../templates/contract';
import { drawsCaption, templates } from '../templates/registry';
import AlertDialog, { ALERT_ROW, returnTarget } from './AlertDialog';
import { buildScene, initialState, reducer } from './editor-state';
import DoneScreen from './screens/DoneScreen';
import EditorScreen from './screens/EditorScreen';
import FailedAlert from './screens/FailedAlert';
import HomeScreenSheet from './HomeScreenSheet';
import HistoryList from './screens/HistoryList';
import HomeScreen from './screens/HomeScreen';
import PairSheet from './screens/PairSheet';
import PhotoSheet from './screens/PhotoSheet';
import ProjectScreen from './screens/ProjectScreen';
import PreparingScreen from './screens/PreparingScreen';
import { CaptionMode, TitleMode } from './screens/TextMode';
import UnsupportedScreen from './screens/UnsupportedScreen';
import Toasts from './Toasts';
import { useHistory } from './use-history';

export default function AppShell({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [projectPage, setProjectPage] = useState('');
  const [swapped, setSwapped] = useState(false);
  const [pairsOpen, setPairsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [captionId, setCaptionId] = useState<string | null>(null);
  const [localAudio, setLocalAudio] = useState<TimelineAudio>();
  const [titleOpen, setTitleOpen] = useState(false);
  /** The close button, while the question it asks is up. */
  const [leaving, setLeaving] = useState<HTMLElement | null>(null);
  /** The template of the card the picker was opened from. */
  const wanted = useRef<TemplateId>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const reading = useRef<AbortController | null>(null);
  const exporting = useRef<AbortController | null>(null);
  /** Counts the wishes to open something, so that a record read too late is dropped. */
  const opening = useRef(0);
  const inProject = state.phase === 'home' && !!projectPage;
  const history = useHistory(state.phase === 'home' && !inProject);
  const url = state.result?.url;
  const { templateId, title, subtitle, photos, seed, pairGroups } = state;
  const videoLocale = state.videoLocale ?? locale;
  const sceneFor = useCallback(
    (id: TemplateId) => buildScene({ templateId: id, title, subtitle, photos, seed, pairGroups }, videoLocale),
    [title, subtitle, photos, seed, pairGroups, videoLocale],
  );
  const scene = useMemo(
    () => ({
      ...sceneFor(templateId),
      localAudio: templateId === 'timeline' ? localAudio : undefined,
    }),
    [templateId, sceneFor, localAudio],
  );
  const captioned = photos.findIndex((photo) => photo.id === captionId);
  const removed = state.removed?.photo;
  const kept = useRef(photos);
  kept.current = photos;

  useEffect(() => {
    function readHash() {
      opening.current++;
      setProjectPage(['#ai', '#import'].includes(location.hash) ? location.hash : '');
    }
    readHash();
    window.addEventListener('hashchange', readHash);
    setReady(true);
    return () => {
      window.removeEventListener('hashchange', readHash);
      reading.current?.abort();
      exporting.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);
  // A deleted photo's thumbnail lives for as long as the photo can be put back, and no longer.
  useEffect(() => {
    if (removed)
      return () => {
        if (!kept.current.some((photo) => photo.id === removed.id)) URL.revokeObjectURL(removed.thumb);
      };
  }, [removed]);

  // Preflight: find out before any photo is picked whether this browser can make the video.
  useEffect(() => {
    let live = true;
    let stopCalibration: (() => void) | undefined;
    void probeExport().then((probe) => {
      if (!live) return;
      if (probe.ok) stopCalibration = calibrateColorRange();
      else dispatch({ type: 'unsupported', reason: probe.reason });
    });
    return () => {
      live = false;
      stopCalibration?.();
    };
  }, []);

  function leaveProject() {
    window.history.replaceState(window.history.state, '', location.pathname + location.search);
    setProjectPage('');
  }

  function openPicker(templateId?: TemplateId) {
    wanted.current = templateId;
    input.current?.click();
  }
  const pick = () => openPicker();
  const expireToast = useCallback((id: number) => dispatch({ type: 'toastExpired', id }), []);
  const dropRemoval = useCallback(() => dispatch({ type: 'removalDropped' }), []);

  function closeSheet() {
    setSheetOpen(false);
    dropRemoval();
  }

  async function addFiles(files: File[]) {
    if (files.length === 0 || reading.current) return;
    const controller = new AbortController();
    reading.current = controller;
    opening.current++;
    const existingCount = state.photos.length;
    setSheetOpen(false);
    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    const selected = wanted.current ?? state.templateId;
    const limit = mediaLimit(selected);
    const total = Math.min(files.length, limit - existingCount);
    const hasClips = files.slice(0, total).some(isVideo);
    const templateId = hasClips && selected !== 'timeline' && !templates[selected].soundtrack ? 'portal' : wanted.current;
    dispatch({ type: 'ingestStarted', total, seed: seed!, templateId });
    try {
      const { failed, truncated, duplicates } = await ingestFiles(files, {
        limit, existingCount, distinct: selected === 'timeline',
        signal: controller.signal,
        onProgress: (done, _total, asset) => {
          const photo = asset && { ...asset, thumb: URL.createObjectURL(asset.small), caption: '' };
          dispatch({ type: 'photoRead', done, photo });
        },
      });
      dispatch({ type: 'ingestFinished', failed: failed.length, truncated, duplicates });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      if (reading.current === controller) reading.current = null;
    }
  }

  function cancelReading() {
    reading.current?.abort();
    reading.current = null;
    for (const photo of state.incoming) URL.revokeObjectURL(photo.thumb);
    dispatch({ type: 'ingestCancelled' });
  }

  async function make() {
    // A second tap can arrive before the button is gone.
    if (exporting.current || state.photos.length < MIN_PHOTOS) return;
    if (templateId === 'pairs' && pairGroups?.some(group => !group.length)) {
      setPairsOpen(true);
      return;
    }
    const controller = new AbortController();
    exporting.current = controller;
    setSheetOpen(false);
    dispatch({ type: 'exportStarted' });

    const allowSleep = keepScreenAwake();
    let wasHidden = document.visibilityState === 'hidden';
    const watch = () => {
      wasHidden ||= document.visibilityState === 'hidden';
    };
    document.addEventListener('visibilitychange', watch);

    const byId = new Map(state.photos.map((photo) => [photo.id, photo]));
    const assets = new BitmapCache((id, tier, sample) => blobOfTier(byId.get(id)!, tier, sample));
    let tidied = false;
    const tidy = () => {
      if (tidied) return;
      tidied = true;
      assets.clear();
      allowSleep();
      document.removeEventListener('visibilitychange', watch);
    };
    // At once on cancel: a job stuck on something that never settles must not keep the screen awake.
    controller.signal.addEventListener('abort', tidy, { once: true });
    try {
      const value = state.adjustments[scene.templateId];
      const tpl = atSpeed(templates[scene.templateId], value?.speed);
      const outcome = await exportVideo({
        scene: adjustedScene(scene, value),
        tpl,
        assets,
        signal: controller.signal,
        // The last 5% belongs to writing the file.
        onProgress: (done, total) => {
          if (!controller.signal.aborted) {
            dispatch({ type: 'exportProgressed', percent: Math.floor((done / total) * 95) });
          }
        },
      });
      // A cancelled job has already left the screen.
      if (controller.signal.aborted) return;
      if (outcome.kind === 'ok') {
        const result = { blob: outcome.blob, url: URL.createObjectURL(outcome.blob), seconds: outcome.durationSec };
        const projectId = state.projectId ?? crypto.randomUUID();
        dispatch({ type: 'exportSucceeded', result, projectId });
        // Not awaited, and after the video is on screen: a full or broken store cannot cost the user the video.
        history.save(state, projectId, videoLocale);
        reportExport({ tpl: scene.templateId, n: scene.photos.length, loc: locale });
      } else if (outcome.kind === 'unsupported') dispatch({ type: 'unsupported', reason: outcome.reason });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      const stalled = error instanceof EncoderError && error.stalled;
      dispatch({ type: 'exportFailed', failure: !stalled ? 'error' : wasHidden ? 'restart' : 'stalled' });
    } finally {
      tidy();
      if (exporting.current === controller) exporting.current = null;
    }
  }

  /** Leaves the screen at once; the job winds down on its own, even if the encoder hangs. */
  function cancelExport() {
    exporting.current?.abort();
    exporting.current = null;
    dispatch({ type: 'exportCancelled' });
  }

  function startOver() {
    setLocalAudio(undefined);
    for (const photo of state.photos) URL.revokeObjectURL(photo.thumb);
    dispatch({ type: 'startedOver' });
  }

  async function reopen(id: string) {
    const turn = ++opening.current;
    const saved = await history.load(id);
    // Asked before any thumbnail URL is made: a record that is not shown must leave none behind.
    if (!saved || turn !== opening.current) return;
    const restored = saved.photos.map((photo) => ({ ...photo, thumb: URL.createObjectURL(photo.small) }));
    dispatch({ type: 'restored', project: saved.project, photos: restored });
  }

  // Photos being added count after the ones already there.
  const before = state.photos.length;
  // The first screen is there at once; only one that replaces another fades in.
  if (!swapped && state.phase !== 'home') setSwapped(true);

  return (
    <main lang={locale} data-swapped={swapped || undefined}>
      {ready && !inProject && (
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            // Cleared, so picking the same files again still fires.
            event.target.value = '';
            void addFiles(files);
          }}
        />
      )}

      {state.unsupported ? (
        <UnsupportedScreen t={t} reason={state.unsupported} />
      ) : (
        <>
          {inProject && (
            <ProjectScreen key={projectPage} locale={locale} importing={projectPage === '#import'}
              onCancel={leaveProject} onDone={draft => {
                const photos = draft.photos.map(asset => ({ ...asset, thumb: URL.createObjectURL(asset.small) }));
                dispatch({ type: 'imported', draft, photos });
                leaveProject();
              }} />
          )}
          {state.phase === 'home' && !projectPage && (
            <HomeScreen
              t={t}
              locale={locale}
              ready={ready}
              onPick={openPicker}
              history={
                history.projects.length > 0 && (
                  <HistoryList t={t} projects={history.projects} onOpen={reopen} onDelete={history.remove} />
                )
              }
              notice={
                history.unavailable
                  ? t.historyUnavailable
                  : history.openFailed
                    ? t.historyOpenFailed
                    : history.deleteFailed
                      ? t.historyDeleteFailed
                      : null
              }
            />
          )}
          {state.phase === 'preparing' && (
            <PreparingScreen
              t={t}
              photos={[...state.photos, ...state.incoming]}
              done={before + state.progress.done}
              total={before + state.progress.total}
              onCancel={cancelReading}
            />
          )}
          {(state.phase === 'edit' || state.phase === 'exporting') && (
            <EditorScreen
              t={t}
              photos={photos}
              scene={scene}
              sceneFor={sceneFor}
              onAudio={setLocalAudio}
              adjustment={state.adjustments[scene.templateId]}
              onAdjust={(value) => dispatch({ type: 'adjusted', value })}
              covered={sheetOpen || pairsOpen || titleOpen || leaving !== null || state.failure !== null}
              percent={state.phase === 'exporting' ? state.percent : null}
              onAdd={pick}
              onOpenPairs={() => setPairsOpen(true)}
              onOpenPhotos={() => setSheetOpen(true)}
              onEditTitle={() => setTitleOpen(true)}
              onTemplate={(templateId) => dispatch({ type: 'templateSet', templateId })}
              onClose={setLeaving}
              onMake={make}
              onCancel={cancelExport}
            />
          )}
          {state.phase === 'edit' && pairsOpen && (
            <PairSheet t={t} photos={photos} initial={pairGroups}
              onCancel={() => setPairsOpen(false)}
              onDone={groups => {
                dispatch({ type: 'pairsSet', groups });
                setPairsOpen(false);
              }} />
          )}
          {state.phase === 'edit' && sheetOpen && (
            <PhotoSheet
              limit={mediaLimit(templateId)}
              t={t}
              photos={photos}
              covered={captioned >= 0}
              onAdd={pick}
              onReorder={(from, to) => dispatch({ type: 'reordered', from, to })}
              onCaption={drawsCaption(state.templateId) ? setCaptionId : undefined}
              onRemove={(id) => dispatch({ type: 'removed', id })}
              offer={state.removed?.photo.id ?? null}
              onUndo={() => dispatch({ type: 'removalUndone' })}
              onExpire={dropRemoval}
              onClose={closeSheet}
            />
          )}
          {state.phase === 'edit' && sheetOpen && captioned >= 0 && (
            <CaptionMode
              t={t}
              photo={photos[captioned]!}
              number={captioned + 1}
              onDone={(caption) => {
                dispatch({ type: 'captionSet', id: photos[captioned]!.id, caption });
                setCaptionId(null);
              }}
            />
          )}
          {state.phase === 'edit' && titleOpen && (
            <TitleMode
              t={t}
              initialTitle={scene.title}
              initialSubtitle={scene.subtitle}
              onDone={(nextTitle, nextSubtitle) => {
                // Unchanged words stay the language's own.
                if (nextTitle !== scene.title || nextSubtitle !== scene.subtitle) {
                  dispatch({
                    type: 'textSet',
                    title: nextTitle === scene.title ? title : nextTitle,
                    subtitle: nextSubtitle === scene.subtitle ? subtitle : nextSubtitle,
                  });
                }
                setTitleOpen(false);
              }}
            />
          )}
          {state.phase === 'done' && state.result && (
            <DoneScreen
              t={t}
              result={state.result}
              soundtrack={scene.localAudio ? 'local' : templates[scene.templateId].soundtrack ? 'music' : undefined}
              notice={
                history.notSaved && (history.notSaved === 'quota' ? t.historyNotSavedFull : t.historyNotSaved)
              }
              onBack={() => dispatch({ type: 'resultClosed' })}
              onStartOver={startOver}
            />
          )}
          {state.failure && (
            <FailedAlert
              t={t}
              failure={state.failure}
              onRetry={make}
              onClose={() => dispatch({ type: 'failureDismissed' })}
            />
          )}
          {state.phase === 'edit' && leaving && (
            <AlertDialog
              title={t.confirmDiscard}
              // Cancelled, the close button. Left, the home page's pick button.
              home={() => (leaving.isConnected ? leaving : returnTarget('pick'))}
              onCancel={() => setLeaving(null)}
            >
              <div className="grid">
                <button type="button" onClick={() => setLeaving(null)} className={ALERT_ROW}>
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLeaving(null);
                    startOver();
                  }}
                  className={`${ALERT_ROW} font-bold text-danger`}
                >
                  {t.closeEditor}
                </button>
              </div>
            </AlertDialog>
          )}
          {!inProject && <HomeScreenSheet t={t} phase={state.phase} />}
          <Toasts t={t} toasts={state.toasts} onExpire={expireToast} />
        </>
      )}
    </main>
  );
}
