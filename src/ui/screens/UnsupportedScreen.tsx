import type { Dictionary } from '../../i18n';
import CopyLinkButton from '../CopyLinkButton';
import InAppBanner from '../InAppBanner';

export default function UnsupportedScreen({ t }: { t: Dictionary }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4">
      {/* The banner brings its own side margin. There is nothing to "continue here" with. */}
      <div className="-mx-4 empty:hidden">
        <InAppBanner t={t} canStay={false} />
      </div>
      <h1 className="text-[30px] leading-tight font-extrabold tracking-tight text-balance">{t.unsupportedTitle}</h1>
      <p className="text-[15px] text-neutral-500">{t.unsupportedBody}</p>
      <ul className="border-t border-neutral-200 text-[15px]">
        {[t.supportedIos, t.supportedAndroid, t.supportedDesktop].map((browser) => (
          <li key={browser} className="border-b border-neutral-200 py-3">
            {browser}
          </li>
        ))}
      </ul>
      <CopyLinkButton t={t} className="h-13 rounded-full bg-black text-base font-semibold text-white" />
    </div>
  );
}
