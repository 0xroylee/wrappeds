# AGENTS.md

For anyone, person or coding agent, working on this repository. This file is the one place for the test policy.

## What this is

Wrappeds (https://wrappeds.com) turns 6 to 30 photos from a phone into a short 9:16 recap video, an MP4 made in the
browser. It is a static Next.js site with a small Cloudflare Worker that counts exports, and photos never leave the
phone.

## Branches and releases

- `develop` is the next release and the default branch. Work branches start from it and their pull requests go
  into it.
- `main` is what runs on https://wrappeds.com. A release is a pull request from `develop` into `main`.

## CI and deploys

The [verify workflow](.github/workflows/verify.yml) starts with lint, type checking and the build on Linux.

- Pull requests into `develop` or `main` stop after these checks.
- Pushes to `develop` deploy the successful build to the preview Worker.
- Pushes to `main` run the full end-to-end suite and deploy that build to wrappeds.com only if both browsers pass.
- Manual runs from the Actions tab run the full suite without deploying, or, with `webkit_references`, only remake
  the CI WebKit reference pictures.

The suite runs on five Apple silicon Macs: Chromium split into two shards and WebKit into three, with one test at a
time on a machine. Every shard has to pass before a deploy. A failed shard keeps its report and test results for 7 days. Nobody deploys production by hand, except to
roll back. See [docs/deploy.md](docs/deploy.md).

## Commands

| Command | What it does |
| --- | --- |
| `bun install` | Installs the packages. The first time, also `bunx playwright install chromium webkit`. |
| `bun run dev` | The development server. |
| `bun run lint` | Lints with oxlint (`.oxlintrc.json`). Errors fail it, warnings do not. |
| `bun run typecheck` | Type checks the site, the tests and the Worker. |
| `bun run build` | Builds the site into `out/`. |
| `bun run e2e` | The test suite. It tests what is in `out/`, so build first. |
| `bun run verify` | `lint`, `typecheck`, `build` and `e2e`, in that order. |
| `bun run cf:dry` | A dry run of the preview and the production deploy, of what is in `out/`. Nothing is uploaded. |
| `bun run guide` | Takes screen pictures into `artifacts/screens/`, and with `UPDATE_SCREENS=1` replaces those of `docs/iphone-test/`. Not a test. |
| `bun run fonts` | Remakes the web font subsets, after the words of a language change. |

## Testing rules

The rule for this project:

> never cover unit testing, we only do e2e real testing

Every test runs with Playwright against the built site, on both projects: `chromium` (Pixel 7) and `webkit`
(iPhone 13). They drive a real browser, except `api.pw.ts`, which calls the Worker with Playwright's HTTP client. Where
one engine is enough, the test is skipped on the other. There is no unit test runner and none is to be added. A test
does not import app code to call it. Reading a constant or a dictionary, to know what a page should say, is fine.

A test may write storage to set up a state, such as a video made with a retired template. It never reads storage to
check a result.

**Test** what a person does and what they get:

- choosing photos, editing, making the video, saving and sharing it;
- the videos made before;
- failures a real phone hits: no encoder, a stalled encoder, a full store, an in-app browser, a chunk that does not load;
- each template, read from the downloaded file;
- the pages in each language, and the counter over real HTTP.

**One language for the flows.** Making, sharing, history, editing, picking, effects, adjustments and projects are tested
in Traditional Chinese (`/zh-tw`) only. Each other language has one quick check in `languages.pw.ts`, with no video
export. Do not add a copy of a flow in another language.

**Do not test**:

- internals: how many bitmaps are open, leaked object URLs, storage keys, how damaged records are cleaned up, retry
  timing;
- how the code does something;
- looks and polish: focus rings, cursors, animations, contrast, layout at many sizes;
- static checks on files.

For a case in between: keep a test if it proves something a person does or gets (a screen, a file, a message, a choice
that works). Delete it if it proves how the code does it.

A fault a browser cannot be asked for is put into the browser's own API with `page.addInitScript`, and the test then
asserts what the person sees. A long wait the app makes on purpose, such as for a stalled encoder, may be shortened
the same way. Do not use `page.clock`: the export needs its own timers.

## Where tests go

| File in `e2e/` | What it covers |
| --- | --- |
| `tracer.pw.ts` | The shortest whole run: 6 photos to an MP4, with the right colours. |
| `pick.pw.ts` | Choosing photos: order, limits, bad and transparent files, preparing and cancel, a video of 30 photos, the home page inside Threads. |
| `edit.pw.ts` | Editing: templates, title, reorder, delete and undo, preview, leaving, and the home page's template stories. |
| `publish.pw.ts` | Making and cancelling the video, the colours of the file, saving and sharing it, in-app browsers, unsupported browsers, history. |
| `effects.pw.ts` | Each offered template, checked from the exported file, and that typed words and a deleted photo reach it. |
| `pages.pw.ts` | The Traditional Chinese pages, manifest, 404, licences, and the font subsets. |
| `languages.pw.ts` | One quick check of each other language, the language switch and choice, search listings and `llms.txt`. |
| `api.pw.ts` | The counter, as real HTTP against the Worker. |

`e2e/guide/` takes pictures for people and is not part of the suite.

## How to run

- `E2E_PORT` sets the port (4317 without it), so two checkouts can each have a server.
- Never run two full suites at the same time: the WebKit exports time out. Look first with
  `pgrep -fl "bin/playwright test"`.
- With `CI` set, `test.only` fails the run, no reference picture is written, a failure leaves a trace and a
  screenshot, and an assertion waits up to 15 seconds instead of 5.
- Tests may run in any order and on different machines (`fullyParallel`, for the shards), so each one sets up all it
  needs. `workers` stays 1: two exports at once on one machine time out.
- While working, run one file: `bunx playwright test e2e/edit.pw.ts`.
- Before merging, run the whole suite: `bun run verify`.

## Fixtures

The photos are drawn in the page by `e2e/fixtures/photos.ts`, so no photo is committed: flat colours with a big number.
`makePhotos` takes a list of sizes and colours (`png: true` gives a transparent picture with a disc), `makeMany` gives
any count, and `EIGHT` is eight photos of eight colours. `pickPhotos` chooses them through the button, as a person does.
Use `SMALL`, the same pictures at a quarter of the size, unless the size of a photo matters to the test.

To add a case: put it in the file for its flow, pick the photos with these helpers, act through what is on screen, and
assert what the person gets.

## Effect references

`e2e/effects.pw.ts` compares fixed frames of each downloaded video, scaled to 180×320, with the pictures in
`e2e/effects.pw.ts-snapshots/`. There is one set for Chromium, used everywhere, and two for WebKit:
`*-webkit-darwin.png` for a developer's Mac and `*-webkit-ci-darwin.png` for the CI Mac (chosen when `CI` is set), which
draws edges a little differently. The test fixes the random seed of a new video, so that the
same photos give the same picture. The references were made on macOS, and only macOS can check them.

They change when a template is meant to look different, and also with the watermark, the default title and subtitle,
the year, the fonts or the fixture photos. Then:

```sh
bun run build
bunx playwright test e2e/effects.pw.ts --update-snapshots
```

When an effect changes, both WebKit sets must be remade: the local one with the command above, the CI one on the CI
machine, from the pushed branch:

```sh
gh workflow run verify.yml --ref <branch> -f webkit_references=true
gh run download <run-id> -n webkit-ci-references -D <empty folder>
```

The job commits nothing. Accept a CI set only after comparing each picture with the local WebKit picture of the same
frame: the number and share of pixels that differ at the test's `threshold` must be small, on edges only, with the same
content. A picture that differs in more than 2% of its pixels, or shows something else, is a bug to look into.

A person must look at every new picture before it is committed. A failing comparison after a change that was not meant
to alter the video is a bug: do not update the references to make it pass.

After a macOS or Playwright update the browsers can draw and encode a little differently, with no change to the site.
Run the tests again, look at the difference pictures of those that fail, and update the references only when the
pictures are the same to the eye.

The same file holds each template's limits (length, blank frames, longest still picture). They were measured on the
exported files, so change one only when the template is meant to change.

## Checks a machine cannot do

Do these on a real iPhone before a launch:

- the system photo picker, with HEIC and Live Photos;
- the real share sheet and «儲存影片»;
- the Threads and Instagram in-app browsers;
- the video plays well with sound off;
- memory with 30 big photos: the page neither crashes nor reloads.

`docs/iphone-test.md` walks through them. It was written for the earlier templates.
