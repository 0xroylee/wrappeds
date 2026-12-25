import '@fontsource/anton/latin-400.css';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WEB_ANALYTICS_TOKEN } from '../src/config/analytics';
import { BRAND, DOMAIN } from '../src/config/brand';
import { dictionaries } from '../src/i18n';

export const metadata: Metadata = {
  metadataBase: new URL(`https://${DOMAIN}`),
  title: BRAND,
  description: dictionaries['zh-Hant'].tagline,
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant">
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
