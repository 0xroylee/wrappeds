import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND } from '../../config/brand';
import { dictionaries, LOCALE_PATH, type Locale } from '../../i18n';

// Read while the static page is built, so the notices are the ones that ship with the installed versions.
const notice = (file: string) => readFileSync(join(process.cwd(), 'node_modules', file), 'utf8').trim();
const copyrightLine = (text: string) => text.split('\n').find((line) => line.startsWith('Copyright'))!;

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
  const full = 'overflow-x-auto pt-3 text-xs leading-relaxed whitespace-pre-wrap text-neutral-500';
  const section = 'border-t border-neutral-200 py-5';
  return (
    <main lang={locale} className="mx-auto max-w-md px-4 py-6 text-[15px] leading-relaxed">
      <a href={LOCALE_PATH[locale]} className="inline-block py-2 font-semibold underline">
        {t.backHome.replace('{brand}', BRAND)}
      </a>
      <h1 className="py-4 text-[30px] leading-tight font-extrabold tracking-tight">{t.licensesTitle}</h1>

      <section className={section}>
        <h2 className="pb-2 text-[17px] font-bold">{t.privacyHeading}</h2>
        <p>{t.privacyBody}</p>
      </section>

      <section className={section}>
        <h2 className="text-[17px] font-bold">Mediabunny {MEDIABUNNY_VERSION}</h2>
        <p>
          <a className="underline" href="https://www.mozilla.org/MPL/2.0/">
            Mozilla Public License 2.0 (MPL-2.0)
          </a>
        </p>
        <p className="pt-2">{t.mediabunnySource}</p>
        <a className="break-all underline" href={MEDIABUNNY_SOURCE}>
          {MEDIABUNNY_SOURCE}
        </a>
      </section>

      <section className={section}>
        <h2 className="text-[17px] font-bold">Anton</h2>
        <p>SIL Open Font License 1.1 (OFL-1.1)</p>
        <pre className={full}>{notice('@fontsource/anton/LICENSE')}</pre>
      </section>

      <section className={section}>
        <h2 className="text-[17px] font-bold">React · Next.js · dnd kit</h2>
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
    </main>
  );
}
