import { request as httpRequest } from 'node:http';
import { type APIRequestContext, expect, test } from '@playwright/test';

/** The real Worker and asset rules, as `wrangler dev` serves them. */
const VALID = { v: 1, tpl: 'flash', n: 12, res: 720, loc: 'zh-Hant' };

const count = async (request: APIRequestContext, data: string) =>
  (await request.post('/api/count', { headers: { 'content-type': 'text/plain' }, data })).status();

test('counts a well-formed export', async ({ request }) => {
  expect(await count(request, JSON.stringify(VALID))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, tpl: 'months', n: 6, loc: 'zh-Hans' }))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, n: 30 }))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, tpl: 'nest', loc: 'en' }))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, tpl: 'pairs', loc: 'ja' }))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, tpl: 'timeline', n: 187 }))).toBe(204);
  expect(await count(request, JSON.stringify({ ...VALID, tpl: 'timeline', n: 188 }))).toBe(400);
});

test('refuses other methods', async ({ request }) => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const response = await request.fetch('/api/count', { method });
    expect(response.status(), method).toBe(405);
    expect(response.headers().allow).toBe('POST');
  }
});

test('refuses a body over 512 bytes', async ({ request }) => {
  const padded = (bytes: number) => JSON.stringify(VALID).padEnd(bytes, ' ');
  expect(await count(request, padded(512))).toBe(204);
  expect(await count(request, padded(513))).toBe(413);
});

/**
 * Posts with no declared length, one chunk at a time, and gives the status. With `end` false the body is never
 * finished, so only a server that stops at its limit can answer.
 */
const chunked = (baseURL: string, chunks: string[], end: boolean) =>
  new Promise<number>((resolve, reject) => {
    const request = httpRequest(new URL('/api/count', baseURL), { method: 'POST' }, (response) => {
      resolve(response.statusCode!);
      request.destroy();
    });
    request.on('error', reject);
    for (const chunk of chunks) request.write(chunk);
    if (end) request.end();
  });

test('counts a chunked body by what arrives, and stops at the limit', async ({ baseURL }) => {
  test.setTimeout(20_000);
  const body = JSON.stringify(VALID);
  expect(await chunked(baseURL!, [body.slice(0, 10), body.slice(10)], true)).toBe(204);
  expect(await chunked(baseURL!, [body, ' '.repeat(600)], true)).toBe(413);
  expect(await chunked(baseURL!, [body, ' '.repeat(600)], false)).toBe(413);
});

test('refuses anything that is not the payload', async ({ request }) => {
  const bad = [
    '',
    'not json',
    'null',
    '[]',
    ...[
      { v: 2 },
      { tpl: 'collage' },
      { tpl: undefined },
      { n: 5 },
      { n: 31 },
      { n: 12.5 },
      { n: '12' },
      { res: 1080 },
      { loc: 'fr' },
      { name: 'me' },
      { extra: null },
    ].map((change) => JSON.stringify({ ...VALID, ...change })),
  ];
  for (const body of bad) expect(await count(request, body), body).toBe(400);
});

test('serves pages and the 404 page beside the counter', async ({ request }) => {
  expect((await request.get('/zh-cn')).status()).toBe(200);
  for (const path of ['/nope', '/api/nope']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toContain('找不到這個頁面');
  }
});

test('sends the security headers, and caches hashed files for good', async ({ request }) => {
  const page = await request.get('/');
  expect(page.headers()).toMatchObject({
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'x-frame-options': 'DENY',
  });
  const script = (await page.text()).match(/\/_next\/static\/[^"]+\.js/)![0];
  expect((await request.get(script)).headers()['cache-control']).toBe('public, max-age=31536000, immutable');
});
