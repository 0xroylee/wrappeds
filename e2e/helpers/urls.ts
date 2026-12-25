import type { Page } from '@playwright/test';

/** Counts the object URLs of pictures that are in use. The video's own URL is not a picture. */
export async function watchPictureUrls(page: Page) {
  await page.addInitScript(() => {
    const live = new Set<string>();
    Object.assign(window, { __urls: live });
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = (object) => {
      const url = createObjectURL.call(URL, object);
      if (object instanceof Blob && object.type === 'image/jpeg' && !(object instanceof File)) live.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      live.delete(url);
      revokeObjectURL.call(URL, url);
    };
  });
}

export const pictureUrls = (page: Page) => page.evaluate(() => (window as unknown as { __urls: Set<string> }).__urls.size);
