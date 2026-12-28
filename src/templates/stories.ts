import { graphemes } from '../core/text';
import { ease, FPS } from '../core/timeline';
import { rng } from '../core/rng';
import type { Ctx2D, Scene, ScenePhoto, Template, TemplateId } from './contract';
import { coverPhoto, displayFont, fitText, measure, placed } from './shared/draw';

const paper = '#fff6df';
const ink = '#23201d';
const carmine = '#c03125';
const mono = '"Courier New", monospace';
const number = (n: number) => String(n).padStart(2, '0');

type Shot = {
  ctx: Ctx2D; scene: Scene; photo: ScenePhoto; image: CanvasImageSource;
  frame: number; index: number; age: number; progress: number; first: boolean; last: boolean;
};

// Reserve readable opening and closing shots even when all 30 slots are used.
function story(id: TemplateId, seconds: number, draw: (shot: Shot) => void): Template {
  const frames = (n: number) => Math.max(seconds * FPS, 96 + (n - 2) * 10);
  function shot(frame: number, scene: Scene) {
    const n = scene.photos.length;
    const total = frames(n);
    const hold = Math.max(48, Math.floor(total / n));
    const step = (total - 2 * hold) / (n - 2);
    const first = frame < hold;
    const last = frame >= total - hold;
    const index = first ? 0 : last ? n - 1 : 1 + Math.floor((frame - hold) / step);
    const age = frame - (first ? 0 : last ? total - hold : hold + (index - 1) * step);
    const progress = age / (first || last ? hold : step);
    const photo = scene.photos[index]!;
    const sample = photo.samples ? Math.floor(age) % photo.samples : undefined;
    return { scene, photo, frame, index, age, progress, first, last, sample };
  }
  return {
    id, frames, durationFor: n => frames(n) / FPS,
    assetsAt(frame, scene) {
      const { photo, sample } = shot(frame, scene);
      return [{ id: photo.id, tier: 'L', sample }];
    },
    draw(ctx, frame, scene, assets) {
      const current = shot(frame, scene);
      ctx.lineCap = ctx.lineJoin = 'round';
      draw({ ...current, ctx, image: assets(current.photo.id, 'L', current.sample) });
    },
  };
}

function text(ctx: Ctx2D, value: string, x: number, y: number, size: number, family: string, color: string, maxWidth = 950) {
  fitText(ctx, value, x, y, { size, family, color, maxWidth });
}

function backdrop(ctx: Ctx2D, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1080, 1920);
}

function grain(ctx: Ctx2D, seed: number) {
  const random = rng(seed);
  ctx.fillStyle = '#42201126';
  for (let i = 0; i < 1800; i++) ctx.fillRect(random() * 1080, random() * 1920, 3, 3);
}

function shade(ctx: Ctx2D) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 1920);
  gradient.addColorStop(0, '#160b05aa');
  gradient.addColorStop(0.45, '#160b0500');
  gradient.addColorStop(1, '#160b05c9');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, 1920);
}

export const dump = story('dump', 10, ({ frame, ctx, image, photo, scene, age, progress, first, last, index }) => {
  const orange = '#ff803d';
  backdrop(ctx, '#151412');
  const inset = index % 3 === 1 ? 76 : 0;
  coverPhoto(ctx, image, photo, inset, 145, 1080 - inset * 2, 1585, 1.09 - 0.09 * Math.floor(progress * 6) / 6);
  shade(ctx);
  grain(ctx, index + Math.floor(age / 3));
  text(ctx, '● REC', 147, 81, 47, mono, orange);
  text(ctx, 'CAM  01', 898, 81, 43, mono, paper);
  for (const x of [54, 1026]) {
    for (const y of [230, 1650]) {
      ctx.strokeStyle = paper;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y + (y < 900 ? 70 : -70));
      ctx.lineTo(x, y);
      ctx.lineTo(x + (x < 540 ? 70 : -70), y);
      ctx.stroke();
    }
  }
  if (first || last) {
    text(ctx, first ? 'PHOTO DUMP' : 'END OF ROLL', 540, 1350, 190, displayFont(scene), paper, 893);
    if (!first || scene.title.toUpperCase() !== 'PHOTO DUMP') {
      text(ctx, first ? scene.title : scene.subtitle, 540, 1540, 83, scene.fontStack, paper, 876);
    }
  }
  text(ctx, photo.caption, 540, 336, 71, scene.fontStack, paper, 850);
  text(ctx, 'IMG_' + String(index + 1).padStart(4, '0'), 220, 1810, 53, mono, orange);
  text(ctx, number(Math.floor(frame / FPS)) + ':' + number(Math.floor(frame % FPS)), 916, 1810, 49, mono, orange);
  if (!first && age < 3) backdrop(ctx, `rgba(255,245,221,${0.62 * (1 - age / 3)})`);
});

export const walk = story('walk', 15, ({ ctx, scene, photo, image, index, age, progress, first, last }) => {
  const blue = '#163d70';
  backdrop(ctx, '#f7efd9');
  text(ctx, 'AIR MAIL   /   CITY WALK', 355, 128, 42, mono, blue, 610);
  placed(ctx, 887, 154, 1, -0.16, () => {
    ctx.strokeStyle = carmine;
    ctx.lineWidth = 5;
    for (const r of [102, 116]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
    text(ctx, 'STOP', 0, -42, 35, mono, carmine);
    text(ctx, number(index + 1), 0, 26, 85, mono, carmine);
  });
  const arrival = 1 - ease.outCubic(age / 10);
  placed(ctx, 540 + 90 * arrival, 839, 1, (index % 2 ? 1 : -1) * (0.039 + arrival * 0.06), () => {
    ctx.fillStyle = '#35230f22';
    ctx.fillRect(-466, -551, 960, 1130);
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(-480, -566, 960, 1130);
    coverPhoto(ctx, image, photo, -455, -541, 910, 1000, 1 + progress * 0.06);
    text(ctx, photo.caption || 'POSTCARD   /   ' + number(index + 1), 0, 513, 49, photo.caption ? scene.fontStack : mono, blue, 880);
  });
  text(ctx, last ? scene.subtitle : scene.title, 540, 1550, first ? 145 : 104, scene.fontStack, blue);
  ctx.strokeStyle = carmine;
  ctx.lineWidth = 6;
  ctx.setLineDash([9, 17]);
  ctx.beginPath();
  for (let x = 0; x <= 900; x += 3) ctx.lineTo(90 + x, 1740 + 39 * Math.sin(x / 94));
  ctx.stroke();
  ctx.setLineDash([]);
  const x = 900 * (index + progress) / scene.photos.length;
  ctx.fillStyle = carmine;
  ctx.beginPath();
  ctx.arc(90 + x, 1740 + 39 * Math.sin(x / 94), 21, 0, Math.PI * 2);
  ctx.fill();
  grain(ctx, 17);
});

export const magazine = story('magazine', 13, ({ ctx, scene, photo, image, first, last, index, age, progress }) => {
  const serif = 'Georgia, "Songti TC", "Songti SC", serif';
  const cover = first || last;
  const dark = index % 2 === 0;
  const color = cover || dark ? '#fffaf0' : ink;
  if (cover) {
    coverPhoto(ctx, image, photo, 0, 0, 1080, 1920, 1.08 - 0.08 * progress);
    shade(ctx);
  } else {
    backdrop(ctx, dark ? '#3b101b' : '#f4f0e8');
    coverPhoto(ctx, image, photo, dark ? 110 : 0, 278, 970, 1220, 1 + progress * 0.08);
  }
  text(ctx, 'VOL. 01', 155, 105, 39, mono, color);
  text(ctx, 'Nº ' + number(index + 1), 914, 105, 41, mono, color);
  ctx.fillStyle = color;
  ctx.fillRect(62, 161, 956, 3);
  if (cover) text(ctx, 'Muse', 540, 347, 401, serif, color);
  else text(ctx, 'THE PHOTO ISSUE', 540, 218, 42, serif, color);
  text(ctx, last ? scene.subtitle : first ? scene.title : photo.caption || scene.title, 540, 1630, 128, serif, color);
  text(ctx, cover ? photo.caption : 'M U S E     /     ' + number(index + 1), 540, 1770, 49, scene.fontStack, color);
  if (!first && age < 9) {
    const edge = 1080 * ease.outCubic((age + 1) / 9);
    ctx.fillStyle = '#efe8d9';
    ctx.fillRect(edge, 0, 1080 - edge, 1920);
    ctx.fillStyle = '#fffdfa';
    ctx.fillRect(edge - 72, 0, 72, 1920);
  }
});

function spark(ctx: Ctx2D, x: number, y: number, scale: number, color: string) {
  placed(ctx, x, y, scale, 0.2, () => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 49 : 108;
      ctx.lineTo(r * Math.sin(i * Math.PI / 5), -r * Math.cos(i * Math.PI / 5));
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 13;
    ctx.stroke();
  });
}

export const doodle = story('doodle', 11, ({ ctx, scene, photo, image, first, last, index, age, progress }) => {
  const pink = '#ff518f';
  const lemon = '#ffdf33';
  const blue = '#2748bd';
  backdrop(ctx, [lemon, '#ffbcd9', '#a2ebce'][index % 3]!);
  const wiggle = Math.sin(Math.floor(age / 4) * 1.9);
  const tilt = index % 2 ? 0.064 : -0.064;
  placed(ctx, 540, 900, 0.86 + 0.14 * ease.outBack(age / 10), tilt + wiggle * 0.012, () => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(-462, -635, 924, 1270);
    coverPhoto(ctx, image, photo, -438, -612, 876, 1224, 1 + 0.07 * progress);
  });
  spark(ctx, 132, 386, 1 + wiggle * 0.1, pink);
  spark(ctx, 937, 1426, 1.1 - wiggle * 0.1, blue);
  spark(ctx, 970, 1190, 0.56, lemon);
  placed(ctx, 800, 253, 1, 0.15 + wiggle * 0.05, () => {
    ctx.beginPath();
    ctx.arc(0, 15, 136, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.fillStyle = ink;
    for (const x of [-53, 53]) {
      ctx.beginPath();
      ctx.ellipse(x, 0, 15, 36, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0.35, 2.8);
    ctx.stroke();
  });
  placed(ctx, 540, 1600, 1, -0.07, () => {
    const label = last ? scene.subtitle : first ? scene.title : photo.caption || scene.title;
    fitText(ctx, label, 0, 0, { size: 146, family: displayFont(scene), color: blue, maxWidth: 925 });
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 34;
    ctx.strokeText(label, 0, 0, 925);
    ctx.fillText(label, 0, 0, 925);
    ctx.strokeStyle = blue;
    ctx.lineWidth = 5;
    ctx.strokeText(label, 0, 0, 925);
  });
  text(ctx, first || last ? photo.caption : '★  ' + number(index + 1) + '  ★', 540, 1787, 58, scene.fontStack, ink);
});

export const letter = story('letter', 18, ({ ctx, scene, photo, image, first, last, index, progress, age }) => {
  backdrop(ctx, '#2c201c');
  // Ease each shot up from the warm matte before settling into the slow zoom.
  ctx.save();
  ctx.globalAlpha = 0.72 + 0.28 * ease.smooth(age / 14);
  coverPhoto(ctx, image, photo, 0, 183, 1080, 1390, 1 + 0.115 * progress);
  ctx.restore();
  backdrop(ctx, '#da863b12');
  shade(ctx);
  grain(ctx, Math.floor(age / 5));
  text(ctx, 'D E A R   D I A R Y', 540, 96, 41, mono, paper);
  const line = first ? scene.title : last ? scene.subtitle : photo.caption || '—  ' + number(index + 1) + '  —';
  // Measure the full line once per size so the first character stays put as the line grows.
  const chars = graphemes(line);
  const visible = chars.slice(0, 1 + Math.floor(progress * 1.8 * chars.length)).join('');
  ctx.font = '94px ' + scene.fontStack;
  const size = Math.min(94, Math.floor(94 * 950 / Math.max(1, measure(ctx, line).width)));
  ctx.font = size + 'px ' + scene.fontStack;
  const left = (1080 - measure(ctx, line).width) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = paper;
  ctx.fillText(visible, left, 1699);
  if (first || last) text(ctx, photo.caption, 540, 1440, 66, scene.fontStack, paper);
  ctx.fillStyle = '#eec69a';
  ctx.fillRect(70, 1820, 940 * (index + progress) / scene.photos.length, 3);
});
