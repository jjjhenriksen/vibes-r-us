import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { parseSheetLink, loadPrinterSheet, printerSheetRoute, printerQueueEnvironment } from '../worker/printer-sheet.js';
import { printerQueueRoute } from '../worker/printer-queue.js';

test('Google Sheet links are canonicalized; other hosts, credentials and unsupported links are rejected', () => {
  assert.deepEqual(parseSheetLink(' https://docs.google.com/spreadsheets/d/example_sheet_123/edit?usp=sharing#gid=123 '), {id:'example_sheet_123',url:'https://docs.google.com/spreadsheets/d/example_sheet_123/edit#gid=123'});
  for (const link of ['javascript:alert(1)','http://docs.google.com/spreadsheets/d/example_sheet_123/edit','https://docs.google.com.evil.invalid/spreadsheets/d/example_sheet_123/edit','https://user:password@docs.google.com/spreadsheets/d/example_sheet_123/edit','https://docs.google.com/spreadsheets/d/example_sheet_123/edit/other','https://docs.google.com/spreadsheets/d/e/published/pubhtml','https://docs.google.com/spreadsheets/d/short/edit']) assert.throws(() => parseSheetLink(link), error => error.status === 400);
});

test('saved links persist across requests and accounts, invalid saves preserve the previous link, and different sources cannot use old connection writes', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0002_exotic_shotgun.sql',import.meta.url),'utf8'));
  const env={PRINTER_QUEUE_SHEET_URL:'https://docs.google.com/spreadsheets/d/default_sheet_123/edit',PRINTER_QUEUE_SHEET_ID:'original_sheet_123',PRINTER_QUEUE_GOOGLE_CREDENTIALS:'secret',PRINTER_QUEUE_ALLOWED_STATUSES:'["Ready"]',DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args);},async run(){return db.prepare(sql).run(...args);}};}};}}};
  const save = url => printerSheetRoute(new Request('https://local.invalid/api/printer-queue/sheet',{method:'PUT',body:JSON.stringify({url})}),env,'lab');
  try {
    assert.equal(await loadPrinterSheet(env,'lab'),env.PRINTER_QUEUE_SHEET_URL);
    await save('https://docs.google.com/spreadsheets/d/new_queue_sheet_123/edit?gid=123');
    assert.equal((await (await printerSheetRoute(new Request('https://local.invalid/api/printer-queue/sheet'),env,'lab')).json()).url,'https://docs.google.com/spreadsheets/d/new_queue_sheet_123/edit#gid=123');
    assert.equal(await loadPrinterSheet(env,'another-account'),env.PRINTER_QUEUE_SHEET_URL);
    await assert.rejects(save('https://evil.invalid/'),error=>error.status===400);
    assert.equal((await loadPrinterSheet(env,'lab')).includes('new_queue_sheet_123'),true);
    const disabled = await printerQueueEnvironment(env,'lab');
    assert.equal(disabled.PRINTER_QUEUE_SHEET_ID,undefined);
    assert.equal((await (await printerQueueRoute(new Request('https://local.invalid/api/printer-queue'),disabled,'lab',()=>{throw Error('must not fetch');})).json()).configured,false);
    await assert.rejects(printerQueueRoute(new Request('https://local.invalid/api/printer-queue/status',{method:'POST',body:'{}'}),disabled,'lab'),error=>error.status===403);
    await save('https://docs.google.com/spreadsheets/d/original_sheet_123/edit');
    assert.equal(await printerQueueEnvironment(env,'lab'),env);
  } finally { db.close(); }
});
