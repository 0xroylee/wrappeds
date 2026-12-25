import { untilAborted } from '../core/abort';
import { FPS } from '../core/timeline';
import { BitmapCache } from '../media/bitmap-cache';
import { type PhotoId, type Scene, STAGE, type Template, type Tier } from '../templates/contract';
import { renderFrame } from './compositor';

/**
 * `covered`: something is in front, so time stops but the picture stays current.
 * `frozen`: an export is running. Nothing is drawn and no photo stays decoded.
 */
export type Hold = 'none' | 'covered' | 'frozen';

/** Plays a scene on a canvas at half the logical size. Frames may be dropped here; the export drops none. */
export class PreviewPlayer {
  private ctx: CanvasRenderingContext2D;
  private cache: BitmapCache;
  private scene: Scene | null = null;
  private tpl: Template | null = null;
  private frame = 0;
  private playing = true;
  private hold: Hold = 'none';
  /** Changes whenever a draw in flight becomes stale. */
  private generation = 0;
  /** Ends the wait of the draw in flight: a decode that never settles must not stop every later draw. */
  private pending: AbortController | null = null;
  private busy = false;
  private again = false;
  private raf = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    blobOf: (id: PhotoId, tier: Tier) => Blob,
    private onFrame: (frame: number) => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.cache = new BitmapCache(blobOf);
  }

  private get total() {
    return this.scene && this.tpl ? this.tpl.frames(this.scene.photos.length) : 1;
  }

  setScene(scene: Scene, tpl: Template) {
    this.scene = scene;
    this.tpl = tpl;
    this.drop();
    this.cache.retain(new Set(scene.photos.map((photo) => photo.id)));
    this.moveTo(this.frame % this.total);
    this.run();
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    this.run();
  }

  setHold(hold: Hold) {
    if (hold === this.hold) return;
    this.hold = hold;
    if (hold === 'frozen') {
      this.drop();
      // The export decodes its own photos.
      this.cache.clear();
    } else void this.draw();
    this.run();
  }

  seek(frame: number) {
    this.moveTo(Math.min(this.total - 1, Math.max(0, frame)));
    this.run();
  }

  destroy() {
    this.drop();
    this.hold = 'frozen';
    cancelAnimationFrame(this.raf);
    this.cache.clear();
  }

  private drop() {
    this.generation++;
    this.pending?.abort();
  }

  private moveTo(frame: number) {
    this.frame = frame;
    this.onFrame(frame);
    void this.draw();
  }

  /** Restarts the clock from the frame shown now. */
  private run() {
    cancelAnimationFrame(this.raf);
    if (!this.playing || this.hold !== 'none' || !this.scene) return;
    const from = this.frame;
    let startedAt: number | null = null;
    const tick = (now: number) => {
      startedAt ??= now;
      const next = (from + Math.floor(((now - startedAt) * FPS) / 1000)) % this.total;
      if (next !== this.frame) this.moveTo(next);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** One draw at a time, so the cache never drops a bitmap that is about to be drawn. */
  private async draw() {
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    do {
      this.again = false;
      const { scene, tpl, frame, generation } = this;
      if (!scene || !tpl || this.hold === 'frozen' || scene.photos.length === 0) break;
      const pending = (this.pending = new AbortController());
      try {
        // Text measured before its font arrives would differ from the export.
        await untilAborted(document.fonts.load('400 120px Anton'), pending.signal);
        const assets = await this.cache.ensure(tpl.assetsAt(frame, scene), pending.signal);
        if (generation !== this.generation) {
          this.again = true;
          continue;
        }
        renderFrame(this.ctx, frame, scene, tpl, assets, this.canvas.width / STAGE.width);
        this.canvas.dataset.frame = String(frame);
        this.canvas.dataset.template = tpl.id;
        this.cache.prefetch(tpl.assetsAt((frame + FPS / 2) % this.total, scene));
      } catch (error) {
        // Dropped on purpose: go round again with what is current.
        if (pending.signal.aborted) this.again = true;
        else console.error(error);
      }
    } while (this.again);
    this.busy = false;
  }
}
