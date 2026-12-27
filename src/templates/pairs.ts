import { ease, FPS } from '../core/timeline';
import { type Scene, STAGE, type Template } from './contract';
import { coverPhoto, fitText, measure } from './shared/draw';

// A white page with six places, one for every two months. The photos of a pair of months flash past, each
// smaller than the one before and nearer to the pair's place, where the last one stays. The page is complete
// from the first frame, and the video's length does not depend on the number of photos.
const TOTAL = 300;
/** Flashes of each pair of months. */
const FLASHES = [11, 14, 14, 18, 18, 25] as const;
const PLACE = { width: 422, height: 316, left: [81, 577], top: [422, 902, 1382] } as const;
/** The first flash of a pair: as wide as the page, in its middle. */
const WIDE = { x: 0, y: (STAGE.height - STAGE.width * 0.75) / 2, width: STAGE.width, height: STAGE.width * 0.75 };
const GROUND = '#fcfcfc';
const INK = '#242424';

/** The photos of pair 0..5, in the user's order. From 6 photos up, every pair has its own. */
function pairPhotos(pair: number, n: number): [from: number, to: number] {
  return [Math.floor((pair * n) / 6), Math.floor(((pair + 1) * n) / 6)];
}

/** The photo that stays in the place of `pair`: the pair's last one. */
const settledOf = (pair: number, scene: Scene) => scene.photos[pairPhotos(pair, scene.photos.length)[1] - 1]!;

const placeOf = (pair: number) => ({ x: PLACE.left[pair % 2]!, y: PLACE.top[pair >> 1]! });

type Flight = { pair: number; step: number; progress: number; opacity: number };

/** How many places are filled on this frame, and the flash that is on its way to the next one, if one is. */
function momentAt(frame: number): { settled: number; flight: Flight | null } {
  // Flashes stay 2 and 3 frames in turn.
  const flash = Math.floor((2 * frame + 1) / 5);
  let first = 0;
  for (const [pair, count] of FLASHES.entries()) {
    const step = flash - first;
    // The last flash of a pair is already in its place, and is drawn as it will be from then on.
    if (step === count - 1) return { settled: pair + 1, flight: null };
    if (step < count) {
      const start = Math.floor(first * 2.5);
      const end = Math.floor((first + count - 1) * 2.5);
      const t = (frame - start) / (end - start);
      // Cruise for 75% of the distance, then brake to zero with continuous velocity.
      const progress = t < 0.6 ? t * 1.25 : 1 - 0.25 * ((1 - t) / 0.4) ** 2;
      return { settled: pair, flight: { pair, step, progress, opacity: 1 - ease.smooth((t - 0.8) / 0.2) } };
    }
    first += count;
  }
  return { settled: 6, flight: null };
}

/** The photo of one flash and where it is drawn: straight from the middle of the page to the place. */
function flashAt({ pair, step, progress }: Flight, scene: Scene) {
  const [from, to] = pairPhotos(pair, scene.photos.length);
  const last = FLASHES[pair]! - 1;
  // The pair's photos in order, over and over, counted back from the last flash so that it has the last one.
  const photo = scene.photos[to - 1 - ((last - step) % (to - from))]!;
  const place = placeOf(pair);
  const travel = Math.max(0, progress) ** ((scene.adjustment?.amount ?? 100) / 100);
  const between = (a: number, b: number) => a + (b - a) * travel;
  const width = between(WIDE.width, PLACE.width);
  return {
    photo,
    tier: width > 500 ? ('L' as const) : ('S' as const),
    x: between(WIDE.x, place.x),
    y: between(WIDE.y, place.y),
    width,
    height: between(WIDE.height, PLACE.height),
  };
}

export const pairs: Template = {
  id: 'pairs',
  frames: () => TOTAL,
  durationFor: () => TOTAL / FPS,
  assetsAt(frame, scene) {
    const { settled, flight } = momentAt(frame);
    const reqs = Array.from({ length: settled }, (_, pair) => ({ id: settledOf(pair, scene).id, tier: 'S' as const }));
    if (!flight) return reqs;
    const { photo, tier } = flashAt(flight, scene);
    return [...reqs, { id: photo.id, tier }];
  },
  draw(ctx, frame, scene, assets) {
    // A typewriter face where the device has one. The same device draws the preview and the video.
    const mono = `"Courier New", Courier, ${scene.fontStack}`;
    const months = scene.strings.months;
    const option = scene.adjustment?.option;
    const label = (pair: number) => option === 2 ? '' : option === 1 ? String(pair + 1).padStart(2, '0') : `${months[pair * 2]} – ${months[pair * 2 + 1]}`;
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);

    // Three lines scattered over the head of the page.
    const head = { size: 24, family: mono, color: INK };
    fitText(ctx, scene.subtitle, 83, 260, { ...head, maxWidth: 855, align: 'left' });
    fitText(ctx, scene.strings.outro, 938, 285, { ...head, maxWidth: 855, align: 'right' });
    fitText(ctx, scene.title, 450, 323, { ...head, maxWidth: 700 });

    const { settled, flight } = momentAt(frame);
    ctx.font = `400 21px ${mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK;
    for (let pair = 0; pair < 6; pair++) {
      const { x, y } = placeOf(pair);
      // The bottom of the ink, not the baseline, is 12 above the place: Chinese glyphs hang below it.
      const hang = measure(ctx, label(pair)).actualBoundingBoxDescent;
      ctx.fillText(label(pair), x, y - 12 - hang, PLACE.width);
    }
    for (let pair = 0; pair < settled; pair++) {
      const { x, y } = placeOf(pair);
      const photo = settledOf(pair, scene);
      coverPhoto(ctx, assets(photo.id, 'S'), photo, x, y, PLACE.width, PLACE.height);
    }
    if (!flight) return;

    const { photo, tier, x, y, width, height } = flashAt(flight, scene);
    coverPhoto(ctx, assets(photo.id, tier), photo, x, y, width, height);
    ctx.save();
    ctx.globalAlpha *= flight.opacity;
    fitText(ctx, label(flight.pair), x + width / 2, y + height * 0.515, {
      size: width * 0.077,
      weight: 300,
      family: scene.fontStack,
      color: '#fff',
      maxWidth: width * 0.8,
    });
    ctx.restore();
  },
};
