import type { TimelineAudio } from '../media/timeline-audio';
import type { PairGroups } from './pair-groups';
import type { Adjustment } from './adjustments';
import type { TEMPLATE_IDS } from '../core/count';

/** Logical drawing space. Templates draw in these units; the compositor scales to the output size. */
export const STAGE = { width: 1080, height: 1920 } as const;

export type PhotoId = string;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
/**
 * S: at most 480 px on the long edge. L: at most 1600 px. Both have white where the photo was transparent.
 * C: the photo with its transparency, at most 800 px. Only a photo whose `cutout` is true has one.
 */
export type Tier = 'S' | 'L' | 'C';
export type AssetReq = { id: PhotoId; tier: Tier; sample?: number };
export type AssetLookup = (id: PhotoId, tier: Tier, sample?: number) => CanvasImageSource;
export interface AssetProvider {
  ensure(reqs: readonly AssetReq[], signal?: AbortSignal): Promise<AssetLookup>;
  /** Starts loading what a coming frame needs. */
  prefetch?(reqs: readonly AssetReq[]): void;
}

/** `cutout`: the picked file had transparent parts, as a subject lifted out of a photo has. */
export type ScenePhoto = { id: PhotoId; aspect: number; caption: string; cutout: boolean; samples?: number; detail?: Uint8Array };

export type Scene = {
  adjustment?: Adjustment;
  localAudio?: TimelineAudio;
  pairGroups?: PairGroups;
  templateId: TemplateId;
  title: string;
  subtitle: string;
  photos: readonly ScenePhoto[];
  seed: number;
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
  soundtrack?: 'portal' | 'mosaic';
  /** A full-screen brand card already shows the domain in place of the corner watermark. */
  brandCardAt?: number;
  frames(n: number): number;
  durationFor(n: number): number;
  assetsAt(frame: number, scene: Scene): AssetReq[];
  draw(ctx: Ctx2D, frame: number, scene: Scene, assets: AssetLookup): void;
}
