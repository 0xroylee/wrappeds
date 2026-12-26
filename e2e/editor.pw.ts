import { expect, type Page, test } from '@playwright/test';
import { makeMany, makePhotos, type PhotoFile, PHOTOS, pickPhotos } from './fixtures/photos';
import { makeSaved } from './helpers/stored';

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

const make = (page: Page) => page.getByRole('button', { name: '製作影片' });
const canvas = (page: Page) => page.getByTestId('preview-canvas');
const drawnFrame = async (page: Page) => Number(await canvas(page).getAttribute('data-frame'));
const pixels = (page: Page) => canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
/** The photo of a tile. Its name says whether a tap opens the caption screen. */
const handle = (page: Page, number: number) =>
  page.getByRole('button', { name: new RegExp(`^第 ${number} 張(，寫一句話)?$`) });
const captions = (page: Page) =>
  tiles(page).evaluateAll((items) =>
    items.map((item) => [item.getAttribute('data-name'), item.getAttribute('data-caption')]),
  );

async function openEditor(page: Page) {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page));
  await expect(make(page)).toBeEnabled();
}

/** Space, an arrow, Space on the handle of a photo, waiting for each step to be announced. */
async function keyboardMove(page: Page, from: number, key: 'ArrowRight' | 'ArrowLeft' | 'ArrowDown') {
  const announced = page.getByRole('status').filter({ hasText: /第 \d+ (張|個位置)/ });
  await handle(page, from).focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toBeVisible();
  // The sensor starts listening for the arrows one tick after the pick-up.
  await page.waitForTimeout(100);
  await page.keyboard.press(key);
  await expect(announced).not.toHaveText(`移到第 ${from} 個位置`);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toHaveCount(0);
}

async function writeCaption(page: Page, number: number, text: string) {
  await handle(page, number).click();
  await page.getByRole('textbox', { name: '這張照片的一句話' }).fill(text);
  await page.getByRole('dialog', { name: /寫一句話/ }).getByRole('button', { name: '完成' }).click();
}

test('reorders by keyboard and by dragging', async ({ page }) => {
  await openEditor(page);
  await openPhotos(page);
  await keyboardMove(page, 1, 'ArrowRight');
  const n = (i: number) => `photo-${i}.jpg`;
  await expect.poll(() => names(page)).toEqual([2, 1, 3, 4, 5, 6].map(n));

  const from = (await handle(page, 1).boundingBox())!;
  const to = (await handle(page, 3).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await expect(page.getByTestId('lifted')).toBeVisible();
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-dragging.png` });
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual([1, 3, 2, 4, 5, 6].map(n));
});

test('keeps a caption with its photo, cuts it at 20 graphemes, and drops it with the photo', async ({ page }) => {
  await openEditor(page);
  // Only a video saved with Polaroid or Months still takes captions.
  await makeSaved(page, 'polaroid');
  await openPhotos(page);
  await handle(page, 1).click();
  await expect(page.getByText('只有「拍立得」和「十二個月」會顯示這句話')).toBeVisible();
  const field = page.getByRole('textbox', { name: '這張照片的一句話' });
  await field.fill('第一次\n去北海道');
  await expect(field).toHaveValue('第一次 去北海道');
  await expect(page.getByText('8 / 20')).toBeVisible();
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-caption.png` });
  // A family and a flag are one grapheme each.
  await field.fill('👨‍👩‍👧‍👦🇯🇵'.repeat(15));
  await expect(field).toHaveValue('👨‍👩‍👧‍👦🇯🇵'.repeat(10));
  await expect(page.getByText('20 / 20')).toBeVisible();
  await field.fill('  北海道  ');
  await field.press('Enter');
  await expect(field).toHaveCount(0);
  await writeCaption(page, 3, '生日');

  await keyboardMove(page, 1, 'ArrowRight');
  await expect
    .poll(async () => (await captions(page)).slice(0, 3))
    .toEqual([
      ['photo-2.jpg', ''],
      ['photo-1.jpg', '北海道'],
      ['photo-3.jpg', '生日'],
    ]);
  await expect(page.getByTestId('caption-mark')).toHaveCount(2);
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-sheet.png` });

  await page.getByRole('button', { name: '刪除第 2 張' }).click();
  await expect(page.getByTestId('caption-mark')).toHaveCount(1);
  expect((await captions(page)).map(([, caption]) => caption)).toEqual(['', '生日', '', '', '']);

  // Under an offered template the caption stays with its photo, unseen.
  await page.getByRole('button', { name: '完成' }).click();
  await choose(page, '畫中畫');
  await openPhotos(page);
  await expect(page.getByTestId('caption-mark')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '第 2 張', exact: true })).toBeVisible();
  expect((await captions(page)).map(([, caption]) => caption)).toEqual(['', '生日', '', '', '']);
});

test('offers no caption screen under an offered template', async ({ page }) => {
  await openEditor(page);
  for (const name of NAMES) {
    await choose(page, name);
    await openPhotos(page);
    await expect(page.getByText('長按拖曳排序 · 至少 6 張', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /寫一句話/ })).toHaveCount(0);
    await page.getByRole('button', { name: '第 1 張', exact: true }).click();
    await expect(page.getByRole('dialog', { name: /寫一句話/ })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: '這張照片的一句話' })).toHaveCount(0);
    await page.getByRole('button', { name: '完成' }).click();
  }
});

test('keeps title and subtitle to one clean line within the limits', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: '標題' }).click();
  const title = page.getByRole('textbox', { name: '標題', exact: true });
  const subtitle = page.getByRole('textbox', { name: '副標' });
  await expect(title).toHaveValue('2026');
  await expect(subtitle).toHaveValue('我的這一年');

  await title.fill('我的\n2026\u0007\u200b 🎉👨‍👩‍👧‍👦很長很長很長很長的標題');
  // Newline to space, control and zero-width characters gone, 16 graphemes.
  await expect(title).toHaveValue('我的 2026 🎉👨‍👩‍👧‍👦很長很長很長');
  await expect(page.getByText('16 / 16')).toBeVisible();
  await subtitle.fill('字'.repeat(30));
  await expect(subtitle).toHaveValue('字'.repeat(24));
  await subtitle.fill('  從   1 月到 12 月  ');
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-title.png` });
  await page.getByRole('button', { name: '完成' }).click();

  await page.getByRole('button', { name: '標題' }).click();
  await expect(title).toHaveValue('我的 2026 🎉👨‍👩‍👧‍👦很長很長很長');
  await expect(subtitle).toHaveValue('從 1 月到 12 月');
});

test('plays the preview at half size, pauses, and seeks with the scrubber', async ({ page }) => {
  await openEditor(page);
  await expect(canvas(page)).toHaveJSProperty('width', 540);
  await expect(canvas(page)).toHaveJSProperty('height', 960);
  await expect(page.getByTestId('segments').locator('> i')).toHaveCount(6);
  await expect.poll(() => drawnFrame(page)).toBeGreaterThan(45);
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-editor.png` });

  await page.getByRole('button', { name: '暫停' }).click();
  await page.waitForTimeout(200);
  const held = await pixels(page);
  await page.waitForTimeout(400);
  expect(await pixels(page)).toBe(held);

  const scrubber = page.getByRole('slider', { name: '預覽進度' });
  await scrubber.fill('150');
  await expect(canvas(page)).toHaveAttribute('data-frame', '150');
  expect(await pixels(page)).not.toBe(held);
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-scrubbed.png` });

  await page.getByRole('button', { name: '播放' }).click();
  await expect.poll(() => drawnFrame(page)).not.toBe(150);
});

test('seeking back to a cached frame bypasses a stalled decode', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: '暫停' }).click();
  const slider = page.getByRole('slider', { name: '預覽進度' });
  await slider.fill('1');
  await expect(canvas(page)).toHaveAttribute('data-frame', '1');
  const first = await pixels(page);

  await page.evaluate(() => {
    window.createImageBitmap = () => {
      Object.assign(window, { stalled: true });
      return new Promise<ImageBitmap>(() => {});
    };
  });
  await slider.fill('160');
  await page.waitForFunction(() => (window as Window & { stalled?: boolean }).stalled);
  await slider.fill('2');
  await expect(canvas(page)).toHaveAttribute('data-frame', '2');
  expect(await pixels(page)).toBe(first);
});

test('freezes the preview pixels while exporting, and plays again after', async ({ page }) => {
  await openEditor(page);
  await expect.poll(() => drawnFrame(page)).toBeGreaterThan(60);
  await make(page).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  const frozen = await pixels(page);
  const frame = await drawnFrame(page);
  await expect.poll(async () => parseInt((await page.getByTestId('percent').textContent())!, 10)).toBeGreaterThan(30);
  expect(await drawnFrame(page)).toBe(frame);
  expect(await pixels(page)).toBe(frozen);
  await page.getByRole('button', { name: '取消' }).click();
  await expect.poll(() => drawnFrame(page)).not.toBe(frame);
});

test('asks before going home from the editor', async ({ page }) => {
  await openEditor(page);
  const question = page.getByRole('alertdialog', { name: '回首頁？' });
  const close = page.getByRole('button', { name: '回首頁' });
  await close.click();
  await question.getByRole('button', { name: '取消' }).click();
  await expect(question).toHaveCount(0);
  await expect(page.getByText('6 張照片')).toBeVisible();
  await close.click();
  await question.getByRole('button', { name: '回首頁' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeVisible();
});

/** The templates a person can pick. A new video starts with the first. */
const NAMES = ['畫中畫', '雙月格', '照片堆', '跨年', '貼紙', '時光門'];
const choose = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const duration = (page: Page) => page.getByTestId('duration');

test('changes the duration label with the template', async ({ page }) => {
  await page.goto('/');
  // Picture in picture grows with the photos from the eighth on; the monthly grid stays at 10 seconds.
  await pickPhotos(page, await makeMany(page, 8));
  await expect(duration(page)).toHaveText('約 11 秒 · 720p');
  await choose(page, '雙月格');
  await expect(duration(page)).toHaveText('約 10 秒 · 720p');
  await expect(page.getByRole('button', { name: '雙月格', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await choose(page, '畫中畫');
  await expect(duration(page)).toHaveText('約 11 秒 · 720p');
});

test('draws the last template picked after rapid switches', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && consoleErrors.push(message.text()));
  await openEditor(page);
  await page.getByRole('button', { name: '暫停' }).click();
  const seek = async () => {
    await page.getByRole('slider', { name: '預覽進度' }).fill('100');
    await expect(canvas(page)).toHaveAttribute('data-frame', '100');
  };
  // Every switch in one task, so no draw can finish between them.
  const burst = (names: string[]) =>
    page.getByRole('group', { name: '模板' }).evaluate((group, names) => {
      const buttons = [...group.querySelectorAll('button')];
      for (const name of names) buttons.find((button) => button.textContent!.endsWith(name))!.click();
    }, names);

  await seek();
  await burst([...NAMES, ...NAMES, '雙月格']);
  // And one click at a time, as fast as they go.
  for (const name of [...NAMES, '照片堆']) await choose(page, name);
  await expect(canvas(page)).toHaveAttribute('data-template', 'pile');
  await seek();
  await page.waitForTimeout(500);
  await expect(canvas(page)).toHaveAttribute('data-template', 'pile');
  const afterRush = await pixels(page);

  // The same frame, reached calmly, is the same picture.
  await choose(page, '畫中畫');
  await expect(canvas(page)).toHaveAttribute('data-template', 'nest');
  await expect.poll(() => pixels(page)).not.toBe(afterRush);
  await choose(page, '照片堆');
  await expect(canvas(page)).toHaveAttribute('data-template', 'pile');
  await seek();
  await expect.poll(() => pixels(page)).toBe(afterRush);

  // While playing too.
  await page.getByRole('button', { name: '播放' }).click();
  await burst([...NAMES, ...NAMES, '跨年']);
  await expect(canvas(page)).toHaveAttribute('data-template', 'rollover');
  await page.waitForTimeout(500);
  await expect(canvas(page)).toHaveAttribute('data-template', 'rollover');
  expect(consoleErrors).toEqual([]);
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
      all.push(Number((await duration(page).textContent())!.match(/約 (\d+) 秒/)![1]));
    }
    return all;
  };
  const six = await seconds();
  await pickPhotos(page, files.slice(6), '加照片');
  await expect(page.getByText('30 張照片')).toBeVisible({ timeout: 60_000 });
  const thirty = await seconds();
  expect(six).toEqual([10, 10, 10, 10, 10, 13]);
  expect(thirty).toEqual([20, 10, 12, 10, 10, 13]);
  for (const value of [...six, ...thirty]) {
    expect(value).toBeGreaterThanOrEqual(10);
    expect(value).toBeLessThanOrEqual(20);
  }
});

test('shows only the six offered templates on the home cards and in the editor', async ({ page }) => {
  await page.goto('/');
  const cards = page.getByTestId('template-card');
  await expect(cards).toHaveCount(NAMES.length);
  await expect(cards).toContainText(NAMES);
  await expect(cards.first()).toContainText(/0:\d\d/);
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-home.png` });
  await openEditor(page);
  await expect(page.getByRole('group', { name: '模板' }).getByRole('button')).toHaveText(NAMES.map((n) => new RegExp(`${n}$`)));
  await page.screenshot({ path: `artifacts/editor/${test.info().project.name}-editor.png` });
});

test('asks again for a photo whose decode failed once', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { __refuse: true });
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) =>
      (window as unknown as { __refuse: boolean }).__refuse && !(args[0] instanceof File)
        ? Promise.reject(new DOMException('once', 'InvalidStateError'))
        : decode(...args)) as typeof createImageBitmap;
  });
  await openEditor(page);
  await page.getByRole('button', { name: '暫停' }).click();
  const scrubber = page.getByRole('slider', { name: '預覽進度' });
  const failed = page.waitForEvent('console', (message) => message.type() === 'error');
  await scrubber.fill('100');
  await failed;
  await expect(canvas(page)).not.toHaveAttribute('data-frame', '100');

  await page.evaluate(() => Object.assign(window, { __refuse: false }));
  await scrubber.fill('101');
  await scrubber.fill('100');
  await expect(canvas(page)).toHaveAttribute('data-frame', '100');
});

test('closes the decoded bitmaps of deleted photos', async ({ page }) => {
  await page.addInitScript(() => {
    const bitmaps: ImageBitmap[] = [];
    Object.assign(window, { __decoded: bitmaps });
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof createImageBitmap>) => {
      const bitmap = await decode(...args);
      if (!(args[0] instanceof File)) bitmaps.push(bitmap);
      return bitmap;
    }) as typeof createImageBitmap;
  });
  /** How many bitmaps still open show a photo of this colour. A closed one has no width. */
  const open = (color: string) =>
    page.evaluate((wanted) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      return (window as unknown as { __decoded: ImageBitmap[] }).__decoded.filter((bitmap) => {
        if (bitmap.width === 0) return false;
        ctx.drawImage(bitmap, 2, 2, 1, 1, 0, 0, 1, 1);
        const [...pixel] = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3);
        return pixel.every((value, i) => Math.abs(value - wanted[i]!) < 12);
      }).length;
    }, rgb(color));
  const colors = [...PHOTOS.map((photo) => photo.color), '#444444'];
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, colors.map((color) => ({ width: 600, height: 600, color }))));
  // The pile draws every photo from its small tier, which is otherwise kept. By frame 250 all seven lie on it.
  await choose(page, '照片堆');
  await page.getByRole('button', { name: '暫停' }).click();
  await page.getByRole('slider', { name: '預覽進度' }).fill('250');
  await expect(canvas(page)).toHaveAttribute('data-frame', '250');
  await expect.poll(() => open(colors[6]!)).toBeGreaterThan(0);

  await openPhotos(page);
  await page.getByRole('button', { name: '刪除第 7 張' }).click();
  await expect.poll(() => open(colors[6]!)).toBe(0);
  // The others stay.
  expect(await open(colors[0]!)).toBeGreaterThan(0);
});
