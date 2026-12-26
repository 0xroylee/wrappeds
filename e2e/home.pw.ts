import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { settle } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { copyRecord } from './helpers/stored';

/** The home page: the pick button that floats over a long page, and the template cards. */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  // On an iPhone this sheet would cover the home page after the first video.
  await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`;
const THREADS = `${IPHONE} Mobile/15E148 Barcelona 390.0.0.28.85`;

const pickButton = (page: Page) => page.getByRole('button', { name: '從相簿選照片' });
const backdrop = (page: Page) => page.getByTestId('pick-backdrop');

/**
 * Where the pick button is, the words that cross the strip it lies in, and whether any word of the page reaches
 * under its top, on screen or further down.
 */
const pickBar = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>('.pick-bar')!;
    const now = bar.querySelector('button')!.getBoundingClientRect();
    const column = bar.parentElement!;
    const under: string[] = [];
    let reaches = false;
    const walker = document.createTreeWalker(column, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      if (!node.textContent!.trim() || bar.contains(element)) continue;
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = [...range.getClientRects()].filter((line) => line.right > 0 && line.left < innerWidth);
      if (lines.some((line) => line.bottom > now.top)) reaches = true;
      if (lines.some((line) => line.bottom > now.top && line.top < now.bottom)) under.push(node.textContent!.trim());
    }
    return { reaches, top: now.top, under };
  });

/** How far under the button's top the backdrop fades from nothing to solid. */
const FADE = 16;

/** Whether anything of the page shows under the backdrop's fade, from there to the foot of the window. */
async function hidesThePage(page: Page, top: number) {
  const { width, height } = page.viewportSize()!;
  const y = Math.ceil(top + FADE);
  // Short of the very last row: at Pixel 7's 2.625 pixels per point it is half outside the window.
  const clip = { x: 0, y, width, height: height - y - 1 };
  const shoot = () => page.screenshot({ clip, animations: 'disabled' });
  const shown = await shoot();
  const off = await page.addStyleTag({
    content: '.sky > div:first-child > :not(.pick-bar), .meadow, .ground > * { visibility: hidden !important; }',
  });
  const bare = await shoot();
  await off.evaluate((style) => (style as Element).remove());
  return shown.equals(bare);
}

/** Whether the page just above the button's top is drawn the same with the backdrop as without it. */
async function leavesTheRestAlone(page: Page, top: number) {
  const { width } = page.viewportSize()!;
  const clip = { x: 0, y: Math.floor(top) - 40, width, height: 40 };
  const shoot = () => page.screenshot({ clip, animations: 'disabled' });
  const shown = await shoot();
  const off = await page.addStyleTag({ content: '[data-testid="pick-backdrop"] { display: none !important; }' });
  const bare = await shoot();
  await off.evaluate((style) => (style as Element).remove());
  // Not byte for byte: taking a layer away redraws an icon's soft edge a few levels differently. A fade over words
  // is tens of levels.
  const most = await page.evaluate(
    async (shots) => {
      const [a, b] = await Promise.all(
        shots.map(async (shot) => {
          const image = new Image();
          image.src = `data:image/png;base64,${shot}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      return a!.reduce((most, value, i) => Math.max(most, Math.abs(value - b![i]!)), 0);
    },
    [shown.toString('base64'), bare.toString('base64')],
  );
  return most <= 8;
}

/**
 * The points over, beside and under the button where a tap meets the wrong thing. With the backdrop drawn, its solid
 * part takes the tap, so a near miss cannot reach a row or a card hidden there; its fade and everything above it let
 * the tap through. Without the backdrop, only the button takes taps.
 */
const wrongTaps = (page: Page, covers: boolean, fade: number) =>
  page.evaluate(
    ([covers, fade]) => {
      const bar = document.querySelector('.pick-bar')!;
      const button = bar.querySelector('button')!.getBoundingClientRect();
      const wrong: string[] = [];
      for (const x of [6, button.left - 6, innerWidth / 2, button.right + 6, innerWidth - 6]) {
        for (const y of [button.top - 24, button.top - 8, button.top + 8, button.top + 28, innerHeight - 4]) {
          if (x > button.left && x < button.right && y > button.top && y < button.bottom) continue;
          const taken = bar.contains(document.elementFromPoint(x, y));
          const solid = covers && y > button.top + fade;
          if (taken !== solid) wrong.push(`${Math.round(x)},${Math.round(y)} ${taken ? 'taken' : 'let through'}`);
        }
      }
      return wrong;
    },
    [covers, fade] as const,
  );

/** The rule at one window: words under the button have the backdrop over them; with none there, it is not drawn. */
async function expectPickBar(page: Page, where: string, covers: boolean) {
  await expect(pickButton(page)).toBeEnabled();
  await expect.poll(async () => (await pickBar(page)).reaches, { message: `${where}: words under the button` }).toBe(covers);
  const bar = await pickBar(page);
  console.log(`pick bar (${test.info().project.name}) ${where}: covers ${bar.reaches}, words in its strip ${bar.under.length}`);
  if (!covers) {
    await expect(backdrop(page), where).toBeHidden();
    expect(bar.under, `${where}: words beside the button`).toEqual([]);
    expect(await wrongTaps(page, false, FADE), `${where}: only the button takes taps`).toEqual([]);
    return;
  }
  await expect(backdrop(page), where).toBeVisible();
  // Two pictures of the page are compared below, so nothing may still be loading.
  await settle(page);
  const box = (await backdrop(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x, `${where}: the backdrop starts at the left edge`).toBeLessThanOrEqual(0);
  expect(box.x + box.width, `${where}: and reaches the right one`).toBeGreaterThanOrEqual(width);
  expect(box.y, `${where}: it dims nothing above the button's top`).toBeGreaterThanOrEqual(bar.top - 0.5);
  expect(box.y, `${where}: and starts there`).toBeLessThanOrEqual(bar.top + 0.5);
  expect(box.y + box.height, `${where}: and reaches the foot of the window`).toBeGreaterThanOrEqual(height);
  expect(await hidesThePage(page, bar.top), `${where}: nothing shows through under the button`).toBe(true);
  expect(await leavesTheRestAlone(page, bar.top), `${where}: what is above the button is not dimmed`).toBe(true);
  expect(await wrongTaps(page, true, FADE), `${where}: the solid part takes taps, the fade lets them through`).toEqual([]);
}

/** Width, height, and whether the page's words reach under the button there. */
type Window = readonly [number, number, boolean];

for (const [name, userAgent, windows] of [
  ['inside Threads', THREADS, [[390, 700, true], [375, 600, true], [390, 844, false]]],
  ['in Safari', SAFARI, [[375, 500, true], [390, 664, false], [390, 844, false]]],
] as const satisfies readonly (readonly [string, string, readonly Window[]])[]) {
  test.describe(name, () => {
    test.use({ userAgent });
    test('the pick button has a backdrop only while words are under it', async ({ page }) => {
      await page.goto('/');
      for (const [width, height, covers] of windows) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => scrollTo(0, 0));
        await expectPickBar(page, `${name} ${width}×${height}`, covers);
        if (!covers) continue;
        // At the foot of the page the button is back at its own place.
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await expectPickBar(page, `${name} ${width}×${height}, scrolled to the foot`, false);
      }
    });
  });
}

/** Eight videos in the history, the home page on screen. */
async function longHistory(page: Page) {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await page.getByRole('button', { name: '製作影片' }).click();
  await page.getByRole('button', { name: '做新的' }).click({ timeout: 90_000 });
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  // Seven more like it.
  await copyRecord(page, 7);
  await page.reload();
  await expect(page.getByTestId('history-row')).toHaveCount(8);
}

const toFoot = (page: Page) => page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));

test.describe('with a long history', () => {
  test.use({ userAgent: SAFARI });
  test('the pick button has a backdrop over the list', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await longHistory(page);
    await expectPickBar(page, 'history 390×664', true);
    await toFoot(page);
    await expectPickBar(page, 'history 390×664, scrolled to the foot', false);
  });
});

/** A window to go to, whether to scroll to the page's foot there before leaving it, and what is expected on it. */
type Step = readonly [width: number, height: number, covers: boolean, leaveAtFoot?: boolean];

for (const [name, userAgent, history, steps] of [
  [
    'with a long history',
    SAFARI,
    true,
    // A wide window zoomed to 200%, a turned tablet, a resized desktop window, and each the other way round.
    [[1440, 900, false], [720, 450, true], [1440, 900, false, true], [375, 500, true], [1112, 834, false], [834, 1112, false], [390, 664, true]],
  ],
  [
    'inside Threads',
    THREADS,
    false,
    [[1440, 900, false], [390, 700, true], [1280, 600, false], [375, 600, true], [390, 844, false], [700, 390, true]],
  ],
] as const satisfies readonly (readonly [string, string, boolean, readonly Step[]])[]) {
  test.describe(name, () => {
    test.use({ userAgent });
    test('the backdrop follows the window from wide to narrow and back', async ({ page }) => {
      // Only resized, never scrolled in between: the backdrop must not wait for a scroll.
      await page.setViewportSize({ width: 1440, height: 900 });
      if (history) await longHistory(page);
      else await page.goto('/');
      for (const [width, height, covers, leaveAtFoot] of steps) {
        await page.setViewportSize({ width, height });
        const where = `${name}, to ${width}×${height}`;
        await expect.poll(() => backdrop(page).isVisible(), { message: where }).toBe(covers);
        if (covers) expect((await pickBar(page)).reaches, `${where}: words under the button`).toBe(true);
        if (leaveAtFoot) await toFoot(page);
      }
    });
  });
}

/** Tabs forwards then backwards through the page: no stop lies under the backdrop. */
async function expectFocusAbove(page: Page, where: string) {
  const webkit = test.info().project.name === 'webkit';
  const count = await page.locator('a[href]:visible, button:visible:enabled').count();
  await page.evaluate(() => scrollTo(0, 0));
  for (const key of [webkit ? 'Alt+Tab' : 'Tab', webkit ? 'Alt+Shift+Tab' : 'Shift+Tab']) {
    for (let i = 0; i < count + 2; i++) {
      await page.keyboard.press(key);
      // The backdrop answers the scroll a frame or two later.
      const bad = await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50))));
        const element = document.activeElement!;
        const backdrop = document.querySelector('[data-testid="pick-backdrop"]')!;
        if (element === document.body || element.closest('.pick-bar, .ground')) return null;
        if (!backdrop.checkVisibility({ visibilityProperty: true })) return null;
        const box = element.getBoundingClientRect();
        // The ring reaches 6px past the control.
        const past = box.bottom + 6 - backdrop.getBoundingClientRect().top;
        return past > 0.5 ? `«${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 16)}» ${Math.round(past)}px` : null;
      });
      expect.soft(bad, `${where}, ${key}: under the backdrop`).toBeNull();
    }
  }
}

for (const [name, userAgent, history, windows] of [
  ['with a long history', SAFARI, true, [[390, 664], [375, 500], [720, 450]]],
  ['inside Threads', THREADS, false, [[390, 700], [375, 600], [700, 390]]],
] as const) {
  test.describe(name, () => {
    test.use({ userAgent });
    test('the keyboard focus never lands under the backdrop', async ({ page }) => {
      if (history) await longHistory(page);
      else await page.goto('/');
      await expect(pickButton(page)).toBeEnabled();
      for (const [width, height] of windows) {
        await page.setViewportSize({ width, height });
        await expectFocusAbove(page, `${name} ${width}×${height}`);
      }
    });
  });
}

test('the wide page has a button in its own place and no backdrop', async ({ page }) => {
  await page.goto('/');
  await expect(pickButton(page)).toBeEnabled();
  for (const [width, height] of [
    [1024, 600],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(backdrop(page)).toBeHidden();
    expect(await page.locator('.pick-bar').evaluate((bar) => getComputedStyle(bar).position)).toBe('static');
  }
});

const NAMES = ['畫中畫', '雙月格', '照片堆', '跨年', '貼紙', '時光門'];
const card = (page: Page, name: string) => page.getByRole('button', { name: `用${name}模板選照片` });
const chosen = (page: Page) => page.getByRole('group', { name: '模板' }).locator('[aria-pressed="true"]');

async function leave(page: Page) {
  await page.getByRole('button', { name: '回首頁' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '回首頁' }).click();
}

test('a template card opens the picker and the editor starts with that template', async ({ page }) => {
  await page.goto('/');
  const photos = await makePhotos(page, SMALL);
  const cards = page.getByTestId('template-card');
  // The badge says how long, and no longer looks like something to play.
  await expect(cards.locator('svg[data-icon]')).toHaveCount(0);
  await expect(cards).toContainText(NAMES.map(() => /0:\d\d/));
  // A button centres its words; the names stay at their card's left edge.
  await expect(cards.first().locator('.card-name')).toHaveCSS('text-align', 'left');

  for (const name of NAMES) {
    await pickPhotos(page, photos, `用${name}模板選照片`);
    await expect(chosen(page)).toHaveText(new RegExp(`${name}$`));
    await leave(page);
  }
  // The main button keeps the default.
  await pickPhotos(page, photos);
  await expect(chosen(page)).toHaveText(/畫中畫$/);
});

test('a card whose photos were cancelled leaves the default for the main button', async ({ page }) => {
  await installHolds(page);
  await page.goto('/');
  const photos = await makePhotos(page, SMALL);
  await hold(page, 'reading');
  await pickPhotos(page, photos, '用雙月格模板選照片');
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 6');
  await page.getByRole('button', { name: '取消' }).click();
  await hold(page, null);
  await pickPhotos(page, photos);
  await expect(chosen(page)).toHaveText(/畫中畫$/);
});

test('a template card answers the keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(card(page, '照片堆')).toBeEnabled();
  await card(page, '照片堆').focus();
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  await (await chooser).setFiles(await makePhotos(page, SMALL));
  await expect(chosen(page)).toHaveText(/照片堆$/);
});
