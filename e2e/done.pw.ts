import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';

/** The done screen's words about saving, and the dusk beside the editor on a wide window. */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

/** `share` is whether this browser offers the share sheet, as an iPhone does. */
async function makeVideo(page: Page, path: string, share: boolean) {
  await page.addInitScript((share) => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => share });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} });
  }, share);
  await page.goto(path);
  await pickPhotos(page, await makePhotos(page, SMALL), /從相簿選照片|从相册选照片/);
  await page.getByRole('button', { name: /製作影片|制作视频/ }).click();
  await expect(page.getByRole('link', { name: /下載影片檔|下载视频文件/ })).toBeVisible({ timeout: 90_000 });
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';
const SAFARI = `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`;

test.describe('on an iPhone', () => {
  test.use({ userAgent: SAFARI });
  for (const [path, save, hint, tip] of [
    ['/', '儲存到相簿', '在打開的選單裡選「儲存影片」', '想加音樂？'],
    ['/zh-cn', '保存到相册', '在打开的菜单里选「存储视频」', '想加音乐？'],
  ] as const) {
    test(`${path} says what to choose in the share sheet, and the sheet still fits`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 664 });
      await makeVideo(page, path, true);
      const button = page.getByRole('button', { name: save });
      const line = page.getByTestId('save-hint');
      await expect(line).toHaveText(hint);
      const [above, below] = [(await button.boundingBox())!, (await line.boundingBox())!];
      expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
      for (const part of [button, line, page.getByRole('link'), page.getByText(tip)]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      const overflow = await page
        .locator('section.dusk-sheet')
        .evaluate((section) => {
          const column = section.parentElement!.parentElement!;
          return column.scrollHeight - column.clientHeight;
        });
      expect(overflow, 'the column scrolls').toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/done/${test.info().project.name}${path === '/' ? '' : '-cn'}.png` });
    });
  }
});

/**
 * «儲存影片» is what the share sheet of an iPhone or iPad calls it, in whatever app or browser. Elsewhere the menu
 * may well have no such item, so nothing is said. `touch` is what `navigator.maxTouchPoints` says.
 */
for (const [name, userAgent, touch, told] of [
  ['Threads on an iPhone', `${IPHONE} Mobile/15E148 Barcelona 390.0.0.28.85`, 5, true],
  ['Chrome on an iPhone', `${IPHONE} CriOS/141.0 Mobile/15E148 Safari/604.1`, 5, true],
  ['an iPad, which calls itself a Mac', MAC, 5, true],
  ['a Mac', MAC, 0, false],
  ['Chrome on Android', 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36', 5, false],
  ['Edge on Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 Edg/141.0', 0, false],
] as const) {
  test.describe(name, () => {
    test.use({ userAgent });
    test(`the line about «儲存影片» is ${told ? 'there' : 'left out'}`, async ({ page }) => {
      await page.addInitScript((touch) => {
        Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => touch });
      }, touch);
      await makeVideo(page, '/', true);
      await expect(page.getByRole('button', { name: '儲存到相簿' })).toBeVisible();
      await expect(page.getByTestId('save-hint')).toHaveCount(told ? 1 : 0);
    });
  });
}

test('without a share sheet there is no line about it', async ({ page }) => {
  await makeVideo(page, '/', false);
  await expect(page.getByRole('button', { name: '儲存到相簿' })).toHaveCount(0);
  await expect(page.getByTestId('save-hint')).toHaveCount(0);
});

test('a wide window has a little of the dusk beside the column, a phone does not', async ({ page }) => {
  const background = () => page.locator('.dusk-editor').evaluate((element) => getComputedStyle(element).backgroundImage);
  /** The brightness of the page at some points beside the column. */
  const brightness = async () => {
    const shot = (await page.screenshot({ animations: 'disabled', scale: 'css' })).toString('base64');
    return page.evaluate(async (shot) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      return [150, 450, 750].map((y) => {
        const [r, g, b] = ctx.getImageData(200, y, 1, 1).data;
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      });
    }, shot);
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  const home = await brightness();
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(page.getByRole('button', { name: '製作影片' })).toBeEnabled();
  expect(await background()).toContain('desk-stars');
  const editor = await brightness();
  console.log(`beside the column (${test.info().project.name}): home ${home.map(Math.round)}, editor ${editor.map(Math.round)}`);
  editor.forEach((value, i) => expect(value, 'darker than the home page').toBeLessThan(home[i]!));
  // The glow at the foot: about 30 now. The page before it measured just under 20 there, so the floor sits between.
  expect(editor[2], 'the dusk shows low beside the column').toBeGreaterThan(25);
  await page.screenshot({ path: `artifacts/done/${test.info().project.name}-desk-editor.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await background()).not.toContain('desk-stars');
});
