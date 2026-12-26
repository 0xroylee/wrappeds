import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { EIGHT, makeMany, makePhotos, pickPhotos } from './fixtures/photos';
import { probeMp4, sampleFrames, scanVideo } from './helpers/mp4';

/**
 * What each offered template does, read from the file a person downloads. The limits were measured on 8 photos.
 * - `frames`: the length, at 30 frames a second.
 * - `golden`: the frames compared with the committed reference pictures.
 * - `plain`: frames with the same plain background in both bottom corners, so only the watermark can make one busy.
 * - `blank`: the frames that show nothing but the watermark, by design.
 * - `still`: the most frames the picture may stand unchanged.
 */
const TEMPLATES = [
  // The longest rest is the last picture's: 25 frames. Any other is 19.
  { id: 'nest', name: '畫中畫', frames: 333, golden: [40, 151, 200, 325], plain: [40, 200], blank: [], still: 30 },
  // The finished page is held for the last 53 frames. Before it nothing stands for more than 3.
  { id: 'pairs', name: '雙月格', frames: 300, golden: [10, 150, 290], plain: [10, 150, 290], blank: [], still: 60 },
  // Starts on a white page, goes white once between the spiral and the pile, and holds the full pile for 35 frames.
  { id: 'pile', name: '照片堆', frames: 300, golden: [30, 150, 295], plain: [8], blank: [0, 1, 2, 3, 4, 54], still: 40 },
  // The last shot is the longest: 21 frames.
  { id: 'rollover', name: '跨年', frames: 300, golden: [10, 75, 290], plain: [10, 150, 290], blank: [], still: 25 },
  // A sticker a beat, so never longer than 9 frames.
  { id: 'sticker', name: '貼紙', frames: 300, golden: [10, 150, 290], plain: [10, 150, 290], blank: [], still: 12 },
] as const;

const NAMES = TEMPLATES.map(({ name }) => name);
const choose = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/**
 * A new video takes a random seed, which moves the insets of 畫中畫 and sizes the stickers of 貼紙. The reference
 * pictures need the same one every time.
 */
const fixSeed = (page: Page) =>
  page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (<T extends ArrayBufferView<ArrayBuffer>>(array: T) => {
      if (!(array instanceof Uint32Array) || array.length !== 1) return random(array);
      array[0] = 2026;
      return array;
    }) as typeof crypto.getRandomValues;
  });

/** Makes the video, and gives the link that downloads it. */
async function make(page: Page) {
  await page.getByRole('button', { name: '製作影片' }).click();
  const link = page.getByRole('link', { name: '下載影片檔' });
  await expect(link).toBeVisible({ timeout: 90_000 });
  return link;
}

for (const { id, name, frames, golden, plain, blank, still } of TEMPLATES) {
  test(`${id}: the downloaded video is complete, moves, shows every photo and looks as before`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await fixSeed(page);

    await page.goto('/');
    await pickPhotos(page, await makePhotos(page, EIGHT));
    await choose(page, name);
    await expect(page.getByTestId('preview-canvas')).toHaveAttribute('data-template', id);
    const link = await make(page);
    const downloading = page.waitForEvent('download');
    await link.click();
    const file = testInfo.outputPath(`${id}.mp4`);
    await (await downloading).saveAs(file);
    const bytes = await readFile(file);

    const video = await probeMp4(bytes);
    expect(video.codec).toBe('avc');
    expect([video.width, video.height]).toEqual([720, 1280]);
    expect(Math.abs(video.durationSec - frames / 30)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(video.frames - frames)).toBeLessThanOrEqual(1);
    expect(video.audio).toBeNull();
    expect(bytes.length).toBeLessThan(20 * 1024 * 1024);
    // Checked here: decoding below loads a second Mediabunny into the page, which says so loudly.
    expect(errors).toEqual([]);

    const url = (await link.getAttribute('href'))!;
    const samples = await sampleFrames(
      page,
      url,
      plain.map((frame) => (frame + 0.5) / 30),
      {
        watermark: { x: 460, y: 1238, width: 240, height: 28 },
        opposite: { x: 20, y: 1238, width: 240, height: 28 },
      },
    );
    for (const [i, sample] of samples.entries()) {
      expect(sample.opposite!.stddev, `frame ${plain[i]}`).toBeLessThan(4);
      expect(sample.watermark!.stddev, `frame ${plain[i]}`).toBeGreaterThan(10);
    }

    // 跨年 lays a 28% shade over its photos.
    const shade = id === 'rollover' ? 0.72 : 1;
    const colours = EIGHT.map(({ color }) => [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * shade)));
    const scan = await scanVideo(page, url, { colours, keep: golden, still: 1 });

    const empty = scan.frames.flatMap(({ spread }, frame) => (spread < 10 ? [frame] : []));
    expect(empty, 'frames with nothing on them').toEqual([...blank]);

    // Every frame is looked at: some photos are on screen for only two or three.
    const unseen = colours.flatMap((_, i) => (scan.frames.some(({ shares }) => shares[i]! > 0.01) ? [] : [i + 1]));
    expect(unseen, 'photos never on screen').toEqual([]);

    let since = 0;
    let longest = 0;
    scan.frames.forEach(({ change }, frame) => {
      if (change > 1) since = frame;
      longest = Math.max(longest, frame - since + 1);
    });
    console.log(`${testInfo.project.name} ${id} ${bytes.length} bytes, longest still ${longest} frames`);
    expect(longest, 'frames the picture stood unchanged').toBeLessThanOrEqual(still);

    // Two exports of the same photos differ in under 0.01% of the pixels.
    for (const frame of golden) {
      expect
        .soft(scan.pictures[frame]!)
        .toMatchSnapshot(`${id}-f${frame}.png`, { threshold: 0.1, maxDiffPixelRatio: 0.002 });
    }
  });
}

test('sticker: a photo with transparent parts is a sticker as it is, in the video too', async ({ page }) => {
  await page.goto('/');
  // Six plain photos, which all go behind, and six cut-outs, which are then the stickers.
  const jpegs = await makeMany(page, 6);
  const cutouts = await makePhotos(
    page,
    ['#1e8449', '#b9770e', '#1f618d', '#7d3c98', '#117a65', '#b03a2e'].map((color) => ({ width: 900, height: 900, color, png: true })),
  );
  await pickPhotos(page, [...jpegs, ...cutouts.map((file, i) => ({ ...file, name: `cutout-${i + 1}.png` }))]);
  await choose(page, '貼紙');
  await expect(page.getByTestId('preview-canvas')).toHaveAttribute('data-template', 'sticker');

  const link = await make(page);
  // The first sticker is the first cut-out, a green disc in the exact middle, over the first photo. Its square is
  // 30% to 40% of the width, so 216 to 288 in the 720 video, and the disc two thirds of that.
  const [first] = await sampleFrames(page, (await link.getAttribute('href'))!, [8.5 / 30], {
    disc: { x: 350, y: 630, width: 20, height: 20 },
    // Inside the smallest square and outside the largest disc, clear of the number on the photo behind.
    beside: { x: 448, y: 538, width: 14, height: 14 },
  });
  const near = (rgb: number[], to: number[]) => rgb.every((value, c) => Math.abs(value - to[c]!) < 30);
  expect(near(first!.disc!.rgb, [30, 132, 73]), `disc ${first!.disc!.rgb}`).toBe(true);
  // The photo behind, #b03a2e, and not the white a flattened PNG would bring.
  expect(near(first!.beside!.rgb, [176, 58, 46]), `beside ${first!.beside!.rgb}`).toBe(true);
});

test('lasts 10 to 20 seconds in every offered template at 6 and at 30 photos', async ({ page }) => {
  await page.goto('/');
  const files = await makeMany(page, 30);
  await pickPhotos(page, files.slice(0, 6));
  const seconds = async () => {
    const all: number[] = [];
    for (const name of NAMES) {
      await choose(page, name);
      await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
      all.push(Number((await page.getByTestId('duration').textContent())!.match(/約 (\d+) 秒/)![1]));
    }
    return all;
  };
  const six = await seconds();
  await pickPhotos(page, files.slice(6), '加照片');
  await expect(page.getByText('30 張照片')).toBeVisible({ timeout: 60_000 });
  const thirty = await seconds();
  expect(six).toEqual([10, 10, 10, 10, 10]);
  expect(thirty).toEqual([20, 10, 12, 10, 10]);
});
