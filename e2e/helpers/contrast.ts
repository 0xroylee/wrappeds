import { expect, type Page } from '@playwright/test';

/** One element's own words, as measured against what is really drawn behind them. */
export type Measured = {
  words: string;
  /** The contrast that 95% of the pixels behind the words reach or pass. */
  ratio: number;
  /** What WCAG AA asks of text of this size. */
  needed: number;
  /** The words sit on one of the two tall flower drawings at the sides of a dusk page. */
  amongFlowers: boolean;
};

type Box = { x: number; y: number; width: number; height: number };

/** Every picture the page holds is loaded, the lazy ones too, every font, and nothing is still fading in. */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager';
    await document.fonts.ready;
    const ending = document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(ending.map((animation) => animation.finished.catch(() => {})));
  });
  await expect
    .poll(() => page.evaluate(() => [...document.images].filter((i) => i.checkVisibility()).every((i) => i.complete)))
    .toBe(true);
}

/** Holds the finished video on a frame past its opening card. Seeks there: playing that far takes its own time. */
export const stillVideo = (page: Page) =>
  page.locator('video').evaluate(async (video: HTMLVideoElement) => {
    const next = (name: string) => new Promise((resolve) => video.addEventListener(name, resolve, { once: true }));
    video.pause();
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) await next('loadedmetadata');
    const seeked = next('seeked');
    video.currentTime = 2;
    await seeked;
  });

/**
 * The WCAG contrast of every piece of text on the screen, found by walking the page rather than listed by hand.
 * The words are hidden, the screen is photographed, and each pixel under each line is compared with the text
 * colour. Left out: what only decorates (`aria-hidden`, drawings) and disabled controls, which WCAG exempts.
 */
export async function textContrast(page: Page, root = 'body'): Promise<Measured[]> {
  await settle(page);
  // `root` is the dialog, where one is in front.
  const count = await page.evaluate((root) => {
    for (const old of document.querySelectorAll('[data-contrast]')) old.removeAttribute('data-contrast');
    let count = 0;
    const walker = document.createTreeWalker(document.querySelector(root)!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      if (!node.textContent!.trim() || element.hasAttribute('data-contrast')) continue;
      if (element.closest('[aria-hidden="true"], svg, script, style, :disabled, next-route-announcer')) continue;
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      element.setAttribute('data-contrast', String(count++));
    }
    return count;
  }, root);

  const pending = new Set(Array.from({ length: count }, (_, i) => i));
  const measured: Measured[] = [];
  while (pending.size > 0) {
    const [first] = pending;
    await page.evaluate(async (id) => {
      document.querySelector(`[data-contrast="${id}"]`)!.scrollIntoView({ block: 'center', inline: 'center' });
      // The page answers a scroll a frame later, the home page with the backdrop under its pick button.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, first!);
    const found = await page.evaluate(
      ({ ids, first }) => {
        const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const flowers = [...document.querySelectorAll('.meadow .left, .meadow .right')].map((e) => e.getBoundingClientRect());

        // The home page's backdrop hides words and takes no tap, so a hit test cannot see it.
        const cover = document.querySelector('[data-testid="pick-backdrop"]');
        const covered = cover?.checkVisibility({ visibilityProperty: true }) ? cover.getBoundingClientRect() : null;

        /** The boxes of the element's own lines that are on screen and not under anything. */
        const linesOf = (element: Element) => {
          const all: DOMRect[] = [];
          for (const node of element.childNodes) {
            if (node.nodeType !== Node.TEXT_NODE || !node.textContent!.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            all.push(...range.getClientRects());
          }
          const shown = all.filter((r) => {
            if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return false;
            for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
              const clip = parent.getBoundingClientRect();
              const clips = getComputedStyle(parent).overflow !== 'visible';
              if (clips && (r.left < clip.left - 1 || r.right > clip.right + 1 || r.top < clip.top - 1 || r.bottom > clip.bottom + 1)) {
                return false;
              }
              // A dialog is in the top layer: what is around it in the document does not cut it.
              if (parent.tagName === 'DIALOG') break;
            }
            if (covered && r.bottom > covered.top && !element.closest('.pick-bar, dialog')) return false;
            // A hit test goes through what takes no pointer, so it cannot say whether such words are covered.
            if (getComputedStyle(element).pointerEvents === 'none') return true;
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !hit || element.contains(hit) || hit.contains(element);
          });
          return { all, shown };
        };

        /** Whether the words have a solid surface of their own under them, a button or a card. */
        const onSurface = (element: Element) => {
          for (let node: Element | null = element; node && !node.matches('.dusk, body'); node = node.parentElement) {
            paint.clearRect(0, 0, 1, 1);
            paint.fillStyle = getComputedStyle(node).backgroundColor;
            paint.fillRect(0, 0, 1, 1);
            if (paint.getImageData(0, 0, 1, 1).data[3]! > 230) return true;
          }
          return false;
        };

        return ids.flatMap((id) => {
          const element = document.querySelector<HTMLElement>(`[data-contrast="${id}"]`)!;
          const { all, shown } = linesOf(element);
          // Others wait until they are wholly on screen. The one scrolled to is measured by what shows of it.
          if (id !== first && (shown.length === 0 || shown.length < all.length)) return [];
          const style = getComputedStyle(element);
          // Whatever way the colour is written, a canvas turns it into sRGB.
          paint.clearRect(0, 0, 1, 1);
          paint.fillStyle = style.color;
          paint.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
          let alpha = a! / 255;
          for (let node: Element | null = element; node; node = node.parentElement) {
            alpha *= Number(getComputedStyle(node).opacity);
          }
          const size = parseFloat(style.fontSize);
          return [
            {
              id,
              words: element.textContent!.trim().slice(0, 24),
              needed: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5,
              colour: [r!, g!, b!, alpha] as const,
              boxes: shown.map(({ x, y, width, height }) => ({ x, y, width, height })),
              // A dialog or a solid surface lies in front of the flowers, not among them.
              amongFlowers:
                !element.closest('dialog') &&
                !onSurface(element) &&
                shown.some((line) =>
                  flowers.some((f) => line.left < f.right && line.right > f.left && line.top < f.bottom && line.bottom > f.top),
                ),
            },
          ];
        });
      },
      { ids: [...pending], first: first! },
    );

    const hide = await page.addStyleTag({
      content: `*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important;
        text-shadow: none !important; text-decoration-color: transparent !important; transition: none !important; }`,
    });
    const shot = (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64');
    await hide.evaluate((style) => (style as Element).remove());

    const ratios = await ratiosIn(page, shot, found);
    found.forEach(({ id, words, needed, amongFlowers }, i) => {
      pending.delete(id);
      measured.push({ words, needed, amongFlowers, ratio: ratios[i]! });
    });
  }
  return measured;
}

/** For each set of boxes of the screenshot, the contrast of its colour that 95% of the pixels reach or pass. */
function ratiosIn(page: Page, shot: string, texts: { colour: readonly [number, number, number, number]; boxes: Box[] }[]) {
  return page.evaluate(
    async ({ shot, texts }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(image, 0, 0);
      const linear = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      const luminance = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      return texts.map(({ colour: [fr, fg, fb, alpha], boxes }) => {
        const ratios: number[] = [];
        for (const { x, y, width, height } of boxes) {
          const left = Math.max(0, Math.floor(x));
          const top = Math.max(0, Math.floor(y));
          const w = Math.min(image.width, Math.ceil(x + width)) - left;
          const h = Math.min(image.height, Math.ceil(y + height)) - top;
          if (w <= 0 || h <= 0) continue;
          const { data } = ctx.getImageData(left, top, w, h);
          for (let i = 0; i < data.length; i += 4) {
            const [br, bg, bb] = [data[i]!, data[i + 1]!, data[i + 2]!];
            const over = (f: number, b: number) => f * alpha + b * (1 - alpha);
            const text = luminance(over(fr, br), over(fg, bg), over(fb, bb));
            const back = luminance(br, bg, bb);
            ratios.push((Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05));
          }
        }
        ratios.sort((a, b) => a - b);
        // Nothing to measure fails.
        return ratios[Math.floor(ratios.length * 0.05)] ?? 0;
      });
    },
    { shot, texts },
  );
}
