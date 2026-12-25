import { BRAND } from '../config/brand';
import { dictionaries, type Locale } from '../i18n';
import AppShell from './AppShell';

export default function Home({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  return (
    <main lang={locale} className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-5xl">{BRAND}</h1>
        <p>{t.tagline}</p>
        <p className="text-sm text-neutral-400">{t.privacy}</p>
      </header>
      <AppShell locale={locale} />
    </main>
  );
}
