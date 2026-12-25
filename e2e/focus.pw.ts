import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { settle, stillVideo } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { openSavedAs } from './helpers/stored';

/**
 * Whoever moves with the keyboard can see where they are: every control shows a ring, and some part of it
 * reaches 3:1 against what was there before (WCAG 1.4.11), all the way round. A text field is the exception: it is
 * typed into on the picture, on a phone too, so it shows a line under its words and no box.
 */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const NO_RING = '*:focus-visible { outline: none !important; box-shadow: none !important; border-color: transparent !important; }';

/**
 * What the focus indicator changes around the focused control, in pixels at 3:1 or more: `ring` per pixel of its
 * whole outline, `under` per pixel of its bottom edge, and `elsewhere`, the count above and beside it.
 */
async function focusStrength(page: Page) {
  const box = await page.evaluate(() => {
    document.activeElement!.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const { left, top, right, bottom } = document.activeElement!.getBoundingClientRect();
    return { left: Math.max(0, left), top: Math.max(0, top), right: Math.min(innerWidth, right), bottom: Math.min(innerHeight, bottom) };
  });
  const shoot = async () => (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64');
  const ringed = await shoot();
  const off = await page.addStyleTag({ content: NO_RING });
  const bare = await shoot();
  await off.evaluate((style) => (style as Element).remove());

  return page.evaluate(
    async ({ ringed, bare, box }) => {
      const pixels = async (shot: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height);
      };
      const [a, b] = [await pixels(ringed), await pixels(bare)];
      const linear = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      const luminance = (data: Uint8ClampedArray, i: number) =>
        0.2126 * linear(data[i]!) + 0.7152 * linear(data[i + 1]!) + 0.0722 * linear(data[i + 2]!);
      // The band the ring can be in: eight pixels either side of the control's edge.
      const REACH = 8;
      let strong = 0;
      let under = 0;
      let elsewhere = 0;
      for (let y = Math.max(0, Math.floor(box.top - REACH)); y < Math.min(a.height, box.bottom + REACH); y++) {
        for (let x = Math.max(0, Math.floor(box.left - REACH)); x < Math.min(a.width, box.right + REACH); x++) {
          const inside = x >= box.left + REACH && x < box.right - REACH && y >= box.top + REACH && y < box.bottom - REACH;
          if (inside) continue;
          const i = (y * a.width + x) * 4;
          const [dark, light] = [luminance(a.data, i), luminance(b.data, i)].sort((m, n) => m - n);
          if ((light! + 0.05) / (dark! + 0.05) < 3) continue;
          strong++;
          // The pixel row a fractional edge falls in counts as below it.
          if (y >= Math.floor(box.bottom)) under++;
          else elsewhere++;
        }
      }
      return {
        ring: strong / (2 * (box.right - box.left + box.bottom - box.top)),
        under: under / (box.right - box.left),
        elsewhere,
      };
    },
    { ringed, bare, box },
  );
}

/**
 * Tabs through the screen, or through `root` where a modal dialog keeps the keyboard, until every control there has
 * had the focus, and measures what each one shows.
 */
async function expectRings(page: Page, where: string, root = 'body') {
  // Safari moves between links and buttons with Option held.
  const tab = test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab';
  await settle(page);
  const count = await page.evaluate((root) => {
    for (const old of document.querySelectorAll('[data-focus]')) old.removeAttribute('data-focus');
    const controls = [...document.querySelector(root)!.querySelectorAll('a[href], button, input, textarea, select, [tabindex]')].filter(
      (element) =>
        !element.matches(':disabled, [tabindex="-1"]') && !element.closest('[inert]') && element.checkVisibility({ visibilityProperty: true }),
    );
    controls.forEach((element, i) => element.setAttribute('data-focus', String(i)));
    return controls.length;
  }, root);
  expect(count, `${where}: controls on the screen`).toBeGreaterThan(0);

  const reached = new Set<string>();
  const rings: number[] = [];
  const lines: number[] = [];
  // Room for a lap round the browser's own stop and for what else takes the focus, a scroller for one.
  for (let i = 0; i < count * 2 + 8 && reached.size < count; i++) {
    await page.keyboard.press(tab);
    const focused = await page.evaluate(() => {
      const element = document.activeElement!;
      // Not a stop of the keyboard's: the hidden file input keeps the focus the picker left on it.
      if (element === document.body || element.matches('[tabindex="-1"]')) return null;
      const { outlineStyle, outlineColor, boxShadow, borderBottomWidth } = getComputedStyle(element);
      const outlined = outlineStyle !== 'none' && outlineColor !== 'rgba(0, 0, 0, 0)';
      return {
        id: element.getAttribute('data-focus'),
        name: `${element.tagName.toLowerCase()} «${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 16)}»`,
        textField: element.matches('textarea'),
        ring: outlined || boxShadow !== 'none',
        line: boxShadow !== 'none' || parseFloat(borderBottomWidth) > 0,
        outlined,
      };
    });
    // Unmarked: the framework's own, or a scrolling region the browser lets the keyboard into.
    if (!focused || (focused.id !== null && reached.has(focused.id))) continue;
    const strength = await focusStrength(page);
    if (focused.textField) {
      expect.soft(focused.line, `${where}: ${focused.name} has a line under it`).toBe(true);
      expect.soft(focused.outlined, `${where}: ${focused.name} has no outline`).toBe(false);
      expect.soft(strength.under, `${where}: ${focused.name}, line at 3:1 along its bottom`).toBeGreaterThanOrEqual(1);
      expect.soft(strength.elsewhere, `${where}: ${focused.name}, nothing above or beside it`).toBe(0);
      lines.push(strength.under);
    } else {
      expect.soft(focused.ring, `${where}: ${focused.name} has a ring`).toBe(true);
      expect.soft(strength.ring, `${where}: ${focused.name}, ring at 3:1 around it`).toBeGreaterThanOrEqual(1);
      rings.push(strength.ring);
    }
    if (focused.id !== null) reached.add(focused.id);
  }
  expect(reached.size, `${where}: controls the keyboard reached`).toBe(count);
  const weakest = (what: string, all: number[]) => (all.length ? `, weakest ${what} ${Math.min(...all).toFixed(2)}` : '');
  console.log(
    `focus (${test.info().project.name}) ${where}: ${reached.size} controls${weakest('ring', rings)}${weakest('line', lines)}`,
  );
  return lines.length;
}

const make = (page: Page) => page.getByRole('button', { name: '製作影片' });

test('the home page shows the focus, on a phone and on a wide screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  // At 390×664 the sticky pick button lies over the horizon's amber glow, the hardest place for a ring.
  for (const [width, height] of [
    [390, 664],
    [1366, 650],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectRings(page, `home ${width}×${height}`);
  }
});

test('the editor, its sheets, the alerts, the done screen and a history row show the focus', async ({ page }) => {
  test.setTimeout(400_000);
  await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
  await installHolds(page);
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
  // A still picture, so that only the ring differs between two photographs of it.
  await page.getByRole('button', { name: '暫停' }).click();
  await expectRings(page, 'editor');

  await page.getByRole('button', { name: /張照片/ }).click();
  await expectRings(page, 'photo sheet');
  // With the offer to put a photo back, which stays for as long as it takes.
  await hold(page, 'undo');
  await page.getByRole('button', { name: '刪除第 6 張' }).click();
  await expect(page.getByTestId('undo-bar')).toBeVisible();
  await expectRings(page, 'photo sheet with the undo bar');
  await page.getByRole('button', { name: '復原' }).click();
  await hold(page, null);
  await page.getByRole('button', { name: '完成' }).last().click();

  await page.getByRole('button', { name: '回首頁' }).click();
  await expectRings(page, 'leave alert', '[role="alertdialog"]');
  await page.getByRole('alertdialog').getByRole('button', { name: '取消' }).click();

  await page.getByRole('button', { name: '標題' }).click();
  expect(await expectRings(page, 'title')).toBe(2);
  await page.getByRole('button', { name: '完成' }).last().click();

  await hold(page, 'error');
  await make(page).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expectRings(page, 'failed alert');
  await page.getByRole('button', { name: '關閉' }).click();
  await hold(page, null);

  await make(page).click();
  await expect(page.getByRole('heading', { name: '影片做好了' })).toBeVisible({ timeout: 90_000 });
  await stillVideo(page);
  await expectRings(page, 'done');

  await page.getByRole('button', { name: '做新的' }).click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expectRings(page, 'history');
  await page.getByRole('button', { name: /^刪除「/ }).click();
  await expectRings(page, 'delete alert', '[role="alertdialog"]');

  // Only a video saved with Polaroid or Months still has the caption screen.
  await page.getByRole('alertdialog').getByRole('button', { name: '取消' }).click();
  await openSavedAs(page, 'polaroid');
  await page.getByRole('button', { name: '暫停' }).click();
  await page.getByRole('button', { name: /張照片/ }).click();
  await page.getByRole('button', { name: '第 1 張，寫一句話' }).click();
  expect(await expectRings(page, 'caption')).toBe(1);
});

// A white photo is the palest backdrop the text mode can have: it dims it, and no more.
test('the text fields show their line over a white photo', async ({ page }) => {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL.map((photo) => ({ ...photo, color: '#ffffff' }))));
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: '暫停' }).click();
  await page.getByRole('button', { name: '標題' }).click();
  expect(await expectRings(page, 'title over white')).toBe(2);
});
