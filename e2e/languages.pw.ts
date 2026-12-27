import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { BRAND, DOMAIN, YEAR } from '../src/config/brand';
import { dictionaries } from '../src/i18n';
import { cutShort } from './fixtures/errors';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { probeMp4, sampleFrames } from './helpers/mp4';

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => {
    if (!cutShort(error)) pageErrors.push(error);
  });
  // On an iPhone this sheet would cover the home page after the first video.
  await page.addInitScript(() => {
    try { localStorage.setItem('pw1.homeScreenSheetDismissed', '1'); } catch { /* Storage may be blocked. */ }
  });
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
    ['/en', [`Make your ${YEAR} recap video`, 'Choose photos']],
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Make your ${YEAR} recap video`);
  await expect(page.getByTestId('template-card').first()).toContainText('Timeline');
  await expect(page.getByRole('link', { name: 'Licenses & privacy' })).toHaveAttribute('href', '/en/licenses');
});

test('switches through all four languages by touch, marking the current choice', async ({ page }) => {
  await page.goto('/zh-tw');
  const nav = page.getByRole('navigation');
  for (const [label, path, lang, pick] of [
    ['English', '/en', 'en', 'Choose photos'],
    ['日本語', '/ja', 'ja', '写真を選ぶ'],
    ['简体中文', '/zh-cn', 'zh-Hans', '从相册选照片'],
    ['繁體中文', '/zh-tw', 'zh-Hant', '從相簿選照片'],
  ] as const) {
    await nav.getByRole('button', { expanded: false }).tap();
    await nav.getByRole('button', { name: label, exact: true }).tap();
    await expect(page).toHaveURL(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('button', { name: pick })).toBeEnabled();
    await nav.getByRole('button', { name: label, expanded: false }).tap();
    await expect(nav.locator('[aria-current="page"]')).toHaveText(label);
    await page.getByText('Wrappeds', { exact: true }).first().tap();
    await expect(nav.getByRole('button', { expanded: false })).toBeVisible();
  }
});

test('the language dropdown works with the keyboard and closes with Escape', async ({ page }) => {
  await page.goto('/en');
  const toggle = page.getByRole('button', { name: 'English', expanded: false });
  await toggle.press('ArrowDown');
  await expect(page.getByRole('button', { name: '繁體中文' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.press('ArrowUp');
  await expect(page.getByRole('button', { name: 'Use browser language' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('button', { name: '日本語' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/ja');
});

for (const [locale, target] of [
  ['ja-JP', '/ja'], ['en-GB', '/en'], ['zh-TW', '/zh-tw'], ['zh-HK', '/zh-tw'], ['zh-MO', '/zh-tw'],
  ['zh', '/zh-cn'], ['zh-CN', '/zh-cn'], ['zh-SG', '/zh-cn'], ['zh-Hans-TW', '/zh-cn'],
  ['zh-Hant-CN', '/zh-tw'], ['fr-FR', '/en'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test('/ follows the browser language and keeps the query and fragment', async ({ page }) => {
      await page.goto('/?from=test#photos', { waitUntil: 'commit' });
      await expect(page).toHaveURL(target + '?from=test#photos');
      await expect(page.getByRole('navigation')).toBeVisible();
    });
  });
}

test('a saved choice wins over browser languages until reset, even after visiting a shared link', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { value: ['de', 'ja', 'en'] }));
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page).toHaveURL('/ja');
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { expanded: false }).click();
  await nav.getByRole('button', { name: '繁體中文' }).click();
  await expect(page).toHaveURL('/zh-tw');
  await page.goto('/en');
  await expect(page.getByRole('button', { name: 'Choose photos' })).toBeEnabled();
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page).toHaveURL('/zh-tw');
  await nav.getByRole('button', { expanded: false }).click();
  await nav.getByRole('button', { name: '使用瀏覽器語言' }).click();
  await expect(page).toHaveURL('/ja');
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page).toHaveURL('/ja');
});

test('blocked storage still allows automatic and manual language selection', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { value: ['ja'] });
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page).toHaveURL('/ja');
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { expanded: false }).click();
  await nav.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Choose photos' })).toBeEnabled();
});

test('Japanese home, privacy, sharing and installation are localized', async ({ page }) => {
  for (const path of ['/ja', '/ja/licenses']) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('<html lang="ja">');
  }
  await page.goto('/ja');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${YEAR}年の思い出をショート動画に`);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'ja_JP');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://wrappeds.com/og/ja.jpg');
  expect((await page.request.get('/og/ja.jpg')).headers()['content-type']).toBe('image/jpeg');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/ja.webmanifest');
  expect(await (await page.request.get('/ja.webmanifest')).json()).toMatchObject({
    lang: 'ja', start_url: '/ja', display: 'standalone',
  });
  await page.getByRole('link', { name: 'ライセンスとプライバシー' }).click();
  await expect(page).toHaveURL('/ja/licenses');
  await expect(page.getByText(/写真が端末の外に送信されることはありません/)).toBeVisible();
  await page.getByRole('link', { name: 'Wrappedsに戻る' }).click();
  await expect(page).toHaveURL('/ja');
});

const homes = [
  ['/ja', 'ja', `${YEAR}年の振り返り動画を写真で無料作成`],
  ['/zh-tw', 'zh-Hant', `${YEAR} 年度回顧影片製作・免費照片短片`],
  ['/zh-cn', 'zh-Hans', `${YEAR} 年度回顾视频制作・免费照片短片`],
  ['/en', 'en', `Free ${YEAR} Recap Video Maker – Your ${YEAR} Wrapped`],
] as const;

test('each home page has a localized search listing, language links and a shared-link card', async ({ page }) => {
  for (const [path, locale, title] of homes) {
    await page.goto(path);
    const t = dictionaries[locale];
    await expect(page).toHaveTitle(`${title} | ${BRAND}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', t.homeDescription);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.headline);
    await expect(page.locator('link[rel="canonical"]')).toHaveJSProperty('href', `https://${DOMAIN}${path}`);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', BRAND);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', t.tagline);
    for (const [language, href] of [
      ['zh-Hant', 'https://wrappeds.com/zh-tw'],
      ['ja', 'https://wrappeds.com/ja'],
      ['zh-Hans', 'https://wrappeds.com/zh-cn'],
      ['en', 'https://wrappeds.com/en'],
      ['x-default', 'https://wrappeds.com'],
    ]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', href!);
    }
  }
});

test('/en has its own shared-link picture', async ({ page }) => {
  await page.goto('/en');
  const content = (property: string) => page.locator(`meta[property="${property}"]`).getAttribute('content');
  expect(await content('og:locale')).toBe('en_US');
  expect(await content('og:url')).toBe('https://wrappeds.com/en');
  expect(await content('og:description')).toBe(`Turn your ${YEAR} photos into a short recap video`);
  const picture = new URL((await content('og:image'))!).pathname;
  expect(picture).toBe('/og/en.jpg');
  expect((await page.request.get(picture)).headers()['content-type']).toBe('image/jpeg');
});

test('the XML sitemap lists the canonical home pages', async ({ page }) => {
  const response = await page.request.get('/sitemap.xml');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('xml');
  const urls = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return Array.from(doc.querySelectorAll('urlset > url > loc'), (loc) => loc.textContent);
  }, await response.text());
  expect(urls.sort()).toEqual(homes.map(([path]) => `https://${DOMAIN}${path}`).sort());
});

test('llms.txt leads agents to the project guide, schema and localized ZIP import screens', async ({ page }) => {
  const response = await page.request.get('/llms.txt');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/plain');
  const text = await response.text();
  expect(text).toMatch(/^# Wrappeds\s+> .+MP4/);
  const links = Array.from(text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g), match => match[1]);
  const site = `https://${DOMAIN}`;
  expect(links).toEqual(expect.arrayContaining([
    `${site}/agent.md`, `${site}/project-v1.schema.json`, `${site}/en/licenses`, SOURCE,
  ]));

  const guide = await page.request.get('/agent.md');
  expect(guide.status()).toBe(200);
  expect(await guide.text()).toContain('project.json');
  const schema = await page.request.get('/project-v1.schema.json');
  expect(schema.status()).toBe(200);
  expect(await schema.json()).toMatchObject({ properties: { version: { const: 1 } } });

  for (const [path, locale] of homes) {
    const preview = `${path}#import`;
    expect(links).toContain(site + preview);
    await page.goto(preview);
    await expect(page.getByRole('button', { name: dictionaries[locale].chooseZip })).toBeVisible();
  }
});

test('/en has its own manifest', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/en.webmanifest');
  const manifest = await (await page.request.get('/en.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'Wrappeds', lang: 'en', start_url: '/en', display: 'standalone' });
});

test('the 404 page links to all four languages', async ({ page }) => {
  await page.goto('/nope');
  await expect(page.getByText('Page not found')).toBeVisible();
  expect(await page.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([
    '/zh-tw',
    '/zh-cn',
    '/en',
    '/ja',
  ]);
  await page.getByRole('link', { name: 'Back to Wrappeds' }).click();
  await expect(page).toHaveURL('/en');
});

for (const [home, link] of [
  ['/zh-tw', '原始碼'],
  ['/zh-cn', '源代码'],
  ['/en', 'Source code'],
  ['/ja', 'ソースコード'],
] as const) {
  test(`${home} links to the source code, in a new tab`, async ({ page }) => {
    // The tab it opens stays off the network.
    await page.context().route(`${SOURCE}**`, (route) => route.fulfill({ contentType: 'text/html', body: 'source' }));
    await page.goto(home);
    const source = page.getByRole('link', { name: link, exact: true });
    await expect(source).toHaveAttribute('href', SOURCE);
    await expect(source).toHaveAttribute('target', '_blank');
    await expect(source).toHaveAttribute('rel', 'noopener');
    const opened = page.waitForEvent('popup');
    await source.click();
    await expect(await opened).toHaveURL(SOURCE);
    await expect(page).toHaveURL(home);
  });
}

for (const [path, heading, terms] of [
  ['/ja/licenses', 'ソースコード', /非商用目的.*PolyForm Noncommercial License 1\.0\.0.*無料で使用、変更、共有/],
  ['/zh-tw/licenses', '原始碼', /非商業用途.*PolyForm Noncommercial License 1\.0\.0.*修改和分享/],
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
  await pickPhotos(page, await makePhotos(page, SMALL), 'Choose photos');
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

  await page.getByRole('button', { name: 'New video' }).click();
  await expect(page.getByTestId('history-row')).toContainText('6 photos · Nest');
  // The record is read back after a reload, and on another language's page it keeps its English words.
  await page.goto('/zh-tw');
  await page.getByTestId('history-row').getByRole('button').first().click();
  await page.getByRole('button', { name: '標題' }).click();
  await expect(page.getByRole('textbox', { name: '副標' })).toHaveValue('My year');
});

test('the downloaded Japanese video has the Japanese subtitle and closing line, and history keeps its language', async ({ page }, testInfo) => {
  await page.goto('/ja');
  await pickPhotos(page, await makePhotos(page, SMALL), '写真を選ぶ');
  await page.getByRole('button', { name: 'ペア', exact: true }).click();
  const counted = page.waitForResponse('**/api/count');
  await page.getByRole('button', { name: '動画を作る' }).click();
  await expect(page.getByRole('heading', { name: '完成しました' })).toBeVisible({ timeout: 90_000 });
  const response = await counted;
  expect(response.status()).toBe(204);
  expect(response.request().postDataJSON()).toMatchObject({ loc: 'ja', tpl: 'pairs' });

  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: '動画をダウンロード' }).click();
  const file = testInfo.outputPath('ja.mp4');
  await (await downloading).saveAs(file);
  expect(await probeMp4(await readFile(file))).toMatchObject({ codec: 'avc', width: 720, height: 1280 });
  await page.route('**/__test/ja.mp4', (route) => route.fulfill({ path: file, contentType: 'video/mp4' }));
  // Only the Japanese subtitle reaches the sixth full-width character. The closing line starts further left too.
  const [frame] = await sampleFrames(page, '/__test/ja.mp4', [9.8], {
    year: { x: 136, y: 165, width: 15, height: 19 },
    thanks: { x: 478, y: 181, width: 18, height: 19 },
    pastMonths: { x: 140, y: 256, width: 60, height: 20 },
  });
  expect(frame!.year!.stddev).toBeGreaterThan(10);
  expect(frame!.thanks!.stddev).toBeGreaterThan(10);
  expect(frame!.pastMonths!.stddev).toBeLessThan(4);

  await page.getByRole('button', { name: '新しく作る' }).click();
  await expect(page.getByTestId('history-row')).toContainText('写真6枚 · ペア');
  await page.goto('/en');
  await page.getByTestId('history-row').getByRole('button').first().click();
  // Without saved month assignments (as in older projects), the six photos still fill all six groups.
  await page.getByRole('button', { name: 'Months', exact: true }).click();
  const groups = page.getByRole('dialog', { name: 'Months' });
  await expect(groups.getByRole('button', { name: / 1 photo$/ })).toHaveCount(6);
  await groups.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Subtitle' })).toHaveValue('わたしの一年');
});

test('the month labels inside an exported video are in the language of the page', async ({ page }) => {
  const photos = await makePhotos(page, SMALL);
  const labels: number[] = [];
  for (const [path, pick, template, render, download] of [
    ['/en', 'Choose photos', 'Pairs', 'Make video', 'Download video file'],
    ['/zh-tw', '從相簿選照片', '雙月格', '製作影片', '下載影片檔'],
  ] as const) {
    await page.goto(path);
    await pickPhotos(page, photos, pick);
    await page.getByRole('button', { name: template, exact: true }).click();
    await page.getByRole('button', { name: render }).click();
    const link = page.getByRole('link', { name: download });
    await expect(link).toBeVisible({ timeout: 90_000 });
    // Above the first place, to the right of where «1月 – 2月» ends and before «January – February» does.
    const [last] = await sampleFrames(page, (await link.getAttribute('href'))!, [9.8], {
      pastTheShortLabel: { x: 140, y: 256, width: 60, height: 20 },
    });
    labels.push(last!.pastTheShortLabel!.stddev);
  }
  const [english, chinese] = labels;
  expect(english, 'the English label reaches here').toBeGreaterThan(10);
  expect(chinese, 'the Chinese label has ended: blank paper').toBeLessThan(4);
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
    await expect(page.getByTestId('save-hint')).toHaveText(
      'In the menu that opens, choose “Save Video”, or pick a friend to send it to',
    );
    await page.getByRole('button', { name: 'Save to Photos' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sharing didn’t work' })).toContainText(
      'Downloading may not work in this app either',
    );
  });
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
