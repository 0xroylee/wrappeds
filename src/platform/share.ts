import { BRAND, YEAR } from '../config/brand';

export const VIDEO_FILE_NAME = `${BRAND.toLowerCase()}-${YEAR}.mp4`;

export const videoFile = (blob: Blob) => new File([blob], VIDEO_FILE_NAME, { type: 'video/mp4' });

export const canShareVideo = (file: File) =>
  typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true;

export type ShareOutcome = 'shared' | 'cancelled' | 'failed';

/** Call straight from a tap: an `await` before `share` would lose the tap's permission to open the sheet. */
export async function shareVideo(file: File): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (error) {
    // The user closed the share sheet.
    return (error as Error).name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
