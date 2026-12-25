import { expect, type Page, test } from '@playwright/test';
import { makeMany, makePhotos, type PhotoFile, PHOTOS, pickPhotos } from './fixtures/photos';

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const tiles = (page: Page) => page.getByTestId('photo-tile');
const names = (page: Page) => tiles(page).evaluateAll((items) => items.map((item) => item.getAttribute('data-name')));
const openPhotos = (page: Page) => page.getByRole('button', { name: /張照片/ }).click();
const namesOf = (files: PhotoFile[]) => files.map((file) => file.name);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The corner pixel and the long edge of every thumbnail in the sheet. */
async function thumbnails(page: Page) {
  return tiles(page).evaluateAll((items) =>
    Promise.all(
      items.map(async (item) => {
        const image = item.querySelector('img')!;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 2, 2, 1, 1, 0, 0, 1, 1);
        return {
          corner: [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)],
          longEdge: Math.max(image.naturalWidth, image.naturalHeight),
        };
      }),
    ),
  );
}

const close = (a: number[], b: number[]) => a.every((value, i) => Math.abs(value - b[i]!) < 12);

test('keeps the picked order, skips a corrupt file, and fills transparency with white', async ({ page }) => {
  await page.goto('/');
  const jpegs = await makePhotos(page);
  const [png] = await makePhotos(page, [{ width: 900, height: 900, color: '#1f618d', png: true }]);
  const corrupt = { name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') };
  const reversed = [...jpegs].reverse();
  const [big] = await makePhotos(page, [{ width: 6000, height: 4000, color: '#1e8449' }]);
  const picked = [...reversed.slice(0, 3), corrupt, ...reversed.slice(3), { ...png!, name: 'clear.png' }];
  picked.push({ ...big!, name: 'big.jpg' });

  await pickPhotos(page, picked);
  await expect(page.getByText('有 1 張無法讀取，已略過')).toBeVisible();
  await openPhotos(page);

  const kept = picked.filter((file) => file !== corrupt);
  expect(await names(page)).toEqual(namesOf(kept));
  const thumbs = await thumbnails(page);
  for (const [i, file] of kept.entries()) {
    const source = jpegs.findIndex((jpeg) => jpeg.name === file.name);
    const flat = file.name === 'big.jpg' ? rgb('#1e8449') : [255, 255, 255];
    const expected = source < 0 ? flat : rgb(PHOTOS[source]!.color);
    expect(close(thumbs[i]!.corner, expected), `${file.name} ${thumbs[i]!.corner}`).toBe(true);
    expect(thumbs[i]!.longEdge).toBeLessThanOrEqual(480);
  }
});

test('keeps the first 30 of 35', async ({ page }) => {
  await page.goto('/');
  const files = await makeMany(page, 35);
  await pickPhotos(page, files);
  await expect(page.getByText('已保留前 30 張')).toBeVisible({ timeout: 60_000 });
  await openPhotos(page);
  expect(await names(page)).toEqual(namesOf(files.slice(0, 30)));
  // At the cap there is nothing left to add.
  await expect(page.getByRole('button', { name: '加照片' })).toHaveCount(0);
});

test('needs 6 photos, adds after the existing ones, and deletes', async ({ page }) => {
  await page.goto('/');
  const files = await makeMany(page, 34);
  await pickPhotos(page, files.slice(0, 4));

  await expect(page.getByText('再選 2 張就能預覽')).toBeVisible();
  await expect(page.getByRole('button', { name: '還差 2 張' })).toBeDisabled();
  await expect(page.getByText('至少要 6 張')).toBeVisible();

  await pickPhotos(page, files.slice(4, 6), '再選照片');
  await expect(page.getByRole('button', { name: '製作影片' })).toBeEnabled();

  await openPhotos(page);
  await page.getByRole('button', { name: '刪除第 2 張' }).click();
  expect(await names(page)).toEqual(namesOf([files[0]!, ...files.slice(2, 6)]));
  await page.getByRole('button', { name: '完成' }).click();
  await expect(page.getByRole('button', { name: '還差 1 張' })).toBeDisabled();

  // The cap applies to what is added later: 5 kept and 28 picked makes 30.
  await openPhotos(page);
  await pickPhotos(page, files.slice(6, 34), '加照片');
  await expect(page.getByText('已保留前 30 張')).toBeVisible({ timeout: 60_000 });
  await openPhotos(page);
  expect(await names(page)).toEqual(namesOf([files[0]!, ...files.slice(2, 6), ...files.slice(6, 31)]));
});

test('shows numbered tiles while preparing, and cancel drops the batch', async ({ page }) => {
  // Holds the real decode after `__allow` picked files, so the preparing screen stands still.
  await page.addInitScript(() => {
    const gate = { __allow: 3, __started: 0 };
    Object.assign(window, gate);
    const state = window as unknown as typeof gate;
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof createImageBitmap>) => {
      if (args[0] instanceof File) {
        const turn = ++state.__started;
        while (turn > state.__allow) await new Promise((resolve) => setTimeout(resolve, 20));
      }
      return decode(...args);
    }) as typeof createImageBitmap;
  });
  const allow = (more: number) =>
    page.evaluate((more) => {
      const state = window as unknown as { __allow: number; __started: number };
      state.__allow = state.__started + more;
    }, more);
  await page.goto('/');
  const files = await makeMany(page, 14);
  const badges = page.getByRole('main').getByRole('listitem');

  await pickPhotos(page, files.slice(0, 8));
  await expect(page.getByRole('heading', { name: '正在準備照片' })).toBeVisible();
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 8');
  // Three numbered tiles, then five grey ones of the same size.
  await expect(badges).toHaveText(['1', '2', '3', '', '', '', '', '']);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeVisible();

  await allow(100);
  await pickPhotos(page, files.slice(0, 6));
  await expect(page.getByRole('button', { name: '製作影片' })).toBeVisible();
  // Cancelling an addition keeps what was there.
  await openPhotos(page);
  await allow(1);
  await pickPhotos(page, files.slice(8, 14), '加照片');
  await expect(page.getByTestId('prepare-count')).toHaveText('7 / 12');
  await page.getByRole('button', { name: '取消' }).click();
  await openPhotos(page);
  expect(await names(page)).toEqual(namesOf(files.slice(0, 6)));
});

test('falls back to <img> when createImageBitmap rejects the file', async ({ page }) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) =>
      args[0] instanceof File
        ? Promise.reject(new DOMException('refused', 'InvalidStateError'))
        : decode(...args)) as typeof createImageBitmap;
  });
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page));
  await expect(page.getByRole('button', { name: '製作影片' })).toBeEnabled();
  await openPhotos(page);
  await expect(tiles(page)).toHaveCount(6);
  await expect(page.getByText(/無法讀取/)).toHaveCount(0);
});

test('exports 30 photos while holding at most 8 decoded large ones', async ({ page }) => {
  // Counts the live bitmaps above the small tier. Picked files are `File`s, cached tiers are plain blobs.
  await page.addInitScript(() => {
    const stats = { live: 0, peak: 0, longest: 0 };
    Object.assign(window, { __bitmaps: stats });
    const large = new WeakSet<ImageBitmap>();
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof createImageBitmap>) => {
      const bitmap = await decode(...args);
      const edge = Math.max(bitmap.width, bitmap.height);
      if (args[0] instanceof Blob && !(args[0] instanceof File) && edge > 480) {
        large.add(bitmap);
        stats.peak = Math.max(stats.peak, ++stats.live);
        stats.longest = Math.max(stats.longest, edge);
      }
      return bitmap;
    }) as typeof createImageBitmap;
    const close = ImageBitmap.prototype.close;
    ImageBitmap.prototype.close = function () {
      if (large.delete(this)) stats.live--;
      close.call(this);
    };
  });
  await page.goto('/');
  await pickPhotos(page, await makeMany(page, 30));
  await page.getByRole('button', { name: '製作影片' }).click({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: '下載影片檔' })).toBeVisible({ timeout: 90_000 });

  const stats = await page.evaluate(() => (window as unknown as { __bitmaps: Record<string, number> }).__bitmaps);
  expect(stats.longest).toBe(1600);
  expect(stats.peak).toBeGreaterThan(0);
  expect(stats.peak).toBeLessThanOrEqual(8);
  // All closed once the export is over.
  expect(stats.live).toBe(0);
});
