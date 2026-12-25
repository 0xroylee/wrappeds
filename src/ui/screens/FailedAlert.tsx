import type { Dictionary } from '../../i18n';
import AlertDialog, { ALERT_ROW } from '../AlertDialog';
import CopyLinkButton from '../CopyLinkButton';
import type { Failure } from '../editor-state';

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
    <AlertDialog title={t.failedTitle} body={body} onCancel={onClose}>
      <button type="button" onClick={onRetry} className={`${ALERT_ROW} font-bold`}>
        {t.retry}
      </button>
      <CopyLinkButton t={t} className={ALERT_ROW} />
      <button type="button" onClick={onClose} className={ALERT_ROW}>
        {t.close}
      </button>
    </AlertDialog>
  );
}
