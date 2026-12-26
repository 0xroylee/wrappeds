import type { Metadata } from 'next';
import { BRAND } from '../src/config/brand';
import { dictionaries, LOCALE_PATH } from '../src/i18n';
import DuskPage from '../src/ui/Dusk';
import RootDocument, { metadataFor } from '../src/ui/RootDocument';

export const metadata: Metadata = metadataFor('zh-Hant');
export { viewport } from '../src/ui/RootDocument';

/** One static page answers every unknown address, so it speaks all three languages. */
export default function NotFound() {
  return (
    <RootDocument locale="zh-Hant">
      <main>
        <DuskPage className="justify-center px-5 pt-8 pb-40 text-center">
          <p className="pb-5 font-serif text-[104px] leading-none italic">
            4<span className="text-accent">0</span>4
          </p>
          {(['zh-Hant', 'zh-Hans', 'en'] as const).map((locale) => (
            <section key={locale} lang={locale} className="border-t border-cream/25 py-5">
              <p className="pb-4 font-hand text-xl">{dictionaries[locale].notFound}</p>
              <a
                href={LOCALE_PATH[locale]}
                className="flex h-14 items-center justify-center rounded-2xl bg-cream text-base font-semibold text-ink hover:bg-cream-hi"
              >
                {dictionaries[locale].backHome.replace('{brand}', BRAND)}
              </a>
            </section>
          ))}
        </DuskPage>
      </main>
    </RootDocument>
  );
}
