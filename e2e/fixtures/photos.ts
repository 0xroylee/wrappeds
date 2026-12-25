import type { Page } from '@playwright/test';

/** Flat backgrounds with a big number in the middle, so the corners of a video frame stay plain. */
export const PHOTOS = [
  { width: 4032, height: 3024, color: '#b03a2e' },
  { width: 3024, height: 4032, color: '#1f618d' },
  { width: 1200, height: 1200, color: '#1e8449' },
  { width: 1920, height: 1080, color: '#7d3c98' },
  { width: 1080, height: 1920, color: '#b9770e' },
  { width: 2000, height: 1500, color: '#117a65' },
];

/** Draws the photos in the page, so no binary file lives in the repository. */
export async function makePhotos(page: Page) {
  const encoded = await page.evaluate(
    (specs) =>
      specs.map(({ width, height, color }, i) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#fff';
        ctx.font = `700 ${Math.min(width, height) / 3}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), width / 2, height / 2);
        return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
      }),
    PHOTOS,
  );
  return encoded.map((base64, i) => ({
    name: `photo-${i + 1}.jpg`,
    mimeType: 'image/jpeg',
    buffer: Buffer.from(base64, 'base64'),
  }));
}
