import type { Dictionary } from '../../i18n';
import type { UnsupportedReason } from '../../media/exporter';
import CopyLinkButton from '../CopyLinkButton';
import InAppBanner from '../InAppBanner';

const BUTTON = 'h-13 rounded-full bg-black text-base font-semibold text-white';

/** In place of the whole page: this browser cannot make the video, or the page did not load all of itself. */
export default function UnsupportedScreen({ t, reason }: { t: Dictionary; reason: UnsupportedReason }) {
  const loadFailed = reason === 'load-failed';
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4">
      {/* The banner brings its own side margin. There is nothing to "continue here" with. */}
      <div className="-mx-4 empty:hidden">
        <InAppBanner t={t} canStay={false} />
      </div>
      <h1 className="text-[30px] leading-tight font-extrabold tracking-tight text-balance">
        {loadFailed ? t.loadFailedTitle : t.unsupportedTitle}
      </h1>
      {loadFailed ? (
        <button type="button" onClick={() => location.reload()} className={BUTTON}>
          {t.reload}
        </button>
      ) : (
        <>
          <p className="text-[15px] text-neutral-500">{t.unsupportedBody}</p>
          <ul className="border-t border-neutral-200 text-[15px]">
            {[t.supportedIos, t.supportedAndroid, t.supportedDesktop].map((browser) => (
              <li key={browser} className="border-b border-neutral-200 py-3">
                {browser}
              </li>
            ))}
          </ul>
          <CopyLinkButton t={t} className={BUTTON} />
        </>
      )}
    </div>
  );
}
