import type { Metadata } from 'next';
import { dictionaries } from '../../src/i18n';
import Home from '../../src/ui/Home';

export const metadata: Metadata = { description: dictionaries['zh-Hans'].tagline };

export default function Page() {
  return <Home locale="zh-Hans" />;
}
