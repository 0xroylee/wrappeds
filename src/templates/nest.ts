import { distribute, ease, FPS, layout, pacedFrames } from '../core/timeline';
import { rng } from '../core/rng';
import { type AssetReq, type Scene, STAGE, type Template } from './contract';
import { coverPhoto, displayFont, fitText } from './shared/draw';

// Picture in picture: a photo fills the screen, then shrinks into a corner of the next one, which keeps it
// as that one shrinks in turn. The last photo shrinks onto the thanks.
const INTRO = 30;
const OUTRO = 24;
/** The longest a shrink takes. The rest of a photo's turn it rests. */
const SHRINK = 14;
/** Pictures inside the outer one that are still drawn. The next would be under 2% of the width. */
const DEPTH = 4;
/** How far in the outer picture starts while the one before it shrinks. */
const PUSH = 0.5;
const CARD = '#17171b';

const frames = (n: number) => pacedFrames(n, 12.5);

/** Where layer `k` rests inside layer `k + 1`: its top left corner and its size as a share of the stage. */
function restOf(k: number, scene: Scene) {
  // On the thanks card, the last photo stands above the words.
  if (k === scene.photos.length - 1) return { x: 270, y: 240, scale: 0.5 };
  const random = rng(scene.seed + k * 6151);
  const scale = 0.36;
  return {
    x: 60 + random() * (STAGE.width * (1 - scale) - 120),
    y: 170 + random() * (STAGE.height * (1 - scale) - 420),
    scale,
  };
}

/** The layer that is outermost at `frame`, and how far the one before it has shrunk into it, 0 to 1. */
function stepAt(frame: number, scene: Scene) {
  const n = scene.photos.length;
  const turns = layout(distribute(frames(n) - INTRO - OUTRO, new Array<number>(n).fill(1), 1), INTRO);
  const turn = turns.findLast((segment) => frame >= segment.start);
  if (!turn) return { outer: 0, shrunk: 1 };
  const length = Math.min(SHRINK, Math.ceil((turn.end - turn.start) * 0.55));
  return { outer: turn.index + 1, shrunk: ease.inOutCubic((frame - turn.start + 1) / length) };
}

/** Layers from the outer one inwards. Only the outer two are ever large on screen. */
function layersAt(frame: number, scene: Scene) {
  const { outer, shrunk } = stepAt(frame, scene);
  const layers: (AssetReq & { layer: number })[] = [];
  for (let layer = outer; layer >= Math.max(0, outer - DEPTH); layer--) {
    const photo = scene.photos[layer];
    if (photo) layers.push({ layer, id: photo.id, tier: outer - layer < 2 ? 'L' : 'S' });
  }
  return { outer, shrunk, layers };
}

export const nest: Template = {
  id: 'nest',
  frames,
  durationFor: (n) => frames(n) / FPS,
  assetsAt: (frame, scene) => layersAt(frame, scene).layers.map(({ id, tier }) => ({ id, tier })),
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    const family = displayFont(scene);
    const { outer, shrunk, layers } = layersAt(frame, scene);
    const tierOf = new Map(layers.map(({ layer, tier }) => [layer, tier]));

    /** Draws layer `k` over the whole stage of the current transform, then the layers inside it. */
    const drawLayer = (k: number, zoom: number, inner: { x: number; y: number; scale: number } | null) => {
      const photo = scene.photos[k];
      if (photo) coverPhoto(ctx, assets(photo.id, tierOf.get(k)!), photo, 0, 0, width, height, zoom);
      else {
        ctx.fillStyle = CARD;
        ctx.fillRect(0, 0, width, height);
        fitText(ctx, scene.strings.outro, width / 2, 1440, { size: 110, family, color: '#fff', maxWidth: 940 });
      }
      if (!inner || !tierOf.has(k - 1)) return;
      ctx.save();
      ctx.translate(inner.x, inner.y);
      ctx.scale(inner.scale, inner.scale);
      drawLayer(k - 1, 1, k - 1 > 0 ? restOf(k - 2, scene) : null);
      ctx.restore();
    };

    if (outer === 0) {
      drawLayer(0, 1, null);
    } else {
      // The picture before grows smaller from the full screen to its resting place.
      const rest = restOf(outer - 1, scene);
      drawLayer(outer, 1 + PUSH * (1 - shrunk), {
        x: rest.x * shrunk,
        y: rest.y * shrunk,
        scale: 1 + (rest.scale - 1) * shrunk,
      });
    }

    // The title lies on the first photo and is gone before that one starts to shrink.
    const title = 1 - ease.outCubic((frame - (INTRO - 8)) / 8);
    if (frame < INTRO && title > 0) {
      ctx.globalAlpha = title;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(0, 0, width, height);
      fitText(ctx, scene.title, width / 2, height / 2 - 100, { size: 320, family, color: '#fff', maxWidth: 960 });
      fitText(ctx, scene.subtitle, width / 2, height / 2 + 160, { size: 80, family, color: '#fff', maxWidth: 960 });
    }
  },
};
