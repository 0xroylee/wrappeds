/**
 * Some encoders label their output full range while the H.264 data is limited range (WebKit does).
 * A player that believes the label shows a washed-out video, so the label is checked once per session.
 */
import { FPS } from '../core/timeline';
import { EXPORT_SIZE, openEncoder } from './encoder';

const BT709 = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709' } as const;
const GIVE_UP_MS = 5_000;
/** The three greys of the calibration clip. The middle one is the video's own background. */
const GREYS = ['#000000', '#111111', '#ffffff'];

/** `video_full_range_flag` of the first SPS in an avcC record. Absent means limited range (H.264 E.2.1). */
function spsFullRange(avcC: Uint8Array): boolean {
  const length = (avcC[6]! << 8) | avcC[7]!;
  // Skips the NAL header byte, then the emulation prevention bytes (00 00 03).
  const nal = avcC.subarray(9, 8 + length);
  const data = nal.filter((byte, i) => !(byte === 3 && nal[i - 1] === 0 && nal[i - 2] === 0));
  let position = 0;
  const bit = () => {
    if (position >= data.length * 8) throw new RangeError('the SPS ended early');
    const value = (data[position >> 3]! >> (7 - (position & 7))) & 1;
    position++;
    return value;
  };
  const bits = (count: number) => {
    let value = 0;
    for (let i = 0; i < count; i++) value = value * 2 + bit();
    return value;
  };
  // Exp-Golomb codes, unsigned and signed.
  const ue = () => {
    let zeros = 0;
    while (!bit()) zeros++;
    return 2 ** zeros - 1 + bits(zeros);
  };
  const se = () => {
    const code = ue();
    return code % 2 ? (code + 1) / 2 : -code / 2;
  };

  const profile = bits(8);
  bits(16); // constraint flags, level
  ue(); // sps id
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
    const chroma = ue();
    if (chroma === 3) bit();
    ue(); // luma depth
    ue(); // chroma depth
    bit();
    if (bit()) {
      for (let list = 0; list < (chroma === 3 ? 12 : 8); list++) {
        if (!bit()) continue;
        for (let i = 0, last = 8, next = 8; i < (list < 6 ? 16 : 64); i++) {
          if (next !== 0) next = (last + se() + 256) % 256;
          if (next !== 0) last = next;
        }
      }
    }
  }
  ue(); // log2 max frame number
  const orderType = ue();
  if (orderType === 0) ue();
  else if (orderType === 1) {
    bit();
    se();
    se();
    for (let i = ue(); i > 0; i--) se();
  }
  ue(); // reference frames
  bit();
  ue(); // width
  ue(); // height
  if (!bit()) bit(); // frame macroblocks only
  bit();
  if (bit()) for (let i = 0; i < 4; i++) ue(); // cropping
  if (!bit()) return false; // no VUI
  if (bit() && bits(8) === 255) bits(32); // aspect ratio
  if (bit()) bit(); // overscan
  if (!bit()) return false; // no video signal type
  bits(3);
  return bit() === 1;
}

/** Decodes the clip with this browser's decoder and reads back the grey of each frame. */
async function decodeGreys(config: VideoDecoderConfig, chunks: EncodedVideoChunk[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const greys: number[] = [];
  const decoder = new VideoDecoder({
    output: (frame) => {
      ctx.drawImage(frame, 0, 0, 1, 1);
      frame.close();
      greys.push(ctx.getImageData(0, 0, 1, 1).data[0]!);
    },
    error: () => {},
  });
  try {
    decoder.configure(config);
    for (const chunk of chunks) decoder.decode(chunk);
    await decoder.flush();
  } finally {
    if (decoder.state !== 'closed') decoder.close();
  }
  return greys;
}

/**
 * Encodes a three-frame clip with the export's own settings. The stream's SPS says which range the data
 * is in; decoding it confirms that, because data in the other range would not come back as the greys
 * drawn. The raw planes cannot be used: WebKit's decoder converts them to full range on output.
 */
async function measure(): Promise<boolean | null> {
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE.width;
  canvas.height = EXPORT_SIZE.height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const chunks: EncodedVideoChunk[] = [];
  let config: VideoDecoderConfig | undefined;
  const encoder = await openEncoder(canvas, (packet, meta) => {
    chunks.push(packet.toEncodedVideoChunk());
    config ??= meta?.decoderConfig;
  });
  for (const [i, grey] of GREYS.entries()) {
    ctx.fillStyle = grey;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await encoder.add(i / FPS, 1 / FPS);
  }
  await encoder.finish();
  const description = config?.description;
  if (!config || !description) return null;

  const fullRange = spsFullRange(
    ArrayBuffer.isView(description)
      ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
      : new Uint8Array(description),
  );
  const decoded = await decodeGreys({ ...config, colorSpace: { ...BT709, fullRange } }, chunks);
  const [black, dark, white] = decoded;
  const confirmed = black! <= 8 && Math.abs(dark! - 0x11) <= 8 && white! >= 243;
  console.info(
    'colour range',
    JSON.stringify({ claimed: config.colorSpace?.fullRange ?? null, stream: fullRange, decoded, confirmed }),
  );
  return confirmed ? fullRange : null;
}

let detection: Promise<boolean | null> | undefined;

/** `null` when it cannot be told; the encoder's own label is then left alone. */
export function detectFullRange() {
  return (detection ??= Promise.race([
    measure(),
    new Promise<null>((resolve) => setTimeout(resolve, GIVE_UP_MS, null)),
  ]).catch((error: unknown) => {
    console.warn('colour range not detected', error);
    return null;
  }));
}

/** Rewrites a label that contradicts the detected range, before the muxer reads it. */
export function labelColorRange(meta: EncodedVideoChunkMetadata | undefined, fullRange: boolean | null) {
  const config = meta?.decoderConfig;
  // An encoder whose label agrees keeps it: its matrix may not be BT.709 (Chromium writes BT.601).
  if (!config || fullRange === null || (config.colorSpace?.fullRange ?? false) === fullRange) return;
  config.colorSpace = { ...BT709, fullRange };
}
