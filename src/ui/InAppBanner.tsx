import { useEffect, useState } from 'react';
import type { Dictionary } from '../i18n';
import { detectInApp, type InApp, lineExternalUrl } from '../platform/env';
import CopyLinkButton from './CopyLinkButton';
import Icon from './Icon';

/** The names people know the apps by; two of them differ between the scripts. */
const appName = (app: InApp, t: Dictionary) =>
  ({
    threads: 'Threads',
    instagram: 'Instagram',
    facebook: 'Facebook',
    line: 'LINE',
    wechat: t.appWechat,
    xiaohongshu: t.appXiaohongshu,
    tiktok: 'TikTok',
  })[app];

/** Inside another app's browser the video may not save, so say how to leave. The flow stays usable. */
export default function InAppBanner({
  t,
  canStay = true,
  note,
}: {
  t: Dictionary;
  canStay?: boolean;
  /** What else leaving would mean on this screen. */
  note?: string;
}) {
  const [found, setFound] = useState<{ app: InApp; href: string } | null>(null);
  useEffect(() => {
    const app = detectInApp(navigator.userAgent);
    if (app) setFound({ app, href: location.href });
  }, []);
  if (!found) return null;

  const button = 'flex h-11 items-center rounded-full px-4 text-sm font-semibold';
  return (
    <aside data-testid="in-app-banner" className="mx-4 mt-4 rounded-2xl bg-fill p-4">
      <p className="flex items-center gap-2 text-[15px] font-bold">
        <Icon name="info" className="size-5" />
        {t.inAppTitle.replace('{app}', appName(found.app, t))}
      </p>
      {/* UNVERIFIED: each app's real menu wording needs a check on a phone, so the steps stay neutral. */}
      <p className="pt-1.5 text-sm leading-relaxed text-neutral-700">{t.inAppSteps}</p>
      {note && <p className="pt-1.5 text-sm leading-relaxed font-semibold">{note}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-3">
        {found.app === 'line' && (
          <a href={lineExternalUrl(found.href)} className={`${button} bg-black text-white`}>
            {t.inAppOpenExternal}
          </a>
        )}
        <CopyLinkButton t={t} className={`${button} border border-neutral-200 bg-white`} />
        {canStay && (
          <button type="button" className={button} onClick={() => setFound(null)}>
            {t.inAppStay}
          </button>
        )}
      </div>
    </aside>
  );
}
