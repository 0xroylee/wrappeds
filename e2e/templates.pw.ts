import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, type Locator, type Page, test } from '@playwright/test';
import type { AssetReq, Scene, TemplateId } from '../src/templates/contract';
import { templates } from '../src/templates/registry';
import { makeMany, makePhotos, pickPhotos } from './fixtures/photos';
import { probeMp4, sampleFrames } from './helpers/mp4';
import { makeSaved, openSavedAs } from './helpers/stored';

/** The length of each offered template with 8 photos, in frames at 30 fps. */
const TEMPLATES = [
  // A photo fills the frame. The inset can settle on either side.
  { id: 'nest', name: '畫中畫', frames: 333, plain: [0, 1], look: [40, 200, 325] },
  { id: 'pairs', name: '雙月格', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
  // Only the first small photos leave both bottom corners white for certain.
  { id: 'pile', name: '照片堆', frames: 300, plain: [0], look: [8, 150, 295] },
  // A photo fills the frame all the way through; the fixtures are flat at the corners.
  { id: 'rollover', name: '跨年', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
  { id: 'sticker', name: '貼紙', frames: 300, plain: [0, 1, 2], look: [10, 150, 290] },
  { id: 'portal', name: '時光門', frames: 400, plain: [0], look: [4, 150, 399] },
] as const;

const canvas = (page: Page) => page.getByTestId('preview-canvas');

for (const { id, name, frames, plain, look } of TEMPLATES) {
  test(`${id}: exports a 720x1280 MP4 with the watermark on frames that are not blank`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

    await page.goto('/');
    await pickPhotos(page, await makeMany(page, 8));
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

test('portal: cards use the whole album without showing two copies of a photo together', () => {
  const tpl = templates.portal;
  for (const n of [6, 12, 24, 30]) {
    for (const cutout of [false, true]) {
      const photos = Array.from({ length: n }, (_, i) => ({
        id: String(i), aspect: i % 2 ? 1.5 : 0.75, caption: '', cutout: cutout && i === 0,
      }));
      const scene: Scene = {
        templateId: 'portal', photos, seed: 21, title: '2026', subtitle: '', fontStack: 'sans-serif',
        strings: { outro: '', months: [] },
      };
      const frames = Array.from({ length: tpl.frames(n) }, (_, f) => tpl.assetsAt(f, scene));
      const backdrop: AssetReq[] = cutout ? [{ id: '1', tier: 'L' }, { id: '0', tier: 'C' }] : [{ id: '0', tier: 'L' }];
      expect(frames[0]).toEqual(backdrop);
      expect(new Set(frames.flat().map(({ id }) => id)).size).toBe(n);
      expect(frames.findIndex((reqs) => new Set(reqs.map(({ id }) => id)).size !== reqs.length)).toBe(-1);
      expect(frames.at(-1)!.some(({ tier }) => tier === 'S')).toBe(true);
    }
  }
});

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

test('the camera pulls back and the monthly photo moves even between cuts', async ({ page }) => {
  await page.goto('/');
  // With six inputs each pair has only one photo. Its changing bounds are the motion.
  await pickPhotos(page, await makeMany(page, 6));
  await page.getByRole('button', { name: '暫停' }).click();
  // The final eased step can be smaller than a preview pixel.
  for (const [name, start, end] of [['畫中畫', 8, 28], ['雙月格', 0, 24]] as const) {
    await page.getByRole('button', { name, exact: true }).click();
    let previous = Infinity;
    for (let frame = start; frame <= end; frame++) {
      await scrub(page, frame);
      // Measure both edges. The shrinking picture can now travel in either direction.
      const span = await canvas(page).evaluate((element: HTMLCanvasElement) => {
        const { width, height } = element;
        const data = element.getContext('2d')!.getImageData(0, 0, width, height).data;
        let left = width;
        let right = -1;
        for (let x = 0; x < width; x++) {
          for (let y = 0; y < height; y += 8) {
            const i = (y * width + x) * 4;
            if (data[i]! - data[i + 2]! > 70) {
              left = Math.min(left, x);
              right = x;
              break;
            }
          }
        }
        return right - left + 1;
      });
      expect(span).toBeGreaterThan(0);
      expect(span).toBeLessThan(previous);
      previous = span;
    }
  }
});

test('the inset favours the quiet side of each background', async ({ page }) => {
  await page.goto('/');
  const files = await makeMany(page, 6);
  // Stripes on opposite sides of two successive backgrounds. Red identifies the previous photo.
  for (const [index, busyLeft] of [[1, true], [3, false]] as const) {
    const png = await page.evaluate((left) => {
      const c = document.createElement('canvas');
      c.width = 360;
      c.height = 640;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#777';
      ctx.fillRect(0, 0, c.width, c.height);
      for (let x = 0; x < 180; x += 10) {
        ctx.fillStyle = x % 20 === 0 ? '#000' : '#fff';
        ctx.fillRect(x + (left ? 0 : 180), 0, 10, c.height);
      }
      return c.toDataURL().split(',')[1]!;
    }, busyLeft);
    files[index] = { name: `stripes-${index}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  }
  files[2] = { ...files[0]!, name: 'red-again.jpg' };
  await pickPhotos(page, files);
  await page.getByRole('button', { name: '暫停' }).click();
  for (const [frame, right] of [[36, true], [132, false]] as const) {
    await scrub(page, frame);
    const centre = await canvas(page).evaluate((element: HTMLCanvasElement) => {
      const { width, height } = element;
      const data = element.getContext('2d')!.getImageData(0, 0, width, height).data;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! - data[i + 2]! <= 70) continue;
        sum += (i / 4) % width;
        count++;
      }
      return sum / count / width;
    });
    expect(right ? centre : 1 - centre).toBeGreaterThan(0.65);
  }
});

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
  // Polaroid: the newest one is the only large one; it has landed by its last frame.
  if (id === 'polaroid') return where((shown) => shown.some((req) => req.id === '4' && req.tier === 'L')).at(-1)!;
  // The outer picture, at rest, with the earlier ones inside it.
  if (id === 'nest') return where((shown) => shown[0]?.id === '4').at(-1)!;
  // The finished page: before it, a photo flashing past can lie over the place photo 4 settled in.
  if (id === 'pairs') return tpl.frames(8) - 1;
  return middle(where(has));
}

test('a caption is drawn by Polaroid and Months, and by no offered template', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makeMany(page, 8));
  const pause = () => page.getByRole('button', { name: '暫停' }).click();
  const caption = async (text: string) => {
    await page.getByRole('button', { name: /張照片/ }).click();
    await page.getByRole('button', { name: '第 4 張，寫一句話' }).click();
    await page.getByRole('textbox', { name: '這張照片的一句話' }).fill(text);
    await page.getByRole('textbox', { name: '這張照片的一句話' }).press('Enter');
    await page.getByRole('button', { name: '完成' }).click();
  };
  /** `name` picks an offered template first. Without one, the picture is of the template the video was saved with. */
  const drawn = async (id: TemplateId, name?: string) => {
    if (name) await page.getByRole('button', { name, exact: true }).click();
    await expect(canvas(page)).toHaveAttribute('data-template', id);
    // Away and back, so the picture is drawn from the scene as it is now.
    await scrub(page, 0);
    await scrub(page, frameWithFourthPhoto(id));
    return canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
  };
  const bare = new Map<TemplateId, string>();
  const captioned = new Map<TemplateId, string>();

  // Only a video saved with Polaroid or Months takes captions, and no tap leads back to them from an offered
  // template. So the pictures without the caption are taken from the record again, which was never given it.
  await makeSaved(page, 'polaroid');
  await pause();
  bare.set('polaroid', await drawn('polaroid'));
  await caption('第一次去北海道');
  captioned.set('polaroid', await drawn('polaroid'));
  for (const { id, name } of ALL) captioned.set(id, await drawn(id, name));

  await openSavedAs(page, 'polaroid');
  await pause();
  for (const { id, name } of ALL) bare.set(id, await drawn(id, name));

  await openSavedAs(page, 'months');
  await pause();
  bare.set('months', await drawn('months'));
  await caption('第一次去北海道');
  captioned.set('months', await drawn('months'));

  for (const id of ['polaroid', 'months', ...ALL.map((template) => template.id)] as const) {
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
      { one: captioned.get(id)!, two: bare.get(id)!, colour: id === 'rollover' ? [90, 43, 109] : [125, 60, 152] },
    );
    expect(fourth, `${id} shows photo 4`).toBeGreaterThan(0.01);
    if (id === 'polaroid' || id === 'months') {
      // Only the strip under the photo.
      expect(from, id).toBeGreaterThan(id === 'months' ? 0.82 : 0.6);
      expect(to, id).toBeLessThan(0.9);
    } else expect(bare.get(id), id).toBe(captioned.get(id));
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

/** Where headings stand at the head of a picture 1920 high, as the lines of Pairs do. */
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
    // These two have a light page.
    if (id === 'pairs' || id === 'pile') {
      const corner = await canvas(page).evaluate((element: HTMLCanvasElement) => [
        ...element.getContext('2d')!.getImageData(40, 40, 1, 1).data.slice(0, 3),
      ]);
      expect(Math.min(...corner), id).toBeGreaterThan(200);
    }
  }
});
