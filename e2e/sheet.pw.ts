import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { hold, installHolds } from './helpers/hold';
import { pictureUrls, watchPictureUrls } from './helpers/urls';

/** The photo sheet and its undo, and the alerts that ask before something is thrown away. */

let pageErrors: Error[];
/** The browser's own boxes, which show the site's address. None is wanted. */
let browserDialogs: string[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  browserDialogs = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  page.on('dialog', (dialog) => {
    browserDialogs.push(dialog.message());
    void dialog.dismiss();
  });
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
  expect(browserDialogs).toEqual([]);
});

/** Safari moves between buttons with Option held. */
const tab = () => (test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab');
const EIGHT = [...SMALL, ...SMALL.slice(0, 2)];
const make = (page: Page) => page.getByRole('button', { name: '製作影片' });
const sheet = (page: Page) => page.getByRole('dialog', { name: '照片' });
const bar = (page: Page) => page.getByTestId('undo-bar');
const undo = (page: Page) => bar(page).getByRole('button', { name: '復原' });
const remove = (page: Page, number: number) => page.getByRole('button', { name: `刪除第 ${number} 張` }).click();

/** `[id, caption]` of every photo in the sheet, in order. */
const tiles = (page: Page) =>
  page
    .getByTestId('photo-tile')
    .evaluateAll((items) => items.map((item) => [item.getAttribute('data-photo-id'), item.getAttribute('data-caption')]));

async function openSheet(page: Page) {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, EIGHT));
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: /張照片/ }).click();
  await expect(page.getByTestId('photo-tile')).toHaveCount(8);
}

test('the photo sheet has the dusk look', async ({ page }) => {
  await openSheet(page);
  const look = await sheet(page).evaluate((element) => {
    const { backgroundImage, color } = getComputedStyle(element);
    return { backgroundImage, color };
  });
  expect(look.backgroundImage).toContain('linear-gradient');
  expect(look.color).toBe('rgb(247, 240, 225)');
});

test('a deleted photo comes back where it was, with its caption', async ({ page }) => {
  await watchPictureUrls(page);
  await openSheet(page);
  await page.getByRole('button', { name: '第 2 張，寫一句話' }).click();
  await page.getByRole('textbox', { name: '這張照片的一句話' }).fill('北海道');
  await page.getByRole('dialog', { name: /寫一句話/ }).getByRole('button', { name: '完成' }).click();
  const before = await tiles(page);
  expect(before[1]![1]).toBe('北海道');

  await remove(page, 2);
  await expect(page.getByTestId('photo-tile')).toHaveCount(7);
  await expect(page.getByRole('status').filter({ hasText: '已刪除' })).toHaveCount(1);
  // Its thumbnail is still needed.
  expect(await pictureUrls(page)).toBe(8);
  await undo(page).click();
  await expect(bar(page)).toHaveCount(0);
  expect(await tiles(page)).toEqual(before);
  expect(await pictureUrls(page)).toBe(8);
  // And it is drawn again, in the sheet and in the video.
  await expect
    .poll(() =>
      page.getByTestId('photo-tile').nth(1).locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
});

test('the offer runs out after about 6 seconds and the photo stays deleted', async ({ page }) => {
  await watchPictureUrls(page);
  await openSheet(page);
  await remove(page, 2);
  const deleted = Date.now();
  await expect(bar(page)).toBeVisible();
  const kept = await tiles(page);
  await expect(bar(page)).toHaveCount(0, { timeout: 10_000 });
  expect(Date.now() - deleted).toBeGreaterThan(5000);
  expect(await tiles(page)).toEqual(kept);
  expect(await pictureUrls(page)).toBe(7);
});

test('a second delete takes the offer over, with its own full time', async ({ page }) => {
  await watchPictureUrls(page);
  await openSheet(page);
  const all = await tiles(page);
  await remove(page, 2);
  await page.waitForTimeout(4000);
  await remove(page, 2);
  expect(await pictureUrls(page)).toBe(7);
  // Past the first offer's time, the second one still stands.
  await page.waitForTimeout(3500);
  await undo(page).click();
  expect(await tiles(page)).toEqual(all.filter((_, i) => i !== 1));
  await expect(bar(page)).toHaveCount(0);
});

test('closing the sheet ends the offer and frees the thumbnail', async ({ page }) => {
  await watchPictureUrls(page);
  await openSheet(page);
  await remove(page, 8);
  await sheet(page).getByRole('button', { name: '完成' }).click();
  expect(await pictureUrls(page)).toBe(7);
  await page.getByRole('button', { name: /張照片/ }).click();
  await expect(page.getByTestId('photo-tile')).toHaveCount(7);
  await expect(bar(page)).toHaveCount(0);
});

/** Both choices in an alert, as they are drawn. */
const choices = (page: Page) =>
  page.getByRole('alertdialog').locator('button').evaluateAll((buttons) =>
    buttons.map((button) => {
      const { color, fontWeight } = getComputedStyle(button);
      return `${color} ${fontWeight}`;
    }),
  );

test('leaving the editor is asked in the styled alert', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
  const close = page.getByRole('button', { name: '回首頁' });
  const question = page.getByRole('alertdialog', { name: '回首頁？現在的照片和文字會清掉。' });

  await close.click();
  // The focus is in the alert, on neither choice; the keyboard's first stop is the harmless one.
  await expect(question.locator(':focus')).toContainText('現在的照片和文字會清掉');
  await page.keyboard.press(tab());
  await expect(question.getByRole('button', { name: '取消' })).toBeFocused();
  const [cancel, destroy] = await choices(page);
  expect(destroy).not.toBe(cancel);
  // The keyboard stays in the alert.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press(tab());
    expect(await page.evaluate(() => !!document.activeElement!.closest('.dusk-editor'))).toBe(false);
  }
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(close).toBeFocused();
  await expect(page.getByText('6 張照片')).toBeVisible();

  await close.click();
  await question.getByRole('button', { name: '取消' }).click();
  await expect(close).toBeFocused();
  // A second time round, the alert still works.
  await close.click();
  await question.getByRole('button', { name: '回首頁' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeVisible();
});

test('the failed alert takes the focus, and Escape closes it', async ({ page }) => {
  await installHolds(page);
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await hold(page, 'error');
  await make(page).click();
  const alert = page.getByRole('alertdialog', { name: '這次沒做成功' });
  await expect(alert.locator(':focus')).toContainText('這次沒做成功');
  await page.keyboard.press(tab());
  await expect(alert.getByRole('button', { name: '再試一次' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(alert).toHaveCount(0);
  await expect(make(page)).toBeEnabled();
});
