import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_QUEUE_COLUMNS } from '../shared/queues.js';
import { loadQueueSettings, configuredQueueEnvironment, queueRoute, validateQueueSettings } from '../worker/queue-settings.js';
import { publicQueueQuery } from '../worker/queue-projection.js';
import { estimatedQueueWait } from '../shared/printer-queue.js';

function setup() {
  const db = new DatabaseSync(':memory:');
  const directory = new URL('../drizzle/', import.meta.url);
  for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(name,directory),'utf8'));
  return { db, DB: { prepare(sql) { return { bind(...args) { return {
    async first() { return db.prepare(sql).get(...args); }, async run() { const result=db.prepare(sql).run(...args); return {meta:{changes:Number(result.changes)}}; },
  }; } }; } } };
}
const settings = { url:'https://docs.google.com/spreadsheets/d/bambu_test_sheet_123/edit',range:'Responses!A1:F2000',publicRead:true,columns:{...DEFAULT_QUEUE_COLUMNS} };

test('Bambu configuration is separate from Rolando, private per account, and starts explicitly disconnected', async () => {
  const {db,DB}=setup();
  const env={DB,PRINTER_QUEUE_SHEET_ID:'rolando_test_sheet_123',PRINTER_QUEUE_SHEET_URL:'https://docs.google.com/spreadsheets/d/rolando_test_sheet_123/edit',PRINTER_QUEUE_RANGE:'Old!A1:E2000',PRINTER_QUEUE_GOOGLE_CREDENTIALS:'rolando-only-secret',PRINTER_QUEUE_COLUMNS:JSON.stringify({...DEFAULT_QUEUE_COLUMNS,person:'Student name'})};
  const put=(id,value,user='lab')=>queueRoute(new Request(`https://local.invalid/api/queues/${id}/settings`,{method:'PUT',body:JSON.stringify(value)}),env,user);
  try {
    assert.equal((await loadQueueSettings(env,'lab','bambu')).url,'');
    assert.equal((await configuredQueueEnvironment(env,'lab','bambu')).PRINTER_QUEUE_SHEET_ID,undefined);
    assert.equal((await configuredQueueEnvironment(env,'lab','rolando')).PRINTER_QUEUE_PUBLIC_READ,'false');
    await put('bambu',settings);
    assert.equal((await loadQueueSettings(env,'lab','bambu')).url,settings.url);
    assert.equal((await loadQueueSettings(env,'other','bambu')).url,'');
    const bambu=await configuredQueueEnvironment(env,'lab','bambu');
    assert.equal(bambu.PRINTER_QUEUE_SHEET_ID,'bambu_test_sheet_123');assert.equal(bambu.PRINTER_QUEUE_GOOGLE_CREDENTIALS,undefined);
    assert.equal((await configuredQueueEnvironment(env,'lab','rolando')).PRINTER_QUEUE_SHEET_ID,'rolando_test_sheet_123');
    await assert.rejects(put('bambu',{...settings,url:'https://evil.invalid'}),error=>error.status===400);
    assert.equal((await loadQueueSettings(env,'lab','bambu')).url,settings.url);
    await put('bambu',{...settings,url:'',range:''});
    assert.equal((await configuredQueueEnvironment(env,'lab','bambu')).PRINTER_QUEUE_SHEET_ID,undefined);
  } finally { db.close(); }
});

test('queue configuration rejects unbounded reads and ambiguous status definitions',()=>{
  for(const value of [{...settings,range:'Responses!A:Z'},{...settings,range:'Responses!A1:F99999'},{...settings,columns:{...settings.columns,servingValue:'Ready for pickup'}}]) assert.throws(()=>validateQueueSettings(value),error=>error.status===400);
});

test('header-only discovery projects selected queue columns and never requests unrelated response values',async()=>{
  const url=new URL('https://docs.google.com/spreadsheets/d/bambu_test_sheet_123/gviz/tq?tqx=out:csv&headers=1&range=Responses!B1:G2000');
  const query=await publicQueueQuery(url,{id:'Timestamp',person:'Name',status:'Status',wait:'Est. Time'},'Responses!B1:G2000',async input=>{
    assert.equal(new URL(input).searchParams.get('tq'),'select * limit 0');
    return new Response('"Timestamp","Name","Email","Status","Est. Time","Private notes"\n',{headers:{'content-type':'text/csv'}});
  });
  assert.equal(query,'select B,C,E,F');
  await assert.rejects(publicQueueQuery(url,{id:'Missing'},'Responses!B1:G2000',async()=>new Response('"Timestamp"\n',{headers:{'content-type':'text/csv'}})),/Missing/);
});

test('Bambu reads the configured Sheet and uses the form durations for its wait estimate',async()=>{
  const {db,DB}=setup(),env={DB};
  try {
    await queueRoute(new Request('https://local.invalid/api/queues/bambu/settings',{method:'PUT',body:JSON.stringify(settings)}),env,'lab');
    const response=await queueRoute(new Request('https://local.invalid/api/queues/bambu'),env,'lab',async input=>new Response(new URL(input).searchParams.get('tq').includes('limit 0') ? '"Timestamp","Name","Status","Est. Time"\n' : '"Timestamp","Name","Status","Est. Time"\n"1","First","Serving","1 hour"\n"2","Next","","25 min"\n',{headers:{'content-type':'text/csv'}}));
    const queue=await response.json();assert.equal(queue.configured,true);assert.ok(queue.source.startsWith('bambu:'));assert.equal(estimatedQueueWait(queue.jobs).text,'85 minutes');
  } finally { db.close(); }
});
