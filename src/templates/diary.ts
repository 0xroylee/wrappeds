import { rng } from '../core/rng';
import { ease, FPS } from '../core/timeline';
import type { Ctx2D, Scene, ScenePhoto, Template } from './contract';
import { coverPhoto, fitText, placed } from './shared/draw';

const INTRO = 66;
const END = 90;
const frames = (n: number) => Math.max(360, INTRO + END + (n - 1) * 15);
const ink = '#34261e';
const cream = '#fff6de';
const red = '#db392e';

export const diaryClosing = (frame: number, count: number) => frame >= frames(count) - END;

// The first picture opens the diary. Each remaining picture gets its own page.
function pageAt(frame: number, { photos }: Scene) {
  const end = frames(photos.length) - END;
  if (diaryClosing(frame, photos.length)) return { closing: true, age: frame - end, indices: [photos.length - 2, Math.floor(photos.length / 2), photos.length - 1] };
  if (frame < INTRO) return { closing: false, age: frame, indices: [0, 2] };
  const length = (end - INTRO) / (photos.length - 1);
  const page = Math.floor((frame - INTRO) / length);
  return { closing: false, age: frame - INTRO - page * length, indices: [page + 1] };
}

function heart(ctx: Ctx2D, x: number, y: number, age: number) {
  placed(ctx, x, y, ease.outBack(age / 10), -0.16, () => {
    ctx.strokeStyle = red;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(2, 55);
    ctx.bezierCurveTo(-125, -70, -24, -80, 0, -12);
    ctx.bezierCurveTo(68, -103, 99, -30, -3, 58);
    ctx.stroke();
  });
}

function print(ctx: Ctx2D, image: CanvasImageSource, photo: ScenePhoto, w: number, h: number, tape = 0, anchor = 0.5) {
  ctx.fillStyle = '#50311f29';
  ctx.fillRect(-w / 2 - 10, -h / 2 - 3, w + 36, h + 36);
  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 36);
  coverPhoto(ctx, image, photo, -w / 2, -h / 2, w, h, 1, anchor);
  placed(ctx, tape, -h / 2 - 15, 1, -0.07, () => {
    ctx.fillStyle = '#f3d468bf';
    ctx.fillRect(-w * 0.19, -31, w * 0.38, 62);
    ctx.fillStyle = '#fff8ba55';
    ctx.fillRect(-w * 0.19, -23, w * 0.38, 4);
  });
}

const positions = [[447, 370, -0.11], [617, 835, 0.105], [447, 1300, -0.065]] as const;

function star(ctx: Ctx2D, x: number, y: number, age: number) {
  placed(ctx, x, y, ease.outBack(age / 9), 0.15, () => {
    ctx.strokeStyle = red;
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (const angle of [0, 0.68, 1.56, 2.31]) {
      ctx.moveTo(-49 * Math.cos(angle), -58 * Math.sin(angle));
      ctx.lineTo(47 * Math.cos(angle), 50 * Math.sin(angle));
    }
    ctx.stroke();
  });
}

function annotation(ctx: Ctx2D, age: number) {
  ctx.strokeStyle = cream;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(427, 347);
  ctx.quadraticCurveTo(487, 366, 506, 432);
  ctx.lineTo(465, 409);
  ctx.moveTo(506, 432);
  ctx.lineTo(505, 384);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(717, 653, 231, 307, 0.53, -2.2, -2.2 + 6.6 * ease.outCubic(age / 17));
  ctx.stroke();
}

export const diary: Template = {
  id: 'diary',
  frames,
  durationFor: n => frames(n) / FPS,
  assetsAt(frame, scene) {
    return pageAt(frame, scene).indices.map(i => ({ id: scene.photos[i]!.id, tier: 'L' }));
  },
  draw(ctx, frame, scene, assets) {
    const { closing, age, indices } = pageAt(frame, scene);
    const family = scene.fontStack;
    ctx.lineCap = 'round';
    if (closing) {
      ctx.fillStyle = '#f7efdf';
      ctx.fillRect(0, 0, 1080, 1920);
      const grain = rng(23);
      ctx.fillStyle = '#8a573214';
      for (let i = 0; i < 6000; i++) ctx.fillRect(grain() * 1080, grain() * 1920, 3, 2);
      indices.forEach((index, i) => {
        const t = age - i * 13;
        if (t < 0) return;
        const photo = scene.photos[index]!;
        const [x, y, tilt] = positions[i]!;
        const drop = 1 - ease.outBack(t / 12);
        placed(ctx, x, y - 130 * drop, 1 + drop * 0.18, tilt + drop * 0.14, () => {
          print(ctx, assets(photo.id, 'L'), photo, 730, 542, [0, 195, -174][i], i === 0 ? 0.13 : 0.5);
        });
      });
      star(ctx, 955, 173, age - 7);
      star(ctx, 111, 805, age - 22);
      star(ctx, 995, 1420, age - 32);
      placed(ctx, 540, 1730, ease.outBack((age - 36) / 13), -0.045, () => {
        fitText(ctx, scene.subtitle, 0, 0, { family, size: 131, color: ink, maxWidth: 954 });
        ctx.lineWidth = 4;
        ctx.strokeStyle = ink;
        ctx.strokeText(scene.subtitle, 0, 0, 954);
        if (!scene.subtitle) return;
        ctx.strokeStyle = red;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-213, 107);
        ctx.quadraticCurveTo(20, 75, -213 + 654 * ease.outCubic((age - 48) / 18), 82);
        ctx.stroke();
      });
      return;
    }

    const index = indices[0]!;
    const photo = scene.photos[index]!;
    coverPhoto(ctx, assets(photo.id, 'L'), photo, 0, 0, 1080, 1920, 1 + age * 0.0014);
    const shade = ctx.createLinearGradient(0, 0, 0, 1920);
    shade.addColorStop(0, '#22140799');
    shade.addColorStop(0.48, '#22140700');
    shade.addColorStop(1, '#22140788');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 1080, 1920);
    if (index === 0) {
      placed(ctx, 540, 277 + 50 * (1 - ease.outCubic(age / 12)), 1, -0.07, () => {
        fitText(ctx, scene.title, 0, 0, { family, size: 202, weight: 700, color: cream, maxWidth: 958 });
        ctx.strokeStyle = cream;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 11;
        ctx.strokeText(scene.title, 0, 0, 958);
      });
      heart(ctx, 934, 444, age - 8);
      const inset = scene.photos[2]!;
      placed(ctx, 247, 1560, ease.outBack((age - 10) / 15), -0.15, () => {
        print(ctx, assets(inset.id, 'L'), inset, 320, 440);
      });
      placed(ctx, 770, 1670, 1, -0.08, () => {
        if (photo.caption) {
          fitText(ctx, photo.caption, 0, 0, { family, color: cream, size: 87, maxWidth: 504 });
        } else {
          ctx.font = 'italic 103px Georgia, serif';
          ctx.fillStyle = cream;
          ctx.textAlign = 'center';
          ctx.fillText('Life lately', 0, 0, 505);
        }
        ctx.strokeStyle = red;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(-135, 65);
        ctx.quadraticCurveTo(0, 38, 180, 50);
        ctx.stroke();
      });
      return;
    }

    // A time supplied by the author is a separate stamp, never an inferred capture time.
    const stamp = photo.caption.match(/(?:^|\s)([01]?\d:[0-5]\d|2[0-3]:[0-5]\d)$/);
    const note = stamp ? photo.caption.slice(0, stamp.index) : photo.caption;
    if (note) {
      placed(ctx, 434, 255, 1, -0.28, () => {
        fitText(ctx, note, 0, 0, { family, color: cream, size: 97, maxWidth: 805 });
      });
      annotation(ctx, age);
    }
    if (stamp || !note) {
      ctx.fillStyle = cream;
      ctx.font = '68px "Courier New", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(stamp?.[1] ?? String(index + 1).padStart(2, '0'), 988, 1740);
      ctx.strokeStyle = cream;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(894, 1780);
      ctx.lineTo(995, 1769);
      ctx.stroke();
    }
  },
};
