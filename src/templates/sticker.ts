import { FPS, pacedFrames } from '../core/timeline';
import { rng } from '../core/rng';
import { type AssetReq, type Scene, type ScenePhoto, STAGE, type Template } from './contract';
import { coverPhoto, displayFont, noteCard, placed, sized, fitText } from './shared/draw';

// A postcard: a photo fills the screen and moves a little, as a hand-held shot does, while stickers change in
// the middle, a few to each photo. A photo with transparent parts is a sticker as it is; any other gets a white edge.
// Photos that are not behind are the stickers. With too few of those left, every photo takes a turn in front too.
const OUTRO = 40;
/** Frames a sticker stays, and stickers to one background. */
const STAY = 8;
const RUN = 6;
const BOX = { cutout: 600, photo: 500, edge: 18 };
const MIDDLE = 940;

const frames = (n: number) => pacedFrames(n, 6);

/** The background and the sticker at `frame`. No sticker once the thanks is up. */
function momentAt(frame: number, scene: Scene) {
  const turns = Math.floor((frames(scene.photos.length) - OUTRO) / STAY);
  const turn = Math.min(turns - 1, Math.floor(frame / STAY));
  const runs = Math.ceil(turns / RUN);
  // A cut-out is never behind. The photos behind are spread evenly over the others, in order.
  const plain = scene.photos.filter((photo) => !photo.cutout);
  const groundOf = (at: number): ScenePhoto | null => plain[Math.floor((Math.floor(at / RUN) * plain.length) / runs)] ?? null;
  const behind = new Set(Array.from({ length: runs }, (_, run) => groundOf(run * RUN)));
  const front = scene.photos.filter((photo) => !behind.has(photo));
  const stickers = front.length >= RUN ? front : scene.photos;
  // One step along the stickers each turn, and one more past the photo that is behind just then.
  let next = -1;
  for (let at = 0; at <= turn; at++) {
    next++;
    if (stickers.length > 1 && stickers[next % stickers.length] === groundOf(at)) next++;
  }
  const ground = groundOf(turn);
  return { ground, sticker: frame < turns * STAY ? stickers[next % stickers.length]! : null, turn, thanks: frame - turns * STAY };
}

export const sticker: Template = {
  id: 'sticker',
  frames,
  durationFor: (n) => frames(n) / FPS,
  assetsAt(frame, scene) {
    const { ground, sticker } = momentAt(frame, scene);
    const reqs: AssetReq[] = ground ? [{ id: ground.id, tier: 'L' }] : [];
    return sticker ? [...reqs, { id: sticker.id, tier: sticker.cutout ? 'C' : 'S' }] : reqs;
  },
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    const { ground, sticker, turn, thanks } = momentAt(frame, scene);
    ctx.fillStyle = '#efe7da';
    ctx.fillRect(0, 0, width, height);
    if (ground) {
      // Drawn past the edges, so the slow sway never shows one.
      const sway = { x: Math.sin(frame / 23) * 16, y: Math.cos(frame / 31) * 12 };
      coverPhoto(ctx, assets(ground.id, 'L'), ground, sway.x - 30, sway.y - 30, width + 60, height + 60);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(0, 0, width, height);
    }
    const words = { size: 46, weight: 600, family: scene.fontStack, color: ground ? '#fff' : '#26221e', maxWidth: 190 };
    fitText(ctx, scene.title, 50, MIDDLE, { ...words, align: 'left' });
    fitText(ctx, scene.subtitle, width - 50, MIDDLE, { ...words, align: 'right' });

    const random = rng(scene.seed + turn * 4259);
    const angle = ((random() * 18 - 9) * Math.PI) / 180;
    if (!sticker) {
      const settle = 1.12 - 0.12 * Math.min(1, (thanks + 1) / 4);
      placed(ctx, width / 2, MIDDLE, 0.72 * settle, (-4 * Math.PI) / 180, () => noteCard(ctx, scene.strings.outro, displayFont(scene)));
      return;
    }
    placed(ctx, width / 2, MIDDLE, 1, angle, () => {
      if (sticker.cutout) {
        const { width: w, height: h } = sized(sticker.aspect, BOX.cutout, BOX.cutout, true);
        ctx.drawImage(assets(sticker.id, 'C'), -w / 2, -h / 2, w, h);
        return;
      }
      const { width: w, height: h } = sized(sticker.aspect, BOX.photo, BOX.photo, true);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(-w / 2 - BOX.edge + 8, -h / 2 - BOX.edge + 14, w + 2 * BOX.edge, h + 2 * BOX.edge);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-w / 2 - BOX.edge, -h / 2 - BOX.edge, w + 2 * BOX.edge, h + 2 * BOX.edge);
      ctx.drawImage(assets(sticker.id, 'S'), -w / 2, -h / 2, w, h);
    });
  },
};
