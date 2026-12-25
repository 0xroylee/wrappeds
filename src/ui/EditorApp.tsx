'use client';

import { useEffect, useRef, useState } from 'react';
import { BRAND, YEAR } from '../config/brand';
import { MAX_PHOTOS, MIN_PHOTOS } from '../core/timeline';
import { dictionaries, type Locale, videoStrings } from '../i18n';
import { exportVideo } from '../media/exporter';
import { loadPhotos } from '../media/photo-pipeline';
import { templates } from '../templates/registry';

type Job =
  | { phase: 'idle' | 'preparing' | 'exporting' | 'unsupported' | 'failed' }
  | { phase: 'done'; url: string };

export default function EditorApp({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const [files, setFiles] = useState<File[]>([]);
  const [job, setJob] = useState<Job>({ phase: 'idle' });
  const [percent, setPercent] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const busy = job.phase === 'preparing' || job.phase === 'exporting';
  const url = job.phase === 'done' ? job.url : null;

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  async function make() {
    const controller = new AbortController();
    abort.current = controller;
    setPercent(0);
    setJob({ phase: 'preparing' });
    let loaded: Awaited<ReturnType<typeof loadPhotos>> | undefined;
    try {
      loaded = await loadPhotos(files);
      setJob({ phase: 'exporting' });
      const tpl = templates.flash;
      const outcome = await exportVideo({
        scene: { templateId: tpl.id, photos: loaded.photos, seed: 1, locale, ...videoStrings(locale) },
        tpl,
        assets: loaded.assets,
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
      loaded?.dispose();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-2 text-sm">
        {t.pick}
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy}
          onChange={(event) => {
            setFiles(Array.from(event.target.files ?? []));
            setJob({ phase: 'idle' });
          }}
        />
      </label>
      {files.length > 0 && <p className="text-sm text-neutral-400">{t.picked.replace('{n}', String(files.length))}</p>}
      <button
        type="button"
        className="rounded-full bg-white px-6 py-3 font-semibold text-black disabled:opacity-40"
        disabled={busy || files.length < MIN_PHOTOS || files.length > MAX_PHOTOS}
        onClick={make}
      >
        {t.make}
      </button>
      <p role="status" className="min-h-6 text-center">
        {job.phase === 'preparing' && t.preparing}
        {job.phase === 'exporting' && t.exporting.replace('{n}', String(percent))}
        {job.phase === 'unsupported' && t.unsupported}
        {job.phase === 'failed' && t.failed}
      </p>
      {url && (
        <a
          className="rounded-full border border-white px-6 py-3 text-center font-semibold"
          href={url}
          download={`${BRAND.toLowerCase()}-${YEAR}.mp4`}
        >
          {t.download}
        </a>
      )}
    </div>
  );
}
