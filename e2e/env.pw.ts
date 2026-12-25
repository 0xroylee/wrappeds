import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { libraryChunk } from './helpers/library';

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`;
const WEBVIEW = `${IPHONE} Mobile/15E148`;

const IN_APPS = [
  ['Threads', `${WEBVIEW} Barcelona 390.0.0.28.85 (iPhone15,2; iOS 18_6)`, 'Threads'],
  ['Instagram', `${WEBVIEW} Instagram 390.0.0.28.85 (iPhone15,2; iOS 18_6)`, 'Instagram'],
  ['Facebook FBAN', `${WEBVIEW} [FBAN/FBIOS;FBDV/iPhone15,2]`, 'Facebook'],
  ['Facebook FBAV', `${WEBVIEW} [FB_IAB/FB4A;FBAV/520.0.0.38.101]`, 'Facebook'],
  ['LINE', `${SAFARI} Line/15.10.0`, 'LINE'],
  ['WeChat', `${WEBVIEW} MicroMessenger/8.0.61(0x18003d28) NetType/WIFI Language/zh_TW`, '微信'],
  ['Xiaohongshu', `${WEBVIEW} discover/8.90 (iPhone; iOS 18.6) XiaoHongShu`, '小紅書'],
  ['TikTok', `${WEBVIEW} musical_ly_41.0.0 JsSdk/2.0 BytedanceWebview/d8a21c6`, 'TikTok'],
] as const;

const banner = (page: Page) => page.getByTestId('in-app-banner');
const sheet = (page: Page) => page.getByRole('dialog', { name: '加到主畫面，紀錄不會不見' });
const pickButton = (page: Page) => page.getByRole('button', { name: '從相簿選照片' });

for (const [name, userAgent, shown] of IN_APPS) {
  test.describe(name, () => {
    test.use({ userAgent });
    test('says how to open the page in a browser', async ({ page }) => {
      await page.goto('/?from=test');
      await expect(banner(page)).toContainText(`你在 ${shown} 裡打開了這頁`);
      await expect(banner(page)).toContainText('點右上角 ⋯ → 用瀏覽器開啟');
      await expect(banner(page).getByRole('button', { name: '複製網址' })).toBeVisible();

      const external = banner(page).getByRole('link', { name: '用瀏覽器開啟' });
      if (name === 'LINE') {
        const href = new URL((await external.getAttribute('href'))!);
        expect(href.searchParams.get('openExternalBrowser')).toBe('1');
        expect(href.searchParams.get('from')).toBe('test');
      } else await expect(external).toHaveCount(0);

      // The flow stays usable inside the app.
      await banner(page).getByRole('button', { name: '繼續在這裡做' }).click();
      await expect(banner(page)).toHaveCount(0);
      await expect(pickButton(page)).toBeEnabled();
    });
  });
}

test.describe('inside an app that cannot make videos', () => {
  test.use({ userAgent: IN_APPS[4][1] });
  test('the unsupported screen still offers the way out', async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as { VideoEncoder?: unknown }).VideoEncoder;
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '這個瀏覽器無法製作影片' })).toBeVisible();
    await expect(banner(page)).toContainText('你在 LINE 裡打開了這頁');
    const href = await banner(page).getByRole('link', { name: '用瀏覽器開啟' }).getAttribute('href');
    expect(new URL(href!).searchParams.get('openExternalBrowser')).toBe('1');
    await expect(banner(page).getByRole('button', { name: '繼續在這裡做' })).toHaveCount(0);
  });

  test('the screen for a page that did not load has it too', async ({ page }) => {
    await page.route(libraryChunk(), (route) => route.abort());
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '載入沒有完成，請重新整理' })).toBeVisible();
    await expect(page.getByRole('button', { name: '重新整理' })).toBeVisible();
    await expect(banner(page)).toContainText('你在 LINE 裡打開了這頁');
    await expect(banner(page).getByRole('link', { name: '用瀏覽器開啟' })).toBeVisible();
    await expect(banner(page).getByRole('button', { name: '繼續在這裡做' })).toHaveCount(0);
    await page.screenshot({ path: `artifacts/env/${test.info().project.name}-load-failed-line.png` });
  });
});

test.describe('plain Safari', () => {
  test.use({ userAgent: SAFARI });

  test('shows no banner, and no Home Screen sheet before a video is made', async ({ page }) => {
    await page.goto('/');
    await expect(pickButton(page)).toBeEnabled();
    await expect(banner(page)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
  });

  test('offers the Home Screen after the first video, until dismissed', async ({ page }) => {
    await page.goto('/');
    await pickPhotos(page, await makePhotos(page));
    await page.getByRole('button', { name: '製作影片' }).click();
    await expect(page.getByRole('link', { name: '下載影片檔' })).toBeVisible({ timeout: 90_000 });
    // Nothing about other apps here.
    await expect(banner(page)).toHaveCount(0);
    await page.getByRole('button', { name: '做新的' }).click();

    await expect(sheet(page)).toContainText('超過 7 天沒回來，Safari 會清掉它');
    await sheet(page).getByRole('button', { name: '知道了' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await page.reload();
    await expect(pickButton(page)).toBeEnabled();
    await expect(sheet(page)).toHaveCount(0);
  });

  test('hides the sheet when the page is displayed standalone', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('pw1.madeVideo', '1');
      // No browser emulates this media query, so its answer is replaced.
      const match = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        const list = match(query);
        if (query === '(display-mode: standalone)') Object.defineProperty(list, 'matches', { get: () => true });
        return list;
      };
    });
    await page.goto('/');
    await expect(pickButton(page)).toBeEnabled();
    await expect(sheet(page)).toHaveCount(0);
  });

  test('hides the sheet when opened from the Home Screen', async ({ page }) => {
    // What a finished export leaves behind.
    await page.addInitScript(() => localStorage.setItem('pw1.madeVideo', '1'));
    await page.goto('/');
    await expect(sheet(page)).toBeVisible();

    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    await page.reload();
    await expect(pickButton(page)).toBeEnabled();
    await expect(sheet(page)).toHaveCount(0);
  });
});

/** A finished video, made the way the user inside the app makes it. */
async function makeInApp(page: Page, { pick, stay, make }: { pick: string; stay: string; make: string }) {
  await banner(page).getByRole('button', { name: stay }).click();
  await pickPhotos(page, await makePhotos(page, SMALL), pick);
  await page.getByRole('button', { name: make }).click();
  await expect(page.locator('video')).toBeVisible({ timeout: 90_000 });
}

const HANT = { pick: '從相簿選照片', stay: '繼續在這裡做', make: '製作影片' };
const HANS = { pick: '从相册选照片', stay: '继续在这里做', make: '制作视频' };

/** The share sheet as a web view might have it: missing, or refusing. */
const stubShare = (page: Page, share: 'missing' | 'refused') =>
  page.addInitScript((share) => {
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: share === 'missing' ? undefined : () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new DOMException('stub', 'NotAllowedError');
      },
    });
  }, share);

/** The banner on the done screen: it names the app, says how to leave, and offers no «stay». */
async function expectWayOut(page: Page, title: string, steps: RegExp, note: RegExp, copy: string) {
  await expect(banner(page)).toContainText(title);
  await expect(banner(page)).toContainText(steps);
  await expect(banner(page)).toContainText(note);
  await expect(banner(page).getByRole('button')).toHaveText([copy]);
  await expect(banner(page)).toBeInViewport();
}

test.describe('the done screen inside Threads, with no share sheet', () => {
  test.use({ userAgent: IN_APPS[0][1] });
  test('says that saving here may fail and how to leave', async ({ page }) => {
    await stubShare(page, 'missing');
    await page.goto('/');
    await makeInApp(page, HANT);
    await expectWayOut(
      page,
      '你在 Threads 裡打開了這頁',
      /可能沒辦法把影片存進相簿.*用瀏覽器開啟.*Safari 或 Chrome/,
      /要重選照片/,
      '複製網址',
    );
    await expect(page.getByRole('button', { name: '儲存到相簿' })).toHaveCount(0);
    // On screen without scrolling.
    await expect(page.getByRole('link', { name: '下載影片檔' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `artifacts/env/${test.info().project.name}-done-threads.png` });
  });
});

test.describe('the done screen inside Instagram, when sharing fails', () => {
  test.use({ userAgent: IN_APPS[1][1] });
  test('does not send people to a download that may do nothing', async ({ page }) => {
    await stubShare(page, 'refused');
    await page.goto('/');
    await makeInApp(page, HANT);
    await expectWayOut(page, '你在 Instagram 裡打開了這頁', /Safari 或 Chrome/, /要重選照片/, '複製網址');
    await page.getByRole('button', { name: '儲存到相簿' }).click();
    await expect(page.getByRole('status').filter({ hasText: '分享沒有成功' })).toContainText(
      '這個 App 裡可能也下載不了，請改用 Safari 或 Chrome 打開',
    );
  });
});

test.describe('the done screen inside WeChat, in Simplified Chinese', () => {
  test.use({ userAgent: IN_APPS[5][1] });
  test('says how to leave, in Simplified Chinese', async ({ page }) => {
    await stubShare(page, 'refused');
    await page.goto('/zh-cn');
    await makeInApp(page, HANS);
    await expectWayOut(
      page,
      '你在 微信 里打开了这页',
      /可能没办法把视频存进相册.*用浏览器打开.*Safari 或 Chrome/,
      /要重选照片/,
      '复制网址',
    );
    await page.getByRole('button', { name: '保存到相册' }).click();
    await expect(page.getByRole('status').filter({ hasText: '分享没有成功' })).toContainText('这个 App 里可能也下载不了');
  });
});

test('each page is in its language as served, before any script runs', async ({ page }) => {
  for (const [path, lang] of [
    ['/', 'zh-Hant'],
    ['/licenses', 'zh-Hant'],
    ['/zh-cn', 'zh-Hans'],
    ['/zh-cn/licenses', 'zh-Hans'],
    ['/nope', 'zh-Hant'],
  ]) {
    expect(await (await page.request.get(path!)).text(), path).toContain(`<html lang="${lang}">`);
  }
  await page.goto('/');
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
  await page.goto('/');
  const hant = await manifestOf(page);
  expect(hant.href).toBe('/manifest.webmanifest');
  expect(hant.manifest).toMatchObject({ name: 'Wrappeds', lang: 'zh-Hant', start_url: '/', display: 'standalone' });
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

test.describe('in Simplified Chinese inside WeChat', () => {
  test.use({ userAgent: IN_APPS[5][1] });
  test('the banner is Simplified too', async ({ page }) => {
    await page.goto('/zh-cn');
    await expect(banner(page)).toContainText('你在 微信 里打开了这页');
  });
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
  ['/', '授權與隱私', '授權與隱私'],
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
