import { useEffect, useRef, useState } from 'react';
import { type Dictionary } from '../../i18n';
import { FPS } from '../../core/timeline';
import { soundtrackFile } from '../../media/soundtrack';
import { blobOfTier } from '../../media/photo-pipeline';
import { type Hold, PreviewPlayer } from '../../render/preview-player';
import { type Scene, STAGE, type Template } from '../../templates/contract';
import type { Photo } from '../editor-state';
import Icon from '../Icon';

/** The video as it will be, with one progress segment per photo, play/pause and a scrubber. */
export default function PreviewCanvas({
  t,
  scene,
  tpl,
  photos,
  hold,
}: {
  t: Dictionary;
  scene: Scene;
  tpl: Template;
  photos: readonly Photo[];
  hold: Hold;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<PreviewPlayer | null>(null);
  const byId = useRef(new Map<string, Photo>());
  const music = useRef<HTMLAudioElement>(null);
  const [audible, setAudible] = useState(false);
  const [loadedTrack, setLoadedTrack] = useState<Template['soundtrack']>();
  const ready = !!tpl.soundtrack && loadedTrack === tpl.soundtrack;
  const scrubber = useRef<HTMLInputElement>(null);
  const segments = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  const total = tpl.frames(photos.length);

  // Effects run in this order, so the player exists before it gets its first scene.
  useEffect(() => {
    const input = scrubber.current!;
    const track = segments.current!;
    const created = new PreviewPlayer(
      canvas.current!,
      (id, tier, sample) => blobOfTier(byId.current.get(id)!, tier, sample),
      (frame, count) => {
        // The player owns progress. Updating the timeline needn't render the React tree.
        const audio = music.current;
        if (audio && !audio.paused && !audio.seeking && Math.abs(audio.currentTime - frame / FPS) > 0.12) {
          audio.currentTime = frame / FPS;
        }
        input.value = String(frame);
        input.style.setProperty('--played', `${(frame / (count - 1)) * 100}%`);
        track.style.setProperty('--photos', String((frame / count) * byId.current.size));
      },
    );
    player.current = created;
    return () => created.destroy();
  }, []);
  useEffect(() => player.current!.setHold(hold), [hold]);
  useEffect(() => {
    byId.current = new Map(photos.map((photo) => [photo.id, photo]));
    player.current!.setScene(scene, tpl);
  }, [scene, tpl, photos]);
  useEffect(() => player.current!.setPlaying(playing), [playing]);

  useEffect(() => {
    const audio = music.current;
    if (!audio || !tpl.soundtrack) return;
    let disposed = false;
    void soundtrackFile(tpl.soundtrack).then(({ url }) => {
      if (disposed) return;
      audio.src = url;
      setLoadedTrack(tpl.soundtrack);
    }).catch(() => { if (!disposed) setLoadedTrack(undefined); });
    return () => {
      disposed = true;
      setLoadedTrack(undefined);
      audio.pause();
    };
  }, [tpl.soundtrack]);

  useEffect(() => {
    const audio = music.current;
    if (!audio) {
      setAudible(false);
      return;
    }
    if (ready && audible && playing && hold === 'none') {
      audio.currentTime = Number(scrubber.current!.value) / FPS;
      void audio.play().catch((error: Error) => {
        if (error.name !== 'AbortError') setAudible(false);
      });
    }
    return () => audio.pause();
  }, [ready, audible, playing, hold, tpl.id]);

  return (
    <>
      <canvas
        ref={canvas}
        data-testid="preview-canvas"
        width={STAGE.width / 2}
        height={STAGE.height / 2}
        onClick={() => setPlaying(!playing)}
        aria-label={t.preview}
        role="img"
        className="size-full cursor-pointer"
      />
      {/* The controls are white and some templates are light, so the top and the bottom are shaded. Softly: the
          picture, and the heading in it, stays visible. The shade is part of the page only: the video has none. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/65 via-black/50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-black/65 via-black/50 to-transparent"
      />
      <div
        aria-hidden="true"
        ref={segments}
        data-testid="segments"
        className="pointer-events-none absolute inset-x-2 top-1 flex gap-0.5 py-0.5"
      >
        {photos.map((photo, i) => (
          <i key={photo.id} className="h-[2.5px] flex-1 overflow-hidden rounded-sm bg-white/30">
            <i
              className="block h-full origin-left bg-white"
              style={{ transform: `scaleX(clamp(0, var(--photos, 0) - ${i}, 1))` }}
            />
          </i>
        ))}
      </div>
      {/* Above the watermark, which stays readable. */}
      <div className="absolute inset-x-2 bottom-6 flex items-center gap-1 pr-3">
        <button
          type="button"
          aria-label={playing ? t.pause : t.play}
          onClick={() => setPlaying(!playing)}
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/40"
        >
          {playing ? (
            <span aria-hidden="true" className="h-3.5 w-3 border-x-4 border-white" />
          ) : (
            <Icon name="play" filled className="size-5" />
          )}
        </button>
        <input
          type="range"
          aria-label={t.scrubber}
          min={0}
          max={total - 1}
          ref={scrubber}
          defaultValue={0}
          onChange={(event) => {
            setPlaying(false);
            player.current!.seek(Number(event.target.value));
          }}
          className="scrubber h-11 min-w-0 flex-1 hover:brightness-125"
        />
        {tpl.soundtrack && (
          <>
            <audio key={tpl.id} ref={music} preload="auto" loop />
            <button
              type="button"
              disabled={!ready}
              aria-label={audible ? t.mute : t.listen}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-black/35 hover:bg-black/55"
              onClick={() => {
                if (!audible) setPlaying(true);
                setAudible(!audible);
              }}
            >
              <Icon name={audible ? 'sound' : 'muted'} className="size-5" />
            </button>
          </>
        )}
      </div>
    </>
  );
}
