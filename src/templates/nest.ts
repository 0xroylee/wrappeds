import { distribute, FPS, layout, pacedFrames } from '../core/timeline';
import { rng } from '../core/rng';
import { type AssetReq, type Scene, STAGE, type Template } from './contract';
import { coverPhoto } from './shared/draw';

// Picture in picture, as one rigid camera move per photo. Picture `k` is a still that already holds picture
// `k - 1`, with all that one holds, as a small inset. The camera starts close on the inset and steps back
// until the whole picture is in view. Picture `n` is the first photo again, around the last one.

/** How long the first photo stands alone. */
const FIRST = 8;
/** Added to the rest of the last picture, so that the video ends on a still one even with many photos. */
const TAIL = 6;
/** Zoom states on the way out. The state after them is the whole picture, at zoom 1. */
const STEPS = 6;
/** The longest a move takes, in frames and as a share of the photo's turn. */
const MOVE = 21;
const MOVE_SHARE = 0.62;
/** The shortest a zoom state is held. Turns are too short for a longer one when there are many photos. */
const HOLD = 2;
/** Insets inside the outer picture that are drawn. The next would be under 1% of the width. */
const DEPTH = 3;
/** An inset drawn wider than this needs the large bitmap. */
const LARGE = 480;

/** 32 frames a turn at 12 photos. */
const frames = (n: number) => pacedFrames(n, 49 / 3);

/**
 * Where picture `k - 1` rests in picture `k`, as its top left corner and its size as a share of the stage.
 * The corners take turns: top left, then bottom right.
 */
function insetOf(k: number, seed: number) {
  const random = rng(seed + k * 6151);
  const scale = 0.18 + random() * 0.04;
  const marginX = (0.06 + random() * 0.03) * STAGE.width;
  const marginY = (0.06 + random() * 0.03) * STAGE.width;
  return k % 2 === 1
    ? { x: marginX, y: marginY, scale }
    : { x: STAGE.width * (1 - scale) - marginX, y: STAGE.height * (1 - scale) - marginY, scale };
}

/** The outer picture at `frame` and the part of it in view: its top left corner and the zoom. */
function cameraAt(frame: number, scene: Scene) {
  const n = scene.photos.length;
  const turns = layout(distribute(frames(n) - FIRST - TAIL, new Array<number>(n).fill(1), 1), FIRST);
  const turn = turns.findLast((segment) => frame >= segment.start);
  if (!turn) return { picture: 0, zoom: 1, left: 0, top: 0 };

  const picture = turn.index + 1;
  const length = Math.max(STEPS * HOLD, Math.min(MOVE, Math.floor((turn.end - turn.start) * MOVE_SHARE)));
  const states = layout(distribute(length, new Array<number>(STEPS).fill(1), HOLD), turn.start);
  const state = states.find((segment) => frame < segment.end)?.index ?? STEPS;

  const inset = insetOf(picture, scene.seed);
  // Far enough in that the inset starts at about 80% of the frame, whatever its size.
  const start = Math.min(4.5, Math.max(3.9, 0.82 / inset.scale));
  // Equal ratios from one state to the next: a hard start and a hard stop.
  const zoom = start ** (1 - state / STEPS);
  /** The view's near edge on one axis: centred on the inset, but never outside the picture. */
  const edge = (from: number, side: number) =>
    Math.min(side - side / zoom, Math.max(0, from + (side * inset.scale) / 2 - side / zoom / 2));
  return { picture, zoom, left: edge(inset.x, STAGE.width), top: edge(inset.y, STAGE.height) };
}

/** The camera and the pictures it sees, from the outer one inwards. */
function viewAt(frame: number, scene: Scene) {
  const camera = cameraAt(frame, scene);
  const layers: (AssetReq & { picture: number; index: number })[] = [];
  /** The width of the layer on screen. */
  let width = STAGE.width * camera.zoom;
  for (let depth = 0; depth <= Math.min(DEPTH, camera.picture); depth++) {
    const picture = camera.picture - depth;
    const index = picture % scene.photos.length;
    const photo = scene.photos[index];
    if (!photo) break;
    layers.push({ picture, index, id: photo.id, tier: depth === 0 || (depth === 1 && width > LARGE) ? 'L' : 'S' });
    if (picture > 0) width *= insetOf(picture, scene.seed).scale;
  }
  return { ...camera, layers };
}

export const nest: Template = {
  id: 'nest',
  frames,
  durationFor: (n) => frames(n) / FPS,
  assetsAt: (frame, scene) => viewAt(frame, scene).layers.map(({ id, tier }) => ({ id, tier })),
  draw(ctx, frame, scene, assets) {
    const { zoom, left, top, layers } = viewAt(frame, scene);
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-left, -top);
    for (const { picture, index, id, tier } of layers) {
      coverPhoto(ctx, assets(id, tier), scene.photos[index]!, 0, 0, STAGE.width, STAGE.height);
      // The next layer lies in this one's inset, at the inset's own scale.
      if (picture > 0) {
        const inset = insetOf(picture, scene.seed);
        ctx.translate(inset.x, inset.y);
        ctx.scale(inset.scale, inset.scale);
      }
    }
    ctx.restore();
  },
};
