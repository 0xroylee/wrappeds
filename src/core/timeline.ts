export const FPS = 30;
export const MIN_FRAMES = 300;
export const MAX_FRAMES = 600;
export const MIN_PHOTOS = 6;
export const MAX_PHOTOS = 30;

export const clampFrames = (frames: number): number => Math.min(MAX_FRAMES, Math.max(MIN_FRAMES, frames));

/** Splits `totalFrames` by weight into whole frames that sum exactly, each at least `minFrames`. */
export function distribute(totalFrames: number, weights: number[], minFrames: number): number[] {
  const spare = totalFrames - weights.length * minFrames;
  if (spare < 0) throw new RangeError(`${totalFrames} frames cannot hold ${weights.length} x ${minFrames}`);
  const sum = weights.reduce((a, b) => a + b, 0);
  let weight = 0;
  let used = 0;
  // Rounding the running total, not each share, keeps the sum exact.
  return weights.map((w) => {
    weight += w;
    const upTo = Math.round((spare * weight) / sum);
    const length = minFrames + upTo - used;
    used = upTo;
    return length;
  });
}

/** A half-open frame range, `[start, end)`. */
export type Segment = { index: number; start: number; end: number };

export function layout(lengths: number[], offset = 0): Segment[] {
  let start = offset;
  return lengths.map((length, index) => {
    const segment = { index, start, end: start + length };
    start = segment.end;
    return segment;
  });
}

/** `local` is the position inside the segment, from 0 up to but not including 1. */
export function locate(segments: Segment[], frame: number): { index: number; local: number } | null {
  const hit = segments.find((s) => frame >= s.start && frame < s.end);
  return hit ? { index: hit.index, local: (frame - hit.start) / (hit.end - hit.start) } : null;
}
