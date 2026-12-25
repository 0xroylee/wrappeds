import { COUNT_PATH, type CountPayload } from '../core/count';

/** Tells the Worker one video was made. It never throws and nothing waits for it. */
export function reportExport(report: Pick<CountPayload, 'tpl' | 'n' | 'loc'>): void {
  const payload: CountPayload = { v: 1, res: 720, ...report };
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon(COUNT_PATH, body)) return;
  } catch {
    // Some browsers block or lack beacons.
  }
  try {
    void fetch(COUNT_PATH, { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {
    // A lost count is fine.
  }
}
