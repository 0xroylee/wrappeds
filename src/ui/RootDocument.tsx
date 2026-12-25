import '@fontsource/anton/latin-400.css';
import '../../app/globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WEB_ANALYTICS_TOKEN } from '../config/analytics';
import { BRAND, DOMAIN } from '../config/brand';
import { dictionaries, type Locale } from '../i18n';

/** What every document shares. Each language has its own root layout, so `<html lang>` is right in the file. */
export const metadataFor = (locale: Locale): Metadata => ({
  metadataBase: new URL(`https://${DOMAIN}`),
  title: BRAND,
  description: dictionaries[locale].tagline,
});

export default function RootDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html lang={locale}>
      <body className="bg-white font-sans text-black antialiased">
        {children}
        {WEB_ANALYTICS_TOKEN && (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: WEB_ANALYTICS_TOKEN })}
          />
        )}
      </body>
    </html>
  );
}
