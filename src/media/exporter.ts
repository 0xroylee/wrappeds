import { FPS } from '../core/timeline';
import { renderFrame } from '../render/compositor';
import { type AssetProvider, type Scene, STAGE, type Template } from '../templates/contract';
import { detectFullRange, labelColorRange } from './color-range';
import { EXPORT_SIZE, openEncoder } from './encoder';

export type UnsupportedReason = 'insecure-context' | 'no-webcodecs' | 'no-avc';
export type Probe = { ok: true } | { ok: false; reason: UnsupportedReason };

export type ExportOutcome =
  | { kind: 'ok'; blob: Blob; frames: number; durationSec: number }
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

export async function probeExport(): Promise<Probe> {
  if (!window.isSecureContext) return { ok: false, reason: 'insecure-context' };
  if (typeof VideoEncoder === 'undefined') return { ok: false, reason: 'no-webcodecs' };
  const { canEncodeVideo, Quality } = await import('mediabunny');
  const ok = await canEncodeVideo('avc', { ...EXPORT_SIZE, quality: new Quality('high'), frameRate: FPS });
  return ok ? { ok: true } : { ok: false, reason: 'no-avc' };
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
  const total = tpl.frames(scene.photos.length);

  let encoder: Awaited<ReturnType<typeof openEncoder>> | undefined;
  try {
    const opening = openEncoder(canvas, (_packet, meta) => labelColorRange(meta, fullRange));
    encoder = await encoderCall('setup', opening, signal);
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted();
      const lookup = await assets.ensure(tpl.assetsAt(frame, scene), signal);
      renderFrame(ctx, frame, scene, tpl, lookup, scale);
      assets.prefetch?.(tpl.assetsAt(frame + FPS / 2, scene));
      await encoderCall('frame', encoder.add(frame / FPS, 1 / FPS), signal);
      onProgress?.(frame + 1, total);
    }
    const blob = await encoderCall('finalize', encoder.finish(), signal);
    return { kind: 'ok' as const, blob, frames: total, durationSec: total / FPS };
  } catch (error) {
    // Not awaited: a stalled encoder may never settle.
    void encoder?.cancel().catch(() => {});
    throw error;
  }
}

export async function exportVideo(request: ExportRequest): Promise<ExportOutcome> {
  const probe = await probeExport();
  if (!probe.ok) return { kind: 'unsupported', reason: probe.reason };

  await document.fonts.load('400 120px Anton');
  const fullRange = await detectFullRange();

  for (let attempt = 1; ; attempt++) {
    try {
      request.signal.throwIfAborted();
      return await encodeOnce(request, fullRange);
    } catch (error) {
      if (request.signal.aborted) return { kind: 'cancelled' };
      // A stall gets one more try with a fresh encoder.
      if (attempt > 1 || !(error instanceof EncoderError && error.stalled)) throw error;
      console.warn(error.message, '- retrying');
    }
  }
}
