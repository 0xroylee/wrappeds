import { chromium, type Page } from '@playwright/test';
import { BufferSource, Input, MP4 } from 'mediabunny';

/** Reads the container in Node. No decoding, so no WebCodecs is needed. */
export async function probeMp4(bytes: Buffer) {
  const input = new Input({ source: new BufferSource(bytes), formats: [MP4] });
  const video = (await input.getPrimaryVideoTrack())!;
  return {
    codec: await video.getCodec(),
    codecString: await video.getCodecParameterString(),
    fullRange: (await video.getColorSpace()).fullRange,
    colorSpace: await video.getColorSpace(),
    width: await video.getDisplayWidth(),
    height: await video.getDisplayHeight(),
    durationSec: await input.computeDuration(),
    frames: (await video.computePacketStats()).packetCount,
    audio: await input.getPrimaryAudioTrack(),
  };
}

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Decodes frames with the browser's own decoder and returns, for each timestamp,
 * the luminance spread and mean colour of each box.
 */
export async function sampleFrames(page: Page, videoUrl: string, timestamps: number[], boxes: Record<string, Box>) {
  const moduleUrl = '/__test/mediabunny.mjs';
  await page.route(`**${moduleUrl}`, (route) =>
    route.fulfill({ path: 'node_modules/mediabunny/dist/bundles/mediabunny.min.mjs', contentType: 'text/javascript' }),
  );
  return page.evaluate(
    async ({ moduleUrl, videoUrl, timestamps, boxes }) => {
      const mb: typeof import('mediabunny') = await import(moduleUrl);
      const blob = await (await fetch(videoUrl)).blob();
      const input = new mb.Input({ source: new mb.BlobSource(blob), formats: [mb.MP4] });
      const sink = new mb.CanvasSink((await input.getPrimaryVideoTrack())!);
      const frames: Record<string, { stddev: number; rgb: number[] }>[] = [];
      for (const timestamp of timestamps) {
        const { canvas } = (await sink.getCanvas(timestamp))!;
        const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
        const stats = Object.entries(boxes).map(([name, box]) => {
          const { data } = ctx.getImageData(box.x, box.y, box.width, box.height);
          const count = data.length / 4;
          const rgb = [0, 0, 0];
          let sum = 0;
          let squares = 0;
          for (let i = 0; i < data.length; i += 4) {
            const luma = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
            sum += luma;
            squares += luma * luma;
            for (let c = 0; c < 3; c++) rgb[c]! += data[i + c]! / count;
          }
          const stddev = Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2));
          return [name, { stddev, rgb: rgb.map(Math.round) }];
        });
        frames.push(Object.fromEntries(stats));
      }
      return frames;
    },
    { moduleUrl, videoUrl, timestamps, boxes },
  );
}

/**
 * Samples a file the way a player that obeys the container's colour description shows it.
 * Chromium does; WebKit's decoder ignores that box, so it cannot tell a wrong label from a right one.
 */
export async function sampleInChromium(
  baseURL: string,
  bytes: Buffer,
  timestamps: number[],
  boxes: Record<string, Box>,
) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    await page.route('**/__test/video.mp4', (route) => route.fulfill({ body: bytes, contentType: 'video/mp4' }));
    await page.goto('/');
    return await sampleFrames(page, '/__test/video.mp4', timestamps, boxes);
  } finally {
    await browser.close();
  }
}
