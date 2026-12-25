'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BRAND, YEAR } from '../config/brand';
import { MAX_PHOTOS } from '../core/timeline';
import { dictionaries, fill, type Locale, videoStrings } from '../i18n';
import { BitmapCache } from '../media/bitmap-cache';
import { exportVideo } from '../media/exporter';
import { ingestFiles } from '../media/photo-pipeline';
import { templates } from '../templates/registry';
import { initialState, reducer } from './editor-state';
import EditorScreen from './screens/EditorScreen';
import HomeScreen from './screens/HomeScreen';
import PhotoSheet from './screens/PhotoSheet';
import PreparingScreen from './screens/PreparingScreen';
import Toasts from './Toasts';

type Job = { phase: 'idle' | 'exporting' | 'unsupported' | 'failed' } | { phase: 'done'; url: string };

export default function AppShell({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [job, setJob] = useState<Job>({ phase: 'idle' });
  const [percent, setPercent] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const reading = useRef<AbortController | null>(null);
  const exporting = useRef<AbortController | null>(null);
  const url = job.phase === 'done' ? job.url : null;

  useEffect(() => {
    // The root layout is shared, so the /zh-cn document language is set here.
    document.documentElement.lang = locale;
    setReady(true);
    return () => {
      reading.current?.abort();
      exporting.current?.abort();
    };
  }, [locale]);
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  const pick = () => input.current?.click();
  const expireToast = useCallback((id: number) => dispatch({ type: 'toastExpired', id }), []);

  async function addFiles(files: File[]) {
    if (files.length === 0 || reading.current) return;
    const controller = new AbortController();
    reading.current = controller;
    const existingCount = state.photos.length;
    setSheetOpen(false);
    setJob({ phase: 'idle' });
    dispatch({ type: 'ingestStarted', total: Math.min(files.length, MAX_PHOTOS - existingCount) });
    try {
      const { failed, truncated } = await ingestFiles(files, {
        existingCount,
        signal: controller.signal,
        onProgress: (done, _total, asset) => {
          const photo = asset && { ...asset, thumb: URL.createObjectURL(asset.small) };
          dispatch({ type: 'photoRead', done, photo });
        },
      });
      dispatch({ type: 'ingestFinished', failed: failed.length, truncated });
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

  function remove(id: string) {
    const photo = state.photos.find((p) => p.id === id);
    if (photo) URL.revokeObjectURL(photo.thumb);
    setJob({ phase: 'idle' });
    dispatch({ type: 'removed', id });
  }

  async function make() {
    if (exporting.current) return;
    const controller = new AbortController();
    exporting.current = controller;
    setPercent(0);
    setJob({ phase: 'exporting' });
    const byId = new Map(state.photos.map((photo) => [photo.id, photo]));
    const assets = new BitmapCache((id, tier) => byId.get(id)![tier === 'L' ? 'large' : 'small']);
    try {
      const tpl = templates.flash;
      const photos = state.photos.map(({ id, width, height }) => ({
        id,
        aspect: width / height,
        caption: '',
        takenAt: null,
      }));
      const outcome = await exportVideo({
        scene: { templateId: tpl.id, photos, seed: 1, locale, ...videoStrings(locale) },
        tpl,
        assets,
        signal: controller.signal,
        // The last 5% belongs to writing the file.
        onProgress: (done, total) => setPercent(Math.floor((done / total) * 95)),
      });
      if (outcome.kind === 'ok') setJob({ phase: 'done', url: URL.createObjectURL(outcome.blob) });
      else setJob({ phase: outcome.kind === 'unsupported' ? 'unsupported' : 'idle' });
    } catch (error) {
      console.error(error);
      setJob({ phase: 'failed' });
    } finally {
      assets.clear();
      exporting.current = null;
    }
  }

  // Photos being added count after the ones already there.
  const before = state.photos.length;

  return (
    <main lang={locale}>
      {ready && (
        <input
          ref={input}
          type="file"
          accept="image/*"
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

      {state.phase === 'home' && <HomeScreen t={t} locale={locale} ready={ready} onPick={pick} />}
      {state.phase === 'preparing' && (
        <PreparingScreen
          t={t}
          photos={[...state.photos, ...state.incoming]}
          done={before + state.progress.done}
          total={before + state.progress.total}
          onCancel={cancelReading}
        />
      )}
      {state.phase === 'edit' && (
        <EditorScreen
          t={t}
          photos={state.photos}
          onAdd={pick}
          onOpenPhotos={() => setSheetOpen(true)}
          onMake={make}
          status={
            <div className="shrink-0 text-center">
              <p role="status">
                {job.phase === 'exporting' && fill(t.exporting, percent)}
                {job.phase === 'unsupported' && t.unsupported}
                {job.phase === 'failed' && t.failed}
              </p>
              {url && (
                <a
                  className="block rounded-full border border-white px-6 py-3 font-semibold"
                  href={url}
                  download={`${BRAND.toLowerCase()}-${YEAR}.mp4`}
                >
                  {t.download}
                </a>
              )}
            </div>
          }
        />
      )}
      {state.phase === 'edit' && sheetOpen && (
        <PhotoSheet t={t} photos={state.photos} onAdd={pick} onRemove={remove} onClose={() => setSheetOpen(false)} />
      )}
      <Toasts t={t} toasts={state.toasts} onExpire={expireToast} />
    </main>
  );
}
