import { ease, FPS } from '../core/timeline';
import { type AssetReq, type Scene, STAGE, type Template } from './contract';
import { coverPhoto, fitText } from './shared/draw';

// A white page with six places, one for every two months. The photos of a pair of months flash past, each
// smaller than the one before, and the last settles in its place. Its length does not depend on the number of photos.
const INTRO = 20;
const PAIR = 48;
const OUTRO = 46;
const TOTAL = INTRO + 6 * PAIR + OUTRO;
/**
 * Photos flashed for one pair of months, and how long each stays. Five frames is six changes a second, large on
 * the screen: the most that stays within three flashes a second (WCAG 2.3.1).
 */
const FLASHES = 7;
const HOLD = 5;
const PLACE = { width: 420, height: 315, left: [75, 585], top: [470, 970, 1470] } as const;
const INK = '#26221e';

/** The photos of pair 0..5, in the user's order. From 6 photos up, every pair has its own. */
function pairPhotos(pair: number, n: number): [from: number, to: number] {
  return [Math.floor((pair * n) / 6), Math.floor(((pair + 1) * n) / 6)];
}

/** The photo that settles in the place of `pair`: the last one flashed. */
function settledOf(pair: number, scene: Scene) {
  const [from, to] = pairPhotos(pair, scene.photos.length);
  return scene.photos[from + ((FLASHES - 1) % (to - from))]!;
}

function momentAt(frame: number, scene: Scene) {
  const since = frame - INTRO;
  const pair = Math.min(6, Math.max(0, Math.floor(since / PAIR)));
  const flash = since >= 0 && pair < 6 ? Math.floor((since % PAIR) / HOLD) : FLASHES;
  if (flash >= FLASHES) return { settled: since < 0 ? 0 : Math.min(6, pair + 1), pair, flash: null };
  const [from, to] = pairPhotos(pair, scene.photos.length);
  return { settled: pair, pair, flash: { step: flash, photo: scene.photos[from + (flash % (to - from))]! } };
}

const placeOf = (pair: number) => ({ x: PLACE.left[pair % 2]!, y: PLACE.top[pair >> 1]! });

export const pairs: Template = {
  id: 'pairs',
  frames: () => TOTAL,
  durationFor: () => TOTAL / FPS,
  assetsAt(frame, scene) {
    const { settled, flash } = momentAt(frame, scene);
    const reqs: AssetReq[] = Array.from({ length: settled }, (_, pair) => ({ id: settledOf(pair, scene).id, tier: 'S' }));
    return flash ? [...reqs, { id: flash.photo.id, tier: 'L' }] : reqs;
  },
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    // A typewriter face where the device has one. The same device draws the preview and the video.
    const mono = `"Courier New", Courier, ${scene.fontStack}`;
    const months = scene.strings.months;
    const label = (pair: number) => `${months[pair * 2]} – ${months[pair * 2 + 1]}`;
    const small = { size: 32, family: mono, color: INK, maxWidth: 440 };
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);

    fitText(ctx, scene.subtitle, PLACE.left[0], 170, { ...small, size: 38, align: 'left' });
    fitText(ctx, scene.title, width / 2, 290, { ...small, size: 48 });
    ctx.globalAlpha = ease.outCubic((frame - (TOTAL - OUTRO) - 6) / 12);
    fitText(ctx, scene.strings.outro, width - PLACE.left[0], 220, { ...small, size: 38, align: 'right' });
    ctx.globalAlpha = 1;

    const { settled, pair, flash } = momentAt(frame, scene);
    for (let at = 0; at < 6; at++) {
      const { x, y } = placeOf(at);
      fitText(ctx, label(at), x, y - 34, { ...small, align: 'left' });
      if (at >= settled) continue;
      const photo = settledOf(at, scene);
      coverPhoto(ctx, assets(photo.id, 'S'), photo, x, y, PLACE.width, PLACE.height);
    }
    if (!flash) return;

    // From the width of the page down to nearly the place, and from the middle of the page over to it.
    const along = flash.step / FLASHES;
    const place = placeOf(pair);
    const w = width + (PLACE.width - width) * along;
    const h = (w * PLACE.height) / PLACE.width;
    const x = (width - w) / 2 + (place.x + PLACE.width / 2 - width / 2) * along;
    const centre = place.y + PLACE.height / 2;
    coverPhoto(ctx, assets(flash.photo.id, 'L'), flash.photo, x, centre - h / 2, w, h);
    fitText(ctx, label(pair), x + w / 2, centre, { size: w * 0.085, weight: 300, family: scene.fontStack, color: '#fff', maxWidth: w * 0.8 });
  },
};
