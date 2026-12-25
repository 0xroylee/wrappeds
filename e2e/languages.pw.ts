import { readFile } from 'node:fs/promises';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { dictionaries } from '../src/i18n';
import { makeMany, makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { textContrast } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { probeMp4 } from './helpers/mp4';
import { stored } from './helpers/stored';
import { VIEWPORTS } from './helpers/viewports';

/**
 * The three languages: the English pages and the English words in a video, the switch between the languages, and
 * the link to the source code that every language carries.
 */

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

const en = dictionaries.en;
const SOURCE = 'https://github.com/0xroylee/wrappeds';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const make = (page: Page) => page.getByRole('button', { name: 'Make video' });
const done = (page: Page) => page.getByRole('heading', { name: 'Video ready' });

test('/en and /en/licenses are English as served, before any script runs', async ({ page }) => {
  for (const [path, words] of [
    ['/en', ['Turn your ', 'into a short video', 'Choose photos']],
    ['/en/licenses', ['Licenses and privacy', 'Google Analytics', 'cookies', 'Back to Wrappeds']],
  ] as const) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html, path).toContain('<html lang="en">');
    for (const word of words) expect(html, path).toContain(word);
  }
  await page.goto('/en');
  await expect(page.getByRole('navigation', { name: 'Language' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Turn your 2026 into a short video');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('5 templates');
  await expect(page.getByRole('link', { name: 'Licenses & privacy' })).toHaveAttribute('href', '/en/licenses');
});

test('the language switch goes from 繁 to EN to 简 and back', async ({ page }) => {
  await page.goto('/');
  for (const [label, path, lang, pick] of [
    ['EN', '/en', 'en', 'Choose photos'],
    ['简', '/zh-cn', 'zh-Hans', '从相册选照片'],
    ['繁', '/', 'zh-Hant', '從相簿選照片'],
  ] as const) {
    const link = page.getByRole('navigation').getByRole('link', { name: label, exact: true });
    // What is tapped reaches past what is drawn.
    const tapped = await link.evaluate((a) => {
      const box = a.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return [
        [x - 21, y],
        [x + 21, y],
        [x, y - 21],
        [x, y + 21],
      ].every(([px, py]) => a.contains(document.elementFromPoint(px!, py!)));
    });
    expect(tapped, `${label} takes a 44 px tap`).toBe(true);
    await link.click();
    await expect(page).toHaveURL(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('button', { name: pick })).toBeEnabled();
    await expect(page.getByRole('navigation').locator('[aria-current="page"]')).toHaveText(label);
  }
});

test.describe('a browser set to English', () => {
  test.use({ locale: 'en-US' });
  test('is not sent away from /', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
    await expect(page).toHaveURL('/');
  });
});

test('each home page names all three for a search engine, and /en has its own shared-link card', async ({ page }) => {
  for (const path of ['/', '/zh-cn', '/en']) {
    await page.goto(path);
    for (const [language, href] of [
      ['zh-Hant', 'https://wrappeds.com'],
      ['zh-Hans', 'https://wrappeds.com/zh-cn'],
      ['en', 'https://wrappeds.com/en'],
      ['x-default', 'https://wrappeds.com'],
    ]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', href!);
    }
  }
  const content = (property: string) => page.locator(`meta[property="${property}"]`).getAttribute('content');
  expect(await content('og:locale')).toBe('en_US');
  expect(await content('og:url')).toBe('https://wrappeds.com/en');
  expect(await content('og:description')).toBe('Turn your 2026 photos into a short recap video');
  const picture = new URL((await content('og:image'))!).pathname;
  expect(picture).toBe('/og/en.jpg');
  expect((await page.request.get(picture)).headers()['content-type']).toBe('image/jpeg');
});

test('/en has its own manifest', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/en.webmanifest');
  const manifest = await (await page.request.get('/en.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'Wrappeds', lang: 'en', start_url: '/en', display: 'standalone' });
});

test('the 404 page links to all three languages', async ({ page }) => {
  await page.goto('/nope');
  await expect(page.getByText('Page not found')).toBeVisible();
  expect(await page.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([
    '/',
    '/zh-cn',
    '/en',
  ]);
  await page.getByRole('link', { name: 'Back to Wrappeds' }).click();
  await expect(page).toHaveURL('/en');
});

for (const [home, link, neighbour] of [
  ['/', '原始碼', '授權與隱私'],
  ['/zh-cn', '源代码', '授权与隐私'],
  ['/en', 'Source code', 'Licenses & privacy'],
] as const) {
  test(`${home} links to the source code, in a new tab`, async ({ page }) => {
    // The tab it opens stays off the network.
    await page.context().route(`${SOURCE}**`, (route) => route.fulfill({ contentType: 'text/html', body: 'source' }));
    await page.goto(home);
    const source = page.getByRole('link', { name: link, exact: true });
    await expect(source).toHaveAttribute('href', SOURCE);
    await expect(source).toHaveAttribute('target', '_blank');
    await expect(source).toHaveAttribute('rel', 'noopener');
    const beside = (await page.getByRole('link', { name: neighbour }).boundingBox())!;
    const box = (await source.boundingBox())!;
    expect(box.height).toBe(beside.height);
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.y).toBe(beside.y);
    const opened = page.waitForEvent('popup');
    await source.click();
    await expect(await opened).toHaveURL(SOURCE);
    await expect(page).toHaveURL(home);
  });
}

for (const [path, heading, terms] of [
  ['/licenses', '原始碼', /非商業用途.*PolyForm Noncommercial License 1\.0\.0.*修改和分享/],
  ['/zh-cn/licenses', '源代码', /非商业用途.*PolyForm Noncommercial License 1\.0\.0.*修改和分享/],
  ['/en/licenses', 'Source code', /for free for noncommercial purposes under the PolyForm Noncommercial License 1\.0\.0/],
] as const) {
  test(`${path} says where the code is and how it may be used, above the other licences`, async ({ page }) => {
    await page.goto(path);
    const section = page.locator('section', { has: page.getByRole('heading', { name: heading, exact: true }) });
    await expect(section.getByRole('link', { name: SOURCE })).toHaveAttribute('href', SOURCE);
    await expect(section.getByRole('link', { name: 'PolyForm Noncommercial License 1.0.0' })).toHaveAttribute(
      'href',
      'https://polyformproject.org/licenses/noncommercial/1.0.0/',
    );
    await expect(section).toContainText(terms);
    const above = (await section.boundingBox())!.y;
    expect(above).toBeLessThan((await page.getByRole('heading', { name: /^Mediabunny/ }).boundingBox())!.y);
  });
}

test('the counter takes an English export', async ({ request }) => {
  const response = await request.post('/api/count', {
    headers: { 'content-type': 'text/plain' },
    data: JSON.stringify({ v: 1, tpl: 'nest', n: 12, res: 720, loc: 'en' }),
  });
  expect(response.status()).toBe(204);
});

test('makes a video in English, counts it as English, and history keeps it', async ({ page }, testInfo) => {
  const sent: unknown[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/count') sent.push(JSON.parse(request.postData() ?? 'null'));
  });
  await page.goto('/en');
  await pickPhotos(page, await makePhotos(page), 'Choose photos');
  await expect(page.getByTestId('duration')).toHaveText(/^About \d+s · 720p$/);
  const answered = page.waitForResponse('**/api/count');
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download video file' }).click();
  const file = testInfo.outputPath('en.mp4');
  await (await downloading).saveAs(file);
  const video = await probeMp4(await readFile(file));
  expect(video.codec).toBe('avc');
  expect([video.width, video.height]).toEqual([720, 1280]);

  expect((await answered).status()).toBe(204);
  expect(sent).toEqual([{ v: 1, tpl: 'nest', n: 6, res: 720, loc: 'en' }]);
  await expect.poll(async () => (await stored(page)).projects.map((project) => project.locale)).toEqual(['en']);

  await page.getByRole('button', { name: 'New video' }).click();
  await expect(page.getByTestId('history-row')).toContainText('6 photos · Nest');
  // The record is read back after a reload, and on another language's page it keeps its English words.
  await page.goto('/');
  await page.getByTestId('history-row').getByRole('button').first().click();
  await page.getByRole('button', { name: '標題' }).click();
  await expect(page.getByRole('textbox', { name: '副標' })).toHaveValue('My year');
});

test.describe('the English done screen on an iPhone inside Threads', () => {
  test.use({ userAgent: `${IPHONE} Mobile/15E148 Barcelona 390.0.0.28.85` });
  test('says what to choose in the share sheet, and how to leave when sharing fails', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async () => {
          throw new DOMException('stub', 'NotAllowedError');
        },
      });
    });
    await page.goto('/en');
    const banner = page.getByTestId('in-app-banner');
    await expect(banner).toContainText('You opened this page inside Threads');
    await banner.getByRole('button', { name: 'Keep going here' }).click();
    await pickPhotos(page, await makePhotos(page, SMALL), 'Choose photos');
    await make(page).click();
    await expect(done(page)).toBeVisible({ timeout: 90_000 });
    await expect(banner).toContainText('Open in browser');
    await expect(banner).toContainText('pick your photos again');
    await expect(banner.getByRole('button')).toHaveText(['Copy link']);
    await expect(page.getByTestId('save-hint')).toHaveText('In the menu that opens, choose “Save Video”');
    await page.getByRole('button', { name: 'Save to Photos' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sharing didn’t work' })).toContainText(
      'Downloading may not work in this app either',
    );
  });
});

/** The words of each line of every element, as the browser wrapped them. */
const linesOf = (target: Locator) =>
  target.evaluateAll((elements) =>
    elements.map((element) => {
      const lines: string[] = [''];
      let top: number | undefined;
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.textContent!.length; i++) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = [...range.getClientRects()].at(-1)!;
          top ??= rect.top;
          if (rect.top > top + 4 && node.textContent![i] !== ' ') {
            lines.push('');
            top = rect.top;
          }
          lines[lines.length - 1] += node.textContent![i];
        }
      }
      return lines;
    }),
  );

test('an English alert asks on one line, says what follows below it, and breaks only between words', async ({ page }) => {
  await installHolds(page);
  await page.goto('/en');
  await pickPhotos(page, await makePhotos(page, SMALL), 'Choose photos');
  await expect(make(page)).toBeEnabled();
  const alert = page.getByRole('alertdialog');

  const check = async (name: string) => {
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const parts = await linesOf(alert.locator('h2, p'));
      const where = `${name} at ${width}: ${parts.map((lines) => lines.join(' / ')).join(' | ')}`;
      expect.soft(parts[0], where).toHaveLength(1);
      for (const lines of parts) for (const line of lines.slice(0, -1)) expect.soft(line, where).toMatch(/[\s-]$/);
    }
  };

  await page.getByRole('button', { name: en.closeEditor }).click();
  await expect(alert.getByRole('heading')).toHaveText('Back to home?');
  await expect(alert.locator('p')).toHaveText('Your photos and text will be cleared.');
  await check('leave');
  await alert.getByRole('button', { name: en.cancel }).click();

  await hold(page, 'error');
  await make(page).click();
  await expect(alert).toBeVisible();
  await check('failed');
  await alert.getByRole('button', { name: en.close }).click();
  await hold(page, null);

  await make(page).click();
  await page.getByRole('button', { name: en.startOver }).click({ timeout: 90_000 });
  await page.getByTestId('history-row').getByRole('button').last().click();
  await expect(alert.getByRole('heading')).toHaveText('Delete this video?');
  await check('delete');
});

test('one English photo is not called photos', async ({ page }) => {
  await page.goto('/en');
  await pickPhotos(page, (await makePhotos(page, SMALL)).slice(0, 1), 'Choose photos');
  await expect(page.getByTestId('duration')).toHaveText('At least 6 photos');
  await expect(page.getByText('1 photo', { exact: true })).toBeVisible();
  await expect(page.getByText('Add 5 more photos to preview')).toBeVisible();
  await page.getByRole('button', { name: 'Photos', exact: true }).click();
  // The sheet's heading says what is counted, so the figure stands alone.
  await expect(page.getByRole('dialog').getByRole('heading')).toHaveText('Photos1');
});

test('the English template names fit on one line, on the cards and under the picker', async ({ page }) => {
  const names = ['Nest', 'Pairs', 'Pile', 'New Year', 'Stickers'];
  await page.goto('/en');
  await expect(page.locator('.card-name')).toHaveText(names);
  for (const width of [375, 390]) {
    await page.setViewportSize({ width, height: 700 });
    expect((await linesOf(page.locator('.card-name'))).map((lines) => lines.length), `cards at ${width}`).toEqual([1, 1, 1, 1, 1]);
  }
  await pickPhotos(page, await makeMany(page, 8), 'Choose photos');
  const buttons = page.getByRole('group', { name: 'Templates' }).getByRole('button');
  await expect(buttons).toHaveCount(5);
  for (const width of [375, 390]) {
    await page.setViewportSize({ width, height: 700 });
    // The name is the button's own text, after its drawing.
    const fits = await buttons.evaluateAll((all) =>
      all.map((button) => {
        const range = document.createRange();
        range.selectNodeContents(button.lastChild!);
        const lines = [...range.getClientRects()];
        const box = button.getBoundingClientRect();
        const inside = lines[0]!.left >= box.left - 0.5 && lines[0]!.right <= box.right + 0.5;
        return lines.length === 1 && inside && box.left >= 0 && box.right <= innerWidth;
      }),
    );
    expect(fits, `picker at ${width}`).toEqual([true, true, true, true, true]);
  }
});

/** Every piece of text passes WCAG AA at every size of the table, and none lies on the flowers. */
async function expectReadableAtEverySize(page: Page, sizes: readonly (readonly [number, number])[]) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    for (const { words, ratio, needed, amongFlowers } of await textContrast(page)) {
      expect.soft(ratio, `${width}×${height}: «${words}» needs ${needed}:1`).toBeGreaterThanOrEqual(needed);
      expect.soft(amongFlowers, `${width}×${height}: «${words}» lies on the flowers`).toBe(false);
    }
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect.soft(sideways, `${width}×${height}: the page scrolls sideways`).toBe(false);
  }
}

for (const path of ['/en', '/en/licenses'] as const) {
  test(`${path} stays readable at every size`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(path);
    // The last four are low windows, where the home page's words reach under its pick button.
    await expectReadableAtEverySize(page, [...VIEWPORTS, [360, 520], [375, 500], [320, 480], [720, 450]]);
  });
}

test.describe('the hand face on the English pages', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium says which font drew a node');

  /** Draws `text` in the hand face and says whether a font of the device drew any of it. */
  async function fallsBack(page: Page, text: string) {
    await page.evaluate(async (text) => {
      document.getElementById('glyphs')?.remove();
      const probe = document.createElement('p');
      probe.id = 'glyphs';
      probe.style.cssText = "font: 500 16px 'Wr Hand TC'";
      probe.textContent = text;
      document.body.append(probe);
      await document.fonts.load("500 16px 'Wr Hand TC'", text);
      await document.fonts.ready;
    }, text);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#glyphs' });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    await cdp.detach();
    return fonts.some((font) => !font.isCustomFont);
  }

  test('holds every character of the English dictionary', async ({ page }) => {
    await page.goto('/en');
    // The check can see a missing character: this rare one is in no dictionary.
    expect(await fallsBack(page, '龘')).toBe(true);
    const characters = [...new Set(Object.values(en).join('').replace(/\s/g, ''))];
    // The marks English adds to printable ASCII are really among them.
    expect(characters).toEqual(expect.arrayContaining(['’', '“', '”', '–', '·']));
    const missing = [];
    if (await fallsBack(page, characters.join(''))) {
      for (const character of characters) if (await fallsBack(page, character)) missing.push(character);
    }
    expect(missing, 'run `bun run fonts`').toEqual([]);
  });
});
