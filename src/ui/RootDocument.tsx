import '@fontsource/anton/latin-400.css';
import '../../app/globals.css';
import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { gtmSnippet, WEB_ANALYTICS_TOKEN } from '../config/analytics';
import type { Locale } from '../core/locales';

export { homeMetadata, metadataFor } from '../platform/metadata';

export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' };

export default function RootDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html lang={locale}>
      {/* oxlint-disable-next-line nextjs/no-head-element -- App Router root layout, where next/head does not work */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: gtmSnippet() }} />
      </head>
      <body className="bg-black font-sans text-kit-text antialiased">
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
