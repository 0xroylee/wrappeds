import type { Metadata } from 'next';
import { BRAND } from '../src/config/brand';
import { dictionaries, LOCALE_PATH } from '../src/i18n';
import RootDocument, { metadataFor } from '../src/ui/RootDocument';

export const metadata: Metadata = metadataFor('zh-Hant');

/** One static page answers every unknown address, so it speaks both scripts. */
export default function NotFound() {
  return (
    <RootDocument locale="zh-Hant">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 text-center">
        <p className="pb-6 font-display text-7xl">
          4<span className="text-accent">0</span>4
        </p>
        {(['zh-Hant', 'zh-Hans'] as const).map((locale) => (
          <section key={locale} lang={locale} className="border-t border-neutral-200 py-5">
            <p className="pb-4 text-[17px] font-bold">{dictionaries[locale].notFound}</p>
            <a
              href={LOCALE_PATH[locale]}
              className="flex h-13 items-center justify-center rounded-full bg-black text-base font-semibold text-white"
            >
              {dictionaries[locale].backHome.replace('{brand}', BRAND)}
            </a>
          </section>
        ))}
      </main>
    </RootDocument>
  );
}
