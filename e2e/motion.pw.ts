import { expect, type Locator, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { settle } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { openSavedAs } from './helpers/stored';

/** Surfaces come in with a short entrance, and with reduced motion none of them does. */

// Safari on an iPhone, so that the Home Screen dialog is offered.
test.use({
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
});

/**
 * The name of the entrance the styles give an element, after checking that it is short, eases out, starts at once,
 * and ends where the element stands: nothing after the last frame may leave it late or unseen.
 */
async function entrance(target: Locator, where: string, pseudo?: '::backdrop') {
  await expect(target, where).toBeAttached();
  // Once it has come in.
  await settle(target.page());
  const { name, seconds, easing, delay, fill, times, ends, opacity, visibility } = await target.evaluate((element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    /** The frames written for the end of the animation, `to` or `100%`: there should be none. */
    const last: string[] = [];
    const look = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSKeyframesRule) {
          if (rule.name !== style.animationName) continue;
          for (const frame of rule.cssRules as unknown as Iterable<CSSKeyframeRule>) {
            if (/(^|,\s*)(100%|to)/.test(frame.keyText)) last.push(frame.cssText);
          }
        } else if ('cssRules' in rule) look((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) look(sheet.cssRules);
    return {
      name: style.animationName,
      seconds: parseFloat(style.animationDuration),
      easing: style.animationTimingFunction,
      delay: style.animationDelay,
      fill: style.animationFillMode,
      times: style.animationIterationCount,
      ends: last,
      opacity: style.opacity,
      visibility: style.visibility,
    };
  }, pseudo ?? null);
  expect({ opacity, visibility }, `${where}: seen once it has come in`).toEqual({ opacity: '1', visibility: 'visible' });
  if (name !== 'none') {
    expect(seconds, `${where}: duration`).toBeGreaterThanOrEqual(0.16);
    expect(seconds, `${where}: duration`).toBeLessThanOrEqual(0.28);
    expect({ easing, delay, fill, times }, `${where}: timing`).toEqual({ easing: 'ease-out', delay: '0s', fill: 'none', times: '1' });
    expect(ends, `${where}: the animation ends in the element's own look`).toEqual([]);
  }
  return name;
}

/** Goes through every screen and returns each surface's entrance. */
async function walk(page: Page) {
  const seen: Record<string, string> = {};
  const note = async (where: string, target: Locator, pseudo?: '::backdrop') => {
    seen[where] = await entrance(target, where, pseudo);
  };
  const make = page.getByRole('button', { name: '製作影片' });
  const home = page.locator('.dusk');
  const editor = page.locator('.dusk-editor');
  const alert = page.getByRole('alertdialog');

  await page.goto('/');
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  await note('first screen', home);

  const photos = await makePhotos(page, SMALL);
  await hold(page, 'reading');
  await pickPhotos(page, photos);
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 6');
  await note('preparing', home);
  await page.getByRole('button', { name: '取消' }).click();
  await note('home again', home);
  await hold(page, null);

  await pickPhotos(page, photos);
  await expect(make).toBeEnabled();
  await note('editor', editor);

  await page.getByRole('button', { name: /張照片/ }).click();
  const sheet = page.getByRole('dialog', { name: '照片' });
  await note('photo sheet', sheet);
  await note('photo sheet backdrop', sheet.locator('xpath=preceding-sibling::div[1]'));
  await page.getByRole('button', { name: '刪除第 1 張' }).click();
  await note('undo bar', page.getByTestId('undo-bar'));
  await page.getByRole('button', { name: '復原' }).click();
  await sheet.getByRole('button', { name: '完成' }).click();

  await page.getByRole('button', { name: '標題' }).click();
  const title = page.getByRole('dialog', { name: '標題和副標' });
  await note('title screen', title.locator('xpath=..'));
  await title.getByRole('button', { name: '完成' }).click();

  await page.getByRole('button', { name: '回首頁' }).click();
  await note('alert', alert);
  await note('alert backdrop', alert, '::backdrop');
  await alert.getByRole('button', { name: '取消' }).click();

  await hold(page, 'error');
  await make.click();
  await note('failed alert', alert);
  await alert.getByRole('button', { name: '關閉' }).click();
  await hold(page, null);

  await make.click();
  await expect(page.getByRole('heading', { name: '影片做好了' })).toBeVisible({ timeout: 90_000 });
  await note('done sheet', page.locator('section.dusk-sheet'));
  await page.getByRole('button', { name: '回去修改' }).click();
  await note('editor after done', editor);
  await make.click();
  await page.getByRole('button', { name: '做新的' }).click({ timeout: 90_000 });

  const install = page.getByRole('dialog', { name: '加到主畫面，紀錄不會不見' });
  await note('Home Screen dialog', install);
  await note('Home Screen dialog backdrop', install, '::backdrop');

  // Only a video saved with Polaroid or Months still has the caption screen.
  await openSavedAs(page, 'polaroid');
  await page.getByRole('button', { name: /張照片/ }).click();
  await page.getByRole('button', { name: '第 1 張，寫一句話' }).click();
  await note('caption screen', page.getByRole('dialog', { name: /寫一句話/ }).locator('xpath=..'));
  return seen;
}

const EXPECTED = {
  // Nothing was there before it, so nothing to fade from.
  'first screen': 'none',
  preparing: 'enter-fade',
  'home again': 'enter-fade',
  editor: 'enter-fade',
  'photo sheet': 'enter-sheet',
  'photo sheet backdrop': 'enter-fade',
  'undo bar': 'enter-rise',
  'caption screen': 'enter-fade',
  'title screen': 'enter-fade',
  alert: 'alert-in',
  'alert backdrop': 'enter-fade',
  'failed alert': 'alert-in',
  'done sheet': 'enter-sheet',
  'editor after done': 'enter-fade',
  'Home Screen dialog': 'enter-sheet',
  'Home Screen dialog backdrop': 'enter-fade',
};

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ contextOptions: { reducedMotion } });
    test(reducedMotion === 'reduce' ? 'no surface animates' : 'every surface has its entrance', async ({ page }) => {
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await installHolds(page);
      const seen = await walk(page);
      const none = Object.fromEntries(Object.keys(EXPECTED).map((where) => [where, 'none']));
      expect(seen).toEqual(reducedMotion === 'reduce' ? none : EXPECTED);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('motion: a control while its surface comes in', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  test('takes a tap at once, and the surface ends in full view', async ({ page }) => {
    await page.goto('/');
    await pickPhotos(page, await makePhotos(page, SMALL));
    await expect(page.getByRole('button', { name: '製作影片' })).toBeEnabled();
    await page.getByRole('button', { name: /張照片/ }).click();
    const sheet = page.getByRole('dialog', { name: '照片' });
    // Not `click`, which would wait for the sheet to stand still.
    const running = await page.getByRole('button', { name: '刪除第 1 張' }).evaluate((button: HTMLElement) => {
      const animations = button.closest('[role="dialog"]')!.getAnimations().length;
      button.click();
      return animations;
    });
    expect(running, 'the sheet was still coming in').toBe(1);
    await expect(page.getByTestId('photo-tile')).toHaveCount(5);
    await settle(page);
    await expect(sheet).toHaveCSS('opacity', '1');
    await expect(sheet).toBeInViewport({ ratio: 0.99 });
  });
});
