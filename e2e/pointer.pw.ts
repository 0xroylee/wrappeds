import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { stillVideo } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { openSavedAs } from './helpers/stored';

/** With a mouse, on a wide window: every control shows the hand and answers the pointer. */

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false });

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

/** What a hover may change. None of these moves the layout. */
const LOOKS = [
  'backgroundColor', 'color', 'filter', 'translate', 'textDecorationColor', 'textDecorationThickness', 'borderColor',
] as const;

/**
 * Every control of the screen, or of `root` where a dialog is in front: an enabled one has the hand and changes
 * under the pointer, a disabled one does neither. The preview and the finished video are tapped to pause, so they
 * have the hand, but no hover of their own. `count` guards against the walk finding nothing.
 */
async function expectPointer(page: Page, where: string, count: number, root = 'body') {
  const total = await page.evaluate((root) => {
    for (const old of document.querySelectorAll('[data-pointer]')) old.removeAttribute('data-pointer');
    const selector = 'a[href], button, input[type="range"], canvas, video';
    const found = [...document.querySelectorAll(root)].flatMap((part) => [...part.querySelectorAll(selector)]).filter(
      (element) => !element.closest('[inert]') && element.checkVisibility({ visibilityProperty: true }),
    );
    found.forEach((element, i) => element.setAttribute('data-pointer', String(i)));
    return found.length;
  }, root);
  expect(total, `${where}: controls`).toBeGreaterThanOrEqual(count);

  for (let i = 0; i < total; i++) {
    const control = page.locator(`[data-pointer="${i}"]`);
    await page.mouse.move(0, 0);
    await control.scrollIntoViewIfNeeded();
    const read = () =>
      control.evaluate((element, looks) => {
        const style = getComputedStyle(element);
        return {
          name: `${element.tagName.toLowerCase()} «${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 16)}»`,
          enabled: !element.matches(':disabled'),
          hoverable: element.matches('a, button, input'),
          cursor: style.cursor,
          // What the control shows, or what it holds: a card moves its contents, not itself.
          looks: [element, ...element.children].map((part) => looks.map((look) => getComputedStyle(part)[look]).join(' | ')).join(),
          // What the pointer is tested against.
          box: JSON.stringify(element.getBoundingClientRect()),
        };
      }, LOOKS);
    const before = await read();
    // A point of the control that nothing else covers.
    const point = await control.evaluate((element) => {
      const box = element.getBoundingClientRect();
      for (const [x, y] of [[0.5, 0.5], [0.5, 0.25], [0.25, 0.5], [0.5, 0.75], [0.1, 0.5], [0.3, 0.3]]) {
        const point = { x: box.left + box.width * x!, y: box.top + box.height * y! };
        if (element.contains(document.elementFromPoint(point.x, point.y))) return point;
      }
      return null;
    });
    expect(point, `${where}: ${before.name} can be pointed at`).not.toBeNull();
    const rest = (await read()).box;
    await page.mouse.move(point!.x, point!.y);
    if (!before.enabled) {
      expect.soft((await read()).cursor, `${where}: ${before.name}, disabled`).not.toBe('pointer');
      continue;
    }
    expect.soft(before.cursor, `${where}: ${before.name}, cursor`).toBe('pointer');
    if (before.hoverable) {
      await expect.soft.poll(async () => (await read()).looks, { message: `${where}: ${before.name}, on hover` }).not.toBe(before.looks);
      // A control that moves from under the pointer loses the hover, falls back and flickers.
      expect.soft((await read()).box, `${where}: ${before.name} stays put under the pointer`).toBe(rest);
      // And on its bottom edge, where a lift would leave the pointer behind, it keeps the hover.
      const edge = await control.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const point = { x: box.left + box.width / 2, y: box.bottom - 1.5 };
        return element.contains(document.elementFromPoint(point.x, point.y)) ? point : null;
      });
      if (edge) {
        await page.mouse.move(edge.x, edge.y);
        await expect.soft.poll(() => control.evaluate((element) => element.matches(':hover')), { message: `${where}: ${before.name}, on its bottom edge` }).toBe(true);
        expect.soft((await read()).box, `${where}: ${before.name} stays put, pointer on its bottom edge`).toBe(rest);
      }
    }
  }
  console.log(`pointer (${test.info().project.name}) ${where}: ${total} controls`);
}

const make = (page: Page) => page.getByRole('button', { name: '製作影片' });

test('every control from the home page to the editor answers a mouse', async ({ page }) => {
  test.setTimeout(400_000);
  await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
  await installHolds(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(true);
  // Two languages, six cards, the pick button and the licences.
  await expectPointer(page, 'home', 10);

  const photos = await makePhotos(page, SMALL);
  await hold(page, 'reading');
  await pickPhotos(page, photos);
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 6');
  await expectPointer(page, 'preparing', 1);
  await page.getByRole('button', { name: '取消' }).click();
  await hold(page, null);

  await pickPhotos(page, photos.slice(0, 3));
  await expect(page.getByRole('button', { name: '再選照片' })).toBeVisible();
  // The make button is disabled here.
  await expectPointer(page, 'too few photos', 11);
  await pickPhotos(page, photos.slice(3), '再選照片');
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: '暫停' }).click();
  await expectPointer(page, 'editor', 15);

  await page.getByRole('button', { name: /張照片/ }).click();
  await page.getByRole('button', { name: '刪除第 6 張' }).click();
  await expectPointer(page, 'photo sheet', 12, '[role="dialog"]');
  await page.getByRole('button', { name: '完成' }).last().click();

  await page.getByRole('button', { name: '標題' }).click();
  await expectPointer(page, 'title', 1, '[role="dialog"]');
  await page.getByRole('button', { name: '完成' }).click();

  await page.getByRole('button', { name: '回首頁' }).click();
  await expectPointer(page, 'leave alert', 2, '[role="alertdialog"]');
  await page.getByRole('alertdialog').getByRole('button', { name: '取消' }).click();

  // Five photos are left, one short.
  await pickPhotos(page, photos.slice(5), '加照片');
  await expect(make(page)).toBeEnabled();
  await hold(page, 'encoding');
  await make(page).click();
  await expect(page.getByTestId('percent')).toHaveText(/^4\d%$/);
  // The preview lies under the export's overlay: what is left is the template row and the bar.
  await expectPointer(page, 'exporting', 6, '.dusk-editor > div > :nth-child(n + 2)');
  await page.getByRole('button', { name: '取消' }).click();

  await hold(page, 'error');
  await make(page).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expectPointer(page, 'failed alert', 3, '[role="alertdialog"]');
  await page.getByRole('button', { name: '關閉' }).click();
  await hold(page, null);

  await make(page).click();
  await expect(page.getByRole('heading', { name: '影片做好了' })).toBeVisible({ timeout: 90_000 });
  await stillVideo(page);
  await expectPointer(page, 'done', 4);

  await page.getByRole('button', { name: '做新的' }).click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expectPointer(page, 'home with history', 5);
  await page.getByRole('button', { name: /^刪除「/ }).click();
  await expectPointer(page, 'delete alert', 2, '[role="alertdialog"]');

  // Only a video saved with Polaroid or Months still has the caption screen.
  await page.getByRole('alertdialog').getByRole('button', { name: '取消' }).click();
  await openSavedAs(page, 'polaroid');
  await page.getByRole('button', { name: /張照片/ }).click();
  await page.getByRole('button', { name: '第 1 張，寫一句話' }).click();
  await expectPointer(page, 'caption', 1, '[role="dialog"][aria-label*="寫一句話"]');
});

test.describe('on the screens that stand alone', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/15.10.0',
  });
  test('the in-app notice, the unsupported screen, the licences and the 404 answer a mouse', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('in-app-banner')).toBeVisible();
    await expectPointer(page, 'in-app notice', 3, '[data-testid="in-app-banner"]');
    await page.addInitScript(() => {
      delete (window as { VideoEncoder?: unknown }).VideoEncoder;
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: '這個瀏覽器無法製作影片' })).toBeVisible();
    await expectPointer(page, 'unsupported', 3);
    await page.goto('/licenses');
    await expectPointer(page, 'licences', 3);
    await page.goto('/nope');
    await expectPointer(page, '404', 2);
  });
});
