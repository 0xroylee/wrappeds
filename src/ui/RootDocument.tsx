import '@fontsource/anton/latin-400.css';
import '../../app/globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { gtmSnippet, WEB_ANALYTICS_TOKEN } from '../config/analytics';
import { BRAND, DOMAIN } from '../config/brand';
import { dictionaries, type Locale } from '../i18n';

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
    url: locale === 'zh-Hans' ? '/zh-cn' : '/',
    locale: locale === 'zh-Hans' ? 'zh_CN' : 'zh_TW',
    images: [{ url: `/og/${locale.toLowerCase()}.jpg`, width: 1200, height: 630, alt: BRAND }],
  },
  twitter: { card: 'summary_large_image' },
});

/** The browser's own bars take the colour at the top of the sky. */
export const viewport: Viewport = { themeColor: '#0b2624' };

/** The headline's face of each script. Only this one is worth fetching ahead of the styles that ask for it. */
const HEADING_FONT: Record<Locale, string> = { 'zh-Hant': '/fonts/wenkai-tc.woff2', 'zh-Hans': '/fonts/wenkai-sc.woff2' };

export default function RootDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  // Puts one link into the head. A `<link>` element here would be printed a second time.
  preload(HEADING_FONT[locale], { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <html lang={locale}>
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
