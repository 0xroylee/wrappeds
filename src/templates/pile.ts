import { ease, FPS, pacedFrames } from '../core/timeline';
import { rng } from '../core/rng';
import { type Scene, type ScenePhoto, STAGE, type Template } from './contract';
import { displayFont, fitText, noteCard, placed, sized } from './shared/draw';

// Photos land on white one at a time, uncropped and square to the page. First a few bloom out from the
// middle and are taken back; then a pile grows from the top until no white is left, and the thanks lands on it.
const INTRO = 24;
const OUTRO = 54;
/** The most photos in the bloom. */
const BLOOM = 12;
/** The pile is laid over this grid, so that it leaves no gap. */
const GRID = { columns: 4, rows: 6 };

const frames = (n: number) => pacedFrames(n, 5);

type Placed = { photo: ScenePhoto; x: number; y: number; width: number; height: number };

/** The bloom, innermost first: each photo further out and larger than the one before. */
function bloomOf(scene: Scene): Placed[] {
  const random = rng(scene.seed + 104729);
  const turn = random() * Math.PI * 2;
  return scene.photos.slice(0, BLOOM).map((photo, i) => {
    const angle = turn + i * 2.39996;
    const reach = 100 * Math.sqrt(i) + 28 * i;
    return {
      photo,
      x: STAGE.width / 2 + Math.cos(angle) * reach * 0.66,
      y: 930 + Math.sin(angle) * reach,
      ...sized(photo.aspect, 190 + 26 * i, 190 + 26 * i, true),
    };
  });
}

/** The pile, bottom first. One photo for each cell of the grid, larger than the cell, then the rest anywhere. */
function pileOf(scene: Scene): Placed[] {
  const random = rng(scene.seed + 7907);
  const n = scene.photos.length;
  const cell = { width: STAGE.width / GRID.columns, height: STAGE.height / GRID.rows };
  const cells = GRID.columns * GRID.rows;
  // Roughly from the top down, as a person lays them.
  const order = Array.from({ length: cells }, (_, i) => ({ i, at: Math.floor(i / GRID.columns) + random() * 1.4 }))
    .sort((a, b) => a.at - b.at)
    .map(({ i }) => i);
  return Array.from({ length: Math.max(cells, n) }, (_, turn) => {
    const photo = scene.photos[turn % n]!;
    const i = order[turn];
    // Slack on each side lets the photo move off the centre of its cell and still cover it.
    const slack = { x: 30, y: 35 };
    if (i === undefined) {
      return {
        photo,
        x: random() * STAGE.width,
        y: 150 + random() * (STAGE.height - 450),
        ...sized(photo.aspect, 330, 330),
      };
    }
    return {
      photo,
      x: ((i % GRID.columns) + 0.5) * cell.width + (random() * 2 - 1) * slack.x,
      y: (Math.floor(i / GRID.columns) + 0.5) * cell.height + (random() * 2 - 1) * slack.y,
      ...sized(photo.aspect, cell.width + 2 * slack.x, cell.height + 2 * slack.y),
    };
  });
}

/** What lies on the page at `frame`, bottom first, and how long the thanks has been there. */
function pageAt(frame: number, scene: Scene) {
  const total = frames(scene.photos.length);
  const play = total - INTRO - OUTRO;
  const first = Math.round(play * 0.38);
  const since = frame - INTRO;
  if (since < 0) return { shown: [], thanks: -1 };
  if (since < first) {
    const bloom = bloomOf(scene);
    const out = Math.round(first * 0.55);
    const rest = Math.round(first * 0.12);
    const back = first - out - rest;
    const count =
      since < out
        ? Math.floor((since * bloom.length) / out) + 1
        : since < out + rest
          ? bloom.length
          : // Down to the first one, which the pile then replaces: the page is never empty.
            Math.max(1, bloom.length - 1 - Math.floor(((since - out - rest) * bloom.length) / back));
    return { shown: bloom.slice(0, count), thanks: -1 };
  }
  const pile = pileOf(scene);
  const count = Math.floor(((since - first) * pile.length) / (play - first - 8)) + 1;
  return { shown: pile.slice(0, count), thanks: frame - (total - OUTRO) };
}

export const pile: Template = {
  id: 'pile',
  frames,
  durationFor: (n) => frames(n) / FPS,
  // Many at once, none much wider than a third of the screen: the small tier is enough.
  assetsAt: (frame, scene) =>
    [...new Set(pageAt(frame, scene).shown.map(({ photo }) => photo.id))].map((id) => ({ id, tier: 'S' as const })),
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    const family = displayFont(scene);
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, width, height);

    const { shown, thanks } = pageAt(frame, scene);
    if (frame < INTRO) {
      fitText(ctx, scene.title, width / 2, height / 2 - 100, { size: 320, family, color: '#17171b', maxWidth: 960 });
      fitText(ctx, scene.subtitle, width / 2, height / 2 + 160, { size: 80, family, color: '#17171b', maxWidth: 960 });
    }
    for (const { photo, x, y, width: w, height: h } of shown) {
      ctx.drawImage(assets(photo.id, 'S'), x - w / 2, y - h / 2, w, h);
    }
    if (thanks >= 0) {
      placed(ctx, width / 2, height / 2, 0.8 + 0.2 * ease.outBack((thanks + 1) / 9), (-3 * Math.PI) / 180, () => {
        noteCard(ctx, scene.strings.outro, family);
      });
    }
  },
};
