import { FPS } from '../core/timeline';

export const EXPORT_SIZE = { width: 720, height: 1280 } as const;

/** One output file from one canvas. A new attempt needs a new encoder. */
export async function openEncoder(
  canvas: HTMLCanvasElement,
  onPacket: (packet: import('mediabunny').EncodedPacket, meta: EncodedVideoChunkMetadata | undefined) => void,
) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } = await import('mediabunny');
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  // No `fullCodecString`: Mediabunny picks Constrained Baseline on WebKit, where High can stall.
  // `onPacket` runs before the muxer reads `meta`.
  const source = new CanvasSource(canvas, { codec: 'avc', quality: new Quality('high'), onEncodedPacket: onPacket });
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
