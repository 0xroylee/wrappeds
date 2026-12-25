import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, type Locator, type Page, test } from '@playwright/test';
import type { AssetReq, Scene, TemplateId } from '../src/templates/contract';
import { templates } from '../src/templates/registry';
import { makeMany, makePhotos, pickPhotos } from './fixtures/photos';
import { probeMp4, sampleFrames } from './helpers/mp4';

/** The length of each template with 8 photos, in frames at 30 fps. */
const TEMPLATES = [
  // Flash cuts to photos in the middle, so only its title and thanks have plain corners.
  { id: 'flash', name: '快閃', frames: 315, plain: [0, 2], look: [20, 160, 295] },
  { id: 'polaroid', name: '拍立得', frames: 320, plain: [0, 1, 2], look: [20, 150, 310] },
  { id: 'film', name: '底片', frames: 324, plain: [0, 1, 2], look: [20, 160, 310] },
  { id: 'grid', name: '九宮格', frames: 316, plain: [0, 1, 2], look: [100, 200, 305] },
  { id: 'months', name: '十二個月', frames: 468, plain: [0, 1, 2], look: [20, 210, 450] },
  // A photo fills the frame. The first two looks are at rest with the inset at the top left, clear of both corners.
  { id: 'nest', name: '畫中畫', frames: 333, plain: [0, 1], look: [40, 200, 325] },
  { id: 'pairs', name: '雙月格', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
  // Only the first small photos leave both bottom corners white for certain.
  { id: 'pile', name: '照片堆', frames: 300, plain: [0], look: [8, 150, 295] },
  // A photo fills the frame all the way through; the fixtures are flat at the corners.
  { id: 'rollover', name: '跨年', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
  { id: 'sticker', name: '貼紙', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
] as const;

const canvas = (page: Page) => page.getByTestId('preview-canvas');

for (const { id, name, frames, plain, look } of TEMPLATES) {
  test(`${id}: exports a 720x1280 MP4 with the watermark on frames that are not blank`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

    await page.goto('/');
    await pickPhotos(page, await makeMany(page, 8));
    // A caption, for the two templates that draw it.
    await page.getByRole('button', { name: /張照片/ }).click();
    await page.getByRole('button', { name: '第 4 張，寫一句話' }).click();
    await page.getByRole('textbox', { name: '這張照片的一句話' }).fill('第一次去北海道');
    await page.getByRole('textbox', { name: '這張照片的一句話' }).press('Enter');
    await page.getByRole('button', { name: '完成' }).click();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(canvas(page)).toHaveAttribute('data-template', id);

    // Pictures of three frames, for a person to look at.
    const folder = `artifacts/templates/${testInfo.project.name}`;
    await mkdir(folder, { recursive: true });
    for (const frame of look) {
      await page.getByRole('slider', { name: '預覽進度' }).fill(String(frame));
      await expect(canvas(page)).toHaveAttribute('data-frame', String(frame));
      const url = await canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
      await writeFile(`${folder}/${id}-f${frame}.png`, Buffer.from(url.split(',')[1]!, 'base64'));
    }

    await page.getByRole('button', { name: '製作影片' }).click();
    const link = page.getByRole('link', { name: '下載影片檔' });
    await expect(link).toBeVisible({ timeout: 90_000 });
    const downloading = page.waitForEvent('download');
    await link.click();
    const file = testInfo.outputPath(`${id}.mp4`);
    await (await downloading).saveAs(file);

    const video = await probeMp4(await readFile(file));
    expect(video.codec).toBe('avc');
    expect([video.width, video.height]).toEqual([720, 1280]);
    expect(Math.abs(video.durationSec - frames / 30)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(video.frames - frames)).toBeLessThanOrEqual(1);
    expect(video.audio).toBeNull();

    // Checked here: the sampling below loads a second Mediabunny into the page, which says so loudly.
    expect(errors).toEqual([]);

    // The same three moments, decoded from the file.
    const samples = await sampleFrames(
      page,
      (await link.getAttribute('href'))!,
      look.map((frame) => (frame + 0.5) / 30),
      {
        full: { x: 0, y: 0, width: 720, height: 1280 },
        watermark: { x: 460, y: 1238, width: 240, height: 28 },
        opposite: { x: 20, y: 1238, width: 240, height: 28 },
      },
    );
    for (const sample of samples) expect(sample.full!.stddev).toBeGreaterThan(10);
    // Both bottom corners have the same background, so only the watermark can make the right one busy.
    for (const i of plain) {
      const sample = samples[i]!;
      console.log(`${testInfo.project.name} ${id} f${look[i]} watermark ${sample.watermark!.stddev.toFixed(1)}`);
      expect(sample.opposite!.stddev).toBeLessThan(4);
      expect(sample.watermark!.stddev).toBeGreaterThan(10);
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
  await page.getByRole('button', { name: '貼紙', exact: true }).click();
  await expect(canvas(page)).toHaveAttribute('data-template', 'sticker');

  await page.getByRole('button', { name: '製作影片' }).click();
  const link = page.getByRole('link', { name: '下載影片檔' });
  await expect(link).toBeVisible({ timeout: 90_000 });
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

const ALL = TEMPLATES.map(({ id, name }) => ({ id, name }));
const scrub = async (page: Page, frame: number) => {
  await page.getByRole('slider', { name: '預覽進度' }).fill(String(frame));
  await expect(canvas(page)).toHaveAttribute('data-frame', String(frame));
};

/** Frames of an 8-photo video at which photo 4 is on screen. */
function frameWithFourthPhoto(id: TemplateId) {
  const scene = {
    photos: Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), aspect: 1, caption: '', cutout: false })),
    seed: 1,
  } as unknown as Scene;
  const tpl = templates[id];
  const where = (test: (shown: AssetReq[]) => boolean) =>
    Array.from({ length: tpl.frames(8) }, (_, frame) => frame).filter((frame) => test(tpl.assetsAt(frame, scene)));
  const has = (shown: AssetReq[]) => shown.some((req) => req.id === '4');
  const middle = (frames: number[]) => frames[frames.length >> 1]!;
  // The newest polaroid is the only large one; it has landed by its last frame.
  if (id === 'polaroid') return where((shown) => shown.some((req) => req.id === '4' && req.tier === 'L')).at(-1)!;
  // Alone on screen, not fading over another.
  if (id === 'flash') return middle(where((shown) => shown.length === 1 && has(shown)));
  // One page holds all eight, and by frame 200 all its cells are in.
  if (id === 'grid') return 200;
  // The outer picture, at rest, with the earlier ones inside it.
  if (id === 'nest') return where((shown) => shown[0]?.id === '4').at(-1)!;
  // The finished page: before it, a photo flashing past can lie over the place photo 4 settled in.
  if (id === 'pairs') return tpl.frames(8) - 1;
  return middle(where(has));
}

test('a caption is drawn by Polaroid and Months, and by no other template', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makeMany(page, 8));
  await page.getByRole('button', { name: '暫停' }).click();
  const caption = async (text: string) => {
    await page.getByRole('button', { name: /張照片/ }).click();
    await page.getByRole('button', { name: '第 4 張，寫一句話' }).click();
    await page.getByRole('textbox', { name: '這張照片的一句話' }).fill(text);
    await page.getByRole('textbox', { name: '這張照片的一句話' }).press('Enter');
    await page.getByRole('button', { name: '完成' }).click();
  };
  const drawn = async (id: TemplateId, name: string) => {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(canvas(page)).toHaveAttribute('data-template', id);
    // Away and back, so the picture is drawn from the scene as it is now.
    await scrub(page, 0);
    await scrub(page, frameWithFourthPhoto(id));
    return canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
  };

  await caption('第一次去北海道');
  const captioned = new Map<TemplateId, string>();
  for (const { id, name } of ALL) captioned.set(id, await drawn(id, name));
  await caption('');

  for (const { id, name } of ALL) {
    const bare = await drawn(id, name);
    // Where the two pictures differ, as shares of the height, and how much of photo 4 the picture shows.
    const { from, to, fourth } = await page.evaluate(
      async ({ one, two, colour }) => {
        const pixelsOf = async (url: string) => {
          const bitmap = await createImageBitmap(await (await fetch(url)).blob());
          const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
          const ctx = surface.getContext('2d')!;
          ctx.drawImage(bitmap, 0, 0);
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        };
        const [a, b] = await Promise.all([pixelsOf(one), pixelsOf(two)]);
        let from = 1;
        let to = 0;
        let fourth = 0;
        for (let i = 0; i < a.data.length; i += 4) {
          if (colour.every((value, c) => Math.abs(a.data[i + c]! - value) < 16)) fourth++;
          if ([0, 1, 2].some((c) => Math.abs(a.data[i + c]! - b.data[i + c]!) > 24)) {
            const y = Math.floor(i / 4 / a.width) / a.height;
            from = Math.min(from, y);
            to = Math.max(to, y);
          }
        }
        return { from, to, fourth: fourth / (a.width * a.height) };
      },
      // #7d3c98, the colour of the fourth fixture. Rollover lays a 28% shade over its photos.
      { one: captioned.get(id)!, two: bare, colour: id === 'rollover' ? [90, 43, 109] : [125, 60, 152] },
    );
    expect(fourth, `${id} shows photo 4`).toBeGreaterThan(0.01);
    if (id === 'polaroid' || id === 'months') {
      // Only the strip under the photo.
      expect(from, id).toBeGreaterThan(id === 'months' ? 0.82 : 0.6);
      expect(to, id).toBeLessThan(0.9);
    } else expect(bare, id).toBe(captioned.get(id)!);
  }
});

/** The middle value of the brightness of what is on screen in the element's box. */
async function backdrop(page: Page, target: Locator) {
  const shot = (await target.screenshot()).toString('base64');
  return page.evaluate(async (shot) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const lumas = [];
    for (let i = 0; i < data.length; i += 4) lumas.push(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
    return lumas.sort((a, b) => a - b)[lumas.length >> 1]!;
  }, shot);
}

/** Where the templates' headings are, down a picture 1920 high: Months at the two top corners, others centred. */
const HEADING = { top: 140, bottom: 440 };

/** What the page lays over the heading in the preview: anything with a solid fill, an icon or words. */
const onHeading = (page: Page) =>
  canvas(page).evaluate((element, band) => {
    const frame = element.getBoundingClientRect();
    const top = frame.top + (frame.height * band.top) / 1920;
    const bottom = frame.top + (frame.height * band.bottom) / 1920;
    return [...element.parentElement!.querySelectorAll('*')]
      .filter((over) => {
        const box = over.getBoundingClientRect();
        if (over === element || box.bottom <= top || box.top >= bottom) return false;
        const words = [...over.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim());
        return words || over.tagName === 'svg' || getComputedStyle(over).backgroundColor !== 'rgba(0, 0, 0, 0)';
      })
      .map((over) => over.outerHTML.slice(0, 120));
  }, HEADING);

test('the preview controls stay readable on every template, leave its heading clear, and the video has nothing added', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makeMany(page, 8));
  await page.getByRole('button', { name: '暫停' }).click();
  const controls = ['回首頁', '標題', '照片', '加照片', '播放'].map((name) => page.getByRole('button', { name, exact: true }));
  const scrubber = page.getByRole('slider', { name: '預覽進度' });
  for (const { id, name } of ALL) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(canvas(page)).toHaveAttribute('data-template', id);
    await scrub(page, 100);
    for (const control of controls) {
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    expect((await scrubber.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await onHeading(page), id).toEqual([]);
    // At 135 of 255, white on it has a contrast of about 3.6 to 1.
    for (const control of [...controls, scrubber, page.getByTestId('segments')]) {
      expect(await backdrop(page, control), `${id} ${await control.getAttribute('aria-label')}`).toBeLessThan(135);
    }
    // The picture itself, which the export draws the same way, is as light as before under the top controls.
    if (id === 'polaroid' || id === 'months' || id === 'grid') {
      const corner = await canvas(page).evaluate((element: HTMLCanvasElement) => [
        ...element.getContext('2d')!.getImageData(40, 40, 1, 1).data.slice(0, 3),
      ]);
      expect(Math.min(...corner), id).toBeGreaterThan(200);
    }
  }
});
