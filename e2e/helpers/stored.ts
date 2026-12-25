import { expect, type Page } from '@playwright/test';
import type { TemplateId } from '../../src/templates/contract';

export type Stored = {
  /** Oldest first. */
  projects: ({ id: string; updatedAt: number } & Record<string, unknown>)[];
  /** One per stored photo, with a digest of the bytes of both sizes. */
  photos: { projectId: string; photoId: string; bytes: string }[];
};

/** What the two stores hold, read straight from IndexedDB. */
export const stored = (page: Page): Promise<Stored> =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase | null>((resolve) => {
      const open = indexedDB.open('pw1');
      // Not created yet: that is left to the app.
      open.onupgradeneeded = () => open.transaction!.abort();
      open.onsuccess = () => resolve(open.result);
      open.onerror = (event) => {
        event.preventDefault();
        resolve(null);
      };
    });
    if (!db) return { projects: [], photos: [] };
    const tx = db.transaction(['projects', 'photos']);
    const all = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve) => {
        request.onsuccess = () => resolve(request.result);
      });
    const [projects, photos] = await Promise.all([
      all(tx.objectStore('projects').getAll()),
      all(tx.objectStore('photos').getAll()),
    ]);
    db.close();
    // A test may have damaged a row on purpose, so what is not bytes is given as it is.
    const digest = async (bytes: ArrayBuffer) =>
      bytes instanceof ArrayBuffer
        ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16)).join('')
        : String(bytes);
    return {
      projects: projects.sort((a, b) => a.updatedAt - b.updatedAt),
      photos: await Promise.all(
        photos.map(async ({ projectId, photoId, large, small }) => ({
          projectId,
          photoId,
          bytes: `${await digest(large)} ${await digest(small)}`,
        })),
      ),
    };
  });

/** Puts `copies` more records like the first into the history, each a little older, so that a test has a long list. */
export const copyRecord = (page: Page, copies: number) =>
  page.evaluate(
    (copies) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const tx = open.result.transaction(['projects', 'photos'], 'readwrite');
          const projects = tx.objectStore('projects');
          const photos = tx.objectStore('photos');
          const made = projects.getAll();
          made.onsuccess = () => {
            const all = photos.getAll();
            all.onsuccess = () => {
              for (let i = 1; i <= copies; i++) {
                projects.put({ ...made.result[0], id: `copy-${i}`, updatedAt: made.result[0].updatedAt - i });
                for (const row of all.result) photos.put({ ...row, projectId: `copy-${i}` });
              }
            };
          };
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    copies,
  );

/**
 * Opens the newest video of the history as one saved with `templateId`. A template that is no longer offered, and the
 * captions Polaroid and Months draw, can only be reached through such a record. Every record is relabelled.
 */
export async function openSavedAs(page: Page, templateId: TemplateId) {
  await page.evaluate(
    (templateId) =>
      new Promise<void>((resolve) => {
        // On an iPhone this sheet would cover the list.
        localStorage.setItem('pw1.homeScreenSheetDismissed', '1');
        const open = indexedDB.open('pw1');
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          const projects = tx.objectStore('projects');
          const all = projects.getAll();
          all.onsuccess = () => {
            for (const record of all.result) projects.put({ ...record, templateId });
          };
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    templateId,
  );
  await page.reload();
  await page.getByTestId('history-row').first().getByRole('button').first().click();
  await expect(page.getByTestId('preview-canvas')).toHaveAttribute('data-template', templateId);
}

/** From an editor with photos and an empty history: makes the video, then opens it as one saved with `templateId`. */
export async function makeSaved(page: Page, templateId: TemplateId) {
  await page.getByRole('button', { name: '製作影片' }).click();
  await expect(page.getByRole('heading', { name: '影片做好了' })).toBeVisible({ timeout: 90_000 });
  // The done screen does not wait for the save.
  await expect.poll(async () => (await stored(page)).projects.length).toBe(1);
  await openSavedAs(page, templateId);
}
