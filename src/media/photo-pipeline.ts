import type { AssetProvider, PhotoId, ScenePhoto } from '../templates/contract';

const LARGE_EDGE = 1600;

async function downscale(file: File): Promise<ImageBitmap> {
  const full = await createImageBitmap(file);
  const ratio = Math.min(1, LARGE_EDGE / Math.max(full.width, full.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(full.width * ratio);
  canvas.height = Math.round(full.height * ratio);
  canvas.getContext('2d')!.drawImage(full, 0, 0, canvas.width, canvas.height);
  full.close();
  const resized = await createImageBitmap(canvas);
  canvas.width = canvas.height = 0;
  return resized;
}

/** Happy path only: decodes one at a time, in selection order, and keeps every bitmap in memory. */
export async function loadPhotos(files: readonly File[]) {
  const bitmaps = new Map<PhotoId, ImageBitmap>();
  const photos: ScenePhoto[] = [];
  const dispose = () => bitmaps.forEach((bitmap) => bitmap.close());
  try {
    for (const file of files) {
      const id = crypto.randomUUID();
      const bitmap = await downscale(file);
      bitmaps.set(id, bitmap);
      photos.push({ id, aspect: bitmap.width / bitmap.height, caption: '', takenAt: null });
    }
  } catch (error) {
    dispose();
    throw error;
  }
  const assets: AssetProvider = { ensure: async () => (id) => bitmaps.get(id)! };
  return { photos, assets, dispose };
}
