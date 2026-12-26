import { readdirSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { BRAND, DOMAIN, YEAR } from '../src/config/brand';
import { dictionaries, type Locale, LOCALE_PATH } from '../src/i18n';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { settle, stillVideo, textContrast } from './helpers/contrast';
import { hold, installHolds } from './helpers/hold';
import { VIEWPORTS } from './helpers/viewports';

/**
 * The dusk style: its fonts hold what the pages print, its art stays light and sharp, its layout holds at every
 * size, and its words and bars stay readable.
 */

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const LOCALES = ['zh-Hant', 'zh-Hans'] as const satisfies readonly Locale[];
/** Every address that answers with a page. */
const PAGES = ['/', '/zh-cn', '/licenses', '/zh-cn/licenses', '/nope'] as const;

const pickButton = (page: Page) => page.getByRole('button', { name: '從相簿選照片' });
const make = (page: Page) => page.getByRole('button', { name: '製作影片' });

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
    await page.goto('/');
    for (const style of ['normal', 'italic']) await expectAllIn(page, ASCII, "'Wr Serif'", style);
  });

  for (const path of PAGES) {
    test(`every word ${path} sets in the hand face or the serif comes from a web font`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const faces = await page.evaluate(() => {
        const found: Record<string, { family: string; style: string; text: string }> = {};
        for (const element of document.body.querySelectorAll('*')) {
          const { fontFamily: family, fontStyle: style } = getComputedStyle(element);
          if (!/^"?Wr (Hand|Serif)/.test(family)) continue;
          const text = [...element.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('');
          (found[`${family}|${style}`] ??= { family, style, text: '' }).text += text;
        }
        return Object.values(found).filter((face) => face.text.trim());
      });
      expect(faces.length).toBeGreaterThan(0);
      for (const { family, style, text } of faces) await expectAllIn(page, text, family, style);
    });
  }
});

/** A phone upright and on its side, and a tablet: the sizes that get the narrow layout, so its art. */
for (const [width, height] of [
  [390, 844],
  [844, 390],
  [768, 1024],
] as const) {
  test(`the art of the ${width}×${height} home page weighs at most 250 KB`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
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
    expect(names).toEqual(expect.arrayContaining(['/art/grass.webp', '/art/meadow-left.webp', '/art/tpl-sticker.webp', '/art/tpl-portal.webp', '/art/grain.webp']));
    expect(names.filter((name) => name.includes('desk'))).toEqual([]);
    const bytes = (await Promise.all(loaded.values())).reduce((sum, size) => sum + size, 0);
    testInfo.annotations.push({ type: 'art', description: `${(bytes / 1024).toFixed(1)} KB in ${names.length} files` });
    console.log(`art on the ${width}×${height} home page: ${(bytes / 1024).toFixed(1)} KB in ${names.length} files`);
    expect(bytes).toBeGreaterThan(50 * 1024);
    expect(bytes).toBeLessThanOrEqual(250 * 1024);
  });
}

/** Every piece of text on the screen passes WCAG AA, none lies on the flowers, and `words` were among them. */
async function expectReadable(page: Page, where: string, words: readonly string[], root?: string) {
  const measured = await textContrast(page, root);
  for (const { words, ratio, needed, amongFlowers } of measured) {
    expect.soft(ratio, `${where}: «${words}» needs ${needed}:1`).toBeGreaterThanOrEqual(needed);
    expect.soft(amongFlowers, `${where}: «${words}» lies on the flowers`).toBe(false);
  }
  const unseen = words.filter((word) => !measured.some((m) => m.words.includes(word.slice(0, 24))));
  expect.soft(unseen, `${where}: these were not measured`).toEqual([]);
  const tightest = measured.reduce((a, b) => (a.ratio / a.needed < b.ratio / b.needed ? a : b));
  console.log(
    `contrast (${test.info().project.name}) ${where}: ${measured.length} texts, tightest «${tightest.words}» ${tightest.ratio.toFixed(2)}/${tightest.needed}`,
  );
}

/** Runs `check` at every size of the table, from the top of the page. */
async function atEverySize(page: Page, check: (width: number, height: number, where: string) => Promise<void>) {
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    await check(width, height, `${width}×${height}`);
  }
}

const templateNames = (locale: Locale) => {
  const t = dictionaries[locale];
  return [t.templateNest, t.templatePairs, t.templatePile, t.templateRollover, t.templateSticker, t.templatePortal];
};

/** An alert's question and what follows from it, each on a line of its own. */
const sentences = (text: string) => text.split(/(?<=？)/);

/** The play marks are solid, every other icon is an outline. */
async function expectIcons(page: Page) {
  const icons = await page.locator('svg[data-icon]').evaluateAll((svgs) =>
    svgs.filter((svg) => svg.checkVisibility()).map((svg) => [svg.getAttribute('data-icon')!, getComputedStyle(svg).fill !== 'none'] as const),
  );
  expect(icons.length).toBeGreaterThan(0);
  expect(icons.filter(([name, filled]) => filled !== (name === 'play'))).toEqual([]);
}

/**
 * The clear width between the side flowers and the nearer end of the card row: its heading, its cards, their paper
 * corners and their names. Zero or less where a flower reaches them.
 */
const flowerGap = (page: Page) =>
  page.evaluate(() => {
    const box = (element: Element) => element.getBoundingClientRect();
    const list = document.querySelector('[data-testid="template-card"]')!.parentElement!;
    const row = [document.querySelector('h2')!.parentElement!, list, ...list.querySelectorAll('.corners, .card-name')].map(box);
    return Math.min(
      Math.min(...row.map((part) => part.left)) - box(document.querySelector('.meadow .left')!).right,
      box(document.querySelector('.meadow .right')!).left - Math.max(...row.map((part) => part.right)),
    );
  });

async function expectFlowerGap(page: Page, where: string) {
  const gap = await flowerGap(page);
  console.log(`flowers (${test.info().project.name}) ${where}: ${gap.toFixed(1)} px clear of the card row`);
  expect.soft(gap, `${where}: clear width between the flowers and the card row`).toBeGreaterThanOrEqual(16);
}

/**
 * A scrollbar that takes its own room, as on Windows, narrows the page but not `vw` or the media queries. The test
 * browsers draw none, so the page is narrowed by hand. 1024×900 has the largest cards in the narrowest window.
 */
test('the side flowers stay clear of the card row beside a visible scrollbar', async ({ page }) => {
  await page.goto('/');
  await expect(pickButton(page)).toBeEnabled();
  await page.addStyleTag({ content: 'html { width: calc(100% - 17px); }' });
  for (const [width, height] of [
    [1024, 768],
    [1024, 900],
    [1280, 720],
    [1366, 650],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.locator('.meadow').evaluate((meadow) => meadow.getBoundingClientRect().width)).toBe(width - 17);
    await expectFlowerGap(page, `${width}×${height} less a scrollbar`);
  }
});

for (const locale of LOCALES) {
  test(`the ${locale} home page holds together and stays readable at every size`, async ({ page }) => {
    test.setTimeout(300_000);
    const t = dictionaries[locale];
    await page.goto(LOCALE_PATH[locale]);
    await expect(page.getByRole('button', { name: t.pickFromAlbum })).toBeEnabled();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${t.headlineBefore}${YEAR}${t.headlineAfter}${t.headlineRest}`);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(`${templateNames(locale).length} ${t.templatesUnit}`);
    await expectIcons(page);

    await atEverySize(page, async (width, _height, where) => {
      const hint = width >= 1024 ? [t.desktopHint] : width > 640 ? [] : [t.swipeMore];
      await expectReadable(page, where, [
        BRAND, '繁', '简', t.headlineBefore.trim(), String(YEAR), t.free, t.noSignup, t.noUpload, t.templatesUnit, ...hint,
        ...templateNames(locale), t.stepPick, t.stepPreview, t.stepSave, t.pickFromAlbum, t.licensesLink,
      ]);
      const layout = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('[data-testid="template-card"]')].map((card) => card.getBoundingClientRect());
        const grass = document.querySelector<HTMLImageElement>('.meadow .grass')!;
        return {
          scrollsSideways: document.documentElement.scrollWidth > innerWidth,
          cardsOnScreen: cards.filter((card) => card.left >= 0 && card.right <= innerWidth).length,
          grassWidth: grass.getBoundingClientRect().width,
          grass: new URL(grass.currentSrc).pathname,
          // How many of its own pixels a drawing has for each pixel of the page it covers.
          density: Math.min(
            ...[...document.querySelectorAll<HTMLImageElement>('[data-testid="template-card"] img')].map((i) => i.naturalWidth / i.offsetWidth),
          ),
        };
      });
      expect.soft(layout.scrollsSideways, `${where}: the page scrolls sideways`).toBe(false);
      // On the wide page the flowers stand beside the card row, with room between them.
      if (width >= 1024) await expectFlowerGap(page, where);
      // Above a phone's width all cards fit: none is cut by the edge of the column.
      if (width > 640) expect.soft(layout.cardsOnScreen, `${where}: template cards wholly on screen`).toBe(templateNames(locale).length);
      expect.soft(layout.grassWidth, `${where}: the grass spans the page`).toBeGreaterThanOrEqual(width);
      // The large grass comes with the wide layout, not before.
      expect.soft(layout.grass, `${where}: the grass drawing`).toBe(width >= 1024 ? '/art/desk-grass.webp' : '/art/grass.webp');
      expect.soft(layout.density, `${where}: sharpness of the cards`).toBeGreaterThanOrEqual(width > 640 ? 2 : 3);
    });
  });
}

test('the editor, the photo sheet, the done screen and the history stay readable at every size', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  const t = dictionaries['zh-Hant'];
  // On the iPhone project this sheet would cover the home page after the first video. It is checked at the end.
  await page.addInitScript(() => localStorage.setItem('pw1.homeScreenSheetDismissed', '1'));
  await installHolds(page);
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
  // A still picture, so that two photographs of it are alike.
  await page.getByRole('button', { name: t.pause }).click();
  await expectIcons(page);
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `editor ${where}`, ['6 張照片', '約', ...templateNames('zh-Hant'), t.make]),
  );

  await page.getByRole('button', { name: /張照片/ }).click();
  await expect(page.getByTestId('photo-tile')).toHaveCount(6);
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `photo sheet ${where}`, [t.photos, '6 張', t.sheetHintPlain, t.sheetDone, t.addPhotos], '[role="dialog"]'),
  );
  // The offer to put a photo back, held so that it outlasts the walk.
  await hold(page, 'undo');
  await page.getByRole('button', { name: '刪除第 6 張' }).click();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `undo bar ${where}`, [t.photoRemoved, t.undo], '[data-testid="undo-bar"]'),
  );
  await page.getByRole('button', { name: t.undo }).click();
  await hold(page, null);
  await page.getByRole('button', { name: t.sheetDone }).click();

  await page.getByRole('button', { name: t.closeEditor }).click();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `leave alert ${where}`, [...sentences(t.confirmDiscard), t.cancel, t.closeEditor], '[role="alertdialog"]'),
  );
  await page.getByRole('alertdialog').getByRole('button', { name: t.cancel }).click();

  // As an iPhone would have it: a share sheet, and the line that says what to choose in it.
  await page.evaluate(() => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
    const agent = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => (window as { __agent?: string }).__agent ?? agent });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} });
    Object.assign(window, { __agent: iphone });
  });

  await make(page).click();
  await expect(page.getByRole('heading', { name: t.videoReady })).toBeVisible({ timeout: 90_000 });
  await stillVideo(page);
  await expect(page.getByRole('button', { name: t.play })).toBeVisible();
  await expectIcons(page);
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `done ${where}`, [
      t.backToEdit, t.startOver, t.videoReady, '720p', t.saveToAlbum, t.saveVideoHint, t.downloadFile, t.musicTip,
    ]),
  );
  await page.evaluate(() => Object.assign(window, { __agent: undefined }));

  await page.getByRole('button', { name: t.startOver }).click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  // The link to the Home Screen steps is offered on an iPhone only.
  const howTo = testInfo.project.name === 'webkit' ? [t.historyHowToAdd] : [];
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `history ${where}`, [
      t.historyHeading, '最多保留 10 支', t.videoTitle, t.templateNest, t.historyLimits, ...howTo, t.pickFromAlbum, t.licensesLink,
    ]),
  );

  await page.getByRole('button', { name: /^刪除「/ }).click();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `delete alert ${where}`, [...sentences(t.historyDeleteConfirm), t.cancel, t.delete], '[role="alertdialog"]'),
  );
  await page.getByRole('alertdialog').getByRole('button', { name: t.cancel }).click();

  if (howTo.length === 0) return;
  await page.getByRole('button', { name: t.historyHowToAdd }).click();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `Home Screen sheet ${where}`, [t.homeSheetTitle, t.homeSheetStepShare, t.homeSheetDismiss], 'dialog'),
  );
});

for (const [path, words] of [
  ['/nope', [dictionaries['zh-Hant'].notFound, dictionaries['zh-Hans'].notFound, `回到 ${BRAND}`]],
  ['/licenses', [dictionaries['zh-Hant'].licensesTitle, dictionaries['zh-Hant'].privacyBody, 'React']],
  ['/zh-cn/licenses', [dictionaries['zh-Hans'].licensesTitle, dictionaries['zh-Hans'].privacyBody, 'React']],
] as const) {
  test(`${path} stays readable at every size`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(path);
    await atEverySize(page, (_w, _h, where) => expectReadable(page, `${path} ${where}`, words));
  });
}

for (const locale of LOCALES) {
  test(`the ${locale} home page stays readable with the backdrop under its pick button`, async ({ page }) => {
    const t = dictionaries[locale];
    await page.goto(LOCALE_PATH[locale]);
    await expect(page.getByRole('button', { name: t.pickFromAlbum })).toBeEnabled();
    // Low windows, where the page's words reach under the button.
    for (const [width, height] of [
      [360, 520],
      [375, 500],
      [320, 480],
      [720, 450],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0));
      await expect(page.getByTestId('pick-backdrop'), `${width}×${height}`).toBeVisible();
      await expectReadable(page, `backdrop ${width}×${height}`, [t.headlineBefore.trim(), t.free, t.pickFromAlbum]);
    }
  });
}

test('the preparing, failed and unsupported screens stay readable at every size', async ({ page }) => {
  test.setTimeout(600_000);
  const t = dictionaries['zh-Hant'];
  await installHolds(page);
  await page.goto('/');
  const photos = await makePhotos(page, SMALL);
  await hold(page, 'reading');
  await pickPhotos(page, photos);
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 6');
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `preparing ${where}`, [t.cancel, t.preparingHeading, '3 / 6', t.preparingPrivacy, t.preparingHint]),
  );
  await page.getByRole('button', { name: t.cancel }).click();

  await hold(page, 'error');
  await pickPhotos(page, photos);
  await make(page).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `failed ${where}`, [t.failedTitle, t.retry, t.copyLink, t.close], '[role="alertdialog"]'),
  );

  await page.addInitScript(() => {
    delete (window as { VideoEncoder?: unknown }).VideoEncoder;
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: t.unsupportedTitle })).toBeVisible();
  await atEverySize(page, (_w, _h, where) =>
    expectReadable(page, `unsupported ${where}`, [t.unsupportedTitle, t.unsupportedBody, t.supportedIos, t.copyLink]),
  );
});

type Point = readonly [number, number];

/** The colours of the screen at some points of the page, and the WCAG contrast between two of them. */
async function sampler(page: Page) {
  await settle(page);
  const shot = (await page.screenshot({ scale: 'device', animations: 'disabled' })).toString('base64');
  const width = page.viewportSize()!.width;
  return (pairs: readonly (readonly [Point, Point])[]) =>
    page.evaluate(
      async ({ shot, width, pairs }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(image, 0, 0);
        const scale = image.width / width;
        const linear = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
        const luminance = ([x, y]: readonly [number, number]) => {
          const [r, g, b] = ctx.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data;
          return 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
        };
        return pairs.map(([a, b]) => {
          const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
          return (light! + 0.05) / (dark! + 0.05);
        });
      },
      { shot, width, pairs },
    );
}

test('the fill of every progress bar stands out from its track', async ({ page }) => {
  await installHolds(page);
  await page.goto('/');
  // White photos are the hardest backdrop for the bars that lie on the preview.
  const photos = await makePhotos(page, SMALL.map((photo) => ({ ...photo, color: '#ffffff' })));
  const box = async (testId: string) => (await page.getByTestId(testId).boundingBox())!;
  /** `at` of the way along a bar, halfway down it. */
  const along = (bar: { x: number; y: number; width: number; height: number }, at: number): Point => [
    bar.x + bar.width * at,
    bar.y + bar.height / 2,
  ];
  const expectFill = async (name: string, pair: readonly [Point, Point]) => {
    const [ratio] = await (await sampler(page))([pair]);
    console.log(`progress (${test.info().project.name}) ${name}: ${ratio!.toFixed(2)}`);
    expect.soft(ratio, `${name}: fill against track`).toBeGreaterThanOrEqual(3);
  };

  await hold(page, 'reading');
  await pickPhotos(page, photos);
  await expect(page.getByTestId('prepare-count')).toHaveText('3 / 6');
  const preparing = await box('prepare-bar');
  await expectFill('preparing', [along(preparing, 0.25), along(preparing, 0.75)]);
  await page.getByRole('button', { name: '取消' }).click();
  await hold(page, null);

  await pickPhotos(page, photos);
  await expect(make(page)).toBeEnabled();
  await page.getByRole('button', { name: '暫停' }).click();
  const slider = page.getByRole('slider', { name: '預覽進度' });
  const frames = Number(await slider.getAttribute('max')) + 1;
  const seek = async (at: number) => {
    const frame = Math.round(frames * at);
    await slider.fill(String(frame));
    await expect(page.locator('canvas[data-template]')).toHaveAttribute('data-frame', String(frame));
  };

  // Halfway through the first of six photos, so its segment is half full.
  await seek(1 / 12);
  const segment = (await page.getByTestId('segments').locator('> i').first().boundingBox())!;
  await expectFill('story segments', [along(segment, 0.25), along(segment, 0.75)]);

  await seek(0.5);
  const scrubber = (await slider.boundingBox())!;
  await expectFill('scrubber', [along(scrubber, 0.2), along(scrubber, 0.8)]);

  await hold(page, 'encoding');
  await make(page).click();
  await expect(page.getByTestId('percent')).toHaveText(/^4\d%$/);
  const percent = parseInt((await page.getByTestId('percent').textContent())!, 10);
  const bar = (await page.getByRole('progressbar').boundingBox())!;
  const filled: Point = [bar.x + 10, bar.y + bar.height / 2];
  const track: Point = [bar.x + bar.width - 10, bar.y + bar.height / 2];
  await expectFill('export', [filled, track]);

  // The label runs across the edge of the fill: on each side of it, part of the words stands out from that side.
  const label = await page.getByRole('progressbar').locator('span').first().evaluate((span) => {
    const range = document.createRange();
    range.selectNodeContents(span);
    const { left, right, top, bottom } = range.getBoundingClientRect();
    return { left, right, top, bottom };
  });
  const edge = bar.x + (bar.width * percent) / 100;
  expect(edge).toBeGreaterThan(label.left + 8);
  expect(edge).toBeLessThan(label.right - 8);
  const sample = await sampler(page);
  for (const [side, from, to, behind] of [
    ['over the fill', label.left, edge - 1, filled],
    ['over the track', edge + 1, label.right, track],
  ] as const) {
    const pairs: [Point, Point][] = [];
    for (let x = from; x < to; x += 1) for (let y = label.top; y < label.bottom; y += 1) pairs.push([[x, y], behind]);
    const readable = (await sample(pairs)).filter((ratio) => ratio >= 4.5).length / pairs.length;
    expect.soft(readable, `the export label ${side}`).toBeGreaterThan(0.08);
  }
});

for (const path of PAGES) {
  test(`${path} asks for its heading font once`, async ({ page, request }) => {
    const html = await (await request.get(path)).text();
    const links = html.match(/<link[^>]+as="font"[^>]*>/g) ?? [];
    expect(links).toHaveLength(1);
    expect(links[0]).toContain(path.startsWith('/zh-cn') ? '/fonts/wenkai-sc.woff2' : '/fonts/wenkai-tc.woff2');
    await page.goto(path);
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(1);
  });
}

test('the fonts, the art and the icons are kept for a day, never for good', async ({ request }) => {
  const paths = ['fonts', 'art', 'icons'].flatMap((folder) => readdirSync(`public/${folder}`).map((file) => `/${folder}/${file}`));
  expect(paths.length).toBeGreaterThan(30);
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['cache-control'], path).toBe('public, max-age=86400');
  }
});

test('the styles carry no dead safe-area padding or display font', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const sheets = [...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((match) => match[1]!);
  expect(sheets.length).toBeGreaterThan(0);
  const css = (await Promise.all(sheets.map(async (path) => (await request.get(path)).text()))).join('');
  // Without `viewport-fit=cover`, `env(safe-area-inset-*)` is always zero.
  if (!html.includes('viewport-fit=cover')) expect(css).not.toContain('safe-area-inset');
  expect(css).not.toContain('--font-display');
  // The video's own heading face stays.
  expect(css).toContain('font-family:Anton');
});
