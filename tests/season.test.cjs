const { test } = require('node:test');
const assert = require('node:assert/strict');
const at = (iso) => Date.parse(iso);

test('the New Year season runs from December 1 to January 14, Moscow days', async () => {
  const { isNewYear } = await import('../scripts/season.mjs');
  assert.equal(isNewYear(at('2026-11-30T23:59:59+03:00')), false);
  assert.equal(isNewYear(at('2026-12-01T00:00:00+03:00')), true);
  assert.equal(isNewYear(at('2027-01-14T23:59:59+03:00')), true);
  assert.equal(isNewYear(at('2027-01-15T00:00:00+03:00')), false);
  assert.equal(isNewYear(at('2027-07-01T12:00:00+03:00')), false);
});

test('putting the lights out is remembered, lighting them again leaves no trace', async () => {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  try {
    const { lightsOn, onLights, setLights } = await import('../scripts/season.mjs?lights');
    let calls = 0; const stop = onLights(() => { calls++; });
    assert.equal(lightsOn(), true);
    setLights(false); assert.equal(lightsOn(), false); assert.equal(kept.get('gridstudio.garland'), 'off');
    stop(); setLights(true); assert.equal(lightsOn(), true); assert.equal(kept.size, 0); assert.equal(calls, 1);
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});
