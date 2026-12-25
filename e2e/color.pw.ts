import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { makePhotos, pickPhotos, SMALL } from './fixtures/photos';
import { probeMp4 } from './helpers/mp4';

/**
 * The colour range check: one short encode and decode before the first export. The app decodes video nowhere
 * else, so a fault in `VideoDecoder` hits the check alone.
 */
let pageErrors: Error[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

type Fault = 'decode-throws' | 'decode-hangs' | 'decode-slow' | 'encode-throws' | 'encode-hangs' | null;

type State = {
  fault: Fault;
  hidden: boolean;
  encoders: VideoEncoder[];
  /** Checks that got as far as decoding. */
  decodes: number;
};

/** The label an engine writes on its output, in place of its own. */
type Label = { primaries: string | null; transfer: string | null; matrix: string | null; fullRange: boolean };

async function inject(page: Page, { fault = null, hidden = false, label }: { fault?: Fault; hidden?: boolean; label?: Label }) {
  await page.addInitScript(
    ({ fault, hidden, label }) => {
      const state = { fault, hidden, encoders: [] as VideoEncoder[], decodes: 0 };
      Object.assign(window, { __colour: state });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (state.hidden ? 'hidden' : 'visible'),
      });

      const stalled = new WeakSet<VideoEncoder>();
      const { configure, encode } = VideoEncoder.prototype;
      const queueSize = Object.getOwnPropertyDescriptor(VideoEncoder.prototype, 'encodeQueueSize')!;
      VideoEncoder.prototype.configure = function (config) {
        state.encoders.push(this);
        configure.call(this, config);
      };
      VideoEncoder.prototype.encode = function (frame, options) {
        if (state.fault === 'encode-throws') throw new DOMException('injected', 'EncodingError');
        if (state.fault === 'encode-hangs') stalled.add(this);
        if (!stalled.has(this)) encode.call(this, frame, options);
      };
      Object.defineProperty(VideoEncoder.prototype, 'encodeQueueSize', {
        configurable: true,
        get() {
          return stalled.has(this as VideoEncoder) ? 100 : queueSize.get!.call(this);
        },
      });

      const { decode, flush } = VideoDecoder.prototype;
      VideoDecoder.prototype.decode = function (chunk) {
        if (state.fault === 'decode-throws') throw new DOMException('injected', 'EncodingError');
        decode.call(this, chunk);
      };
      VideoDecoder.prototype.flush = function () {
        state.decodes++;
        if (state.fault === 'decode-hangs') return new Promise<void>(() => {});
        if (state.fault !== 'decode-slow') return flush.call(this);
        // Longer than an export waits, and shorter than the check is given.
        return new Promise<void>((resolve) => setTimeout(resolve, 7000)).then(() => flush.call(this));
      };

      if (label) {
        const Native = window.VideoEncoder;
        window.VideoEncoder = class extends Native {
          constructor(init: VideoEncoderInit) {
            super({
              error: init.error,
              output: (chunk, meta) => {
                if (meta?.decoderConfig) meta.decoderConfig.colorSpace = { ...label } as VideoColorSpaceInit;
                init.output(chunk, meta);
              },
            });
          }
        };
      }
    },
    { fault, hidden, label },
  );
}

const read = (page: Page) =>
  page.evaluate(() => {
    const { encoders, decodes } = (window as unknown as { __colour: State }).__colour;
    return { encoders: encoders.length, open: encoders.filter((e) => e.state !== 'closed').length, decodes };
  });

const set = (page: Page, change: Partial<Pick<State, 'fault' | 'hidden'>>) =>
  page.evaluate((change) => void Object.assign((window as unknown as { __colour: State }).__colour, change), change);

const make = (page: Page) => page.getByRole('button', { name: '製作影片' });

async function openEditor(page: Page) {
  await pickPhotos(page, await makePhotos(page, SMALL));
  await expect(make(page)).toBeEnabled();
}

/** Makes the video and reads how the file is labelled. */
async function exportColour(page: Page) {
  await make(page).click();
  const link = page.getByRole('link', { name: '下載影片檔' });
  await expect(link).toBeVisible({ timeout: 90_000 });
  const downloading = page.waitForEvent('download');
  await link.click();
  const file = test.info().outputPath('video.mp4');
  await (await downloading).saveAs(file);
  return (await probeMp4(await readFile(file))).colorSpace;
}

const back = (page: Page) => page.getByRole('button', { name: '回去修改' }).click();

/** `exportColour`, and the milliseconds from the tap until the percentage left 0. */
async function timedExport(page: Page) {
  await page.evaluate(() => {
    const times = { tapped: 0, moved: 0 };
    Object.assign(window, { __zero: times });
    document.addEventListener('click', () => (times.tapped = performance.now()), { capture: true, once: true });
    const observer = new MutationObserver(() => {
      const text = document.querySelector('[data-testid=percent]')?.textContent;
      if (!text || parseInt(text, 10) === 0) return;
      times.moved = performance.now();
      observer.disconnect();
    });
    observer.observe(document, { subtree: true, childList: true, characterData: true });
  });
  const colour = await exportColour(page);
  const atZero = await page.evaluate(() => {
    const { tapped, moved } = (window as unknown as { __zero: { tapped: number; moved: number } }).__zero;
    return moved - tapped;
  });
  return { fullRange: colour.fullRange, atZero };
}

/** Well under the 5 seconds an export may wait for the check, with room for the first frames. */
const NO_WAIT_MS = 2500;

test('a check where decode throws is not kept: the next export runs it again', async ({ page, browserName }) => {
  await inject(page, { fault: 'decode-throws' });
  await page.goto('/');
  await openEditor(page);
  await expect.poll(async () => (await read(page)).encoders).toBe(1);

  // Still failing at export time: the video is made all the same, with the encoder's own label. WebKit's says
  // full range, which is the wrong one; Chromium's is right.
  expect((await exportColour(page)).fullRange).toBe(browserName === 'webkit');
  await back(page);

  await set(page, { fault: null });
  const before = await read(page);
  expect((await exportColour(page)).fullRange).toBe(false);
  // The check's encoder and the export's.
  expect((await read(page)).encoders).toBe(before.encoders + 2);
  expect((await read(page)).open).toBe(0);
});

test('after one check hangs no export waits for one again, and a later answer is used', async ({
  page,
  browserName,
}) => {
  const own = browserName === 'webkit';
  await inject(page, { fault: 'decode-hangs' });
  await page.goto('/');
  await openEditor(page);
  await expect.poll(async () => (await read(page)).encoders).toBe(1);

  const first = await timedExport(page);
  expect(first.atZero).toBeGreaterThanOrEqual(5000);
  expect(first.fullRange).toBe(own);
  await back(page);

  const second = await timedExport(page);
  expect(second.atZero).toBeLessThan(NO_WAIT_MS);
  expect(second.fullRange).toBe(own);
  await back(page);

  // The browser answers again. Longer than any check is given, so none is left running.
  await set(page, { fault: null });
  await page.waitForTimeout(16_000);
  const answered = page.waitForEvent('console', (message) => message.text().startsWith('colour range {'));
  const before = await read(page);
  const third = await timedExport(page);
  expect(third.atZero).toBeLessThan(NO_WAIT_MS);
  await answered;
  // A check beside the export, and the export.
  expect((await read(page)).encoders).toBe(before.encoders + 2);
  await back(page);

  const fourth = await timedExport(page);
  expect(fourth.atZero).toBeLessThan(NO_WAIT_MS);
  expect(fourth.fullRange).toBe(false);
  expect(await read(page)).toMatchObject({ encoders: before.encoders + 3, open: 0 });
});

test('a check slower than the wait goes on beside the export, and the next one has its answer', async ({
  page,
  browserName,
}) => {
  await inject(page, { fault: 'decode-slow' });
  await page.goto('/');
  await openEditor(page);
  await expect.poll(async () => (await read(page)).decodes).toBe(1);
  const answered = page.waitForEvent('console', (message) => message.text().startsWith('colour range {'));

  // The export drops the check from page load and waits for its own, which needs 7 seconds.
  const first = await timedExport(page);
  expect(first.atZero).toBeGreaterThanOrEqual(5000);
  expect(first.fullRange).toBe(browserName === 'webkit');
  await answered;
  await back(page);

  const before = await read(page);
  const second = await timedExport(page);
  expect(second.atZero).toBeLessThan(NO_WAIT_MS);
  expect(second.fullRange).toBe(false);
  expect(await read(page)).toEqual({ encoders: before.encoders + 1, open: 0, decodes: before.decodes });
});

for (const fault of ['decode-throws', 'decode-hangs'] as const) {
  test(`a check where ${fault.replace('-', ' ')} at load is run again by the first export`, async ({ page }) => {
    await inject(page, { fault });
    await page.goto('/');
    await openEditor(page);
    await expect.poll(async () => (await read(page)).encoders).toBe(1);
    await set(page, { fault: null });
    expect((await exportColour(page)).fullRange).toBe(false);
  });
}

test('an answer that comes after more than 5 seconds is still kept', async ({ page }) => {
  await inject(page, { fault: 'decode-slow' });
  await page.goto('/');
  await openEditor(page);
  await expect.poll(async () => (await read(page)).decodes).toBe(1);
  await page.waitForTimeout(8000);
  expect((await exportColour(page)).fullRange).toBe(false);
  // The first check answered for this export: only the export made an encoder.
  expect(await read(page)).toEqual({ encoders: 2, open: 0, decodes: 1 });
});

test('the check waits until the page can be seen', async ({ page }) => {
  await inject(page, { hidden: true });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '從相簿選照片' })).toBeEnabled();
  await page.waitForTimeout(1500);
  expect((await read(page)).encoders).toBe(0);

  await set(page, { hidden: false });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => read(page)).toEqual({ encoders: 1, open: 0, decodes: 1 });
  // One answer is enough.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(500);
  expect((await read(page)).encoders).toBe(1);
});

for (const fault of ['encode-throws', 'encode-hangs'] as const) {
  test(`a check where ${fault.replace('-', ' ')} closes its encoder`, async ({ page }) => {
    await inject(page, { fault });
    await page.goto('/');
    // The hanging one is given up after 15 seconds.
    await expect.poll(() => read(page), { timeout: 30_000 }).toMatchObject({ encoders: 1, open: 0 });
    if (fault === 'encode-throws') return;
    // That was a check out of time, so the first export does not wait either.
    await set(page, { fault: null });
    await openEditor(page);
    expect((await timedExport(page)).atZero).toBeLessThan(NO_WAIT_MS);
  });
}

test('cancel during the check goes back at once and closes its encoder', async ({ page }) => {
  await inject(page, { fault: 'encode-hangs' });
  await page.goto('/');
  await openEditor(page);
  await make(page).click();
  // The one from page load, dropped, and the one this export waits for.
  await expect.poll(async () => (await read(page)).encoders).toBe(2);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(make(page)).toBeEnabled({ timeout: 2000 });
  await expect.poll(async () => (await read(page)).open, { timeout: 2000 }).toBe(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

for (const [name, label, expected] of [
  [
    'keeps the matrix of an encoder that labels BT.601 full range',
    { primaries: 'smpte170m', transfer: 'smpte170m', matrix: 'smpte170m', fullRange: true },
    { primaries: 'smpte170m', transfer: 'smpte170m', matrix: 'smpte170m', fullRange: false },
  ],
  [
    'fills in BT.709 only where the encoder said nothing',
    { primaries: null, transfer: null, matrix: null, fullRange: true },
    { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
  ],
] as const) {
  test(`relabelling the range ${name}`, async ({ page }) => {
    await inject(page, { label });
    await page.goto('/');
    await openEditor(page);
    expect(await exportColour(page)).toEqual(expected);
  });
}
