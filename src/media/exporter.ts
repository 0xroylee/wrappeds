import { untilAborted } from '../core/abort';
import { EXPORT_SIZE } from '../core/export-size';
import { soundtrackFor } from '../templates/adjustments';
import { FPS } from '../core/timeline';
import { assetSchedule } from '../render/asset-schedule';
import { renderFrame } from '../render/compositor';
import { type AssetProvider, type Scene, STAGE, type Template } from '../templates/contract';
import { detectFullRange, labelColorRange } from './color-range';
import { discardEncoder, openEncoder } from './encoder';

/** `load-failed` says nothing about the browser: a part of the page did not arrive, and a reload may bring it. */
export type UnsupportedReason = 'insecure-context' | 'no-webcodecs' | 'old-browser' | 'load-failed' | 'no-avc';
export type Probe = { ok: true } | { ok: false; reason: UnsupportedReason };

export type ExportOutcome =
  | { kind: 'ok'; blob: Blob; durationSec: number }
  | { kind: 'cancelled' }
  | { kind: 'unsupported'; reason: UnsupportedReason };

export type EncoderStage = 'setup' | 'frame' | 'finalize';

/** How long one call to the encoder may take before it counts as stalled. */
const STALL_MS: Record<EncoderStage, number> = { setup: 15_000, frame: 15_000, finalize: 30_000 };

export class EncoderError extends Error {
  constructor(
    readonly stage: EncoderStage,
    cause: unknown,
    readonly stalled: boolean,
  ) {
    super(`video encoder ${stalled ? 'stalled' : 'failed'} at ${stage}`, { cause });
    this.name = 'EncoderError';
  }
}

/** What the code and its styles need beyond WebCodecs. Chrome 111 and Safari 16.4 have all of it. */
const hasNeededFeatures = () =>
  typeof Array.prototype.findLast === 'function' &&
  typeof AbortSignal.prototype.throwIfAborted === 'function' &&
  typeof CanvasRenderingContext2D.prototype.roundRect === 'function' &&
  'inert' in HTMLElement.prototype &&
  typeof Intl.Segmenter === 'function' &&
  CSS.supports('color', 'color-mix(in oklab, red, blue)');

/** Never rejects. */
export async function probeExport(): Promise<Probe> {
  try {
    if (!window.isSecureContext) return { ok: false, reason: 'insecure-context' };
    if (typeof VideoEncoder === 'undefined') return { ok: false, reason: 'no-webcodecs' };
    if (!hasNeededFeatures()) return { ok: false, reason: 'old-browser' };
    const library = await import('mediabunny').catch((error: unknown) => void console.warn(error));
    if (!library) return { ok: false, reason: 'load-failed' };
    const { canEncodeVideo, Quality } = library;
    const ok = await canEncodeVideo('avc', { ...EXPORT_SIZE, quality: new Quality('high'), frameRate: FPS });
    return ok ? { ok: true } : { ok: false, reason: 'no-avc' };
  } catch (error) {
    // The browser threw when asked. No video can be made here.
    console.warn(error);
    return { ok: false, reason: 'no-avc' };
  }
}

const STALLED = new Error('the encoder stopped answering');

/**
 * Every wait on the encoder goes through here. A hung encoder never settles its own promise, so the wait
 * races the cancel signal and a timeout.
 */
function encoderCall<T>(stage: EncoderStage, pending: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const settle = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    };
    const fail = (cause: unknown) => {
      settle();
      reject(signal.aborted ? signal.reason : new EncoderError(stage, cause, cause === STALLED));
    };
    const onAbort = () => fail(signal.reason);
    const timer = setTimeout(() => fail(STALLED), STALL_MS[stage]);
    signal.addEventListener('abort', onAbort);
    pending.then((value) => {
      settle();
      resolve(value);
    }, fail);
    if (signal.aborted) onAbort();
  });
}

type ExportRequest = {
  scene: Scene;
  tpl: Template;
  assets: AssetProvider;
  signal: AbortSignal;
  onProgress?: (framesDone: number, totalFrames: number) => void;
};

/** One run over every frame, with its own canvas and encoder. */
async function encodeOnce({ scene, tpl, assets, signal, onProgress }: ExportRequest, fullRange: boolean | null) {
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE.width;
  canvas.height = EXPORT_SIZE.height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const scale = EXPORT_SIZE.width / STAGE.width;
  const schedule = assetSchedule(tpl, scene, false);
  const { total } = schedule;

  const opening = openEncoder(canvas, (_packet, meta) => labelColorRange(meta, fullRange), soundtrackFor(tpl, scene.adjustment), scene.adjustment?.speed);
  try {
    const encoder = await encoderCall('setup', opening, signal);
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted();
      const lookup = await assets.ensure(schedule.at(frame), signal);
      renderFrame(ctx, frame, scene, tpl, lookup, scale);
      assets.prefetch?.(schedule.upcoming(frame));
      await encoderCall('frame', encoder.add(frame / FPS, 1 / FPS), signal);
      onProgress?.(frame + 1, total);
    }
    const blob = await encoderCall('finalize', encoder.finish(), signal);
    return { kind: 'ok' as const, blob, durationSec: total / FPS };
  } catch (error) {
    // Also when the setup wait gave up, before the encoder arrived.
    discardEncoder(opening);
    throw error;
  }
}

/** Every wait in here races the cancel signal, so a cancelled job always ends. */
export async function exportVideo(request: ExportRequest): Promise<ExportOutcome> {
  const { signal } = request;
  try {
    const probe = await untilAborted(probeExport(), signal);
    if (!probe.ok) return { kind: 'unsupported', reason: probe.reason };
    await untilAborted(document.fonts.load('400 120px Anton'), signal);

    for (let attempt = 1; ; attempt++) {
      try {
        // Inside the loop: an answer the first attempt did not get is asked for again.
        return await encodeOnce(request, await detectFullRange(signal));
      } catch (error) {
        // A stall gets one more try with a fresh encoder.
        if (signal.aborted || attempt > 1 || !(error instanceof EncoderError && error.stalled)) throw error;
        console.warn(error.message, '- retrying');
      }
    }
  } catch (error) {
    if (signal.aborted) return { kind: 'cancelled' };
    throw error;
  }
}
