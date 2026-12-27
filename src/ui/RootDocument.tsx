import '@fontsource/anton/latin-400.css';
import '../../app/globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { gtmSnippet, WEB_ANALYTICS_TOKEN } from '../config/analytics';
import { BRAND, DOMAIN } from '../config/brand';
import { dictionaries, LOCALE_PATH, type Locale } from '../i18n';

/** The language of a shared link's card, as Open Graph writes it. */
const OG_LOCALE: Record<Locale, string> = { 'zh-Hant': 'zh_TW', 'zh-Hans': 'zh_CN', en: 'en_US' };

/** What every document shares. Each language has its own root layout, so `<html lang>` is right in the file. */
export const metadataFor = (locale: Locale): Metadata => ({
  metadataBase: new URL(`https://${DOMAIN}`),
  title: BRAND,
  description: dictionaries[locale].tagline,
  // What a link shows when it is shared on Threads, Instagram or LINE: the top of the home page.
  openGraph: {
    type: 'website',
    siteName: BRAND,
    title: BRAND,
    description: dictionaries[locale].tagline,
    url: LOCALE_PATH[locale],
    locale: OG_LOCALE[locale],
    images: [{ url: `/og/${locale.toLowerCase()}.jpg`, width: 1200, height: 630, alt: BRAND }],
  },
  twitter: { card: 'summary_large_image' },
});

/** Tells a search engine which address is which language. For the home pages only: each names the others. */
export const homeMetadata = (locale: Locale): Metadata => ({
  title: `${dictionaries[locale].homeTitle} | ${BRAND}`,
  description: dictionaries[locale].homeDescription,
  alternates: {
    canonical: LOCALE_PATH[locale],
    languages: { ...LOCALE_PATH, 'x-default': '/' },
  },
});

/** The browser's own bars take the colour at the top of the sky. */
export const viewport: Viewport = { themeColor: '#0b2624' };

/** The headline's face of each script. Only this one is worth fetching ahead of the styles that ask for it. */
const HEADING_FONT: Record<Locale, string> = {
  'zh-Hant': '/fonts/wenkai-tc.woff2',
  'zh-Hans': '/fonts/wenkai-sc.woff2',
  // The same file as 繁中: it holds printable ASCII and what `en.ts` adds to it.
  en: '/fonts/wenkai-tc.woff2',
};

export default function RootDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  // Puts one link into the head. A `<link>` element here would be printed a second time.
  preload(HEADING_FONT[locale], { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <html lang={locale}>
      {/* oxlint-disable-next-line nextjs/no-head-element -- App Router root layout, where next/head does not work */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: gtmSnippet() }} />
      </head>
      <body className="bg-night font-sans text-cream antialiased">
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
