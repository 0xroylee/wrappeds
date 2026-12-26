# Deploying Wrappeds

The site is a static export in `out/`, plus one small Cloudflare Worker (`worker/`) that serves `/api/count`.
The Worker is named `wrappeds`. Its settings are in `wrangler.jsonc` and the response headers are in
`public/_headers`. There are no secrets.

## Check before you deploy

```sh
bun install
bunx playwright install chromium webkit   # once
bun run verify                            # typecheck, build and end-to-end tests
bun run cf:dry                            # builds, then a dry run of a preview deploy
```

After you change `wrangler.jsonc`, run `bunx wrangler types worker/worker-configuration.d.ts` and commit the
result.

## Sign in

```sh
bunx wrangler login
bunx wrangler whoami    # check that this is the account you mean to deploy to
```

## Preview

```sh
bun run build && bunx wrangler deploy --name wrappeds-preview
```

The address is `https://wrappeds-preview.<your-subdomain>.workers.dev`. Wrangler prints it. A preview writes
to the same dataset as production, so videos made there are counted too.

To remove it: `bunx wrangler delete --name wrappeds-preview`.

## Production

```sh
bun run build && bunx wrangler deploy --domain wrappeds.com --domain www.wrappeds.com
```

These two flags attach the custom domains. The domains are not in `wrangler.jsonc`, so a preview deploy never
takes them. Use both flags on every production deploy. For your own copy, put your own domains there or leave
the flags out.

## Smoke check

```sh
BASE=https://wrappeds.com
for p in / /zh-cn /en /licenses /zh-cn/licenses /en/licenses /nope; do
  echo "$p $(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
curl -sI "$BASE/"
```

- The three home pages and the three licenses pages answer 200. `/nope` answers 404.
- The headers of `/` include those listed under `/*` in `public/_headers`.

Then make a video on a phone and save it.

## Roll back

```sh
bunx wrangler deployments list --name wrappeds
bunx wrangler rollback <version-id> --name wrappeds
```

Then run the smoke check again.

## Google Tag Manager

The container ID is in `src/config/analytics.ts`. The tag loads only on `wrappeds.com` and
`www.wrappeds.com`, so previews, local runs and tests send nothing to it.

## Export counts

`/api/count` writes one data point for each video made to the Analytics Engine dataset `wrappeds_exports`.
To read the counts, create a Cloudflare API token with **Account > Account Analytics > Read**. Keep it in your
shell, never in the repo.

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

| Column | Meaning |
|---|---|
| `blob1` | template |
| `blob2` | video width (`720`) |
| `blob3` | language |
| `double1` | photos in the video |

The address is public, so anyone can post to it. Read the numbers as a rough count.
