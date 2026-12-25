import { type CountPayload, LOCALES, TEMPLATE_IDS } from '../src/core/count';
import { MAX_PHOTOS, MIN_PHOTOS } from '../src/core/timeline';

const MAX_BODY_BYTES = 512;

const reply = (status: number, headers?: HeadersInit) => new Response(null, { status, headers });

function parse(text: string): CountPayload | null {
  let body: Partial<Record<keyof CountPayload, unknown>> | null;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  const { v, tpl, n, res, loc } = body;
  const valid =
    v === 1 &&
    TEMPLATE_IDS.some((id) => id === tpl) &&
    Number.isInteger(n) &&
    (n as number) >= MIN_PHOTOS &&
    (n as number) <= MAX_PHOTOS &&
    res === 720 &&
    LOCALES.some((locale) => locale === loc);
  return valid ? (body as CountPayload) : null;
}

/** Counts one export. Only the four fields below are stored: no address, no headers. */
export async function handleCount(request: Request, dataset: AnalyticsEngineDataset | undefined): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { allow: 'POST' });
  // The declared length turns a large body away unread; the real length is what counts.
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return reply(413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BODY_BYTES) return reply(413);
  const payload = parse(new TextDecoder().decode(bytes));
  if (!payload) return reply(400);

  const { tpl, res, loc, n } = payload;
  // Missing in a setup without Analytics Engine: answer the same and write nothing.
  dataset?.writeDataPoint({ blobs: [tpl, String(res), loc], doubles: [n], indexes: [tpl] });
  return reply(204);
}
