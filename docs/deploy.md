# Deploying Wrappeds

Nothing here has been run. **Every step marked "Needs approval" waits for the owner's approval words at that
time**, including every later deploy. Cloudflare facts were read from developers.cloudflare.com on 2026-12-25;
anything marked **UNVERIFIED** was not confirmed there.

What ships: the static site in `out/`, plus one small Worker (`worker/`) that serves `/api/count`. Worker name
`wrappeds`, Analytics Engine dataset `wrappeds_exports`, headers in `public/_headers`. There are no secrets.

## Before any deploy (local, no account)

```sh
bun install
bun run typecheck && bun run build && bun run e2e     # e2e serves out/, so build first
bun run cf:dry                                        # builds, then a dry run of the preview deploy
```

After changing `wrangler.jsonc`, run `bunx wrangler types worker/worker-configuration.d.ts` and commit the result.

## 1. Sign in (Needs approval)

```sh
bunx wrangler login
bunx wrangler whoami    # must show the owner's personal account
```

Undo: `bunx wrangler logout`.

## 2. Preview deploy (Needs approval)

```sh
bun run build && bunx wrangler deploy --name wrappeds-preview
```

- Address: `https://wrappeds-preview.<account-subdomain>.workers.dev`. Wrangler prints it. The account
  subdomain is shown under Workers & Pages in the dashboard. A first deploy on an account may ask you to choose
  one (**UNVERIFIED**).
- The preview writes to the same `wrappeds_exports` dataset as production, so test exports are counted there.
- Analytics Engine datasets need no manual setup. If the deploy asks to enable Analytics Engine for the account,
  enable it in the dashboard and deploy again (whether it asks is **UNVERIFIED**).

Undo: `bunx wrangler delete --name wrappeds-preview`.

## 3. Production deploy (Needs approval)

```sh
bun run build && bunx wrangler deploy
```

Creates the Worker `wrappeds`. Until the domain is attached it answers on
`https://wrappeds.<account-subdomain>.workers.dev`. Every video carries the `wrappeds.com` watermark, so do not
share the site publicly before the domain is owned (step 4).

Smoke check (`BASE` is the address above, or `https://wrappeds.com`). The POST writes one test data point.

```sh
curl -sI "$BASE/"        # 200, with x-frame-options: DENY
curl -sI "$BASE/zh-cn"   # 200
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$BASE/api/count" \
  -d '{"v":1,"tpl":"flash","n":12,"res":720,"loc":"zh-Hant"}'    # 204
```

Then the iPhone test in Safari and in Threads.

Roll back: `bunx wrangler deployments list`, then `bunx wrangler rollback <version-id> --message "rollback"`.

## 4. Buy wrappeds.com and attach it (Needs approval: it costs money)

1. Dashboard, **Register domains** page: search `wrappeds.com`, **Purchase**, choose the term, pay. Auto-renew
   is on by default. Assume the payment cannot be refunded (**UNVERIFIED**).
2. The domain becomes a zone in the same account.
3. **Workers & Pages** > `wrappeds` > **Settings** > **Domains & Routes** > **Add** > **Custom Domain** >
   `wrappeds.com`. Cloudflare creates the DNS record and certificate.
4. Run the smoke check against `https://wrappeds.com`.

Attach it in the dashboard, not with `routes` in `wrangler.jsonc`: a route in the config would also apply to the
`--name wrappeds-preview` deploy. That a later `wrangler deploy` leaves a dashboard-added domain in place is
**UNVERIFIED**; check the site after the first one.

Undo: remove the domain under **Domains & Routes**. Its certificate stays until deleted under **SSL/TLS** >
**Edge Certificates**. The registration itself is not undone; turn off auto-renew if it is not wanted.

## 5. Web Analytics (Needs approval: it changes the account, then a new deploy)

1. Dashboard, **Web Analytics** > **Add a site** > `wrappeds.com` > **Done**.
2. Under **Manage site**, choose **Enable with JS Snippet installation**. The default for a proxied site injects
   the script automatically; this app adds its own tag, so automatic injection would count twice.
3. Copy the token from the JS snippet into `src/config/analytics.ts` (`WEB_ANALYTICS_TOKEN`). The token is
   public. Check that the snippet still matches the tag in `app/layout.tsx` (`beacon.min.js` with
   `data-cf-beacon`); the docs do not print its format (**UNVERIFIED**).
4. Commit, then repeat step 3 (production deploy).

The preview will also carry the tag once the token is set. Undo: delete the site, clear the token, deploy again.

## 6. Daily exports per template (Needs approval: creates an API token)

Create a custom API token with **Account > Account Analytics > Read**. Keep it in the shell, never in the repo.

```sh
curl "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  --data "SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY, 'Asia/Taipei') AS day,
                 blob1 AS template,
                 SUM(_sample_interval) AS exports
          FROM wrappeds_exports
          WHERE timestamp > NOW() - INTERVAL '30' DAY
          GROUP BY day, template
          ORDER BY day DESC, exports DESC"
```

This query has not been run against a real dataset (**UNVERIFIED**).

| Column | Meaning |
|---|---|
| `blob1` | template |
| `blob2` | resolution (`720`) |
| `blob3` | language |
| `double1` | photos in the video |

Data is kept for three months. The free plan allows 100,000 data points a day, and Cloudflare says it does not
bill for Analytics Engine at present. The counter is a public address, so anyone can post to it: read the
numbers as a rough count.

Undo: delete the token under **My Profile** > **API Tokens**.
