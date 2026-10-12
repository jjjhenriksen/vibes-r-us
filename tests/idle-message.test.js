import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { idleMessageRoute } from '../worker/idle-message.js';

test('idle messages persist per account; invalid updates preserve the saved message', async () => {
  const db = new DatabaseSync(':memory:');
  const directory = new URL('../drizzle/', import.meta.url);
  for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(name, directory), 'utf8'));
  const env = { DB: { prepare(sql) { return { bind(...args) { return {
    async first() { return db.prepare(sql).get(...args); },
    async run() { return db.prepare(sql).run(...args); },
  }; } }; } } };
  const get = async user => (await (await idleMessageRoute(new Request('https://local.invalid/api/display-settings'), env, user)).json()).message;
  const put = body => idleMessageRoute(new Request('https://local.invalid/api/display-settings', { method: 'PUT', body }), env, 'lab');
  try {
    assert.equal(await get('lab'), 'Ready to print');
    await put(JSON.stringify({ message: '  Make something cool  ' }));
    assert.equal(await get('lab'), 'Make something cool');
    assert.equal(await get('another-account'), 'Ready to print');
    for (const body of ['not json', '{}', JSON.stringify({ message: '' }), JSON.stringify({ message: '   ' }), JSON.stringify({ message: 'x'.repeat(81) }), JSON.stringify({ message: 42 })]) {
      await assert.rejects(put(body), error => error.status === 400);
      assert.equal(await get('lab'), 'Make something cool');
    }
  } finally { db.close(); }
});
