import type { Metadata } from 'next';
import { dictionaries } from '../../src/i18n';
import AppShell from '../../src/ui/AppShell';

export const metadata: Metadata = {
  description: dictionaries['zh-Hans'].tagline,
  manifest: '/zh-cn.webmanifest',
};

export default function Page() {
  return <AppShell locale="zh-Hans" />;
}
