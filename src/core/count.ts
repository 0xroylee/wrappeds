import type { EXPORT_SIZE } from './export-size';
import type { Locale } from './locales';

/** What one successful export reports, shared by the page and the Worker. No DOM types: the Worker reads this. */
export const COUNT_PATH = '/api/count';
export const TEMPLATE_IDS = ['flash', 'polaroid', 'film', 'grid', 'months', 'nest', 'pairs', 'pile', 'rollover', 'sticker', 'portal', 'mosaic', 'diary', 'dump', 'walk', 'magazine', 'doodle', 'letter', 'timeline'] as const;

export type CountPayload = {
  v: 1;
  tpl: (typeof TEMPLATE_IDS)[number];
  /** Photos in the video. */
  n: number;
  res: typeof EXPORT_SIZE.width;
  loc: Locale;
};
