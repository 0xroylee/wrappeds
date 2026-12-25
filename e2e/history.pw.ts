import { readFile } from 'node:fs/promises';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { makePhotos, PHOTOS, pickPhotos, SMALL } from './fixtures/photos';
import { probeMp4 } from './helpers/mp4';
import { copyRecord, makeSaved, type Stored, stored } from './helpers/stored';
import { pictureUrls, watchPictureUrls } from './helpers/urls';

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  // On the iPhone project this sheet would cover the home page after the first video.
  await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const rows = (page: Page) => page.getByTestId('history-row');
const notice = (page: Page) => page.getByTestId('history-notice');
const openRow = (page: Page, index = 0) => rows(page).nth(index).getByRole('button').first().click();
const make = (page: Page) => page.getByRole('button', { name: '製作影片' });
const done = (page: Page) => page.getByRole('heading', { name: '影片做好了' });
const downloadLink = (page: Page) => page.getByRole('link', { name: '下載影片檔' });
const startNew = (page: Page) => page.getByRole('button', { name: '做新的' }).click();
const backToEdit = (page: Page) => page.getByRole('button', { name: '回去修改' }).click();
const openPhotos = (page: Page) => page.getByRole('button', { name: /張照片/ }).click();
const closePhotos = (page: Page) => page.getByRole('dialog', { name: '照片' }).getByRole('button', { name: '完成' }).click();
/** The photo of a tile. Its name says whether a tap opens the caption screen. */
const handle = (page: Page, number: number) =>
  page.getByRole('button', { name: new RegExp(`^第 ${number} 張(，寫一句話)?$`) });
const titleField = (page: Page) => page.getByRole('textbox', { name: '標題', exact: true });
const subtitleField = (page: Page) => page.getByRole('textbox', { name: '副標' });
/** The answer to the question a delete asks. */
const answer = (page: Page, choice: '取消' | '刪除') =>
  page.getByRole('alertdialog').getByRole('button', { name: choice }).click();
const artifact = (testInfo: TestInfo, name: string) => `artifacts/history/${testInfo.project.name}-${name}.png`;

/** `[id, caption]` of every photo in the sheet, in order. */
const tiles = (page: Page) =>
  page
    .getByTestId('photo-tile')
    .evaluateAll((items) =>
      items.map((item) => [item.getAttribute('data-photo-id'), item.getAttribute('data-caption')]),
    );

async function makeVideo(page: Page) {
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
}

async function pickSix(page: Page) {
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
}

async function writeCaption(page: Page, number: number, text: string) {
  await handle(page, number).click();
  await page.getByRole('textbox', { name: '這張照片的一句話' }).fill(text);
  await page.getByRole('dialog', { name: /寫一句話/ }).getByRole('button', { name: '完成' }).click();
}

/** Space, right arrow, Space on the first photo. */
async function moveFirstRight(page: Page) {
  await handle(page, 1).focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toBeVisible();
  // The sensor starts listening for the arrows one tick after the pick-up.
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('status').filter({ hasText: '移到第 2 個位置' })).toHaveCount(1);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toHaveCount(0);
}

/** Waits for the save that follows a finished export, which the done screen does not wait for. */
async function storedAfter(page: Page, time: number) {
  await expect.poll(async () => (await stored(page)).projects.at(-1)?.updatedAt ?? 0).toBeGreaterThan(time);
  return stored(page);
}

const photosOf = (state: Stored, projectId: string) => state.photos.filter((photo) => photo.projectId === projectId);

test('lists a video after a reload, reopens it as it was, and re-exports into the same record', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(make(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '我做過的影片' })).toHaveCount(0);
  await pickSix(page);

  await openPhotos(page);
  await moveFirstRight(page);
  const made = await tiles(page);
  await closePhotos(page);
  await page.getByRole('button', { name: '標題' }).click();
  await titleField(page).fill('家庭旅行');
  await subtitleField(page).fill('從 1 月到 12 月');
  await page.getByRole('button', { name: '完成' }).click();
  await makeVideo(page);
  const first = await storedAfter(page, 0);
  await expect(notice(page)).toHaveCount(0);

  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('家庭旅行');
  await expect(rows(page)).toContainText(/\d{1,2}\/\d{1,2} · 6 張 · 畫中畫/);
  await expect(page.getByText('最多保留 10 支')).toBeVisible();
  await expect(page.getByText(/紀錄只存在這台裝置的這個瀏覽器.*7 天.*加到主畫面/)).toBeVisible();
  // The list takes the place of the introduction.
  await expect(page.getByRole('heading', { name: '5 種模板' })).toBeHidden();
  // The cover is the first photo of the video, which is now the second one picked.
  const corner = await rows(page)
    .locator('img')
    .evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 2, 2, 1, 1, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    });
  const second = [1, 3, 5].map((i) => parseInt(PHOTOS[1]!.color.slice(i, i + 2), 16));
  corner.forEach((value, i) => expect(Math.abs(value - second[i]!)).toBeLessThan(12));
  await page.screenshot({ path: artifact(testInfo, 'list') });

  await openRow(page);
  await expect(page.getByRole('button', { name: '畫中畫' })).toHaveAttribute('aria-pressed', 'true');
  await openPhotos(page);
  expect(await tiles(page)).toEqual(made);
  await closePhotos(page);
  await page.getByRole('button', { name: '標題' }).click();
  await expect(titleField(page)).toHaveValue('家庭旅行');
  await expect(subtitleField(page)).toHaveValue('從 1 月到 12 月');
  await page.getByRole('button', { name: '完成' }).click();

  // Unchanged: the same record, seed and all, with the same bytes and a newer time.
  await makeVideo(page);
  const again = await storedAfter(page, first.projects[0]!.updatedAt);
  expect(again.projects).toEqual([{ ...first.projects[0], updatedAt: again.projects[0]!.updatedAt }]);
  expect(again.photos).toEqual(first.photos);

  // A photo added and then one removed: still one record, holding exactly the photos in it.
  await backToEdit(page);
  const [extra] = await makePhotos(page, [{ width: 600, height: 600, color: '#444444' }]);
  await pickPhotos(page, [extra!], '加照片');
  await expect(page.getByText('7 張照片')).toBeVisible();
  await makeVideo(page);
  const seven = await storedAfter(page, again.projects[0]!.updatedAt);
  expect(seven.projects).toHaveLength(1);
  expect(seven.projects[0]!.id).toBe(first.projects[0]!.id);
  expect(seven.projects[0]!.seed).toBe(first.projects[0]!.seed);
  expect(seven.photos).toHaveLength(7);

  await backToEdit(page);
  await openPhotos(page);
  await page.getByRole('button', { name: '刪除第 1 張' }).click();
  await closePhotos(page);
  await makeVideo(page);
  const six = await storedAfter(page, seven.projects[0]!.updatedAt);
  expect(six.projects).toHaveLength(1);
  expect(six.photos).toHaveLength(6);
  expect(six.photos.map((photo) => photo.photoId)).not.toContain(made[0]![0]);

  await startNew(page);
  await expect(rows(page)).toHaveCount(1);
  await page.goto('/zh-cn');
  await expect(rows(page)).toContainText('6 张 · 画中画');
  await expect(page.getByText(/记录只存在这台设备的这个浏览器里.*7 天.*添加到主屏幕/)).toBeVisible();
});

test('keeps the captions of a video saved with Polaroid on their photos, through a save and a reload', async ({
  page,
}) => {
  await page.goto('/');
  await pickSix(page);
  await makeSaved(page, 'polaroid');
  await openPhotos(page);
  await moveFirstRight(page);
  await writeCaption(page, 1, '北海道');
  await writeCaption(page, 4, '生日');
  const made = await tiles(page);
  expect(made.map(([, caption]) => caption)).toEqual(['北海道', '', '', '生日', '', '']);
  await closePhotos(page);
  const before = (await stored(page)).projects[0]!;
  await makeVideo(page);
  await storedAfter(page, before.updatedAt);

  await page.reload();
  await openRow(page);
  await openPhotos(page);
  expect(await tiles(page)).toEqual(made);
});

test('keeps the template, seed and language of a video reopened on the other language page', async ({ page }) => {
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  const first = await storedAfter(page, 0);
  // As a video made with another template would have left it.
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put({ ...record, templateId: 'polaroid', seed: 12345 });
          tx.oncomplete = () => resolve();
        };
      }),
    first.projects[0]!,
  );

  await page.goto('/zh-cn');
  await expect(rows(page)).toContainText('拍立得');
  await openRow(page);
  // No longer offered, and still what the video is drawn with.
  await expect(page.getByTestId('preview-canvas')).toHaveAttribute('data-template', 'polaroid');
  await page.getByRole('button', { name: '标题' }).click();
  await expect(page.getByRole('textbox', { name: '副标题' }).or(page.getByRole('textbox', { name: '副标' }))).toHaveValue(
    '我的這一年',
  );
  await page.getByRole('button', { name: '完成' }).click();
  await page.getByRole('button', { name: '制作视频' }).click();
  await expect(page.getByRole('link', { name: '下载视频文件' })).toBeVisible({ timeout: 90_000 });

  const again = await storedAfter(page, first.projects[0]!.updatedAt);
  expect(again.projects).toHaveLength(1);
  expect(again.projects[0]).toMatchObject({
    id: first.projects[0]!.id,
    templateId: 'polaroid',
    seed: 12345,
    locale: 'zh-Hant',
    title: null,
    subtitle: null,
  });
});

test('deletes a video after asking, and leaves no key of it in either store', async ({ page }, testInfo) => {
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  await storedAfter(page, 0);
  await startNew(page);
  await pickSix(page);
  await page.getByRole('button', { name: '標題' }).click();
  await titleField(page).fill('第二支');
  await page.getByRole('button', { name: '完成' }).click();
  await makeVideo(page);
  await startNew(page);
  await expect(rows(page)).toHaveCount(2);
  const both = await stored(page);
  const [older, newer] = both.projects;
  expect(both.photos).toHaveLength(12);
  // Newest first.
  await expect(rows(page).first()).toContainText('第二支');

  // The steps for the Home Screen are offered where they apply: Safari on an iPhone.
  const howTo = page.getByRole('button', { name: '怎麼加到主畫面？' });
  if (testInfo.project.name === 'webkit') {
    await howTo.click();
    const sheet = page.getByRole('dialog', { name: '加到主畫面，紀錄不會不見' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: '知道了' }).click();
    await expect(sheet).toHaveCount(0);
  } else await expect(howTo).toHaveCount(0);

  const remove = page.getByRole('button', { name: '刪除「2026」' });
  // A bin, not the dots that look like a menu.
  await expect(remove.locator('svg[data-icon]')).toHaveAttribute('data-icon', 'bin');
  await remove.click();
  const question = page.getByRole('alertdialog', { name: '刪除這筆紀錄？' });
  await expect(question).toHaveAccessibleDescription('照片和設定會一起清掉。');
  await expect(question.locator(':focus')).toContainText('刪除這筆紀錄？');
  await answer(page, '取消');
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();
  await remove.click();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(rows(page)).toHaveCount(2);
  expect(await stored(page)).toEqual(both);

  await remove.click();
  await answer(page, '刪除');
  await expect(rows(page)).toHaveCount(1);
  const one = await stored(page);
  expect(one.projects).toEqual([newer]);
  expect(photosOf(one, older!.id)).toEqual([]);
  expect(one.photos).toEqual(photosOf(both, newer!.id));

  await page.getByRole('button', { name: '刪除「第二支」' }).click();
  await answer(page, '刪除');
  await expect(rows(page)).toHaveCount(0);
  expect(await stored(page)).toEqual({ projects: [], photos: [] });
  // With nothing left, the introduction is back.
  await expect(page.getByRole('heading', { name: '5 種模板' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  await expect(rows(page)).toHaveCount(0);
});

test('a deleted row hands the focus to the row in its place', async ({ page }) => {
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  await storedAfter(page, 0);
  await startNew(page);
  await expect(rows(page)).toHaveCount(1);
  await copyRecord(page, 3);
  await page.reload();
  await expect(rows(page)).toHaveCount(4);
  const bin = (index: number) => rows(page).nth(index).getByRole('button').last();
  const opens = (index: number) => rows(page).nth(index).getByRole('button').first();

  // The row, by its place, then the one that has the focus afterwards: the next, or the one before the last.
  for (const [gone, left, focused] of [
    [1, 3, 1],
    [2, 2, 1],
    [0, 1, 0],
  ] as const) {
    await bin(gone).click();
    await answer(page, '刪除');
    await expect(rows(page)).toHaveCount(left);
    await expect(opens(focused)).toBeFocused();
  }
  await bin(0).click();
  await answer(page, '刪除');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeFocused();
});

test('keeps the last 10 of 11 videos', async ({ page }) => {
  test.setTimeout(5 * 60_000);
  await page.goto('/');
  const files = await makePhotos(page, SMALL);
  const ids: string[] = [];
  for (let i = 0; i < 11; i++) {
    await pickPhotos(page, files);
    await makeVideo(page);
    await startNew(page);
    // The newest row is this video once its save is done.
    await expect
      .poll(async () => ids.includes((await rows(page).first().getAttribute('data-project-id')) ?? ids[0] ?? ''))
      .toBe(false);
    await expect(rows(page)).toHaveCount(Math.min(i + 1, 10));
    ids.push((await rows(page).first().getAttribute('data-project-id'))!);
  }
  expect(new Set(ids).size).toBe(11);

  await page.reload();
  await expect(rows(page)).toHaveCount(10);
  const kept = ids.slice(1);
  expect(await rows(page).evaluateAll((items) => items.map((item) => item.getAttribute('data-project-id')))).toEqual(
    [...kept].reverse(),
  );
  const state = await stored(page);
  expect(state.projects.map((project) => project.id)).toEqual(kept);
  expect(photosOf(state, ids[0]!)).toEqual([]);
  expect(state.photos).toHaveLength(60);
  for (const id of kept) expect(photosOf(state, id)).toHaveLength(6);
});

test('keeps the video and writes nothing partial when storage is full', async ({ page }, testInfo) => {
  // A full store, as the browser's own `put` would report it: thrown at once, or by aborting the transaction.
  // Either way it happens after some photos of the batch have already been queued.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    const written = new WeakMap<IDBTransaction, number>();
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      const full = (window as unknown as { __full?: 'throw' | 'abort' }).__full;
      if (!full || this.name !== 'photos') return put.apply(this, args);
      const count = (written.get(this.transaction) ?? 0) + 1;
      written.set(this.transaction, count);
      // The third photo of the save.
      if (count !== 3) return put.apply(this, args);
      const quota = () => new DOMException('injected', 'QuotaExceededError');
      if (full === 'throw') throw quota();
      const tx = this.transaction;
      const request = put.apply(this, args);
      queueMicrotask(() => {
        Object.defineProperty(tx, 'error', { get: quota });
        tx.abort();
      });
      return request;
    };
  });
  const setFull = (full: '' | 'throw' | 'abort') =>
    page.evaluate((full) => Object.assign(window, { __full: full }), full);
  const warning = notice(page);

  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  const first = await storedAfter(page, 0);

  // A new video.
  await startNew(page);
  await setFull('throw');
  await pickSix(page);
  await makeVideo(page);
  await expect(warning).toContainText('影片已做好，紀錄已滿');
  await page.screenshot({ path: artifact(testInfo, 'full') });
  expect(await stored(page)).toEqual(first);
  // The video itself is whole.
  const downloading = page.waitForEvent('download');
  await downloadLink(page).click();
  const file = testInfo.outputPath('video.mp4');
  await (await downloading).saveAs(file);
  expect((await probeMp4(await readFile(file))).frames).toBe(300);

  // A change to a kept video: the earlier save stays as it was.
  await startNew(page);
  await expect(rows(page)).toHaveCount(1);
  await openRow(page);
  await page.getByRole('button', { name: '標題' }).click();
  await titleField(page).fill('新的一句');
  await page.getByRole('button', { name: '完成' }).click();
  await setFull('abort');
  await makeVideo(page);
  await expect(warning).toContainText('影片已做好，紀錄已滿');
  expect(await stored(page)).toEqual(first);

  // With room again the change is kept, and the warning is gone.
  await backToEdit(page);
  await setFull('');
  await makeVideo(page);
  const after = await storedAfter(page, first.projects[0]!.updatedAt);
  expect(after.projects).toHaveLength(1);
  expect(JSON.stringify(after.projects[0])).toContain('新的一句');
  await expect(warning).toHaveCount(0);
});

test('skips damaged records, and a save deletes only those with a photo gone', async ({ page }) => {
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  const good = (await storedAfter(page, 0)).projects[0]!;

  await page.evaluate(
    (good) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const tx = open.result.transaction(['projects', 'photos'], 'readwrite');
          const projects = tx.objectStore('projects');
          projects.put({ id: 'junk-empty' });
          projects.put({ ...good, id: 'junk-version', v: 2 });
          projects.put({ ...good, id: 'junk-shape', photos: 'nope' });
          projects.put({ ...good, id: 'junk-null', photos: [null, null, null, null, null, null] });
          // Well formed, but none of its photos is there.
          projects.put({ ...good, id: 'junk-bare' });
          // Only its cover is there.
          projects.put({ ...good, id: 'junk-half', updatedAt: good.updatedAt - 1 });
          // Every photo is there, but one of them is not a picture's bytes. Only opening it can tell.
          projects.put({ ...good, id: 'junk-bytes', updatedAt: good.updatedAt - 2 });
          const photos = tx.objectStore('photos');
          const [first, , third] = good.photos as { id: string }[];
          const cover = photos.get([good.id, first!.id]);
          cover.onsuccess = () => photos.put({ ...cover.result, projectId: 'junk-half' });
          const all = photos.getAll();
          all.onsuccess = () => {
            for (const row of all.result.filter((row) => row.projectId === good.id)) {
              photos.put({ ...row, projectId: 'junk-bytes', ...(row.photoId === third!.id && { large: 'gone' }) });
            }
          };
          tx.oncomplete = () => resolve();
        };
      }),
    good,
  );
  const junk = ['junk-bare', 'junk-bytes', 'junk-empty', 'junk-half', 'junk-null', 'junk-shape', 'junk-version'];
  const junkKept = async () =>
    (await stored(page)).projects
      .map((project) => project.id)
      .filter((id) => id !== good.id)
      .sort();

  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toHaveAttribute('data-project-id', good.id);
  await expect(rows(page).last()).toHaveAttribute('data-project-id', 'junk-bytes');

  await openRow(page, 1);
  await expect(notice(page)).toContainText('這筆紀錄打不開');
  await expect(rows(page)).toHaveCount(1);

  await openRow(page, 0);
  await expect(make(page)).toBeEnabled();
  await makeVideo(page);
  await expect
    .poll(async () => (await stored(page)).projects.find((project) => project.id === good.id)!.updatedAt)
    .toBeGreaterThan(good.updatedAt);
  // `bare` and `half` can never be opened. The others may be a later version's, so they stay.
  expect(await junkKept()).toEqual(junk.filter((id) => id !== 'junk-bare' && id !== 'junk-half'));
  const after = await stored(page);
  expect(photosOf(after, 'junk-half')).toEqual([]);
  expect(photosOf(after, 'junk-bytes')).toHaveLength(6);
});

test('says when history cannot be opened, and still makes the video', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('injected', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(notice(page)).toContainText('這個瀏覽器沒辦法儲存紀錄');
  await expect(page.getByRole('heading', { name: '5 種模板' })).toBeVisible();
  await page.screenshot({ path: artifact(testInfo, 'unavailable') });

  await pickSix(page);
  await makeVideo(page);
  await expect(notice(page)).toContainText('影片已做好，但這次沒能存進紀錄');
  await expect(downloadLink(page)).toHaveAttribute('href', /^blob:/);
  await startNew(page);
  await expect(notice(page)).toContainText('這個瀏覽器沒辦法儲存紀錄');
  await expect(rows(page)).toHaveCount(0);
});

test('keeps nothing from a cancelled or failed export', async ({ page }) => {
  let counted = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/count') counted++;
  });
  await page.goto('/');
  await pickSix(page);
  await make(page).click();
  // Frames are being encoded.
  await expect.poll(async () => parseInt((await page.getByTestId('percent').textContent())!, 10)).toBeGreaterThan(10);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(make(page)).toBeEnabled();
  // Longer than the whole video would have taken.
  await page.waitForTimeout(3000);
  expect(await stored(page)).toEqual({ projects: [], photos: [] });
  expect(counted).toBe(0);

  await page.evaluate(() => {
    VideoEncoder.prototype.encode = () => {
      throw new DOMException('injected', 'EncodingError');
    };
  });
  await make(page).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '關閉' }).click();

  await page.getByRole('button', { name: '回首頁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '回首頁' }).click();
  await expect(page.getByRole('heading', { name: '5 種模板' })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  expect(await stored(page)).toEqual({ projects: [], photos: [] });
  expect(counted).toBe(0);
});

test('a record with a photo missing is not listed, takes no place among the 10, and goes with the next save', async ({
  page,
}) => {
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  const real = (await storedAfter(page, 0)).projects[0]!;
  await startNew(page);

  // Nine whole copies, older than the real one, and three newer ones with a photo gone.
  await page.evaluate(
    (real) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const tx = open.result.transaction(['projects', 'photos'], 'readwrite');
          const projects = tx.objectStore('projects');
          const photos = tx.objectStore('photos');
          const all = photos.getAll();
          all.onsuccess = () => {
            const copy = (id: string, updatedAt: number, skip = 0) => {
              projects.put({ ...real, id, updatedAt });
              for (const row of all.result.slice(skip)) photos.put({ ...row, projectId: id });
            };
            for (let i = 1; i <= 9; i++) copy(`whole-${i}`, real.updatedAt - i);
            for (let i = 1; i <= 3; i++) copy(`short-${i}`, real.updatedAt + i, 1);
          };
          tx.oncomplete = () => resolve();
        };
      }),
    real,
  );
  await page.reload();
  await expect(rows(page)).toHaveCount(10);
  const shortPhotos = (state: Stored) => state.photos.filter((photo) => photo.projectId.startsWith('short-'));
  expect(shortPhotos(await stored(page))).toHaveLength(15);

  await pickSix(page);
  await makeVideo(page);
  // Only the oldest whole one made way for the new video.
  await expect.poll(async () => (await stored(page)).projects.map((p) => p.id)).not.toContain('whole-9');
  const state = await stored(page);
  expect(state.projects.map((project) => project.id).filter((id) => id.startsWith('short-'))).toEqual([]);
  expect(shortPhotos(state)).toEqual([]);
  expect(state.projects).toHaveLength(10);
  expect(state.photos).toHaveLength(60);
  await startNew(page);
  await expect(rows(page)).toHaveCount(10);
});

for (const [home, words] of [
  ['/', { pick: '從相簿選照片', make: '製作影片', again: '做新的', remove: '刪除「2026」', sure: '刪除', failed: '沒能刪除，這筆紀錄還在' }],
  ['/zh-cn', { pick: '从相册选照片', make: '制作视频', again: '做新的', remove: '删除「2026」', sure: '删除', failed: '没能删除，这条记录还在' }],
] as const) {
  test(`says so on ${home} when a video cannot be deleted, and keeps it`, async ({ page }) => {
    await page.addInitScript(() => {
      const remove = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (key) {
        // The second of the two deletes, so the first must be rolled back.
        if ((window as unknown as { __locked?: boolean }).__locked && this.name === 'photos') {
          throw new DOMException('injected', 'UnknownError');
        }
        return remove.call(this, key);
      };
    });
    await page.goto(home);
    await pickPhotos(page, await makePhotos(page, SMALL), words.pick);
    await page.getByRole('button', { name: words.make }).click();
    await page.getByRole('button', { name: words.again }).click({ timeout: 90_000 });
    await expect(rows(page)).toHaveCount(1);
    const kept = await stored(page);

    await page.evaluate(() => Object.assign(window, { __locked: true }));
    const remove = async () => {
      await page.getByRole('button', { name: words.remove }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: words.sure, exact: true }).click();
    };
    await remove();
    await expect(notice(page)).toContainText(words.failed);
    await expect(rows(page)).toHaveCount(1);
    expect(await stored(page)).toEqual(kept);

    await page.evaluate(() => Object.assign(window, { __locked: false }));
    await remove();
    await expect(rows(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
  });
}

test('a double tap on a video opens it once and leaves no thumbnail behind', async ({ page }) => {
  await watchPictureUrls(page);
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  await storedAfter(page, 0);
  await startNew(page);
  await expect(rows(page)).toHaveCount(1);
  // The cover.
  await expect.poll(() => pictureUrls(page)).toBe(1);

  await rows(page)
    .getByRole('button')
    .first()
    .evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
  await expect(make(page)).toBeEnabled();
  await page.waitForTimeout(500);
  // One for each of the six photos, the cover's gone with the list.
  expect(await pictureUrls(page)).toBe(6);
});

test('a video read after photos were picked is dropped and leaves no thumbnail behind', async ({ page }) => {
  await watchPictureUrls(page);
  await page.goto('/');
  await pickSix(page);
  await makeVideo(page);
  await storedAfter(page, 0);
  await startNew(page);
  await expect(rows(page)).toHaveCount(1);
  const files = await makePhotos(page, SMALL);

  // A real write transaction, kept busy: the read behind the next tap has to wait for it.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const store = open.result.transaction(['projects', 'photos'], 'readwrite').objectStore('projects');
          const spin = () => {
            const request = store.count();
            request.onsuccess = () => {
              if (!(window as unknown as { __release?: boolean }).__release) spin();
            };
          };
          spin();
          resolve();
        };
      }),
  );
  await openRow(page);
  await pickPhotos(page, files.slice(0, 5));
  await expect(page.getByText('再選 1 張就能預覽')).toBeVisible();
  await page.evaluate(() => Object.assign(window, { __release: true }));
  await page.waitForTimeout(1000);
  // Still the five just picked, and only their thumbnails.
  await expect(page.getByText('5 張照片')).toBeVisible();
  expect(await pictureUrls(page)).toBe(5);
});
