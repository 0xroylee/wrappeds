import { untilAborted } from '../core/abort';
import { MAX_PHOTOS } from '../core/timeline';

/** Long edge of the two JPEG tiers kept for each photo. */
const LARGE_EDGE = 1600;
const SMALL_EDGE = 480;
const JPEG_QUALITY = 0.9;

export type PhotoAsset = { id: string; name: string; width: number; height: number; large: Blob; small: Blob };

export class PhotoDecodeError extends Error {
  constructor(
    readonly fileName: string,
    cause: unknown,
  ) {
    super(`cannot read ${fileName}`, { cause });
    this.name = 'PhotoDecodeError';
  }
}

/** The photos themselves arrive one by one through `onProgress`. */
export type IngestResult = { failed: PhotoDecodeError[]; truncated: number };

type Decoded = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function decode(file: File): Promise<Decoded> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  } catch {
    // Some formats open in <img> only.
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('the image has no size');
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  }
}

/** Never upscales. Transparent areas become white, because JPEG has no alpha. */
function shrink(source: CanvasImageSource, width: number, height: number, maxEdge: number) {
  const ratio = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('cannot write JPEG'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });

async function toAsset(file: File): Promise<PhotoAsset> {
  const full = await decode(file);
  let large: HTMLCanvasElement;
  try {
    large = shrink(full.source, full.width, full.height, LARGE_EDGE);
  } finally {
    // The full-size decode is the biggest allocation, so it goes first.
    full.release();
  }
  const small = shrink(large, large.width, large.height, SMALL_EDGE);
  try {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      width: large.width,
      height: large.height,
      large: await toJpeg(large),
      small: await toJpeg(small),
    };
  } finally {
    // iOS counts canvas memory until the canvas is emptied.
    large.width = large.height = small.width = small.height = 0;
  }
}

/**
 * Reads photos one at a time, in the order picked. A file that cannot be read is reported and skipped.
 * Throws the signal's reason on abort.
 */
export async function ingestFiles(
  files: readonly File[],
  {
    existingCount,
    signal,
    onProgress,
  }: {
    existingCount: number;
    signal: AbortSignal;
    onProgress?: (done: number, total: number, added: PhotoAsset | null) => void;
  },
): Promise<IngestResult> {
  const batch = files.slice(0, Math.max(0, MAX_PHOTOS - existingCount));
  const result: IngestResult = { failed: [], truncated: files.length - batch.length };
  for (const [index, file] of batch.entries()) {
    signal.throwIfAborted();
    let asset: PhotoAsset | null = null;
    try {
      // A decode may never settle, so cancel does not wait for it.
      asset = await untilAborted(toAsset(file), signal);
    } catch (error) {
      result.failed.push(new PhotoDecodeError(file.name, error));
    }
    signal.throwIfAborted();
    onProgress?.(index + 1, batch.length, asset);
  }
  return result;
}
