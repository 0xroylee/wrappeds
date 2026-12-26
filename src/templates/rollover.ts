import { ease, FPS } from '../core/timeline';
import { type Ctx2D, type Scene, STAGE, type Template } from './contract';
import { coverPhoto, displayFont, measure } from './shared/draw';

// Hard cuts between still photos, a quarter of a second each, then three slower ones to end on. Over them a small
// year stands from the first frame to the last, while its last digit rolls over to the next year.
// The length does not depend on the number of photos: they come round again.
const TOTAL = 300;
/** Shots of 7.5 frames, so the cuts fall on 8 and 7 frames in turn. */
const EVEN = 34;
/** The first frame of every shot. The last three shots last 10, 14 and 21 frames. */
const STARTS = [...Array.from({ length: EVEN }, (_, i) => Math.round(i * 7.5)), 255, 265, 279];
/** The frame at which the new year is in place and the old digit is gone. */
const ROLLED = 149;

/** Ease over the first and last tenth, keeping the middle at a steady speed. */
function rollProgress(frame: number) {
  const t = Math.min(1, frame / ROLLED);
  const ramp = 0.1;
  const distance = (u: number) => (u * u) / (2 * ramp * (1 - ramp));
  if (t < ramp) return distance(t);
  if (t > 1 - ramp) return 1 - distance(1 - t);
  return (t - ramp / 2) / (1 - ramp);
}

/** The last three shots are the last three photos. Before them the photos go in order and come round again. */
function photoAt(frame: number, scene: Scene) {
  const shot = STARTS.findLastIndex((start) => start <= frame);
  const n = scene.photos.length;
  let index = shot < EVEN ? shot % n : n - (STARTS.length - shot);
  // With some counts the last quarter-second shot would show the same photo as the shot after it.
  if (shot === EVEN - 1 && index === n - 3) index = n - 2;
  const start = STARTS[shot]!;
  const end = STARTS[shot + 1] ?? TOTAL;
  return { photo: scene.photos[index]!, zoom: 1 + 0.015 * (frame - start) / (end - start - 1) };
}

/** A title that is a year splits into the digits that stay and the ones that roll, before and after. */
function yearOf(title: string) {
  if (!/^\d{1,6}$/.test(title)) return null;
  const next = String(Number(title) + 1);
  if (next.length !== title.length) return { stays: '', from: title, to: next };
  let same = 0;
  while (title[same] === next[same]) same++;
  return { stays: title.slice(0, same), from: title.slice(same), to: next.slice(same) };
}

// Sizes of the title block. Widths are shares of the stage or of the title, the rest are digit heights.
const YEAR_WIDTH = 0.34;
const WIDEST = 0.6;
const CENTRE = 0.512;
const DIGIT_GAP = 0.08;
/** How far the old digit climbs, and how far below the new one starts. */
const CLIMB = 1;
const RISE = 1.09;
const COUNT = { cap: 0.26, above: 0.07, indent: 0.06, slashGap: 0.046 };
const LINE = { cap: 0.16, ideograph: 0.2, below: 0.1, width: 0.72 };

/** The ink of a text set at `px`: how far it reaches from the point it is drawn at. */
function ink(ctx: Ctx2D, text: string, px: number, family: string, weight = 400) {
  // A canvas reports ink in whole pixels, so it is measured large and scaled down.
  ctx.font = `${weight} 1000px ${family}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const m = measure(ctx, text);
  const k = px / 1000;
  return {
    left: m.actualBoundingBoxLeft * k,
    width: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * k,
    ascent: m.actualBoundingBoxAscent * k,
    height: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * k,
  };
}

/** Digits set ink to ink with one gap between them. `x` is where each one is drawn, from the left of the first. */
function setDigits(ctx: Ctx2D, text: string, px: number, family: string, gap: number) {
  let end = -gap;
  const digits = [...text].map((char) => {
    const box = ink(ctx, char, px, family);
    const x = end + gap + box.left;
    end += gap + box.width;
    return { char, x, end };
  });
  return { digits, width: Math.max(0, end) };
}

/** The size of the title, its digit height and its width. A four-digit year takes `YEAR_WIDTH` of the stage. */
function measureTitle(ctx: Ctx2D, title: string, isYear: boolean, family: string) {
  const digit = ink(ctx, '2026', 100, family).height / 100;
  const widthOf = (text: string, px: number) => setDigits(ctx, text, px, family, DIGIT_GAP * digit * px).width;
  const yearWidth = YEAR_WIDTH * STAGE.width;
  let px = (yearWidth / widthOf('2026', 100)) * 100;
  const natural = isYear ? widthOf(title, px) : ink(ctx, title, px, family).width;
  px *= Math.min(1, (WIDEST * STAGE.width) / natural);
  const width = isYear ? widthOf(title, px) : ink(ctx, title, px, family).width;
  return { px, height: digit * px, width: width || yearWidth };
}

/** «365 / 365», its ink starting at `x` and ending at `bottom`. */
function drawCount(ctx: Ctx2D, x: number, bottom: number, digit: number, maxWidth: number, family: string) {
  const probe = ink(ctx, '365', 100, family);
  const set = (px: number) => {
    const gap = (COUNT.slashGap / COUNT.cap) * ((probe.height * px) / 100);
    const parts = ['365', '/', '365'].map((text) => ({ text, ...ink(ctx, text, px, family) }));
    return { parts, gap, width: parts.reduce((sum, part) => sum + part.width, 2 * gap) };
  };
  let px = (COUNT.cap * digit * 100) / probe.height;
  px *= Math.min(1, maxWidth / set(px).width);
  const { parts, gap } = set(px);
  const number = ink(ctx, '365', px, family);
  const baseline = bottom - (number.height - number.ascent);
  ctx.font = `400 ${px}px ${family}`;
  let at = x;
  for (const part of parts) {
    ctx.fillText(part.text, at + part.left, baseline);
    at += part.width + gap;
  }
}

/** The subtitle, its ink starting at `x` and hanging from `top`. A long one gets smaller, not squeezed. */
function drawLine(ctx: Ctx2D, text: string, x: number, top: number, digit: number, maxWidth: number, family: string) {
  // Ideographs fill their square, so they stand a little taller than capitals to look the same size.
  const ideographs = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(text);
  const sample = ideographs ? '我' : 'H';
  let px = ((ideographs ? LINE.ideograph : LINE.cap) * digit * 100) / ink(ctx, sample, 100, family, 700).height;
  px *= Math.min(1, maxWidth / ink(ctx, text, px, family, 700).width);
  const { ascent } = ink(ctx, sample, px, family, 700);
  const { left } = ink(ctx, text, px, family, 700);
  ctx.font = `700 ${px}px ${family}`;
  ctx.fillText(text, x + left, top + ascent);
}

export const rollover: Template = {
  id: 'rollover',
  frames: () => TOTAL,
  durationFor: () => TOTAL / FPS,
  assetsAt: (frame, scene) => [{ id: photoAt(frame, scene).photo.id, tier: 'L' }],
  draw(ctx, frame, scene, assets) {
    const { width, height } = STAGE;
    const { photo, zoom } = photoAt(frame, scene);
    coverPhoto(ctx, assets(photo.id, 'L'), photo, 0, 0, width, height, zoom);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';

    const family = displayFont(scene);
    const year = yearOf(scene.title);
    const title = measureTitle(ctx, scene.title, year !== null, family);
    const digit = title.height;
    const left = (width - title.width) / 2;
    const box = ink(ctx, year ? scene.title : scene.title || '2026', title.px, family);
    const top = CENTRE * height - box.height / 2;
    const baseline = top + box.ascent;
    const bottom = top + box.height;

    const set = (text: string) => setDigits(ctx, text, title.px, family, DIGIT_GAP * digit);
    const stays = year ? set(year.stays).width : 0;
    // The rolling digits pass above and below their own column, so the small lines keep to the digits that stay.
    // When every digit rolls there is no such column, and the lines stand clear of the whole way instead.
    const allRoll = year !== null && !year.stays;
    const room = Math.min(LINE.width * title.width, stays || Infinity);
    const indent = COUNT.indent * digit;
    drawCount(ctx, left + indent, top - (COUNT.above + (allRoll ? CLIMB : 0)) * digit, digit, room - indent, family);
    drawLine(ctx, scene.subtitle, left, bottom + (LINE.below + (allRoll ? RISE : 0)) * digit, digit, room, family);

    if (!year) {
      ctx.font = `400 ${title.px}px ${family}`;
      ctx.fillText(scene.title, left + box.left, baseline);
      return;
    }
    const before = set(year.stays + year.from).digits;
    const after = set(year.stays + year.to).digits;
    ctx.font = `400 ${title.px}px ${family}`;
    const rolled = rollProgress(frame);
    const kept = year.stays.length;
    for (const { char, x } of before.slice(0, kept)) ctx.fillText(char, left + x, baseline);
    if (rolled < 1) {
      ctx.save();
      ctx.globalAlpha *= ease.smooth((ROLLED - frame) / 6);
      for (const { char, x } of before.slice(kept)) ctx.fillText(char, left + x, baseline - rolled * CLIMB * digit);
      ctx.restore();
    }
    for (const { char, x } of after.slice(kept)) ctx.fillText(char, left + x, baseline + (1 - rolled) * RISE * digit);
  },
};
