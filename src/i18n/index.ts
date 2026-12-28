import type { TemplateId } from '../templates/contract';
import type { Locale } from '../core/locales';
import { en } from './en';
import { ja } from './ja';
import { zhHans } from './zh-Hans';
import { zhHant } from './zh-Hant';

export { LOCALE_PATH, type Locale } from '../core/locales';

export const dictionaries = { 'zh-Hant': zhHant, 'zh-Hans': zhHans, en, ja } as const;
export type Dictionary = typeof zhHans;

/** Puts a number where the text says `{n}`, and the English plural ending of that number where it says `{s}`. */
export const fill = (text: string, n: number) => text.replace('{n}', String(n)).replace('{s}', n === 1 ? '' : 's');

const FONT_STACKS: Record<Locale, string> = {
  'zh-Hant': '"PingFang TC", "Noto Sans TC", sans-serif',
  'zh-Hans': '"PingFang SC", "Noto Sans SC", sans-serif',
  ja: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Noto Sans CJK JP", sans-serif',
  en: '-apple-system, "Helvetica Neue", Arial, sans-serif',
};

const storyWords: Partial<Record<TemplateId, [keyof Dictionary, keyof Dictionary]>> = {
  diary: ['templateDiary', 'diaryOutro'],
  dump: ['templateDump', 'dumpOutro'],
  walk: ['templateWalk', 'walkOutro'],
  magazine: ['templateMagazine', 'magazineOutro'],
  doodle: ['templateDoodle', 'doodleOutro'],
  letter: ['templateLetter', 'letterOutro'],
};

/** The words and fonts that end up inside the video. */
export function videoStrings(locale: Locale, template?: TemplateId) {
  const t = dictionaries[locale];
  const words = template && storyWords[template];
  return {
    title: words ? t[words[0]] : t.videoTitle,
    subtitle: words ? t[words[1]] : t.videoSubtitle,
    strings: { outro: t.outro, months: t.monthNames.split(' ') },
    fontStack: words
      ? `"Wr Hand ${locale === 'zh-Hans' ? 'SC' : 'TC'}", ${FONT_STACKS[locale]}`
      : FONT_STACKS[locale],
  };
}
