// Some static hosts ignore Range. A local blob gives the player a seekable timeline
// and makes the exact same bytes available to the exporter, even after going offline.
// One small score for the lifetime of the page. WebKit may finish loading a
// detached audio element after a template switch, so share one URL until unload.
let trackFile: Promise<{ file: Blob; url: string }> | undefined;
export function portalMusic() {
  return (trackFile ??= fetch('/audio/portal.m4a').then(async (response) => {
    if (!response.ok) throw new Error('Cannot load Portal music');
    const file = await response.blob();
    return { file, url: URL.createObjectURL(file) };
  }).catch((error) => {
    trackFile = undefined;
    throw error;
  }));
}

/** The score is already AAC. Copy its packets to MP4, even on browsers without an AAC encoder. */
export async function score() {
  const { Input, MP4, BufferSource, EncodedAudioPacketSource, EncodedPacketSink } = await import('mediabunny');
  const { file } = await portalMusic();
  const input = new Input({ formats: [MP4], source: new BufferSource(await file.arrayBuffer()) });
  try {
    const track = await input.getPrimaryAudioTrack();
    const decoderConfig = await track?.getDecoderConfig();
    if (!track || !decoderConfig) throw new Error('Missing Portal soundtrack');
    const source = new EncodedAudioPacketSource('aac');
    const packets: import('mediabunny').EncodedPacket[] = [];
    for await (const packet of new EncodedPacketSink(track).packets()) {
      if (packet.timestamp >= 0) packets.push(packet);
    }
    if (!packets.length) throw new Error('Empty Portal soundtrack');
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
