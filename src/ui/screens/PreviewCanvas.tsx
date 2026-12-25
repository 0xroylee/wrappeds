import { useEffect, useRef, useState } from 'react';
import { type Dictionary } from '../../i18n';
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
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const total = tpl.frames(photos.length);
  // How far the video is, counted in photos.
  const played = (frame / total) * photos.length;

  // Effects run in this order, so the player exists before it gets its first scene.
  useEffect(() => {
    const created = new PreviewPlayer(
      canvas.current!,
      (id, tier) => blobOfTier(byId.current.get(id)!, tier),
      setFrame,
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
        data-testid="segments"
        className="pointer-events-none absolute inset-x-2 top-1 flex gap-0.5 py-0.5"
      >
        {photos.map((photo, i) => (
          <i key={photo.id} className="h-[2.5px] flex-1 overflow-hidden rounded-sm bg-white/30">
            <i className="block h-full bg-white" style={{ width: `${Math.min(1, Math.max(0, played - i)) * 100}%` }} />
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
          value={Math.min(frame, total - 1)}
          onChange={(event) => {
            setPlaying(false);
            player.current!.seek(Number(event.target.value));
          }}
          className="scrubber h-11 min-w-0 flex-1 hover:brightness-125"
          style={{ '--played': `${(Math.min(frame, total - 1) / (total - 1)) * 100}%` } as React.CSSProperties}
        />
      </div>
    </>
  );
}
