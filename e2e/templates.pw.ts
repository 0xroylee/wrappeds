import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { makeMany, pickPhotos } from './fixtures/photos';
import { probeMp4, sampleFrames } from './helpers/mp4';

/** The length of each template with 8 photos, in frames at 30 fps. */
const TEMPLATES = [
  // Flash cuts to photos in the middle, so only its title and thanks have plain corners.
  { id: 'flash', name: '快閃', frames: 315, plain: [0, 2], look: [20, 160, 295] },
  { id: 'polaroid', name: '拍立得', frames: 320, plain: [0, 1, 2], look: [20, 150, 310] },
  { id: 'film', name: '底片', frames: 324, plain: [0, 1, 2], look: [20, 160, 310] },
  { id: 'grid', name: '九宮格', frames: 316, plain: [0, 1, 2], look: [100, 200, 305] },
  { id: 'months', name: '十二個月', frames: 468, plain: [0, 1, 2], look: [20, 210, 450] },
] as const;

const canvas = (page: Page) => page.getByTestId('preview-canvas');

for (const { id, name, frames, plain, look } of TEMPLATES) {
  test(`${id}: exports a 720x1280 MP4 with the watermark on frames that are not blank`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

    await page.goto('/');
    await pickPhotos(page, await makeMany(page, 8));
    // A caption, for the two templates that draw it.
    await page.getByRole('button', { name: /張照片/ }).click();
    await page.getByRole('button', { name: '第 4 張，寫一句話' }).click();
    await page.getByRole('textbox', { name: '這張照片的一句話' }).fill('第一次去北海道');
    await page.getByRole('textbox', { name: '這張照片的一句話' }).press('Enter');
    await page.getByRole('button', { name: '完成' }).click();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(canvas(page)).toHaveAttribute('data-template', id);

    // Pictures of three frames, for a person to look at.
    const folder = `artifacts/templates/${testInfo.project.name}`;
    await mkdir(folder, { recursive: true });
    for (const frame of look) {
      await page.getByRole('slider', { name: '預覽進度' }).fill(String(frame));
      await expect(canvas(page)).toHaveAttribute('data-frame', String(frame));
      const url = await canvas(page).evaluate((element: HTMLCanvasElement) => element.toDataURL());
      await writeFile(`${folder}/${id}-f${frame}.png`, Buffer.from(url.split(',')[1]!, 'base64'));
    }

    await page.getByRole('button', { name: '製作影片' }).click();
    const link = page.getByRole('link', { name: '下載影片檔' });
    await expect(link).toBeVisible({ timeout: 90_000 });
    const downloading = page.waitForEvent('download');
    await link.click();
    const file = testInfo.outputPath(`${id}.mp4`);
    await (await downloading).saveAs(file);

    const video = await probeMp4(await readFile(file));
    expect(video.codec).toBe('avc');
    expect([video.width, video.height]).toEqual([720, 1280]);
    expect(Math.abs(video.durationSec - frames / 30)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(video.frames - frames)).toBeLessThanOrEqual(1);
    expect(video.audio).toBeNull();

    // Checked here: the sampling below loads a second Mediabunny into the page, which says so loudly.
    expect(errors).toEqual([]);

    // The same three moments, decoded from the file.
    const samples = await sampleFrames(
      page,
      (await link.getAttribute('href'))!,
      look.map((frame) => (frame + 0.5) / 30),
      {
        full: { x: 0, y: 0, width: 720, height: 1280 },
        watermark: { x: 460, y: 1238, width: 240, height: 28 },
        opposite: { x: 20, y: 1238, width: 240, height: 28 },
      },
    );
    for (const sample of samples) expect(sample.full!.stddev).toBeGreaterThan(10);
    // Both bottom corners have the same background, so only the watermark can make the right one busy.
    for (const i of plain) {
      const sample = samples[i]!;
      console.log(`${testInfo.project.name} ${id} f${look[i]} watermark ${sample.watermark!.stddev.toFixed(1)}`);
      expect(sample.opposite!.stddev).toBeLessThan(4);
      expect(sample.watermark!.stddev).toBeGreaterThan(10);
    }
  });
}
