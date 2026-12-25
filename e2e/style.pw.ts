import { expect, type Locator, type Page, test } from '@playwright/test';
import { BRAND, DOMAIN, YEAR } from '../src/config/brand';
import { dictionaries, type Locale, LOCALE_PATH } from '../src/i18n';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';

/** The dusk style: its fonts hold what the pages print, its art stays light, and its words stay readable. */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const pickButton = (page: Page) => page.getByRole('button', { name: '從相簿選照片' });

test.describe('the font subsets', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium says which font drew a node');

  /** Draws `text` with one web face and says which fonts the browser really used for it. */
  async function fontsUsed(page: Page, text: string, family: string, style = 'normal') {
    await page.evaluate(
      async ({ text, family, style }) => {
        document.getElementById('glyphs')?.remove();
        const probe = document.createElement('p');
        probe.id = 'glyphs';
        probe.style.cssText = `font-family: '${family}'; font-style: ${style}; font-weight: 500`;
        probe.textContent = text;
        document.body.append(probe);
        await document.fonts.load(`${style} 500 16px '${family}'`, text);
        await document.fonts.ready;
      },
      { text, family, style },
    );
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#glyphs' });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    await cdp.detach();
    return fonts;
  }

  const unique = (text: string) => [...new Set(text.replace(/\s/g, ''))];

  async function expectAllIn(page: Page, text: string, family: string, style?: string) {
    const characters = unique(text);
    const fallbacks = async (sample: string) => (await fontsUsed(page, sample, family, style)).filter((f) => !f.isCustomFont);
    if ((await fallbacks(characters.join(''))).length === 0) return;
    const missing = [];
    for (const character of characters) if ((await fallbacks(character)).length > 0) missing.push(character);
    expect(missing, `${family} lacks these characters: run \`bun run fonts\``).toEqual([]);
  }

  for (const [locale, family] of [
    ['zh-Hant', 'Wr Hand TC'],
    ['zh-Hans', 'Wr Hand SC'],
  ] as const satisfies readonly (readonly [Locale, string])[]) {
    test(`${family} holds every character of its dictionary`, async ({ page }) => {
      await page.goto(LOCALE_PATH[locale]);
      // The check can see a missing character: this rare one is in no dictionary.
      expect((await fontsUsed(page, '龘', family)).some((font) => !font.isCustomFont)).toBe(true);
      const words = Object.values(dictionaries[locale]).join('');
      await expectAllIn(page, `${words}${BRAND}${DOMAIN}${YEAR}0123456789繁简`, family);
    });
  }

  test('the serif holds the brand, the year and the figures, upright and italic', async ({ page }) => {
    await page.goto('/');
    for (const style of ['normal', 'italic']) {
      await expectAllIn(page, `${BRAND}${DOMAIN}${YEAR}0123456789:·p JanAa404`, 'Wr Serif', style);
    }
  });
});

test('the art of the phone home page weighs at most 250 KB', async ({ page }, testInfo) => {
  const loaded = new Map<string, Promise<number>>();
  page.on('requestfinished', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/art/')) loaded.set(pathname, request.sizes().then((size) => size.responseBodySize));
  });
  await page.goto('/');
  await expect(pickButton(page)).toBeEnabled();
  // Everything the page holds, the lazy pictures off to the side and below included.
  await page.getByTestId('template-card').last().scrollIntoViewIfNeeded();
  await page.getByTestId('meadow').locator('img').last().scrollIntoViewIfNeeded();
  await expect
    .poll(() => page.evaluate(() => [...document.images].filter((i) => i.checkVisibility()).every((i) => i.complete && i.naturalWidth > 0)))
    .toBe(true);
  await page.waitForLoadState('networkidle');

  const names = [...loaded.keys()].sort();
  expect(names).toEqual(expect.arrayContaining(['/art/grass.webp', '/art/meadow-left.webp', '/art/tpl-months.webp', '/art/grain.webp']));
  expect(names.filter((name) => name.includes('desk'))).toEqual([]);
  const bytes = (await Promise.all(loaded.values())).reduce((sum, size) => sum + size, 0);
  testInfo.annotations.push({ type: 'art', description: `${(bytes / 1024).toFixed(1)} KB in ${names.length} files` });
  console.log(`art on the phone home page: ${(bytes / 1024).toFixed(1)} KB in ${names.length} files`);
  expect(bytes).toBeGreaterThan(50 * 1024);
  expect(bytes).toBeLessThanOrEqual(250 * 1024);
});

/**
 * The WCAG contrast of an element's words against what is really drawn behind them: the words are hidden, the
 * screen is photographed, and each pixel under each line is compared with the text colour. Returns the ratio
 * that 95% of those pixels reach or pass, and the ratio WCAG AA asks of text of this size.
 */
async function contrast(page: Page, target: Locator) {
  await target.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const text = await target.evaluate((element) => {
    const rects: { x: number; y: number; width: number; height: number }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      // A child with its own colour, the year in the headline, is measured on its own.
      if (!node.textContent!.trim() || getComputedStyle(node.parentElement!).color !== getComputedStyle(element).color) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const { x, y, width, height } of range.getClientRects()) rects.push({ x, y, width, height });
    }
    const style = getComputedStyle(element);
    const size = parseFloat(style.fontSize);
    // Whatever way the colour is written, a canvas turns it into sRGB.
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = style.color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    for (const node of [element, ...element.querySelectorAll<HTMLElement>('*')] as HTMLElement[]) {
      node.dataset.style = node.getAttribute('style') ?? '';
      node.style.setProperty('transition', 'none', 'important');
      node.style.setProperty('color', 'transparent', 'important');
      node.style.setProperty('text-shadow', 'none', 'important');
      node.style.setProperty('text-decoration-color', 'transparent', 'important');
    }
    return { rects, color: [r!, g!, b!, a! / 255], large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) };
  });
  expect(text.rects.length).toBeGreaterThan(0);
  const shot = (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64');
  await target.evaluate((element) => {
    for (const node of [element, ...element.querySelectorAll<HTMLElement>('*')] as HTMLElement[]) {
      node.setAttribute('style', node.dataset.style!);
    }
  });
  const ratio = await page.evaluate(
    async ({ shot, rects, color }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(image, 0, 0);
      const linear = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      const luminance = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      const [fr, fg, fb, alpha] = color as [number, number, number, number];
      const ratios: number[] = [];
      for (const { x, y, width, height } of rects) {
        const left = Math.max(0, Math.floor(x));
        const top = Math.max(0, Math.floor(y));
        const w = Math.min(image.width, Math.ceil(x + width)) - left;
        const h = Math.min(image.height, Math.ceil(y + height)) - top;
        if (w <= 0 || h <= 0) continue;
        const { data } = ctx.getImageData(left, top, w, h);
        for (let i = 0; i < data.length; i += 4) {
          const [br, bg, bb] = [data[i]!, data[i + 1]!, data[i + 2]!];
          const over = (f: number, b: number) => f * alpha + b * (1 - alpha);
          const text = luminance(over(fr, br), over(fg, bg), over(fb, bb));
          const back = luminance(br, bg, bb);
          ratios.push((Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05));
        }
      }
      ratios.sort((a, b) => a - b);
      return ratios[Math.floor(ratios.length * 0.05)]!;
    },
    { shot, rects: text.rects, color: text.color },
  );
  return { ratio, needed: text.large ? 3 : 4.5 };
}

async function expectReadable(page: Page, parts: readonly (readonly [string, Locator])[]) {
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(() => page.evaluate(() => [...document.images].filter((i) => i.checkVisibility() && !i.loading.includes('lazy')).every((i) => i.complete)))
    .toBe(true);
  const measured = [];
  for (const [name, target] of parts) {
    const { ratio, needed } = await contrast(page, target);
    measured.push(`${name} ${ratio.toFixed(2)}`);
    expect.soft(ratio, `${name} needs ${needed}:1`).toBeGreaterThanOrEqual(needed);
  }
  console.log(`contrast (${test.info().project.name}, ${page.viewportSize()!.width}px): ${measured.join(' · ')}`);
}

const homeParts = (page: Page) =>
  [
    ['headline', page.getByRole('heading', { level: 1 })],
    ['year', page.getByRole('heading', { level: 1 }).locator('.year')],
    ['trust line', page.getByText('照片不會上傳')],
    ['step 1', page.getByText('選 6–30 張')],
    ['step 2', page.getByText('馬上看到成品')],
    ['step 3', page.getByText('存進相簿')],
    ['template name', page.getByTestId('template-card').first().locator('p')],
    ['main button', pickButton(page)],
    ['licences link', page.getByRole('link', { name: '授權與隱私' })],
  ] as const;

test('the words of the home page stand out from the sky', async ({ page }) => {
  await page.goto('/');
  await expect(pickButton(page)).toBeEnabled();
  await expectReadable(page, homeParts(page));
});

test('and on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(pickButton(page)).toBeEnabled();
  await expectReadable(page, homeParts(page));
});

test('the words around the history list stand out too', async ({ page }, testInfo) => {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await page.getByRole('button', { name: '製作影片' }).click();
  await expect(page.getByRole('heading', { name: '影片做好了' })).toBeVisible({ timeout: 90_000 });
  await expectReadable(page, [
    ['done heading', page.getByRole('heading', { name: '影片做好了' })],
    ['duration', page.getByText(/720p · \d+ 秒/)],
    ['download', page.getByRole('link', { name: '下載影片檔' })],
    ['music tip', page.getByText('想加音樂？')],
  ]);
  await page.getByRole('button', { name: '做新的' }).click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  // On the iPhone, the Home Screen sheet opens over the list after the first video.
  if (testInfo.project.name === 'webkit') await page.getByRole('button', { name: '知道了' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectReadable(page, [
    ['history heading', page.getByRole('heading', { name: '我做過的影片' })],
    ['history cap', page.getByText('最多保留 10 支')],
    ['history note', page.getByRole('region', { name: '我做過的影片' }).getByText(/紀錄只存在這台裝置/)],
    ['main button', pickButton(page)],
  ]);
});
