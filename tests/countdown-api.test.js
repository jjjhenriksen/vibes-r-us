import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import worker from '../worker/index.js';

test('countdowns persist, stay until dismissed, claim once, and reject invalid lead times', async () => {
  const db = new DatabaseSync(':memory:');
  const directory = new URL('../drizzle/', import.meta.url);
  for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(name, directory), 'utf8'));
  const DB = {
    prepare(sql) { return { bind(...args) { return {
      async first() { return db.prepare(sql).get(...args); },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { const result = db.prepare(sql).run(...args); return { meta: { changes: Number(result.changes) } }; },
    }; } }; },
    async batch(statements) { return Promise.all(statements.map(statement => statement.run())); },
  };
  const env = { DB, IMAGES: {} };
  async function call(path, method = 'GET', body, user = 'lab') {
    const response = await worker.fetch(new Request('https://local.invalid' + path, { method, headers: { 'oai-authenticated-user-id': user, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }), env);
    return { status: response.status, body: await response.json() };
  }
  const item = { id: 'closing', title: 'The DCI Lab is closing in:', message: '', kind: 'countdown', countdownMinutes: 15, style: 'bold', color: '#a50034', time: '17:00', duration: 30, enabled: true, scheduleType: 'dates', dates: ['2026-10-12'] };
  try {
    const save = await call('/api/notifications', 'PUT', { changes: [item], removed: [] });
    assert.equal(save.status, 200);
    assert.equal(save.body.notifications[0].kind, 'countdown');
    assert.equal(save.body.notifications[0].countdownMinutes, 15);
    assert.equal(save.body.notifications[0].duration, 0);
    assert.equal((await call('/api/notifications')).body.notifications[0].title, item.title);
    assert.equal((await call('/api/notifications', 'GET', undefined, 'other-account')).body.notifications.length, 0);
    const claim = { id: item.id, occurrence: '2026-10-12T17:00' };
    assert.equal((await call('/api/claim', 'POST', claim)).body.claimed, true);
    assert.equal((await call('/api/claim', 'POST', claim)).body.claimed, false);
    await call('/api/notifications', 'PUT', { changes: [{ ...item, title: 'Updated closing message', countdownMinutes: 30 }], removed: [] });
    assert.equal((await call('/api/claim', 'POST', claim)).body.claimed, false);
    for (const countdownMinutes of [0, 1441, 2.5, '15']) {
      assert.equal((await call('/api/notifications', 'PUT', { changes: [{ ...item, countdownMinutes }], removed: [] })).status, 400);
    }
    assert.equal((await call('/api/notifications')).body.notifications[0].title, 'Updated closing message');
  } finally { db.close(); }
});
