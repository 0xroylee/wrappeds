# Deploying Wrappeds

The site is a static export in `out/`, plus one small Cloudflare Worker (`worker/`) that serves `/api/count`.
Its settings are in `wrangler.jsonc` and the response headers are in `public/_headers`.

| | Preview | Production |
|---|---|---|
| Branch | `develop` | `main` |
| Worker | `wrappeds-preview` | `wrappeds` |
| Address | `https://wrappeds-preview.<your-subdomain>.workers.dev` | `wrappeds.com`, `www.wrappeds.com` |
| Count dataset | `wrappeds_exports_preview` | `wrappeds_exports` |
| Command | `bunx wrangler deploy` | `bunx wrangler deploy --env production` |

The top level of `wrangler.jsonc` is the preview, so a deploy that names no environment cannot reach production.
The production domains are in the file, under `env.production`. For your own copy, put your own domains there.

## How a deploy happens

The [verify workflow](../.github/workflows/verify.yml) runs lint, type checking and the build on Linux.
Pull requests into `develop` or `main` stop there. Pushes and manual runs upload the build for the next jobs.

| Event | What happens after a successful build |
|---|---|
| Push to `develop` | Deploy the build to preview. |
| Push to `main` | Run Chromium and WebKit on macOS. Deploy the same build to production only if both pass. |
| Manual run from the Actions tab | Run both browser suites without deploying. With `webkit_references`, only remake the CI WebKit reference pictures (see [AGENTS.md](../AGENTS.md)). |

Each deploy uses the short commit SHA as its message. A run whose commit is no longer the head of its branch
does not deploy. After a production deploy the run checks that `/`, `/zh-tw`, `/zh-cn`, `/en` and `/ja`
answer 200, `/nope` answers 404 and HSTS is set.

Do not deploy production by hand, except to roll back.

## GitHub setup

Two environments, `preview` and `production`, each with these secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Without a token the deploy job prints a notice and succeeds without deploying. Limit the `preview` environment to
the `develop` branch and `production` to `main`.

Give the token no more than this:

- **Account > Workers Scripts > Edit**, for the account;
- **Zone > Workers Routes > Edit**, for the `wrappeds.com` zone only, which the production domains need;
- **Zone > Zone > Read** for that zone, only if Wrangler says it needs it.

## Check without deploying

```sh
bun install
bunx playwright install chromium webkit   # once
bun run verify                            # lint, type check, build and end-to-end tests
bun run cf:dry                            # a dry run of both deploys, of the build in out/
```

After you change `wrangler.jsonc`, run `bunx wrangler types worker/worker-configuration.d.ts` and commit the
result.

## Deploy a preview by hand

```sh
bunx wrangler login
bunx wrangler whoami    # check that this is the account you mean to deploy to
bun run build && bunx wrangler deploy
```

The next push to `develop` replaces it. To remove the preview: `bunx wrangler delete`.

## Smoke check

```sh
BASE=https://wrappeds.com
for p in / /zh-tw /zh-cn /en /ja /licenses /zh-tw/licenses /zh-cn/licenses /en/licenses /ja/licenses /nope; do
  echo "$p $(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"
done
curl -sI "$BASE/"
```

- The language selector at `/`, the four home pages and their licenses pages all answer 200. The old `/licenses` address still serves Traditional Chinese. `/nope` answers 404.
- The headers of `/` include those listed under `/*` in `public/_headers`.

Open `/` in a browser and check that it follows the browser language. Pick another language from the globe menu and reopen `/` to check that it remembers. Then make a video on a phone and save it.

## Roll back

```sh
bunx wrangler deployments list --env production
bunx wrangler rollback <version-id> --env production
```

Then run the smoke check again, and revert the change in Git, or the next push to `main` deploys it again.

## Google Tag Manager

The container ID is in `src/config/analytics.ts`. The tag loads only on `wrappeds.com` and
`www.wrappeds.com`, so previews, local runs and tests send nothing to it.

## Export counts

`/api/count` writes one data point for each video made to an Analytics Engine dataset: `wrappeds_exports` for
production. Videos made on a preview go to `wrappeds_exports_preview`.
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
