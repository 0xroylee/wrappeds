import { useLayoutEffect, useRef } from 'react';
import type { Locale } from '../../i18n';
import { PreviewPlayer } from '../../render/preview-player';
import { STAGE, type Template } from '../../templates/contract';
import { loadSamples, posterFrame, sampleScene } from '../sample-photos';

export default function TemplatePreview({
  tpl, locale, mode, size, paused = false, onProgress, onEnd, className,
}: {
  tpl: Template;
  locale: Locale;
  mode: 'off' | 'still' | 'play';
  size: 'card' | 'story';
  paused?: boolean;
  onProgress?: (frame: number, total: number) => void;
  onEnd?: () => void;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onProgress, onEnd });
  const shouldPause = useRef(paused);
  const syncPlaying = useRef<() => void>(null);
  const divisor = size === 'card' ? 3 : 2;

  useLayoutEffect(() => {
    callbacks.current = { onProgress, onEnd };
  }, [onProgress, onEnd]);

  useLayoutEffect(() => {
    shouldPause.current = paused;
    syncPlaying.current?.();
  }, [paused]);

  useLayoutEffect(() => {
    const node = canvas.current!;
    delete node.dataset.live;
    delete node.dataset.frame;
    delete node.dataset.template;
  }, [tpl, locale, size]);

  useLayoutEffect(() => {
    if (mode === 'off') return;
    const node = canvas.current!;
    let disposed = false;
    let player: PreviewPlayer | undefined;
    let started = false;
    let ended = false;
    let previous = -1;
    const update = () => player?.setPlaying(mode === 'play' && started && !(ended && callbacks.current.onEnd) && !shouldPause.current && !document.hidden);
    syncPlaying.current = update;
    document.addEventListener('visibilitychange', update);

    void loadSamples(tpl.id).then((blobs) => {
      if (disposed) return;
      const scene = sampleScene(tpl.id, locale);
      const total = tpl.frames(scene.photos.length);
      const poster = posterFrame(tpl);
      player = new PreviewPlayer(node, (id) => blobs.get(id)!, () => {}, (frame) => {
        if (mode === 'still' && frame !== poster) return;
        node.dataset.live = '';
        if (mode === 'still') {
          // Let draw finish its prefetch before freeing the cache.
          queueMicrotask(() => {
            player?.destroy();
            player = undefined;
          });
          return;
        }
        if (!started) {
          started = true;
          update();
        }
        callbacks.current.onProgress?.(frame, total);
        // WebKit can deliver a slightly earlier frame during startup. Only a jump
        // from the second half to the first signals a loop past a skipped final frame.
        if (!ended && (frame >= total - 1 || (previous > total / 2 && frame < total / 2))) {
          ended = true;
          if (callbacks.current.onEnd) {
            update();
            callbacks.current.onEnd();
          }
        }
        previous = frame;
      });
      player.setPlaying(false);
      player.setScene(scene, tpl);
      player.seek(mode === 'still' ? poster : 0);
    }, () => {
      if (!disposed) delete node.dataset.live;
    });

    return () => {
      disposed = true;
      player?.destroy();
      document.removeEventListener('visibilitychange', update);
      syncPlaying.current = null;
    };
  }, [tpl, locale, mode, size]);

  return (
    <canvas
      ref={canvas}
      width={STAGE.width / divisor}
      height={STAGE.height / divisor}
      aria-hidden="true"
      className={`pointer-events-none opacity-0 data-live:opacity-100 motion-safe:transition-opacity motion-safe:duration-200 ${className ?? ''}`}
    />
  );
}
