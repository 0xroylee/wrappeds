import { type CountPayload, TEMPLATE_IDS } from '../src/core/count';
import { LOCALES } from '../src/core/locales';
import { EXPORT_SIZE } from '../src/core/export-size';
import { mediaLimit, MIN_PHOTOS } from '../src/core/timeline';

const MAX_BODY_BYTES = 512;

/** `v`, `tpl`, `n`, `res` and `loc`. */
const FIELDS = 5;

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
    // With all five checked below, this refuses any other key.
    Object.keys(body).length === FIELDS &&
    v === 1 &&
    typeof tpl === 'string' &&
    TEMPLATE_IDS.some((id) => id === tpl) &&
    Number.isInteger(n) &&
    (n as number) >= MIN_PHOTOS &&
    (n as number) <= mediaLimit(tpl) &&
    res === EXPORT_SIZE.width &&
    LOCALES.some((locale) => locale === loc);
  return valid ? (body as CountPayload) : null;
}

/** The body as text, or `null` as soon as it passes the limit: the rest is never read. */
async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Counts one export. Only the four fields below are stored: no address, no headers. */
export async function handleCount(request: Request, dataset: AnalyticsEngineDataset | undefined): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { allow: 'POST' });
  // The declared length turns a large body away unread. A chunked body declares none, so it is counted as it comes.
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return reply(413);
  const text = await readCapped(request);
  if (text === null) return reply(413);
  const payload = parse(text);
  if (!payload) return reply(400);

  const { tpl, res, loc, n } = payload;
  // Missing in a setup without Analytics Engine: answer the same and write nothing.
  dataset?.writeDataPoint({ blobs: [tpl, String(res), loc], doubles: [n], indexes: [tpl] });
  return reply(204);
}
