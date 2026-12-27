import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type Dictionary } from '../../i18n';
import { FPS, MAX_PHOTOS } from '../../core/timeline';
import { soundtrackFile } from '../../media/soundtrack';
import { blobOfTier, type PhotoAsset } from '../../media/photo-pipeline';
import { type Hold, PreviewPlayer } from '../../render/preview-player';
import { type Scene, STAGE, type Template } from '../../templates/contract';
import { representativeFrame } from '../../templates/adjustments';
import Icon from '../Icon';
import css from './editor.module.css';

const clock = (n: number) => '0:' + String(n).padStart(2, '0');

/** The video as it will be, with one progress segment per photo, play/pause and a scrubber. */
export default function PreviewCanvas({
  t,
  scene,
  tpl,
  photos,
  hold,
  onCompare,
  onSwipe,
}: {
  t: Dictionary;
  scene: Scene;
  tpl: Template;
  photos: readonly PhotoAsset[];
  hold: Hold;
  onCompare?: (original: boolean) => void;
  onSwipe?: (step: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<PreviewPlayer | null>(null);
  const byId = useRef(new Map<string, PhotoAsset>());
  const music = useRef<HTMLAudioElement>(null);
  const [audible, setAudible] = useState(false);
  const [loadedTrack, setLoadedTrack] = useState<Template['soundtrack'] | Scene['localAudio']>();
  const trackName = scene.localAudio ?? tpl.soundtrack;
  const localSettings = scene.localAudio ? scene.adjustment : undefined;
  const { speed: localSpeed = 100, countdown, celebration } = localSettings ?? {};
  const ready = !!trackName && loadedTrack === trackName;
  const scrubber = useRef<HTMLInputElement>(null);
  const segments = useRef<HTMLDivElement>(null);
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)'));
  const [playing, setPlaying] = useState(() => !reduced.matches);
  const previousId = useRef<Template['id'] | undefined>(undefined);
  useEffect(() => {
    const changed = () => { if (reduced.matches) setPlaying(false); };
    reduced.addEventListener('change', changed);
    return () => reduced.removeEventListener('change', changed);
  }, [reduced]);
  const paused = useEffectEvent(() => !playing);
  const time = useRef<HTMLTimeElement>(null);
  const speed = (scene.adjustment?.speed ?? 100) / 100;
  // A user-selected file is already rendered at the requested speed.
  const audioSpeed = scene.localAudio ? 1 : speed;
  const playback = useRef({ speed, audioSpeed, frame: 0, total: 0 });
  const gesture = useRef<{ x: number; y: number; start: number; timer: number; comparing: boolean } | null>(null);
  useEffect(() => () => window.clearTimeout(gesture.current?.timer), []);
  const cancel = () => {
    const touch = gesture.current;
    gesture.current = null;
    window.clearTimeout(touch?.timer);
    if (touch?.comparing) onCompare?.(false);
  };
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
        const current = playback.current;
        current.frame = frame;
        current.total = count;
        const elapsed = clock(Math.floor(frame / FPS)) + ' / ' + clock(Math.round(count / FPS));
        if (time.current && time.current.textContent !== elapsed) time.current.textContent = elapsed;
        const sourceTime = frame * current.audioSpeed / FPS;
        const audio = music.current;
        if (audio && !audio.paused && !audio.seeking && Math.abs(audio.currentTime - sourceTime) > 0.12) {
          audio.currentTime = sourceTime;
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
    const previous = playback.current;
    const changed = previousId.current !== tpl.id;
    previousId.current = tpl.id;
    // On a speed change keep the same shot, including during press-to-compare.
    let target: number | undefined;
    if (changed && reduced.matches && paused()) target = representativeFrame(tpl.id, scene.adjustment?.speed);
    else if (previous.speed !== speed && previous.total > 1)
      target = Math.round(previous.frame * (total - 1) / (previous.total - 1));
    previous.speed = speed;
    previous.audioSpeed = audioSpeed;
    player.current!.setScene(scene, tpl);
    if (target !== undefined) player.current!.seek(target);
  }, [scene, tpl, photos, speed, audioSpeed, total, reduced]);
  useEffect(() => player.current!.setPlaying(playing), [playing]);

  useEffect(() => {
    const audio = music.current;
    if (!audio || !trackName) return;
    let disposed = false;
    let localUrl: string | undefined;
    const source = typeof trackName === 'string' ? soundtrackFile(trackName) : trackName.mix({ speed: localSpeed, countdown, celebration });
    void source.then(result => {
      if (disposed) return;
      audio.src = result instanceof Blob ? (localUrl = URL.createObjectURL(result)) : result.url;
      setLoadedTrack(trackName);
    }).catch(() => { if (!disposed) setLoadedTrack(undefined); });
    return () => {
      disposed = true;
      setLoadedTrack(undefined);
      audio.pause();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [trackName, localSpeed, countdown, celebration]);

  useEffect(() => {
    const audio = music.current;
    if (!audio) {
      setAudible(false);
      return;
    }
    if (ready && audible && playing && hold === 'none') {
      audio.preservesPitch = true;
      audio.playbackRate = audioSpeed;
      audio.currentTime = Number(scrubber.current!.value) * audioSpeed / FPS;
      void audio.play().catch((error: Error) => {
        if (error.name !== 'AbortError') setAudible(false);
      });
    }
    return () => audio.pause();
  }, [ready, audible, playing, hold, tpl.id, trackName, audioSpeed]);

  return (
    <>
      <canvas
        ref={canvas}
        data-testid="preview-canvas"
        width={STAGE.width / 2}
        height={STAGE.height / 2}
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const timer = window.setTimeout(() => {
            if (!gesture.current) return;
            gesture.current.comparing = true;
            onCompare?.(true);
          }, 220);
          gesture.current = { x: e.clientX, y: e.clientY, start: e.timeStamp, timer, comparing: false };
        }}
        onPointerMove={e => {
          const touch = gesture.current;
          if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) window.clearTimeout(touch.timer);
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerUp={e => {
          const touch = gesture.current;
          cancel();
          if (!touch || touch.comparing) return;
          const dx = Math.abs(e.clientX - touch.x);
          const dy = Math.abs(e.clientY - touch.y);
          const elapsed = e.timeStamp - touch.start;
          if (Math.hypot(dx, dy) < 8 && elapsed < 220) setPlaying(p => !p);
          else if (dx > dy && dx > 8 && (dx > e.currentTarget.clientWidth * 0.2 || dx > elapsed * 0.4))
            onSwipe?.(e.clientX < touch.x ? 1 : -1);
        }}
        aria-label={t.preview}
        role="img"
        className="size-full cursor-pointer touch-pan-y select-none"
      />
      <div
        aria-hidden="true"
        ref={segments}
        data-testid="segments"
        className={css.segments} style={photos.length > MAX_PHOTOS ? {gap: 0} : undefined}
      >
        {photos.map((photo, i) => (
          <i key={photo.id} className="h-0.5 flex-1 overflow-hidden rounded-[1px] bg-white/35">
            <i
              className="block h-full origin-left bg-white"
              style={{ transform: `scaleX(clamp(0, var(--photos, 0) - ${i}, 1))` }}
            />
          </i>
        ))}
      </div>
      {/* Above the watermark, which stays readable. */}
      <div className={css.transport}>
        <button
          type="button"
          aria-label={playing ? t.pause : t.play}
          onClick={() => setPlaying(!playing)}
          className="grid size-11 shrink-0 place-items-center rounded-full"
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
          className={css.seek}
        />
        <time ref={time} />
        {trackName && (
          <>
            <audio key={tpl.id} ref={music} preload="auto" loop />
            <button
              type="button"
              disabled={!ready}
              aria-label={audible ? t.mute : t.listen}
              className="grid size-11 shrink-0 place-items-center rounded-full"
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
