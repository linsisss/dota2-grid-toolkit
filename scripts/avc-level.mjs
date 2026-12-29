// A video whose H.264 level is written wrong (29.12.2026, a user's MP4 «Браузер не может прочитать это видео»).
// The level says how big a picture the decoder must be ready for, and it stands in the MP4's header and in the
// codec string made from it: avc1.PPCCLL. Some converters write a level that does not exist (0x05, «0.5», for
// 768×576); players do not care, but WebCodecs refuses the string before it looks at a single frame. The frames
// are fine, so the string gets the level that the picture's size asks for.
const LEVELS = [[1620, 0x1e], [3600, 0x1f], [5120, 0x20], [8192, 0x28], [8704, 0x2a], [22080, 0x32], [36864, 0x33], [139264, 0x3c]]; // macroblocks in a frame, level
export function avcCodecForSize(codec, width, height) {
  const parts = /^(avc[13]\.[0-9a-f]{4})([0-9a-f]{2})$/i.exec(codec || ''), blocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const level = parts && blocks > 0 ? LEVELS.find(([most]) => blocks <= most)?.[1] : null;
  return level ? parts[1] + level.toString(16).padStart(2, '0') : null;
}

// How to decode the track (mediabunny's InputVideoTrack): the options for its VideoSampleSink, or null when the
// browser cannot. A refused H.264 is asked for again with the right level. mediabunny keeps one config per track,
// so the corrected string is also what the decoder gets; such a video is decoded in software where that is
// offered, as a graphics card may believe the level inside the frames.
export async function videoReading(track, supported = (config) => VideoDecoder.isConfigSupported(config)) {
  if (await track.canDecode()) return {};
  const config = await track.getDecoderConfig().catch(() => null);
  const codec = config && avcCodecForSize(config.codec, config.codedWidth, config.codedHeight);
  if (!codec || codec === config.codec) return null;
  for (const options of [{ hardwareAcceleration: 'prefer-software' }, {}]) {
    if ((await supported({ ...config, codec, ...options }).catch(() => null))?.supported) { config.codec = codec; return options; }
  }
  return null;
}
