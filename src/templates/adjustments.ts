import { FPS } from '../core/timeline';
import type { Scene, Template, TemplateId } from './contract';

export const SPEED = { min: 75, max: 200, step: 5 };

const stills: Partial<Record<TemplateId, number>> = {
  timeline: 935, nest: 32, pairs: 279, pile: 266, rollover: 68, sticker: 80, portal: 99, mosaic: 164,
};

/** Show a useful frame even when motion is turned off. */
export const representativeFrame = (id: TemplateId, speed = 100) => Math.round((stills[id] ?? 0) * 100 / speed);

/** Integer percentages keep saved speeds and audio filenames unambiguous. */
export type Adjustment = {
  speed: number; amount: number; option: number; shuffle: number;
  countdown?: boolean; celebration?: boolean;
  startYear?: number; endYear?: number;
};

// The two cue switches select a matching instrumental mix at every supported speed.
export function timelineMix(value?: Adjustment) {
  return `timeline-${value?.countdown === false ? 0 : 1}${value?.celebration === false ? 0 : 1}` as const;
}
export function soundtrackFor(tpl: Template, value?: Adjustment) {
  return tpl.id === 'timeline' ? timelineMix(value) : tpl.soundtrack;
}

export const timelineSpeed = { ...SPEED, step: 25 };
export type Adjustments = Partial<Record<TemplateId, Adjustment>>;

type Controls = {
  min: number; max: number; normal: number;
  soft: [number, number]; dynamic: [number, number];
  shuffle?: boolean;
};
export const controls: Partial<Record<TemplateId, Controls>> = {
  timeline: { min: 60, max: 140, normal: 100, soft: [80, 2], dynamic: [120, 1] },
  nest: { min: 15, max: 42, normal: 25, soft: [20, 0], dynamic: [36, 2], shuffle: true },
  pairs: { min: 60, max: 150, normal: 100, soft: [125, 0], dynamic: [70, 1] },
  pile: { min: 70, max: 130, normal: 100, soft: [85, 0], dynamic: [118, 2], shuffle: true },
  rollover: { min: 65, max: 145, normal: 100, soft: [85, 1], dynamic: [130, 2] },
  sticker: { min: 65, max: 125, normal: 100, soft: [80, 1], dynamic: [118, 2], shuffle: true },
  portal: { min: 70, max: 120, normal: 100, soft: [80, 1], dynamic: [112, 2], shuffle: true },
  mosaic: { min: 0, max: 6, normal: 2, soft: [1, 0], dynamic: [4, 1], shuffle: true },
};

export function preset(id: TemplateId, style: 'soft' | 'original' | 'dynamic' = 'original'): Adjustment {
  const spec = controls[id];
  const [amount, option] = !spec || style === 'original' ? [spec?.normal ?? 100, 0] : spec[style];
  return { amount, option, speed: style === 'soft' ? (id === 'timeline' ? 75 : 80) : style === 'dynamic' ? 125 : 100, shuffle: 0 };
}

export function reshuffle(id: TemplateId, value: Adjustment): Adjustment {
  if (id === 'mosaic') return { ...value, option: (value.option + 1) % 3 };
  let option = value.option;
  if (id === 'pile' && option === 0) option = 1;
  if (id === 'nest' && option === 1) option = 0;
  return { ...value, option, shuffle: (value.shuffle + 1) >>> 0 };
}

/** A missing or damaged preference must never prevent reopening the photos. */
export function readAdjustments(raw: unknown): Adjustments {
  const result: Adjustments = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const id of Object.keys(controls) as TemplateId[]) {
    const value = (raw as Adjustments)[id];
    const limits = controls[id]!;
    if (!value) continue;
    const { speed, amount, option, shuffle } = value;
    if (Number.isInteger(speed) && speed >= SPEED.min && speed <= SPEED.max && speed % (id === 'timeline' ? timelineSpeed.step : SPEED.step) === 0 &&
        Number.isInteger(amount) && amount >= limits.min && amount <= limits.max &&
        [0, 1, 2].includes(option) && Number.isInteger(shuffle) && shuffle >= 0 && shuffle <= 0xffffffff) {
      const saved: Adjustment = { speed, amount, option, shuffle };
      if (id === 'timeline') {
        for (const key of ['countdown', 'celebration'] as const) {
          if (typeof value[key] === 'boolean') saved[key] = value[key];
        }
        for (const key of ['startYear', 'endYear'] as const) {
          const year = value[key];
          if (year !== undefined && Number.isInteger(year) && year >= 1000 && year <= 9999) saved[key] = year;
        }
      }
      result[id] = saved;
    }
  }
  return result;
}

export function adjustedScene(scene: Scene, value?: Adjustment): Scene {
  if (!value) return scene;
  return { ...scene, adjustment: value, seed: (scene.seed + value.shuffle * 73) >>> 0 };
}

/** Preview, prefetch and export all sample the same source instant. Continuous
 * camera paths can use subframes. Discrete tile cuts need integer indices. */
export function atSpeed(base: Template, speed = 100): Template {
  if (speed === 100) return base;
  const frames = (n: number) => Math.round(base.frames(n) * 100 / speed);
  const source = (f: number, scene: Scene) => {
    const n = scene.photos.length;
    const t = f * (base.frames(n) - 1) / (frames(n) - 1);
    return base.id === 'mosaic' || base.id === 'timeline' ? Math.round(t) : t;
  };
  return {
    ...base, frames,
    brandCardAt: base.brandCardAt === undefined ? undefined : Math.round(base.brandCardAt * 100 / speed),
    durationFor: n => frames(n) / FPS,
    assetsAt: (f, scene) => base.assetsAt(source(f, scene), scene),
    draw: (ctx, f, scene, assets) => base.draw(ctx, source(f, scene), scene, assets),
  };
}
