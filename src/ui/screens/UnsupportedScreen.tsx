import type { Dictionary } from '../../i18n';
import CopyLinkButton from '../CopyLinkButton';
import InAppBanner from '../InAppBanner';
import DuskPage from '../Dusk';

export default function UnsupportedScreen({ t }: { t: Dictionary }) {
  return (
    <DuskPage className="justify-center gap-4 px-5 pt-8 pb-40">
      {/* The banner brings its own side margin. There is nothing to "continue here" with. */}
      <div className="-mx-5 empty:hidden">
        <InAppBanner t={t} canStay={false} />
      </div>
      <h1 className="font-hand text-[30px] leading-tight font-medium text-balance">{t.unsupportedTitle}</h1>
      <p className="text-[15px] text-cream/86">{t.unsupportedBody}</p>
      <ul className="rounded-2xl bg-cream px-4 text-[15px] text-ink">
        {[t.supportedIos, t.supportedAndroid, t.supportedDesktop].map((browser) => (
          <li key={browser} className="border-b border-ink/12 py-3 last:border-b-0">
            {browser}
          </li>
        ))}
      </ul>
      <CopyLinkButton t={t} className="h-14 rounded-2xl bg-cream text-base font-semibold text-ink" />
    </DuskPage>
  );
}
