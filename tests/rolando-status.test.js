import test from 'node:test';
import assert from 'node:assert/strict';
import { rolandoStatus } from '../shared/rolando-status.js';
import { parsePrinterQueue, queueView } from '../shared/printer-queue.js';
import { readPrinterQueue, printerQueueRoute } from '../worker/printer-queue.js';

const mapping = { id: 'Timestamp', person: 'Name', status: 'Status', readyValue: 'Serving', servingValue: 'Serving', waitingValues: ['', 'Up Next'], allowBlankStatus: true };
const header = ['Timestamp', 'Name', 'Status'];
const statuses = [['Printer Down', 'down'], ['Being worked on', 'maintenance'], ['Workshop', 'workshop'], ['Being used by staff', 'staff']];

test('Rolando markers survive new waiting rows and clear only with a later operating row', () => {
  for (const [label, state] of statuses) {
    const rows = [header, ['1', 'Test person', 'Serving'], ['', '', label]];
    assert.equal(rolandoStatus(rows, mapping), state);
    assert.equal(rolandoStatus([...rows, ['2', 'Waiting test person', '']], mapping), state);
    assert.equal(rolandoStatus([...rows, ['2', 'Waiting test person', 'Up Next']], mapping), state);
    for (const next of ['Available', 'Serving', 'Completed']) assert.equal(rolandoStatus([...rows, ['3', 'Test person', next]], mapping), 'available');
  }
  assert.equal(rolandoStatus([header, ['', '', '  BEING   WORKED ON  ']], mapping), 'maintenance');
  assert.equal(rolandoStatus([header, ['', '', 'Workshop'], ['', '', 'Printer Down']], mapping), 'down');
  assert.equal(rolandoStatus([header, ['', '', 'Printer Down'], ['', '', 'Workshop']], mapping), 'workshop');
  assert.equal(rolandoStatus([header, ['', '', 'Repair']], {...mapping, maintenanceValue: 'Repair'}), 'maintenance');
});

test('Serving stays visible as the current job when it also triggers call-up alerts', () => {
  const rows = [header, ['1', 'Test person', 'Serving'], ['2', 'Waiting test person', ''], ...statuses.map(([label]) => ['', '', label])];
  const jobs = parsePrinterQueue(rows, mapping), view = queueView(jobs);
  assert.equal(jobs.length, 2);
  assert.equal(view.current.person, 'Test person');
  assert.equal(view.current.ready, true);
  assert.equal(view.waiting.length, 1);
  const duplicate = parsePrinterQueue([header, ['1', 'Test person', 'Serving'], ['2', 'Test person', 'Serving']], mapping);
  assert.equal(queueView(duplicate).current.orders.length, 2);
  const conflict = queueView(parsePrinterQueue([header, ['1', 'Test person', 'Serving'], ['2', 'Other test person', 'Serving']], mapping));
  assert.equal(conflict.servingConflict, true);
  assert.equal(conflict.current, null);
});

test('all reserved statuses pause server-side call-ups and status rows need no job ID or name', async () => {
  for (const [label, state] of statuses) {
    const env = { PRINTER_QUEUE_SHEET_ID: `rolando_fixture_${crypto.randomUUID()}`, PRINTER_QUEUE_RANGE: "'Test queue'!A1:C20", PRINTER_QUEUE_PUBLIC_READ: 'true', PRINTER_QUEUE_COLUMNS: JSON.stringify(mapping), DB: { prepare() { throw new Error('A paused printer must not claim a call-up'); } } };
    const csv = `Timestamp,Name,Status\n1,Test person,Serving\n2,Waiting test person,\n,,${label}`;
    const fetcher = async () => new Response(csv, { headers: { 'content-type': 'text/csv' } });
    const queue = await readPrinterQueue(env, fetcher);
    assert.equal(queue.printerStatus, state);
    assert.equal(queue.printerPaused, true);
    assert.equal(queue.printerDown, state === 'down');
    assert.equal(queue.jobs.length, 2);
    const response = await printerQueueRoute(new Request('https://local.invalid/api/printer-queue', { method: 'POST', body: JSON.stringify({ id: queue.jobs[0].id, source: queue.source }) }), env, 'test-user', fetcher);
    assert.equal((await response.json()).claimed, false);
  }
});
