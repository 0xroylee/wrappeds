import type { Dictionary } from '../../i18n';
import CopyLinkButton from '../CopyLinkButton';
import type { Failure } from '../editor-state';

const ROW = 'focus-inset h-12 border-t border-ink/15 text-[15px]';

export default function FailedAlert({
  t,
  failure,
  onRetry,
  onClose,
}: {
  t: Dictionary;
  failure: Failure;
  onRetry: () => void;
  onClose: () => void;
}) {
  const body = { error: t.failedError, stalled: t.failedStalled, restart: t.failedRestart }[failure];
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/55 px-11">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="failed-title"
        aria-describedby="failed-body"
        className="alert flex w-full max-w-75 flex-col overflow-hidden rounded-[14px] bg-cream text-center text-ink shadow-2xl"
      >
        <div className="px-5 pt-6 pb-5">
          <h2 id="failed-title" className="font-hand text-xl font-medium">
            {t.failedTitle}
          </h2>
          <p id="failed-body" className="mt-2 text-sm leading-normal text-pretty text-ink-2">
            {body}
          </p>
        </div>
        <button type="button" onClick={onRetry} className={`${ROW} font-bold`}>
          {t.retry}
        </button>
        <CopyLinkButton t={t} className={ROW} />
        <button type="button" onClick={onClose} className={ROW}>
          {t.close}
        </button>
      </div>
    </div>
  );
}
