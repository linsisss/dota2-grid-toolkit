const test = require('node:test');
const assert = require('node:assert/strict');
const modules = import('../scripts/avc-level.mjs');

test('a wrong H.264 level becomes the one the picture size asks for', async () => {
  const { avcCodecForSize } = await modules;
  assert.equal(avcCodecForSize('avc1.640005', 768, 576), 'avc1.64001f');
  assert.equal(avcCodecForSize('avc1.42E000', 640, 360), 'avc1.42E01e');
  assert.equal(avcCodecForSize('avc1.64000a', 1920, 1080), 'avc1.640028');
  assert.equal(avcCodecForSize('avc1.64000a', 3840, 2160), 'avc1.640033');
  assert.equal(avcCodecForSize('hvc1.1.6.L93.B0', 768, 576), null);
  assert.equal(avcCodecForSize('avc1.640005', 0, 0), null);
});

test('videoReading repairs only a video the browser refuses, and the decoder gets the repaired config', async () => {
  const { videoReading } = await modules;
  const ok = (config) => ({ supported: ['avc1.64001f', 'avc1.64001e'].includes(config.codec) }), supported = async (config) => ok(config);
  const track = (codec) => { const config = { codec, codedWidth: 768, codedHeight: 576 }; return { config, getDecoderConfig: async () => config, canDecode: async () => ok(config).supported }; };
  const good = track('avc1.64001e'), bad = track('avc1.640005'), other = track('hvc1.1.6.L93.B0');
  assert.deepEqual(await videoReading(good, supported), {}); assert.equal(good.config.codec, 'avc1.64001e');
  assert.deepEqual(await videoReading(bad, supported), { hardwareAcceleration: 'prefer-software' }); assert.equal(bad.config.codec, 'avc1.64001f');
  assert.equal(await videoReading(other, supported), null); assert.equal(other.config.codec, 'hvc1.1.6.L93.B0');
  // A browser without the software choice, and one that cannot read H.264 at all.
  assert.deepEqual(await videoReading(track('avc1.640005'), async (config) => (config.hardwareAcceleration ? { supported: false } : ok(config))), {});
  const never = track('avc1.640005'); assert.equal(await videoReading(never, async () => { throw new TypeError('no'); }), null); assert.equal(never.config.codec, 'avc1.640005');
});
