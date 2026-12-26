import type { Template } from '../templates/contract';

type Track = NonNullable<Template['soundtrack']>;

// Some static hosts ignore Range. A local blob gives the player a seekable timeline
// and makes the exact same bytes available to the exporter, even after going offline.
// One URL per score for the lifetime of the page. WebKit may finish loading a
// detached audio element after a template switch, so share one URL until unload.
const files = new Map<Track, Promise<{ file: Blob; url: string }>>();
export function soundtrackFile(track: Track) {
  let pending = files.get(track);
  if (!pending) {
    pending = fetch(`/audio/${track}.m4a`).then(async (response) => {
      if (!response.ok) throw new Error('Cannot load music');
      const file = await response.blob();
      return { file, url: URL.createObjectURL(file) };
    }).catch((error) => {
      files.delete(track);
      throw error;
    });
    files.set(track, pending);
  }
  return pending;
}

/** The score is already AAC. Copy its packets to MP4, even on browsers without an AAC encoder. */
export async function score(music: Track) {
  const { Input, MP4, BufferSource, EncodedAudioPacketSource, EncodedPacketSink } = await import('mediabunny');
  const { file } = await soundtrackFile(music);
  const input = new Input({ formats: [MP4], source: new BufferSource(await file.arrayBuffer()) });
  try {
    const track = await input.getPrimaryAudioTrack();
    const decoderConfig = await track?.getDecoderConfig();
    if (!track || !decoderConfig) throw new Error('Missing soundtrack');
    const source = new EncodedAudioPacketSource('aac');
    const packets: import('mediabunny').EncodedPacket[] = [];
    for await (const packet of new EncodedPacketSink(track).packets()) {
      if (packet.timestamp >= 0) packets.push(packet);
    }
    if (!packets.length) throw new Error('Empty soundtrack');
    return {
      source,
      async write() {
        for (const packet of packets) await source.add(packet, { decoderConfig });
        source.close();
      },
    };
  } finally {
    input.dispose();
  }
}
