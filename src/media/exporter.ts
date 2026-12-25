import { FPS } from '../core/timeline';
import { renderFrame } from '../render/compositor';
import { type AssetProvider, type Scene, STAGE, type Template } from '../templates/contract';

export const EXPORT_SIZE = { width: 720, height: 1280 } as const;

export type UnsupportedReason = 'insecure-context' | 'no-webcodecs' | 'no-avc';
export type Probe = { ok: true } | { ok: false; reason: UnsupportedReason };

export type ExportOutcome =
  | { kind: 'ok'; blob: Blob; frames: number; durationSec: number }
  | { kind: 'cancelled' }
  | { kind: 'unsupported'; reason: UnsupportedReason };

export type EncoderStage = 'setup' | 'frame' | 'finalize';

export class EncoderError extends Error {
  constructor(
    readonly stage: EncoderStage,
    cause: unknown,
  ) {
    super(`video encoder failed at ${stage}`, { cause });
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

/** One output file. A new attempt needs a new encoder. */
async function openEncoder(canvas: HTMLCanvasElement) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } = await import('mediabunny');
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  // No `fullCodecString`: Mediabunny picks Constrained Baseline on WebKit, where High can stall.
  const source = new CanvasSource(canvas, { codec: 'avc', quality: new Quality('high') });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  return {
    /** Resolves when the encoder can take another frame. */
    add: (timestamp: number, duration: number) => source.add(timestamp, duration),
    async finish() {
      await output.finalize();
      return new Blob([output.target.buffer!], { type: 'video/mp4' });
    },
    cancel: () => output.cancel(),
  };
}

/** Every wait on the encoder goes through here. */
async function encoderCall<T>(stage: EncoderStage, pending: Promise<T>): Promise<T> {
  try {
    return await pending;
  } catch (cause) {
    throw new EncoderError(stage, cause);
  }
}

export async function exportVideo({
  scene,
  tpl,
  assets,
  signal,
  onProgress,
}: {
  scene: Scene;
  tpl: Template;
  assets: AssetProvider;
  signal: AbortSignal;
  onProgress?: (framesDone: number, totalFrames: number) => void;
}): Promise<ExportOutcome> {
  const probe = await probeExport();
  if (!probe.ok) return { kind: 'unsupported', reason: probe.reason };

  await document.fonts.load('400 120px Anton');

  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE.width;
  canvas.height = EXPORT_SIZE.height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const scale = EXPORT_SIZE.width / STAGE.width;
  const total = tpl.frames(scene.photos.length);

  let encoder: Awaited<ReturnType<typeof openEncoder>> | undefined;
  try {
    encoder = await encoderCall('setup', openEncoder(canvas));
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted();
      const lookup = await assets.ensure(tpl.assetsAt(frame, scene), signal);
      renderFrame(ctx, frame, scene, tpl, lookup, scale);
      assets.prefetch?.(tpl.assetsAt(frame + FPS / 2, scene));
      await encoderCall('frame', encoder.add(frame / FPS, 1 / FPS));
      onProgress?.(frame + 1, total);
    }
    const blob = await encoderCall('finalize', encoder.finish());
    signal.throwIfAborted();
    return { kind: 'ok', blob, frames: total, durationSec: total / FPS };
  } catch (error) {
    // Not awaited: a stalled encoder may never settle.
    void encoder?.cancel().catch(() => {});
    if (signal.aborted) return { kind: 'cancelled' };
    throw error;
  }
}
