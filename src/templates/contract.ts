import type { TEMPLATE_IDS } from '../core/count';
import type { Locale } from '../i18n';

/** Logical drawing space. Templates draw in these units; the compositor scales to the output size. */
export const STAGE = { width: 1080, height: 1920 } as const;

export type PhotoId = string;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
/** S: at most 480 px on the long edge. L: at most 1600 px. */
export type Tier = 'S' | 'L';
export type AssetReq = { id: PhotoId; tier: Tier };
export type AssetLookup = (id: PhotoId, tier: Tier) => CanvasImageSource;
export interface AssetProvider {
  ensure(reqs: readonly AssetReq[], signal?: AbortSignal): Promise<AssetLookup>;
  /** Starts loading what a coming frame needs. */
  prefetch?(reqs: readonly AssetReq[]): void;
}

export type ScenePhoto = { id: PhotoId; aspect: number; caption: string; takenAt: number | null };

export type Scene = {
  templateId: TemplateId;
  title: string;
  subtitle: string;
  photos: readonly ScenePhoto[];
  seed: number;
  locale: Locale;
  strings: { outro: string; months: readonly string[] };
  fontStack: string;
};

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * `assetsAt` and `draw` depend only on their arguments: no clock, no `Math.random`, no canvas reads.
 * That is what makes a preview and an export of one scene identical.
 */
export interface Template {
  id: TemplateId;
  showsCaptions: boolean;
  maxLPerFrame: number;
  frames(n: number): number;
  durationFor(n: number): number;
  assetsAt(frame: number, scene: Scene): AssetReq[];
  draw(ctx: Ctx2D, frame: number, scene: Scene, assets: AssetLookup): void;
}
