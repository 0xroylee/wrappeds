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

/** Smaller than the usual fixtures, so that tests with many real exports stay quick. */
export const SMALL = PHOTOS.map((photo) => ({ ...photo, width: photo.width / 4, height: photo.height / 4 }));

export type PhotoSpec = { width: number; height: number; color: string; png?: boolean };

/**
 * Eight photos of eight colours, so that a test can tell from a video which photos are in it. The colours stay apart
 * under the shade 跨年 lays over its photos.
 */
export const EIGHT: readonly PhotoSpec[] = ['#b03a2e', '#1f618d', '#1e8449', '#7d3c98', '#b9770e', '#d4c21a', '#e0559a', '#18bcd0'].map(
  (color, i) => ({ ...PHOTOS[i % PHOTOS.length]!, color }),
);
export type PhotoFile = { name: string; mimeType: string; buffer: Buffer };

/**
 * Draws the photos in the page, so no binary file lives in the repository. A JPEG is filled with its
 * colour; a PNG is transparent except for a disc of that colour.
 */
export async function makePhotos(page: Page, specs: readonly PhotoSpec[] = PHOTOS): Promise<PhotoFile[]> {
  const encoded = await page.evaluate(
    (specs) =>
      specs.map(({ width, height, color, png }, i) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = color;
        if (png) {
          ctx.arc(width / 2, height / 2, Math.min(width, height) / 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#fff';
          ctx.font = `700 ${Math.min(width, height) / 3}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(i + 1), width / 2, height / 2);
        }
        return canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9).split(',')[1]!;
      }),
    specs,
  );
  return encoded.map((base64, i) => {
    const type = specs[i]!.png ? 'png' : 'jpeg';
    return {
      name: `photo-${i + 1}.${type === 'png' ? 'png' : 'jpg'}`,
      mimeType: `image/${type}`,
      buffer: Buffer.from(base64, 'base64'),
    };
  });
}

/** `count` files made from the drawings above, named `photo-1.jpg` upwards. */
export async function makeMany(page: Page, count: number) {
  const base = await makePhotos(page);
  return Array.from({ length: count }, (_, i) => ({ ...base[i % base.length]!, name: `photo-${i + 1}.jpg` }));
}

/** Opens the picker the way a user does: a button on screen. */
export async function pickPhotos(page: Page, files: PhotoFile[], button: string | RegExp = '從相簿選照片') {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(files);
}
