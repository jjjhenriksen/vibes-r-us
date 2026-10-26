import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrinterQueue, newlyReadyJobs, printReadyNotification, queueView, currentJobHeading, readableWait } from '../shared/printer-queue.js';
import { readPrinterQueue, printerQueueRoute } from '../worker/printer-queue.js';
import { generateKeyPairSync, verify } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const table = [['Job ID','Name','File','Printer','Status'],['p1','Local test student','Test sticker sheet.pdf','Printer A','Printing'],['p2','Second test student','Test sticker labels.pdf','Printer B','Ready']];
test('empty waiting queue uses idle text while preserving the current person and conflict warning state',()=>{
 const idle='Ready to print', alone={current:{person:'Alex'},servingConflict:false,waiting:[]};
 assert.equal(currentJobHeading(alone,idle),'Alex');
 assert.equal(currentJobHeading({current:null,servingConflict:true,waiting:[]},idle),idle);
 assert.equal(currentJobHeading({current:null,servingConflict:true,waiting:[{}]},idle),'Current job needs updating');
 assert.equal(currentJobHeading({current:null,servingConflict:false,waiting:[]},idle),idle);
});
test('parse exact sheet mappings and preserve order and status',()=>{
 const jobs=parsePrinterQueue(table);assert.equal(jobs[0].id,'p1');assert.equal(jobs[0].ready,false);assert.equal(jobs[1].ready,true);
 assert.equal(parsePrinterQueue([['Ticket','Student','State'],['1','Test student','Complete']],{id:'Ticket',person:'Student',status:'State',readyValue:'Complete'})[0].ready,true);
 assert.equal(parsePrinterQueue(table)[0].status,'Printing');
});
test('invalid columns or duplicate job IDs fail instead of showing an empty queue',()=>{
 assert.throws(()=>parsePrinterQueue([['Name','Status'],['Test','Ready']]),/Job ID/);
 assert.throws(()=>parsePrinterQueue([...table,table[1]]),/unique Job ID/);
 assert.throws(()=>parsePrinterQueue([table[0],['','Test','','','Ready']]),/unique Job ID/);
 assert.throws(()=>parsePrinterQueue({}),/unreadable/);
 assert.deepEqual(parsePrinterQueue([]),[]);
});
test('announce newly ready jobs once and skip old ready jobs on entry',()=>{
 const old=parsePrinterQueue(table),next=parsePrinterQueue([table[0],['p1','Local test student','Test sticker sheet.pdf','Printer A','Ready'],table[2],['p3','Third test student','','','Ready']]);
 assert.deepEqual(newlyReadyJobs(null,old),[]);
 assert.deepEqual(newlyReadyJobs(old,next).map(x=>x.id),['p1','p3']);
 assert.deepEqual(newlyReadyJobs(next,next),[]);
 const popup=printReadyNotification(next[0]);assert.equal(popup.style,'bold');assert.match(popup.title,/your stickers are ready/);assert.match(popup.message,/Printer A/);assert.equal(popup.imageData,'');
});
const pair=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
function fixture({values=table,denied=false,writeAllowed=false}={}) {
 values=structuredClone(values);
 const client_email=`local-${crypto.randomUUID()}@test.invalid`;
 const env={PRINTER_QUEUE_SHEET_ID:`local_${crypto.randomUUID()}`,PRINTER_QUEUE_RANGE:"'Test queue'!A1:E501",PRINTER_QUEUE_GOOGLE_CREDENTIALS:JSON.stringify({client_email,private_key:pair.privateKey})};
 const requests=[];
 const fetcher=async(url,options)=>{
  requests.push({url,method:options.method||'GET'});
  if(url==='https://oauth2.googleapis.com/token'){
   const assertion=options.body.get('assertion');const [header,payload,signature]=assertion.split('.');const claims=JSON.parse(Buffer.from(payload,'base64url').toString());
   assert.equal(JSON.parse(Buffer.from(header,'base64url')).alg,'RS256');assert.equal(claims.iss,client_email);assert.equal(claims.aud,url);assert.ok(['https://www.googleapis.com/auth/spreadsheets.readonly',...(writeAllowed?['https://www.googleapis.com/auth/spreadsheets']:[])].includes(claims.scope));assert.equal(claims.exp-claims.iat,3600);assert.equal(claims.sub,undefined);
   assert.ok(verify('RSA-SHA256',Buffer.from(`${header}.${payload}`),pair.publicKey,Buffer.from(signature,'base64url')));
   return Response.json({access_token:'local-fixture-token',expires_in:3600});
  }
  assert.ok(url.startsWith('https://sheets.googleapis.com/v4/spreadsheets/'+env.PRINTER_QUEUE_SHEET_ID+'/values/'));
  assert.equal(options.headers.authorization,'Bearer local-fixture-token');
  if(options.method==='PUT'){assert.ok(writeAllowed);const body=JSON.parse(options.body);assert.equal(new URL(url).searchParams.get('valueInputOption'),'RAW');assert.equal(body.majorDimension,'ROWS');assert.deepEqual(body.values,[['Ready']]);const cell=decodeURIComponent(new URL(url).pathname.split('/values/')[1]);assert.equal(cell,"'Test queue'!E2");values[1][4]='Ready';return Response.json({updatedCells:1});}
  assert.equal(options.method,undefined);
  return denied?new Response('',{status:403}):Response.json({values});
 };
 return {env,fetcher,requests};
}
test('unconfigured source is explicit; partial connection is an error',async()=>{
 assert.deepEqual(await readPrinterQueue({},()=>{throw Error('must not fetch');}),{configured:false,jobs:[]});
 await assert.rejects(readPrinterQueue({PRINTER_QUEUE_SHEET_ID:'valid_sheet_id'}),/still needs to be completed/);
});
test('read-only auth is signed correctly and reads are cached, never written to Sheets',async()=>{
 const f=fixture();const a=await readPrinterQueue(f.env,f.fetcher),b=await readPrinterQueue(f.env,f.fetcher);
 assert.equal(a.configured,true);assert.equal(a.jobs.length,2);assert.equal(a.updatedAt,b.updatedAt);assert.equal(f.requests.length,2);
 assert.deepEqual(f.requests.map(x=>x.method),['POST','GET']);
});
test('private-sheet access denial is not an empty queue',async()=>{
 const f=fixture({denied:true});await assert.rejects(readPrinterQueue(f.env,f.fetcher),/viewer access/);
});
test('atomic delivery claims verify ready status and source, and prevent repeats across tabs',async()=>{
 const f=fixture();const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../drizzle/0001_late_gorilla_man.sql',import.meta.url),'utf8'));
 f.env.DB={prepare(sql){return {bind(...args){return {async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};}};}};
 const queue=await readPrinterQueue(f.env,f.fetcher);
 const claim=(id,source=queue.source,user='test-user')=>printerQueueRoute(new Request('https://local.invalid/api/printer-queue',{method:'POST',body:JSON.stringify({id,source})}),f.env,user,f.fetcher).then(r=>r.json());
 assert.equal((await claim('p1')).claimed,false);assert.equal((await claim('p2','other-source')).claimed,false);
 const results=await Promise.all([claim('p2'),claim('p2')]);assert.equal(results.filter(x=>x.claimed).length,1);
 assert.equal((await claim('p2')).claimed,false);assert.equal((await claim('p2',queue.source,'second-account')).claimed,true);
 db.close();
});

test('lab users can save statuses without a staff allowlist; invalid or stale requests cannot write',async()=>{
 const f=fixture({writeAllowed:true});f.env.PRINTER_QUEUE_ALLOWED_STATUSES=JSON.stringify(['Queued','Printing','Ready']);
 const queue=await readPrinterQueue(f.env,f.fetcher);const input={id:'p1',source:queue.source,status:'Ready',expectedStatus:'Printing'};
 const write=(body=input,user='staff')=>printerQueueRoute(new Request('https://local.invalid/api/printer-queue/status',{method:'POST',body:JSON.stringify(body)}),f.env,user,f.fetcher);
 const read=await printerQueueRoute(new Request('https://local.invalid/api/printer-queue'),f.env,'lab-user',f.fetcher);assert.equal((await read.json()).canEdit,true);await assert.rejects(write({...input,status:'Unapproved'}),error=>error.status===400);
 await assert.rejects(write({...input,expectedStatus:'Queued'}),error=>error.status===409);
 assert.equal(f.requests.filter(x=>x.method==='PUT').length,0);
 assert.equal((await (await write()).json()).updated,true);
 assert.equal(f.requests.filter(x=>x.method==='PUT').length,1);
 const updated=await readPrinterQueue(f.env,f.fetcher,true);assert.equal(updated.jobs[0].status,'Ready');assert.equal(updated.jobs[0].ready,true);
 await assert.rejects(write(),error=>error.status===409);assert.equal(f.requests.filter(x=>x.method==='PUT').length,1);
});
test('blank sheet rows retain their real row offsets for status edits',()=>{
 const jobs=parsePrinterQueue([table[0],[],table[1]]);assert.equal(jobs[0].rowOffset,2);assert.equal(jobs[0].statusIndex,4);
});

test('queue count groups waiting people and reads their estimated waits directly from the Sheet',()=>{
 const data=[['Job ID','Name','Status','Estimated wait','Person ID'],['a','First person','Printing','0 min','u1'],['b','Next person','Queued','12 min','u2'],['b2','Next person','Queued','12 min','u2'],['c','Another person','Queued','20 min','u3'],['d','Done person','Ready','','u4'],['e','Collected person','Collected','','u5']];
 const jobs=parsePrinterQueue(data,{personKey:'Person ID'}),view=queueView(jobs);
 assert.equal(view.waiting.length,2);assert.equal(view.next.person,'Next person');assert.equal(view.next.estimatedWait,'12 min');assert.equal(view.current.person,'First person');assert.equal(view.ready.length,1);
 assert.equal(view.waiting[0].orders.length,2);assert.equal(queueView(parsePrinterQueue([table[0],[...table[1].slice(0,4),'Queued']])).next.estimatedWait,'');
});

test('wait times are made readable without inventing a time',()=>{
 assert.equal(readableWait('12 min'),'12 minutes');assert.equal(readableWait('1 min'),'1 minute');assert.equal(readableWait('1.5 mins'),'1.5 minutes');assert.equal(readableWait('12–15 minutes'),'12–15 minutes');assert.equal(readableWait(''),'');
});

test('shared Sheet reads use verified columns, stable response IDs and Serving call-up alerts without write access',async()=>{
 const {parseSheetCsv,publicQueueRows}=await import('../worker/public-sheet.js');
 const csv='"Timestamp","Status","Name (First and Last)","Are you...","Est. Time"\r\n"10/7/2026 12:00:00","","Local test student","Sticker Printing","25 min"\r\n"10/7/2026 12:00:00","Up Next","Second test student","Sticker Printing","20 min"\r\n"10/7/2026 12:01:00","Completed","Done test student","Sticker Printing","0 min"';
 const mapping={id:'Timestamp',person:'Name (First and Last)',status:'Status',job:'',printer:'',wait:'Est. Time',readyValue:'Serving',servingValue:'Serving',waitingValues:['','Up Next'],allowBlankStatus:true,ignoredStatuses:['Completed','No show']};
 const env={PRINTER_QUEUE_SHEET_ID:'public_fixture_'+crypto.randomUUID(),PRINTER_QUEUE_RANGE:"'Form Responses 1'!A1:J1940",PRINTER_QUEUE_PUBLIC_READ:'true',PRINTER_QUEUE_PUBLIC_QUERY:'select A,B,C,D,J',PRINTER_QUEUE_COLUMNS:JSON.stringify(mapping),PRINTER_QUEUE_GOOGLE_CREDENTIALS:'must-not-use'};
 let calls=0;
 const fetcher=async(url,options)=>{calls++;assert.equal(new URL(url).hostname,'docs.google.com');assert.equal(new URL(url).searchParams.get('tq'),'select A,B,C,D,J');assert.equal(options.headers,undefined);assert.equal(options.method,undefined);return new Response(csv,{headers:{'content-type':'text/csv'}});};
 const queue=await readPrinterQueue(env,fetcher);assert.equal(queue.jobs.length,2);assert.notEqual(queue.jobs[0].id,queue.jobs[1].id);assert.equal(queueView(queue.jobs).waiting.length,2);assert.equal(queueView(queue.jobs).next.estimatedWait,'20 min');
 const again=await publicQueueRows(parseSheetCsv(csv),mapping);assert.equal(again[1][0],queue.jobs[0].id);
 const changed=parsePrinterQueue(await publicQueueRows(parseSheetCsv(csv.replace('"Up Next"','"Serving"')),mapping),mapping);
 const alerts=newlyReadyJobs(queue.jobs,changed);assert.equal(alerts.length,1);assert.match(printReadyNotification(alerts[0]).title,/it’s your turn/);assert.match(printReadyNotification(alerts[0]).message,/come to the DCI Lab printer/);assert.deepEqual(newlyReadyJobs(null,changed),[]);
 assert.equal((await (await printerQueueRoute(new Request('https://local.invalid/api/printer-queue'),env,'lab',fetcher)).json()).canEdit,false);assert.equal(calls,1);
 assert.deepEqual(parseSheetCsv('"Name","Note"\n"Test","line 1\nline ""2"""'),[['Name','Note'],['Test','line 1\nline "2"']]);assert.throws(()=>parseSheetCsv('"incomplete'),/incomplete/);
 await assert.rejects(readPrinterQueue({...env,PRINTER_QUEUE_SHEET_ID:'denied_'+crypto.randomUUID()},async()=>new Response('<html>Sign in</html>',{headers:{'content-type':'text/html'}})),/no longer readable/);
});

test('manual Rolando entries without timestamps remain visible and retain IDs when statuses change',async()=>{
 const {publicQueueRows}=await import('../worker/public-sheet.js');
 const mapping={id:'Timestamp',person:'Name',status:'Status',allowBlankStatus:true,waitingValues:[''],ignoredStatuses:['Completed']};
 const rows=[['Timestamp','Name','Status'],['','Test person',''],['','Test person',''],['','Other person','']];
 const original=parsePrinterQueue(await publicQueueRows(rows,mapping),mapping);
 assert.equal(original.length,3);assert.equal(new Set(original.map(job=>job.id)).size,3);
 const completed=rows.map(row=>[...row]);completed[1][2]='Completed';
 const after=parsePrinterQueue(await publicQueueRows(completed,mapping),mapping);
 assert.equal(after[0].id,original[1].id);assert.equal(after[1].id,original[2].id);
});

test('the latest outage marker hides estimates and blocks call-up claims until a later serving or completed entry',async()=>{
 const {printerIsDown}=await import('../worker/public-sheet.js');
 const values=[['Timestamp','Status','Name'],['earlier','Serving','Test person'],['later','Printer Down','Another person']];
 assert.equal(printerIsDown(values,{servingValue:'Serving',readyValue:'Serving'}),true);
 assert.equal(printerIsDown([...values,['new','','Waiting person']],{servingValue:'Serving',readyValue:'Serving'}),true);
 assert.equal(printerIsDown([...values,['new','Up Next','Waiting person']],{servingValue:'Serving',readyValue:'Serving'}),true);
 assert.equal(printerIsDown([...values,['new','Serving','Next person']],{servingValue:'Serving',readyValue:'Serving'}),false);
 const f=fixture({values:[table[0],['p1','Test person','','','Ready'],['p2','Down person','','','Printer Down']]});
 const queue=await readPrinterQueue(f.env,f.fetcher);assert.equal(queue.printerDown,true);
 f.env.DB={prepare(){throw Error('An outage must not record delivery claims');}};
 const result=await printerQueueRoute(new Request('https://local.invalid/api/printer-queue',{method:'POST',body:JSON.stringify({id:'p1',source:queue.source})}),f.env,'lab',f.fetcher);
 assert.equal((await result.json()).claimed,false);
});

test('new-arrival wait adds variable print times, not just the Up Next time or person count', async()=>{
 const {estimatedQueueWait}=await import('../shared/printer-queue.js');
 const jobs=parsePrinterQueue([['Job ID','Name','Status','Estimated wait'],['a','Serving person','Serving','8 min'],['b','Next person','Up Next','5 min'],['b2','Next person','','15 min'],['c','Finished person','Completed','500 min']],{readyValue:'Serving',servingValue:'Serving',waitingValues:['','Up Next'],allowBlankStatus:true});
 assert.equal(queueView(jobs).waiting.length,1);
 assert.deepEqual(estimatedQueueWait(jobs),{minimum:28,maximum:28,reason:'calculated',text:'28 minutes'});
 const shorter=jobs.filter(job=>job.id!=='b2');assert.equal(estimatedQueueWait(shorter).maximum,13);
 assert.equal(estimatedQueueWait([{...jobs[0],estimatedWait:'7.5 min'},{...jobs[1],estimatedWait:'0.2'}]).maximum,8);
 assert.deepEqual(estimatedQueueWait([],false),{minimum:0,maximum:0,reason:'calculated',text:'No wait'});
 assert.equal(estimatedQueueWait(jobs,true).reason,'down');
});

test('staff-entered duration units and ranges work; missing times or conflicting Serving rows never invent a wait',async()=>{
 const {estimatedQueueWait}=await import('../shared/printer-queue.js');
 const job=(id,time,extra={})=>({id,person:id,personKey:id,waiting:true,serving:false,ready:false,estimatedWait:time,...extra});
 assert.equal(estimatedQueueWait([job('a','10–15 min'),job('b','5-10 minutes')]).text,'15–25 minutes');
 assert.equal(estimatedQueueWait([job('a','1 hour'),job('b','1 hr 30 min')]).maximum,150);
 for(const time of ['', 'later', '-5', '15–10 min']) assert.equal(estimatedQueueWait([job('a',time),job('b','20 min')]).reason,'missing-time');
 assert.equal(estimatedQueueWait([job('a','10 min',{serving:true,ready:true}),job('b','5 min',{serving:true,ready:true})]).reason,'multiple-serving');
});

test('Rolando rough estimates use type and quantity and never replace entered times',async()=>{
 const {estimatedQueueWait}=await import('../shared/printer-queue.js');
 const waiting=(id,time='',job='Sticker Printing',quantity='50')=>({id,person:id,personKey:id,waiting:true,serving:false,ready:false,pickup:false,estimatedWait:time,job,quantity});
 const options={roughRolando:true};
 assert.deepEqual(estimatedQueueWait([waiting('a'),waiting('b')],false,options),{minimum:30,maximum:30,reason:'calculated',text:'About 30 minutes',approximate:true});
 assert.equal(estimatedQueueWait([waiting('a','10 min'),waiting('b')],false,options).text,'About 25 minutes');
 assert.equal(estimatedQueueWait([waiting('a','10 min')],false,options).text,'10 minutes');
 assert.equal(estimatedQueueWait([{...waiting('a'),waiting:false,serving:true}],false,options).text,'About 0–15 minutes');
 assert.equal(estimatedQueueWait([waiting('a','','Poster Printing','1')],false,options).text,'About 10 minutes');
 assert.equal(estimatedQueueWait([waiting('a','','Heat Transfer Printing','2')],false,options).text,'About 20 minutes');
 for (const quantity of ['', '18x32', '800mm', '201']) assert.equal(estimatedQueueWait([waiting('a','','Sticker Printing',quantity)],false,options).text,'About 10–20 minutes');
 assert.equal(estimatedQueueWait([waiting('a','','Unknown','1')],false,options).text,'About 10–20 minutes');
 assert.equal(estimatedQueueWait([{...waiting('a','','Unknown','1'),waiting:false,serving:true}],false,options).text,'About 0–20 minutes');
 assert.equal(estimatedQueueWait([],false,options).text,'No wait');
});
