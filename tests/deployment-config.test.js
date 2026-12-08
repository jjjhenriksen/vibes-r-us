import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRAND, COLORS } from '../shared/branding.js';
import { labIsOpen, nextLabOpening } from '../shared/bambu-wait.js';
import { queueName } from '../shared/queues.js';
import { loadBrand } from '../scripts/deployment-config.mjs';

test('a fresh checkout uses neutral names and no opening-hours restriction', async () => {
  assert.deepEqual(await loadBrand(), {});
  assert.deepEqual(BRAND, {});
  assert.equal(queueName('rolando'), 'Sticker printer');
  assert.equal(queueName('bambu'), '3D printer');
  assert.equal(COLORS[0].name, 'Blue');
  const weekend = Date.parse('2026-12-06T00:00:00Z');
  assert.equal(labIsOpen(weekend), true);
  assert.equal(nextLabOpening(weekend), weekend);
});

test('deployment branding resolves an adjacent logo and validates hours and colors', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'vibes-brand-'));
  t.after(() => rm(dir, { recursive: true }));
  const path = join(dir, 'brand.json');
  const logo = Buffer.from('89504e470d0a1a0a', 'hex');
  await writeFile(join(dir, 'logo.png'), logo);
  const config = { venueName: 'Example Lab', logo: 'logo.png', accent: '#ABCDEF', queueNames: { bambu: 'Print station' }, schedule: { timeZone: 'America/New_York', hours: { weekdays: [1,3,5], opens: '09:15', closes: '17:30' } } };
  await writeFile(path, JSON.stringify(config));
  const brand = await loadBrand(path);
  assert.equal(brand.accent, '#abcdef');
  assert.deepEqual(brand.logo, { src: 'data:image/png;base64,' + logo.toString('base64'), alt: 'Example Lab' });
  assert.deepEqual(brand.queueNames, { bambu: 'Print station' });
  assert.deepEqual(brand.schedule, { timeZone: 'America/New_York', hours: { weekdays: [1,3,5], opens: 555, closes: 1050 } });
  for (const [overrides, error] of [
    [{ accent: 'url(example.invalid)' }, /#RRGGBB/],
    [{ schedule: { timeZone: 'Not a time zone' } }, /IANA/],
    [{ schedule: { timeZone: 'UTC', hours: { weekdays: [1], opens: '17:00', closes: '09:00' } } }, /Closing time/],
    [{ logo: 'brand.json' }, /PNG logo/],
  ]) {
    await writeFile(path, JSON.stringify({ ...config, ...overrides }));
    await assert.rejects(loadBrand(path), error);
  }
});
