import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { BRAND, DOMAIN, YEAR } from '../src/config/brand';
import { dictionaries, type Locale, LOCALE_PATH } from '../src/i18n';
import { cutShort } from './fixtures/errors';

/** The pages in Traditional and Simplified Chinese, and the fonts they are set in. */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => {
    if (!cutShort(error)) pageErrors.push(error);
  });
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const pickButton = (page: Page) => page.getByRole('button', { name: '從相簿選照片' });

test('each page is in its language as served, before any script runs', async ({ page }) => {
  for (const [path, lang] of [
    ['/zh-tw', 'zh-Hant'],
    ['/zh-tw/licenses', 'zh-Hant'],
    ['/licenses', 'zh-Hant'],
    ['/zh-cn', 'zh-Hans'],
    ['/zh-cn/licenses', 'zh-Hans'],
    ['/nope', 'zh-Hant'],
  ]) {
    expect(await (await page.request.get(path!)).text(), path).toContain(`<html lang="${lang}">`);
  }
  await page.goto('/zh-tw');
  await expect(page.getByRole('navigation', { name: '語言' })).toBeVisible();
  await page.goto('/zh-cn');
  await expect(page.getByRole('navigation', { name: '语言' })).toBeVisible();
});

const manifestOf = async (page: Page) => {
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await page.request.get(href!)).json();
  for (const { src } of manifest.icons) expect((await page.request.get(src)).headers()['content-type']).toBe('image/png');
  return { href, manifest };
};

test('each script has its own manifest and icons', async ({ page }) => {
  await page.goto('/zh-tw');
  const hant = await manifestOf(page);
  expect(hant.href).toBe('/manifest.webmanifest');
  expect(hant.manifest).toMatchObject({ name: 'Wrappeds', lang: 'zh-Hant', start_url: '/zh-tw', display: 'standalone' });
  const touchIcon = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await page.request.get(touchIcon!)).ok()).toBe(true);

  await page.goto('/zh-cn');
  await expect(page.getByRole('button', { name: '从相册选照片' })).toBeEnabled();
  await expect(page.getByText('照片不会上传')).toBeVisible();
  await expect(page.getByRole('link', { name: '授权与隐私' })).toHaveAttribute('href', '/zh-cn/licenses');
  const hans = await manifestOf(page);
  expect(hans.href).toBe('/zh-cn.webmanifest');
  expect(hans.manifest).toMatchObject({ lang: 'zh-Hans', start_url: '/zh-cn' });
});

test('an unknown address shows the 404 page in both scripts', async ({ page }) => {
  const response = await page.goto('/nope');
  expect(response!.status()).toBe(404);
  await expect(page.getByText('找不到這個頁面')).toBeVisible();
  await expect(page.getByText('找不到这个页面')).toBeVisible();
  await expect(page.getByRole('link', { name: '回到 Wrappeds' }).last()).toHaveAttribute('href', '/zh-cn');
  await page.getByRole('link', { name: '回到 Wrappeds' }).first().click();
  await expect(pickButton(page)).toBeVisible();
});

for (const [home, link, heading] of [
  ['/zh-tw', '授權與隱私', '授權與隱私'],
  ['/zh-cn', '授权与隐私', '授权与隐私'],
] as const) {
  test(`the licences page is linked from ${home} and links back`, async ({ page }) => {
    await page.goto(home);
    await page.getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    // Whatever version is installed, which is what ships.
    const { version } = JSON.parse(readFileSync('node_modules/mediabunny/package.json', 'utf8'));
    await expect(page.getByRole('heading', { name: `Mediabunny ${version}` })).toBeVisible();
    const source = `https://github.com/Vanilagy/mediabunny/tree/v${version}`;
    await expect(page.getByRole('link', { name: source })).toHaveAttribute('href', source);
    await expect(page.getByText('SIL OPEN FONT LICENSE Version 1.1')).toBeVisible();
    await expect(page.getByText('Permission is hereby granted').last()).toBeVisible();
    await page.getByRole('link', { name: '回到 Wrappeds' }).click();
    await expect(page).toHaveURL(home);
  });
}

test.describe('the font subsets', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium says which font drew a node');

  /** Draws `text` with a font list and says which fonts the browser really used for it. */
  async function fontsUsed(page: Page, text: string, family: string, style = 'normal') {
    await page.evaluate(
      async ({ text, family, style }) => {
        document.getElementById('glyphs')?.remove();
        const probe = document.createElement('p');
        probe.id = 'glyphs';
        probe.style.cssText = `font-style: ${style}; font-weight: 500`;
        probe.style.fontFamily = family;
        probe.textContent = text;
        document.body.append(probe);
        await document.fonts.load(`${style} 500 16px ${family}`, text);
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
  const ASCII = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i));

  async function expectAllIn(page: Page, text: string, family: string, style?: string) {
    const characters = unique(text);
    const fallbacks = async (sample: string) => (await fontsUsed(page, sample, family, style)).filter((f) => !f.isCustomFont);
    if ((await fallbacks(characters.join(''))).length === 0) return;
    const missing = [];
    for (const character of characters) if ((await fallbacks(character)).length > 0) missing.push(character);
    expect(missing, `${family} lacks these characters: run \`bun run fonts\``).toEqual([]);
  }

  for (const [locale, family] of [
    ['zh-Hant', "'Wr Hand TC'"],
    ['zh-Hans', "'Wr Hand SC'"],
  ] as const satisfies readonly (readonly [Locale, string])[]) {
    test(`${family} holds every character of its dictionary, and printable ASCII`, async ({ page }) => {
      await page.goto(LOCALE_PATH[locale]);
      // The check can see a missing character: this rare one is in no dictionary.
      expect((await fontsUsed(page, '龘', family)).some((font) => !font.isCustomFont)).toBe(true);
      const words = Object.values(dictionaries[locale]).join('');
      await expectAllIn(page, `${words}${ASCII}${BRAND}${DOMAIN}${YEAR}繁简`, family);
    });
  }

  test('the serif holds printable ASCII, upright and italic', async ({ page }) => {
    await page.goto('/zh-tw');
    for (const style of ['normal', 'italic']) await expectAllIn(page, ASCII, "'Wr Serif'", style);
  });
});
