import { expect, type Page, test } from '@playwright/test';
import { dictionaries, type Locale, LOCALE_PATH } from '../src/i18n';
import { unbroken } from '../src/ui/unbroken';
import { makeMany, makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { hold, installHolds } from './helpers/hold';
import { makeSaved } from './helpers/stored';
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

/** With `saved`, the video is first saved and reopened as one made with that template. */
async function openSheet(page: Page, saved?: 'polaroid') {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, EIGHT));
  await expect(make(page)).toBeEnabled();
  if (saved) await makeSaved(page, saved);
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
  // Only a video saved with Polaroid or Months still takes captions.
  await openSheet(page, 'polaroid');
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
  const question = page.getByRole('alertdialog', { name: '回首頁？' });

  await close.click();
  await expect(question).toHaveAccessibleDescription('現在的照片和文字會清掉。');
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

/** The lines each paragraph of the alert is broken into. */
const alertLines = (page: Page) =>
  page
    .getByRole('alertdialog')
    .locator('h2, p')
    .evaluateAll((parts) =>
      parts.map((part) => {
        const node = part.firstChild!;
        const range = document.createRange();
        const lines: string[] = [];
        let top = -Infinity;
        for (let i = 0; i < node.textContent!.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = [...range.getClientRects()].at(-1)!;
          // The space a line breaks at stays with that line, wherever the browser says it is drawn.
          if (rect.top > top + 4 && node.textContent![i] !== ' ') {
            lines.push('');
            top = rect.top;
          }
          lines[lines.length - 1] += node.textContent![i];
        }
        return lines;
      }),
    );

/** A line ends where the words pause, or before «或». Never inside a group of characters, or beside a Latin name. */
const expectWholeGroups = (parts: string[][], where: string) => {
  for (const lines of parts) {
    for (const [i, line] of lines.slice(0, -1).entries()) {
      const whole = /[，。？！]$/.test(line) || (line.endsWith(' ') && lines[i + 1]!.startsWith('或'));
      expect.soft(whole, `${where}: ${lines.join(' / ')}`).toBe(true);
    }
  }
};

for (const locale of ['zh-Hant', 'zh-Hans'] as const satisfies readonly Locale[]) {
  test(`${locale}: an alert asks on one line, says what follows on the next, and breaks no words`, async ({ page }) => {
    const t = dictionaries[locale];
    await installHolds(page);
    await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
    await page.goto(LOCALE_PATH[locale]);
    await pickPhotos(page, await makePhotos(page, SMALL), t.pickFromAlbum);
    await expect(page.getByRole('button', { name: t.make })).toBeEnabled();
    const alert = page.getByRole('alertdialog');

    /** The open alert at the narrowest phones. */
    const check = async (name: string, sentence?: string) => {
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: 700 });
        const parts = await alertLines(page);
        console.log(`alert (${test.info().project.name}) ${locale} ${name} ${width}: ${parts.map((lines) => lines.join(' / ')).join(' | ')}`);
        expectWholeGroups(parts, `${name} at ${width}`);
        if (!sentence) continue;
        const at = sentence.indexOf('？') + 1;
        expect(parts, `${name} at ${width}`).toEqual([[sentence.slice(0, at)], [sentence.slice(at)]]);
      }
    };

    await page.getByRole('button', { name: t.closeEditor }).click();
    await check('leave', t.confirmDiscard);
    await alert.getByRole('button', { name: t.cancel }).click();

    await hold(page, 'error');
    await page.getByRole('button', { name: t.make }).click();
    await expect(alert).toBeVisible();
    await check('failed');
    // The other two reasons, put in the same place.
    for (const body of [t.failedStalled, t.failedRestart]) {
      await alert.locator('p').evaluate((p, body) => void (p.firstChild!.textContent = body), unbroken(body));
      await check('failed, another reason');
    }
    await alert.getByRole('button', { name: t.close }).click();
    await hold(page, null);

    await page.getByRole('button', { name: t.make }).click();
    await page.getByRole('button', { name: t.startOver }).click({ timeout: 90_000 });
    await page.getByTestId('history-row').getByRole('button').last().click();
    await check('delete', t.historyDeleteConfirm);
  });
}

/** The focus is on the first button of the tile at `number`, the photo itself. */
const onTile = (page: Page, number: number) =>
  expect(page.getByRole('button', { name: `第 ${number} 張`, exact: true })).toBeFocused();

test('leaving the editor hands the focus to the pick button', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: '回首頁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '回首頁' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeFocused();
});

test('every way out of the failed alert leaves the focus on the next control', async ({ page }) => {
  await installHolds(page);
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
  const alert = page.getByRole('alertdialog');
  await hold(page, 'error');

  await make(page).click();
  await alert.getByRole('button', { name: '關閉' }).click();
  await expect(make(page)).toBeFocused();
  await make(page).click();
  await expect(alert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(make(page)).toBeFocused();

  await make(page).click();
  await expect(alert).toBeVisible();
  await hold(page, 'encoding');
  await alert.getByRole('button', { name: '再試一次' }).click();
  // The make button is gone while the video is made: cancel is what there is to press.
  await expect(page.getByRole('button', { name: '取消' })).toBeFocused();
});

test('the focus follows a photo deleted, put back, or gone for good', async ({ page }) => {
  await installHolds(page);
  await openSheet(page);
  const press = async (name: string | RegExp) => {
    await page.getByRole('button', { name, exact: typeof name === 'string' }).focus();
    await page.keyboard.press('Enter');
  };

  // By keyboard: the tile that takes the deleted one's place, and the last one when the last goes.
  await hold(page, 'undo');
  await press('刪除第 2 張');
  await onTile(page, 2);
  await press('刪除第 7 張');
  await onTile(page, 6);
  // Put back: the photo itself, by a tap as well as by keyboard.
  await undo(page).click();
  await onTile(page, 7);
  await press('刪除第 3 張');
  await press('復原');
  await onTile(page, 3);

  // The offer runs out under the focus.
  await hold(page, null);
  await press('刪除第 4 張');
  await undo(page).focus();
  await expect(bar(page)).toHaveCount(0, { timeout: 10_000 });
  await onTile(page, 4);
  // And with the focus elsewhere it stays there.
  await press('刪除第 4 張');
  const done = sheet(page).getByRole('button', { name: '完成' });
  await done.focus();
  await expect(bar(page)).toHaveCount(0, { timeout: 10_000 });
  await expect(done).toBeFocused();
});

test('adding photos ends the offer, so that 30 stay the most', async ({ page }) => {
  await installHolds(page);
  await page.goto('/');
  const many = await makeMany(page, 30);
  await pickPhotos(page, many);
  await expect(make(page)).toBeEnabled({ timeout: 60_000 });
  await page.getByRole('button', { name: /張照片/ }).click();
  await hold(page, 'undo');
  await remove(page, 1);
  await expect(bar(page)).toBeVisible();
  await pickPhotos(page, many.slice(0, 1), '加照片');
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: /張照片/ }).click();
  await expect(page.getByTestId('photo-tile')).toHaveCount(30);
  await expect(bar(page)).toHaveCount(0);
});

test('undo after a reorder puts the photo back at its old number', async ({ page }) => {
  await installHolds(page);
  await openSheet(page);
  const all = await tiles(page);
  await hold(page, 'undo');
  await remove(page, 2);
  await page.getByRole('button', { name: '第 1 張', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toBeVisible();
  // The sensor starts listening for the arrows one tick after the pick-up.
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('status').filter({ hasText: '移到第 2 個位置' })).toHaveCount(1);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('lifted')).toHaveCount(0);
  await undo(page).click();
  const [first, second, third, ...rest] = all;
  expect(await tiles(page)).toEqual([third, second, first, ...rest]);
});

test('leaving after a delete frees every thumbnail', async ({ page }) => {
  await watchPictureUrls(page);
  await openSheet(page);
  await remove(page, 2);
  await sheet(page).getByRole('button', { name: '完成' }).click();
  await page.getByRole('button', { name: '回首頁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '回首頁' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeVisible();
  await expect.poll(() => pictureUrls(page)).toBe(0);
});
