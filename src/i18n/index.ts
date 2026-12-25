import { zhHans } from './zh-Hans';
import { zhHant } from './zh-Hant';

export type Locale = 'zh-Hant' | 'zh-Hans';

export const dictionaries = { 'zh-Hant': zhHant, 'zh-Hans': zhHans } as const;
export type Dictionary = typeof zhHans;
export const LOCALE_PATH: Record<Locale, string> = { 'zh-Hant': '/', 'zh-Hans': '/zh-cn' };

/** Puts a number where the text says `{n}`. */
export const fill = (text: string, n: number) => text.replace('{n}', String(n));

const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}月`);
const FONT_STACKS: Record<Locale, string> = {
  'zh-Hant': '"PingFang TC", "Noto Sans TC", sans-serif',
  'zh-Hans': '"PingFang SC", "Noto Sans SC", sans-serif',
};

/** The words and fonts that end up inside the video. */
export const videoStrings = (locale: Locale) => ({
  title: dictionaries[locale].videoTitle,
  subtitle: dictionaries[locale].videoSubtitle,
  strings: { outro: dictionaries[locale].outro, months: MONTHS },
  fontStack: FONT_STACKS[locale],
});
