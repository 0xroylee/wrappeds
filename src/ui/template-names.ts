import type { Dictionary } from '../i18n';
import type { TemplateId } from '../templates/contract';

const KEYS = {
  flash: 'templateFlash',
  polaroid: 'templatePolaroid',
  film: 'templateFilm',
  grid: 'templateGrid',
  months: 'templateMonths',
  timeline: 'templateTimeline',
  nest: 'templateNest',
  pairs: 'templatePairs',
  pile: 'templatePile',
  rollover: 'templateRollover',
  dump: 'templateDump',
  walk: 'templateWalk',
  magazine: 'templateMagazine',
  doodle: 'templateDoodle',
  letter: 'templateLetter',
  diary: 'templateDiary',
  mosaic: 'templateMosaic',
  portal: 'templatePortal',
  sticker: 'templateSticker',
} as const satisfies Record<TemplateId, keyof Dictionary>;

export const templateName = (t: Dictionary, id: TemplateId) => t[KEYS[id]];
