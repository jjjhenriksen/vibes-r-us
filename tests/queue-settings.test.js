import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_QUEUE_COLUMNS } from '../shared/queues.js';
import { loadQueueSettings, configuredQueueEnvironment, queueRoute, validateQueueSettings } from '../worker/queue-settings.js';
import { publicQueueQuery } from '../worker/queue-projection.js';
import { estimatedBambuWait, parsePrintStart } from '../shared/bambu-wait.js';

function setup() {
  const db = new DatabaseSync(':memory:');
  const directory = new URL('../drizzle/', import.meta.url);
  for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(name,directory),'utf8'));
  return { db, DB: { prepare(sql) { return { bind(...args) { return {
    async first() { return db.prepare(sql).get(...args); }, async run() { const result=db.prepare(sql).run(...args); return {meta:{changes:Number(result.changes)}}; },
  }; } }; } } };
}
const settings = { url:'https://docs.google.com/spreadsheets/d/bambu_test_sheet_123/edit',range:'Responses!A1:F2000',publicRead:true,columns:{...DEFAULT_QUEUE_COLUMNS,start:'Start time',hours:'Print hours'} };

test('Bambu configuration is separate from Rolando, private per account, and starts explicitly disconnected', async () => {
  const {db,DB}=setup();
  const env={DB,PRINTER_QUEUE_SHEET_ID:'rolando_test_sheet_123',PRINTER_QUEUE_SHEET_URL:'https://docs.google.com/spreadsheets/d/rolando_test_sheet_123/edit',PRINTER_QUEUE_RANGE:'Old!A1:E2000',PRINTER_QUEUE_GOOGLE_CREDENTIALS:'rolando-only-secret',PRINTER_QUEUE_COLUMNS:JSON.stringify({...DEFAULT_QUEUE_COLUMNS,person:'Student name'})};
  const put=(id,value,user='lab')=>queueRoute(new Request(`https://local.invalid/api/queues/${id}/settings`,{method:'PUT',body:JSON.stringify(value)}),env,user);
  try {
    assert.equal((await loadQueueSettings(env,'lab','bambu')).url,'');
    assert.equal((await loadQueueSettings(env,'lab','bambu')).columns.wait,'');
    assert.equal((await loadQueueSettings(env,'lab','bambu')).columns.start,'Start time');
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
  const bambuQuery=await publicQueueQuery(url,{id:'Timestamp',person:'Name',status:'Status',wait:'Est. Time'},'Responses!B1:G2000',async()=>new Response('"Timestamp","Name","Email","Status","Est. Time","Private notes"\n',{headers:{'content-type':'text/csv'}}),{ignoreIdOnly:true});
  assert.equal(bambuQuery,'select B,C,E,F where C is not null or E is not null or F is not null');
  await assert.rejects(publicQueueQuery(url,{id:'Missing'},'Responses!B1:G2000',async()=>new Response('"Timestamp"\n',{headers:{'content-type':'text/csv'}})),/Missing/);
});

test('Bambu reads start times and total print hours for its operating-hours estimate',async()=>{
  const {db,DB}=setup(),env={DB};
  try {
    await queueRoute(new Request('https://local.invalid/api/queues/bambu/settings',{method:'PUT',body:JSON.stringify(settings)}),env,'lab');
    const response=await queueRoute(new Request('https://local.invalid/api/queues/bambu'),env,'lab',async input=>new Response(new URL(input).searchParams.get('tq').includes('limit 0') ? '"Timestamp","Name","Status","Est. Time","Start time","Print hours"\n' : '"Timestamp","Name","Status","Est. Time","Start time","Print hours"\n"1","First","Serving","1 hour","2026-10-14 10:30","1"\n"2","Next","","25 min","","0.5"\n',{headers:{'content-type':'text/csv'}}));
    const queue=await response.json();assert.equal(queue.configured,true);assert.ok(queue.source.startsWith('bambu:'));assert.equal(estimatedBambuWait(queue.jobs,parsePrintStart('2026-10-14 10:45')).minutes,75);
  } finally { db.close(); }
});

test('existing Rolando reader defaults and partial runtime mappings survive queue configuration',async()=>{
  const {db,DB}=setup();
  const runtime={DB,PRINTER_QUEUE_SHEET_ID:'legacy_rolando_sheet',PRINTER_QUEUE_RANGE:'Queue!A1:F100',PRINTER_QUEUE_PUBLIC_QUERY:'select A,B,C'};
  try {
    const defaults=await configuredQueueEnvironment(runtime,'lab','rolando');
    assert.equal(defaults.PRINTER_QUEUE_PUBLIC_QUERY,'select A,B,C');
    const mapping=JSON.parse(defaults.PRINTER_QUEUE_COLUMNS);
    assert.equal(mapping.id,'Job ID');assert.equal(mapping.readyValue,'Ready');assert.equal(mapping.servingValue,'Printing');
    const {parsePrinterQueue}=await import('../shared/printer-queue.js');
    const jobs=parsePrinterQueue([['Job ID','Name','Status'],['1','Current','Printing'],['2','Done','Ready']],mapping);
    assert.equal(jobs[0].serving,true);assert.equal(jobs[1].ready,true);
    const partial=JSON.parse((await configuredQueueEnvironment({...runtime,PRINTER_QUEUE_COLUMNS:JSON.stringify({person:'Student'})},'lab','rolando')).PRINTER_QUEUE_COLUMNS);
    assert.equal(partial.person,'Student');assert.equal(partial.id,'Job ID');assert.equal(partial.servingValue,'Printing');
  } finally {db.close();}
});

test('fixed runtime queries apply only to their original Sheet, range, and mapped columns',async()=>{
  const {db,DB}=setup();
  const env={DB,BAMBU_QUEUE_SHEET_ID:'bambu_test_sheet_123',BAMBU_QUEUE_RANGE:settings.range,BAMBU_QUEUE_PUBLIC_QUERY:'select A,B,C,F',BAMBU_QUEUE_PUBLIC_READ:'true',BAMBU_QUEUE_COLUMNS:JSON.stringify(settings.columns)};
  const save=value=>queueRoute(new Request('https://local.invalid/api/queues/bambu/settings',{method:'PUT',body:JSON.stringify(value)}),env,'lab');
  try {
    assert.equal((await configuredQueueEnvironment(env,'lab','bambu')).PRINTER_QUEUE_PUBLIC_QUERY,'select A,B,C,F');
    for(const value of [{...settings,url:'https://docs.google.com/spreadsheets/d/another_bambu_sheet/edit'},{...settings,range:'Different!A1:F100'},{...settings,columns:{...settings.columns,person:'Student'}}]) {
      await save(value);assert.equal((await configuredQueueEnvironment(env,'lab','bambu')).PRINTER_QUEUE_PUBLIC_QUERY,undefined);
    }
    await save(settings);assert.equal((await configuredQueueEnvironment(env,'lab','bambu')).PRINTER_QUEUE_PUBLIC_QUERY,'select A,B,C,F');
  } finally {db.close();}
});

test('projection tolerates absent optional fields while rejecting required or ambiguous headers',async()=>{
  const url=new URL('https://docs.google.com/spreadsheets/d/fixture_sheet/gviz/tq');
  const mapping={id:'Timestamp',person:'Name',status:'Status',job:'File',printer:'Printer',wait:'Estimate',personKey:'Student ID'};
  const fetcher=async()=>new Response('"Timestamp","Name","Status"\n',{headers:{'content-type':'text/csv'}});
  assert.equal(await publicQueueQuery(url,mapping,'Queue!A1:G100',fetcher),'select A,B,C');
  for(const value of [{...mapping,id:'Missing'},{...mapping,priority:'Class'}]) await assert.rejects(publicQueueQuery(url,value,'Queue!A1:G100',fetcher),/column/);
  await assert.rejects(publicQueueQuery(url,mapping,'Queue!A1:G100',async()=>new Response('"Timestamp","Name","Name","Status"\n',{headers:{'content-type':'text/csv'}})),/column/);
});

test('settings reject reader-incompatible units and contradictory active/excluded status labels',()=>{
  for(const columns of [{...settings.columns,waitUnit:'x'.repeat(21)},{...settings.columns,servingValue:'x'.repeat(81)},{...settings.columns,ignoredStatuses:['Serving']},{...settings.columns,ignoredStatuses:['queued']}]) assert.throws(()=>validateQueueSettings({...settings,columns}),error=>error.status===400);
});

test('legacy shared queues preserve ready jobs whose label resembles a default excluded status',async()=>{
  const {db,DB}=setup();
  const env={DB,PRINTER_QUEUE_SHEET_ID:'legacy_public_sheet',PRINTER_QUEUE_RANGE:'Queue!A1:C50',PRINTER_QUEUE_PUBLIC_READ:'true',PRINTER_QUEUE_COLUMNS:JSON.stringify({id:'Job ID',person:'Name',status:'Status',readyValue:'Completed'})};
  const {readPrinterQueue}=await import('../worker/printer-queue.js');
  try {
    const effective=await configuredQueueEnvironment(env,'lab','rolando');
    const queue=await readPrinterQueue(effective,async()=>new Response('"Job ID","Name","Status"\n"1","Test","Completed"\n',{headers:{'content-type':'text/csv'}}));
    assert.equal(queue.jobs.length,1);assert.equal(queue.jobs[0].ready,true);
    const explicit=await configuredQueueEnvironment({...env,PRINTER_QUEUE_COLUMNS:JSON.stringify({id:'Job ID',person:'Name',status:'Status',ignoredStatuses:['No show']})},'lab','rolando');
    assert.deepEqual(JSON.parse(explicit.PRINTER_QUEUE_COLUMNS).ignoredStatuses,['No show']);
  }finally{db.close();}
});

test('derived edit choices include legacy ready labels without widening an explicit allow-list',async()=>{
  const {db,DB}=setup();const env={DB,PRINTER_QUEUE_SHEET_ID:'legacy_edit_sheet',PRINTER_QUEUE_RANGE:'Queue!A1:C50'};
  try {
    assert.ok(JSON.parse((await configuredQueueEnvironment(env,'lab','rolando')).PRINTER_QUEUE_ALLOWED_STATUSES).includes('Ready'));
    assert.equal((await configuredQueueEnvironment({...env,PRINTER_QUEUE_ALLOWED_STATUSES:'["Printing"]'},'lab','rolando')).PRINTER_QUEUE_ALLOWED_STATUSES,'["Printing"]');
  }finally{db.close();}
});
