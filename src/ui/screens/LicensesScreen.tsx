import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND, SOURCE_URL } from '../../config/brand';
import { SAMPLE_LICENCE, SAMPLES } from '../../config/samples';
import { dictionaries, LOCALE_PATH, type Locale } from '../../i18n';

// Read while the static page is built, so the notices are the ones that ship with the installed versions.
const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8').trim();
const notice = (file: string) => read('node_modules', file);
/** The two web fonts that are cut from sources outside the packages; their licences ship beside them. */
const fontNotice = (file: string) => read('public', 'fonts', file);
const copyrightLine = (text: string) => text.split('\n').find((line) => line.startsWith('Copyright'))!;

/** The licence of the site's own code, see `LICENSE.md`. */
const SITE_LICENCE = 'https://polyformproject.org/licenses/noncommercial/1.0.0/';

const MEDIABUNNY_VERSION: string = JSON.parse(notice('mediabunny/package.json')).version;
const MEDIABUNNY_SOURCE = `https://github.com/Vanilagy/mediabunny/tree/v${MEDIABUNNY_VERSION}`;

export default function LicensesScreen({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const mit = notice('react/LICENSE');
  const copyrights = [
    ['React', copyrightLine(mit)],
    ['Next.js', copyrightLine(notice('next/license.md'))],
    ['dnd kit', 'Copyright (c) 2021, Claudéric Demers'],
  ];
  const full = 'overflow-x-auto pt-3 text-xs leading-relaxed whitespace-pre-wrap text-cream/80';
  const section = 'border-t border-cream/22 py-5';
  const heading = 'font-hand text-xl font-medium';
  // One licence text covers the three fonts; what differs is who holds each.
  const ofl = fontNotice('WenKai-OFL.txt');
  const fonts = [
    ['Anton', [copyrightLine(notice('@fontsource/anton/LICENSE'))]],
    [
      'LXGW WenKai, LXGW WenKai TC',
      [...ofl.split('\n').filter((line) => line.startsWith('Copyright')), copyrightLine(fontNotice('WenKaiTC-OFL.txt'))],
    ],
    ['Instrument Serif', [copyrightLine(fontNotice('InstrumentSerif-OFL.txt'))]],
  ] as const;
  return (
    <main lang={locale} className="dusk-deep text-[15px] leading-relaxed">
      <div className="mx-auto max-w-md px-5 py-6">
        <a href={LOCALE_PATH[locale]} className="inline-block py-2 font-semibold underline underline-offset-3 hover:decoration-2">
          {t.backHome.replace('{brand}', BRAND)}
        </a>
        <h1 className="py-4 font-hand text-[30px] leading-tight font-medium">{t.licensesTitle}</h1>

        <section className={section}>
          <h2 className={`${heading} pb-2`}>{t.privacyHeading}</h2>
          <p>{t.privacyBody}</p>
        </section>

        <section className={section}>
          <h2 className={`${heading} pb-2`}>{t.sourceLink}</h2>
          <p>{t.sourcePublic}</p>
          <a className="break-all underline hover:decoration-2" href={SOURCE_URL}>
            {SOURCE_URL}
          </a>
          <p className="pt-2">
            {t.sourceTermsBefore}
            <a className="underline hover:decoration-2" href={SITE_LICENCE}>
              PolyForm Noncommercial License 1.0.0
            </a>
            {t.sourceTermsAfter}
          </p>
          <p className="pt-2">{t.sourceOthers}</p>
        </section>

        <section className={section}>
          <h2 className={heading}>Mediabunny {MEDIABUNNY_VERSION}</h2>
          <p>
            <a className="underline hover:decoration-2" href="https://www.mozilla.org/MPL/2.0/">
              Mozilla Public License 2.0 (MPL-2.0)
            </a>
          </p>
          <p className="pt-2">{t.mediabunnySource}</p>
          <a className="break-all underline hover:decoration-2" href={MEDIABUNNY_SOURCE}>
            {MEDIABUNNY_SOURCE}
          </a>
        </section>

        <section className={section}>
          <h2 className={heading}>zip.js</h2>
          <pre className={full}>{notice('@zip.js/zip.js/LICENSE')}</pre>
        </section>

        <section className={section}>
          <h2 className={heading}>Unsplash</h2>
          <p><a className="underline hover:decoration-2" href={SAMPLE_LICENCE}>Unsplash License</a></p>
          <ul className="pt-2 text-sm">
            {SAMPLES.map(({ id, author, source }) => (
              <li key={id} className="pt-1 break-words">{author}: <a className="underline hover:decoration-2" href={source}>{source}</a></li>
            ))}
          </ul>
        </section>

        <section className={section}>
          <h2 className={heading}>Anton · LXGW WenKai · Instrument Serif</h2>
          <p>SIL Open Font License 1.1 (OFL-1.1)</p>
          <ul className="pt-2 text-sm">
            {fonts.map(([name, lines]) => (
              <li key={name} className="pt-1 break-words">
                {name}: {lines.join(' ')}
              </li>
            ))}
          </ul>
          <pre className={full}>{ofl.slice(ofl.indexOf('This Font Software is licensed'))}</pre>
        </section>

        <section className={section}>
          <h2 className={heading}>React · Next.js · dnd kit</h2>
          <p>MIT License</p>
          <ul className="pt-2 text-sm">
            {copyrights.map(([name, line]) => (
              <li key={name}>
                {name}: {line}
              </li>
            ))}
          </ul>
          <pre className={full}>{mit.slice(mit.indexOf('Permission'))}</pre>
        </section>
      </div>
    </main>
  );
}
