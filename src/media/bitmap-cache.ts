import type { AssetLookup, AssetProvider, AssetReq, PhotoId, Tier } from '../templates/contract';

/** Decoded large photos kept at once: up to 4 in one frame and 4 prefetched. */
const LARGE_LIMIT = 8;

const keyOf = (id: PhotoId, tier: Tier) => `${tier}:${id}`;

/** Decodes the JPEG tiers on demand. Small bitmaps stay; large ones are dropped, oldest use first. */
export class BitmapCache implements AssetProvider {
  /** A Map iterates in insertion order, so re-inserting on use makes it the LRU list. */
  private entries = new Map<string, Promise<ImageBitmap>>();

  constructor(private blobOf: (id: PhotoId, tier: Tier) => Blob) {}

  private load({ id, tier }: AssetReq) {
    const key = keyOf(id, tier);
    let bitmap = this.entries.get(key);
    if (bitmap) this.entries.delete(key);
    else bitmap = createImageBitmap(this.blobOf(id, tier));
    this.entries.set(key, bitmap);
    this.evict();
    return bitmap;
  }

  private evict() {
    const large = [...this.entries.keys()].filter((key) => key.startsWith('L:'));
    for (const key of large.slice(0, -LARGE_LIMIT)) this.drop(key);
  }

  private drop(key: string) {
    void this.entries.get(key)?.then(
      (bitmap) => bitmap.close(),
      () => {},
    );
    this.entries.delete(key);
  }

  async ensure(reqs: readonly AssetReq[]): Promise<AssetLookup> {
    const found = new Map<string, ImageBitmap>();
    await Promise.all(reqs.map(async (req) => found.set(keyOf(req.id, req.tier), await this.load(req))));
    return (id, tier) => found.get(keyOf(id, tier))!;
  }

  prefetch(reqs: readonly AssetReq[]) {
    // A failure surfaces when `ensure` asks for the same photo.
    for (const req of reqs) void this.load(req).catch(() => {});
  }

  clear() {
    for (const key of [...this.entries.keys()]) this.drop(key);
  }
}
