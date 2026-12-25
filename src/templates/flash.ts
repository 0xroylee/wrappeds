import { clampFrames, distribute, FPS, layout, locate } from '../core/timeline';
import { type Ctx2D, type Scene, STAGE, type Template } from './contract';

// v0: title card, equal cuts, outro card.
const INTRO = 45;
const OUTRO = 45;
const PER_PHOTO = 30;

const frames = (n: number) => clampFrames(INTRO + n * PER_PHOTO + OUTRO);

function photoAt(frame: number, scene: Scene) {
  const n = scene.photos.length;
  const lengths = distribute(frames(n) - INTRO - OUTRO, new Array<number>(n).fill(1), 1);
  const hit = locate(layout(lengths, INTRO), frame);
  return hit ? scene.photos[hit.index]! : null;
}

function centredText(ctx: Ctx2D, text: string, y: number, size: number, fontStack: string) {
  ctx.font = `400 ${size}px Anton, ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, STAGE.width / 2, y, STAGE.width - 120);
}

export const flash: Template = {
  id: 'flash',
  showsCaptions: false,
  maxLPerFrame: 1,
  frames,
  durationFor: (n) => frames(n) / FPS,
  assetsAt(frame, scene) {
    const photo = photoAt(frame, scene);
    return photo ? [{ id: photo.id, tier: 'L' }] : [];
  },
  draw(ctx, frame, scene, assets) {
    const photo = photoAt(frame, scene);
    if (photo) {
      // Cover fit. The canvas clips what overflows.
      const height = Math.max(STAGE.height, STAGE.width / photo.aspect);
      const width = height * photo.aspect;
      ctx.drawImage(assets(photo.id, 'L'), (STAGE.width - width) / 2, (STAGE.height - height) / 2, width, height);
    } else if (frame < INTRO) {
      centredText(ctx, scene.title, STAGE.height / 2 - 100, 320, scene.fontStack);
      centredText(ctx, scene.subtitle, STAGE.height / 2 + 160, 80, scene.fontStack);
    } else {
      centredText(ctx, scene.strings.outro, STAGE.height / 2, 120, scene.fontStack);
    }
  },
};
