'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import type { Locale } from '../i18n';

const EditorApp = dynamic(() => import('./EditorApp'), { ssr: false });

export default function AppShell({ locale }: { locale: Locale }) {
  // The root layout is shared, so the /zh-cn document language is set here.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <EditorApp locale={locale} />;
}
