import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos } from './fixtures/photos';
import { libraryChunk } from './helpers/library';
import { stored } from './helpers/stored';

let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

type Faults = {
  /** `encode` throws from this frame on, in the first export encoder that gets there. */
  throwAtFrame?: number;
  /** This many export encoders swallow frames from frame 20 and never answer, as WebKit's stall does. */
  stall?: number;
  /** `flush` never resolves in export encoders. */
  hangFlush?: boolean;
};

/**
 * Faults put into the browser's own `VideoEncoder`. An export encoder is one that reaches frame 20: the
 * three-frame calibration clip never does.
 */
async function injectFaults(page: Page, faults: Faults = {}) {
  await page.addInitScript((faults) => {
    const state = { encoders: 0, stalled: 0 };
    const configured: VideoEncoder[] = [];
    Object.assign(window, { __export: state, __configured: configured });
    const { configure } = VideoEncoder.prototype;
    VideoEncoder.prototype.configure = function (config) {
      configured.push(this);
      configure.call(this, config);
    };
    const exporting = new WeakSet<VideoEncoder>();
    const stalled = new WeakSet<VideoEncoder>();
    let threw = false;
    const { encode, flush } = VideoEncoder.prototype;
    const queueSize = Object.getOwnPropertyDescriptor(VideoEncoder.prototype, 'encodeQueueSize')!;

    VideoEncoder.prototype.encode = function (frame, options) {
      const number = Math.round((frame.timestamp * 30) / 1e6);
      if (number >= 20 && !exporting.has(this)) {
        exporting.add(this);
        state.encoders++;
        if (state.stalled < (faults.stall ?? 0)) {
          stalled.add(this);
          state.stalled++;
        }
      }
      if (faults.throwAtFrame !== undefined && !threw && number >= faults.throwAtFrame) {
        threw = true;
        throw new DOMException('injected', 'EncodingError');
      }
      // Swallowed: the queue stays full, so no `dequeue` event ever comes.
      if (stalled.has(this)) return;
      encode.call(this, frame, options);
    };
    Object.defineProperty(VideoEncoder.prototype, 'encodeQueueSize', {
      configurable: true,
      get() {
        return stalled.has(this as VideoEncoder) ? 100 : queueSize.get!.call(this);
      },
    });
    VideoEncoder.prototype.flush = function () {
      return faults.hangFlush && exporting.has(this) ? new Promise<void>(() => {}) : flush.call(this);
    };
  }, faults);
}

const counts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __export: { encoders: number; stalled: number } }).__export);

/** Encoders made by the page that nobody has closed. */
const openEncoders = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __configured: VideoEncoder[] }).__configured.filter((e) => e.state !== 'closed').length,
  );

const make = (page: Page) => page.getByRole('button', { name: '製作影片' });
const percent = (page: Page) => page.getByTestId('percent');
const done = (page: Page) => page.getByRole('heading', { name: '影片做好了' });
const downloadLink = (page: Page) => page.getByRole('link', { name: '下載影片檔' });
const alert = (page: Page) => page.getByRole('alertdialog');

/** Every count the page sends from here on, as the parsed body. */
function watchCounts(page: Page) {
  const sent: unknown[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/count') sent.push(JSON.parse(request.postData() ?? 'null'));
  });
  return sent;
}

const COUNT = { v: 1, res: 720, tpl: 'flash', n: 6, loc: 'zh-Hant' };

async function openEditor(page: Page) {
  await page.goto('/');
  await pickPhotos(page, await makePhotos(page));
  await expect(make(page)).toBeEnabled();
}

test('shows rising progress in the button slot, keeps the screen awake, and ends on the done sheet', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const log = { requested: 0, released: 0, percents: [] as number[] };
    Object.assign(window, { __log: log });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          log.requested++;
          return { release: async () => void log.released++ };
        },
      },
    });
    // Every value the percentage ever shows.
    new MutationObserver(() => {
      const text = document.querySelector('[data-testid=percent]')?.textContent;
      if (text) log.percents.push(parseInt(text, 10));
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const sent = watchCounts(page);
  await openEditor(page);
  const slot = await make(page).boundingBox();
  const answered = page.waitForResponse('**/api/count');
  await make(page).click();

  await expect(page.getByRole('progressbar')).toBeVisible();
  expect(await page.getByRole('progressbar').boundingBox()).toEqual(slot);
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('720p · 10 秒')).toBeVisible();
  // The real Worker took it.
  expect((await answered).status()).toBe(204);
  expect(sent).toEqual([COUNT]);

  const log = await page.evaluate(
    () => (window as unknown as { __log: { requested: number; released: number; percents: number[] } }).__log,
  );
  expect(log.percents).toEqual([...log.percents].sort((a, b) => a - b));
  expect(new Set(log.percents).size).toBeGreaterThan(10);
  expect(Math.max(...log.percents)).toBeLessThanOrEqual(95);
  expect(log.requested).toBe(1);
  expect(log.released).toBe(1);

  // Back keeps the photos; starting over drops them.
  await page.getByRole('button', { name: '回去修改' }).click();
  await expect(page.getByText('6 張照片')).toBeVisible();
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  // One more for the second video, and none for going back and forth.
  await expect.poll(() => sent).toEqual([COUNT, COUNT]);
  await page.getByRole('button', { name: '做新的' }).click();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeVisible();
});

test('starts one job for a double tap', async ({ page }) => {
  await injectFaults(page);
  const sent = watchCounts(page);
  await openEditor(page);
  // Two clicks before anything can re-render.
  await make(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  expect((await counts(page)).encoders).toBe(1);
  await expect.poll(async () => (await stored(page)).projects.length).toBe(1);
  // Time for a second job's count or record, had there been one.
  await page.waitForTimeout(1000);
  expect(sent).toEqual([COUNT]);
  expect((await stored(page)).projects).toHaveLength(1);
});

test('cancel goes back to the editor with no video, even while the encoder hangs', async ({ page }) => {
  await injectFaults(page, { stall: 1 });
  let downloads = 0;
  page.on('download', () => downloads++);
  const sent = watchCounts(page);
  await openEditor(page);
  await make(page).click();
  // Stuck: the number has stopped moving.
  await expect.poll(async () => (await counts(page)).stalled).toBe(1);
  await page.waitForTimeout(500);
  const stuckAt = await percent(page).textContent();
  await page.waitForTimeout(500);
  await expect(percent(page)).toHaveText(stuckAt!);

  await page.getByRole('button', { name: '取消' }).click();
  await expect(make(page)).toBeEnabled({ timeout: 2000 });
  await expect(alert(page)).toHaveCount(0);
  await expect(downloadLink(page)).toHaveCount(0);
  expect(sent).toEqual([]);
  expect((await stored(page)).projects).toEqual([]);
  await expect.poll(() => openEncoders(page)).toBe(0);

  // The next job works.
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  expect(downloads).toBe(0);
  // Only the finished job is counted.
  await expect.poll(() => sent).toEqual([COUNT]);
});

test('retries a stalled encoder once with a fresh one', async ({ page }) => {
  await injectFaults(page, { stall: 1 });
  await openEditor(page);
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 60_000 });
  expect(await counts(page)).toEqual({ encoders: 2, stalled: 1 });
  await expect(alert(page)).toHaveCount(0);
});

test('reports a finalize that never resolves, after one retry', async ({ page }) => {
  test.slow();
  await injectFaults(page, { hangFlush: true });
  const sent = watchCounts(page);
  await openEditor(page);
  const started = Date.now();
  await make(page).click();
  await expect(alert(page)).toContainText('我們也自動重試過一次', { timeout: 100_000 });
  // Two waits of 30 seconds each.
  expect(Date.now() - started).toBeGreaterThan(60_000);
  expect((await counts(page)).encoders).toBe(2);
  // Both stuck encoders are closed, and no video means no record and no count.
  await expect.poll(() => openEncoders(page)).toBe(0);
  expect(sent).toEqual([]);
  expect((await stored(page)).projects).toEqual([]);
});

test('asks to stay on the page when the stall follows a switch away', async ({ page }) => {
  await injectFaults(page, { stall: 2 });
  await openEditor(page);
  await make(page).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(alert(page)).toContainText('剛才切到別的畫面', { timeout: 60_000 });
  expect(await counts(page)).toEqual({ encoders: 2, stalled: 2 });
});

test('keeps the photos when the encoder throws, and can try again', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void Object.assign(window, { __copied: text }) },
    });
  });
  await injectFaults(page, { throwAtFrame: 40 });
  const sent = watchCounts(page);
  await openEditor(page);
  await make(page).click();

  await expect(alert(page)).toContainText('這次沒做成功');
  expect(sent).toEqual([]);
  // A thrown error is not retried by itself, so the text does not say it was.
  await expect(alert(page)).not.toContainText('自動重試');
  expect((await counts(page)).encoders).toBe(1);
  await page.getByRole('button', { name: '複製網址' }).click();
  await expect(page.getByRole('button', { name: '已複製' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toBe(page.url());
  await page.getByRole('button', { name: '關閉' }).click();
  await expect(page.getByText('6 張照片')).toBeVisible();

  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => sent).toEqual([COUNT]);
});

test('"try again" in the alert starts a new export', async ({ page }) => {
  await injectFaults(page, { throwAtFrame: 40 });
  await openEditor(page);
  await make(page).click();
  await page.getByRole('button', { name: '再試一次' }).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
});

test('still finishes the export when the counter answers 500', async ({ page }) => {
  // Without beacons the client falls back to `fetch`, which every engine lets a test answer.
  await page.addInitScript(() => Object.defineProperty(navigator, 'sendBeacon', { value: () => false }));
  await page.route('**/api/count', (route) => route.fulfill({ status: 500 }));
  const sent = watchCounts(page);
  await openEditor(page);
  const answered = page.waitForResponse('**/api/count');
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  expect((await answered).status()).toBe(500);
  await expect(downloadLink(page)).toBeVisible();
  await expect(alert(page)).toHaveCount(0);
  expect(sent).toEqual([COUNT]);
});

test('shows the unsupported screen without VideoEncoder', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { VideoEncoder?: unknown }).VideoEncoder;
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '這個瀏覽器無法製作影片' })).toBeVisible();
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toHaveCount(0);
});

test('shows the unsupported screen when 720x1280 H.264 is refused', async ({ page }) => {
  await page.addInitScript(() => {
    const supported = VideoEncoder.isConfigSupported.bind(VideoEncoder);
    VideoEncoder.isConfigSupported = async (config) =>
      config.width === 720 && config.height === 1280 ? { supported: false, config } : supported(config);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '這個瀏覽器無法製作影片' })).toBeVisible();
  // A real "cannot encode" answer, which a reload does not change.
  await expect(page.getByRole('button', { name: '重新整理' })).toHaveCount(0);
});

/** `navigator.share` replaced by a stub that records what it was given. */
async function stubShare(page: Page, result: 'ok' | 'AbortError' | 'NotAllowedError' | 'no canShare') {
  await page.addInitScript((result) => {
    const shares: { name: string; type: string; size: number; tapped: boolean }[] = [];
    Object.assign(window, { __shares: shares });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: result === 'no canShare' ? undefined : () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ files }: { files: File[] }) => {
        const { name, type, size } = files[0]!;
        shares.push({ name, type, size, tapped: navigator.userActivation?.isActive ?? true });
        if (result !== 'ok') throw new DOMException('stub', result);
      },
    });
  }, result);
  await openEditor(page);
  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
}

const shares = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shares: { size: number }[] }).__shares);
const save = (page: Page) => page.getByRole('button', { name: '儲存到相簿' });

test('shares the MP4 straight from the tap', async ({ page }) => {
  await stubShare(page, 'ok');
  expect(await shares(page)).toEqual([]);
  await expect(downloadLink(page)).toHaveAttribute('data-primary', 'false');
  await save(page).click();
  await expect(page.getByText('已分享')).toBeVisible();
  const [shared, ...rest] = await shares(page);
  expect(rest).toEqual([]);
  expect(shared).toMatchObject({ name: 'wrappeds-2026.mp4', type: 'video/mp4', tapped: true });
  expect(shared!.size).toBeGreaterThan(10_000);
});

test('stays quiet when the share sheet is closed', async ({ page }) => {
  await stubShare(page, 'AbortError');
  await save(page).click();
  await expect.poll(async () => (await shares(page)).length).toBe(1);
  await expect(page.getByRole('status').filter({ hasText: /分享/ })).toHaveCount(0);
  await expect(downloadLink(page)).toHaveAttribute('data-primary', 'false');
  await expect(save(page)).toBeEnabled();
});

test('points to the download when sharing is not allowed', async ({ page }) => {
  await stubShare(page, 'NotAllowedError');
  await save(page).click();
  await expect(page.getByText('分享沒有成功')).toBeVisible();
  await expect(downloadLink(page)).toHaveAttribute('data-primary', 'true');
});

test('offers only the download without canShare', async ({ page }) => {
  await stubShare(page, 'no canShare');
  await expect(save(page)).toHaveCount(0);
  await expect(downloadLink(page)).toHaveAttribute('data-primary', 'true');
  const download = page.waitForEvent('download');
  await downloadLink(page).click();
  expect((await download).suggestedFilename()).toBe('wrappeds-2026.mp4');
});

/** A wake lock that counts, the `visibilitychange` listeners in place, and a photo decode that can hang. */
async function watchJob(page: Page) {
  await page.addInitScript(() => {
    const job = { requested: 0, released: 0, listeners: 0, hang: false, hung: 0 };
    Object.assign(window, { __job: job });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          job.requested++;
          return { release: async () => void job.released++ };
        },
      },
    });
    const listeners = new Set<unknown>();
    const { addEventListener, removeEventListener } = document;
    document.addEventListener = ((type: string, listener: EventListener, options?: boolean) => {
      if (type === 'visibilitychange') job.listeners = listeners.add(listener).size;
      addEventListener.call(document, type, listener, options);
    }) as typeof document.addEventListener;
    document.removeEventListener = ((type: string, listener: EventListener, options?: boolean) => {
      if (type === 'visibilitychange' && listeners.delete(listener)) job.listeners = listeners.size;
      removeEventListener.call(document, type, listener, options);
    }) as typeof document.removeEventListener;
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
      // The kept tiers are plain blobs; picked files are `File`s.
      if (job.hang && !(args[0] instanceof File)) {
        job.hung++;
        return new Promise<ImageBitmap>(() => {});
      }
      return decode(...args);
    }) as typeof createImageBitmap;
  });
}

type Job = { requested: number; released: number; listeners: number; hang: boolean; hung: number };
const job = (page: Page) => page.evaluate(() => (window as unknown as { __job: Job }).__job);
const hangDecodes = (page: Page, hang: boolean) =>
  page.evaluate((hang) => void ((window as unknown as { __job: Job }).__job.hang = hang), hang);

test('cancel ends a job stuck on a photo decode, lets the screen sleep, and leaves the preview working', async ({
  page,
}) => {
  await watchJob(page);
  await openEditor(page);
  const canvas = page.getByTestId('preview-canvas');
  const scrubber = page.getByRole('slider', { name: '預覽進度' });
  await scrubber.fill('100');
  await expect(canvas).toHaveAttribute('data-frame', '100');
  const before = await job(page);

  await hangDecodes(page, true);
  await make(page).click();
  // The first frames need no photo, so the job stops a little way in.
  await expect.poll(async () => (await job(page)).hung).toBeGreaterThan(0);
  expect(await job(page)).toMatchObject({ requested: 1, released: 0 });
  expect((await job(page)).listeners).toBeGreaterThan(before.listeners);

  await page.getByRole('button', { name: '取消' }).click();
  await expect(make(page)).toBeEnabled({ timeout: 2000 });
  await expect.poll(async () => (await job(page)).released, { timeout: 2000 }).toBe(1);
  expect((await job(page)).listeners).toBe(before.listeners);
  await expect(alert(page)).toHaveCount(0);

  // The preview is stuck on the same decode now. It moves on once decodes answer again.
  const hung = (await job(page)).hung;
  await scrubber.fill('150');
  await expect.poll(async () => (await job(page)).hung).toBeGreaterThanOrEqual(hung);
  await hangDecodes(page, false);
  await page.getByRole('button', { name: '十二個月', exact: true }).click();
  await scrubber.fill('200');
  await expect(canvas).toHaveAttribute('data-frame', '200');
  await expect(canvas).toHaveAttribute('data-template', 'months');

  await make(page).click();
  await expect(done(page)).toBeVisible({ timeout: 90_000 });
  expect(await job(page)).toMatchObject({ requested: 2, released: 2 });
});

for (const [home, words] of [
  [
    '/',
    {
      failed: '載入沒有完成，請重新整理',
      reload: '重新整理',
      unsupported: '這個瀏覽器無法製作影片',
      pick: '從相簿選照片',
      make: '製作影片',
      download: '下載影片檔',
    },
  ],
  [
    '/zh-cn',
    {
      failed: '加载没有完成，请刷新页面',
      reload: '刷新',
      unsupported: '这个浏览器无法制作视频',
      pick: '从相册选照片',
      make: '制作视频',
      download: '下载视频文件',
    },
  ],
] as const) {
  test(`asks for a reload on ${home} when the video library does not load, and then works`, async ({ page }) => {
    let offline = true;
    let requests = 0;
    // The network is down for this chunk until the reload. One lost request would not show: the loader of the
    // built site tries a chunk a second time by itself.
    await page.route(libraryChunk(), (route) => {
      requests++;
      return offline ? route.abort() : route.continue();
    });
    await page.goto(home);
    await expect(page.getByRole('heading', { name: words.failed })).toBeVisible();
    // Nothing that blames the browser or sends people to another one.
    await expect(page.getByRole('heading', { name: words.unsupported })).toHaveCount(0);
    await expect(page.getByRole('listitem')).toHaveCount(0);
    await expect(page.getByText(/Safari/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: words.pick })).toHaveCount(0);
    const lost = requests;
    expect(lost).toBeGreaterThan(0);

    offline = false;
    await page.getByRole('button', { name: words.reload }).click();
    await pickPhotos(page, await makePhotos(page), words.pick);
    await page.getByRole('button', { name: words.make }).click();
    await expect(page.getByRole('link', { name: words.download })).toBeVisible({ timeout: 90_000 });
    expect(requests).toBeGreaterThan(lost);
  });
}

for (const renamed of [true, false]) {
  const name = renamed
    ? 'warns once when the library no longer has the field a stalled encoder is closed through'
    : 'says nothing about that field with the library as it is';
  test(name, async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('`_encoder`')) warnings.push(message.text());
    });
    if (renamed) {
      // As a later version might: the library keeps working, under another name.
      await page.route(libraryChunk(), async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replaceAll('_encoder', '_renamed') });
      });
    }
    await openEditor(page);
    // Two exports after the check at load: three encoders, one warning.
    for (let i = 0; i < 2; i++) {
      await make(page).click();
      await expect(done(page)).toBeVisible({ timeout: 90_000 });
      await page.getByRole('button', { name: '回去修改' }).click();
    }
    expect(warnings).toHaveLength(renamed ? 1 : 0);
  });
}

/** What older browsers lack, taken away one at a time. */
const MISSING = [
  'Array.prototype.findLast',
  'AbortSignal.prototype.throwIfAborted',
  'CanvasRenderingContext2D.prototype.roundRect',
  'HTMLElement.prototype.inert',
  'Intl.Segmenter',
  'CSS color-mix()',
];

for (const feature of MISSING) {
  test(`shows the unsupported screen without ${feature}`, async ({ page }) => {
    await page.addInitScript((feature) => {
      if (feature === 'CSS color-mix()') {
        const supports = CSS.supports.bind(CSS) as (...args: string[]) => boolean;
        CSS.supports = ((...args: string[]) =>
          !args.join(' ').includes('color-mix') && supports(...args)) as typeof CSS.supports;
        return;
      }
      const path = feature.split('.');
      const name = path.pop()!;
      const owner = path.reduce((at, key) => (at as Record<string, object>)[key]!, window as object);
      if (!delete (owner as Record<string, unknown>)[name]) throw new Error(`${feature} stayed`);
    }, feature);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '這個瀏覽器無法製作影片' })).toBeVisible();
    // The versions the screen sends people to are the ones the site is built for.
    await expect(page.getByRole('listitem')).toContainText(['iOS 16.4', 'Chrome 111', 'Chrome 111']);
  });
}
