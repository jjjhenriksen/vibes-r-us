import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
globalThis.__VIBES_BRAND__ = { schedule: { timeZone: 'America/Los_Angeles', hours: { weekdays: [1,2,3,4,5], opens: 630, closes: 1140 } } };
const { queueNotices, queueNoticeBatch, queueNoticeNotification, parsePrinterQueue } = await import('../shared/printer-queue.js');
const { printerQueueRoute, readPrinterQueue } = await import('../worker/printer-queue.js');
const { parsePrintStart } = await import('../shared/bambu-wait.js');
const { DEFAULT_QUEUE_COLUMNS } = await import('../shared/queues.js');

test('Bambu baselines old rows and detects independent turn and pickup transitions', () => {
  const waiting = {id:'job-1',person:'Test student',job:'Model',printer:'Bambu A',serving:false,pickup:false};
  const serving = {...waiting,serving:true}, pickup = {...waiting,pickup:true};
  assert.deepEqual(queueNotices(null,[serving,pickup],'bambu'),[]);
  assert.deepEqual(queueNotices([waiting],[serving],'bambu'),[{job:serving,phase:'turn'}]);
  assert.deepEqual(queueNotices([serving],[serving],'bambu'),[]);
  assert.deepEqual(queueNotices([serving],[pickup],'bambu'),[{job:pickup,phase:'pickup'}]);
  const turn=queueNoticeNotification({job:serving,phase:'turn'},'bambu');
  const ready=queueNoticeNotification({job:pickup,phase:'pickup'},'bambu');
  assert.match(turn.title,/your turn on 3D printer/);assert.match(ready.message,/Pick up Model at Bambu A/);
  assert.match(queueNoticeNotification({job:{...pickup,printer:''},phase:'pickup'},'bambu').message,/at 3D printer/);
  assert.notEqual(turn.id,ready.id);assert.equal(turn.style,'bold');assert.equal(turn.sound,false);
  assert.match(queueNoticeNotification({job:{...serving,ready:true},phase:'turn'},'rolando').title,/your turn!/);
  const parsed=parsePrinterQueue([['Job ID','Name','Status'],['1','Test','Ready for pickup']],{pickupValue:'Ready for pickup'});
  assert.equal(parsed[0].pickup,true);assert.equal(parsed[0].serving,false);
});

test('printer pauses retain new and already-held Bambu phases without replaying startup or stale events',()=>{
  const waiting={id:'job-1',person:'Test',waiting:true,serving:false,pickup:false,ready:false};
  const serving={...waiting,waiting:false,serving:true,ready:true},pickup={...waiting,waiting:false,pickup:true};
  for(const [before,after,phase] of [[waiting,serving,'turn'],[serving,pickup,'pickup']]) {
    const paused=queueNoticeBatch([before],[after],'bambu',true);
    assert.deepEqual(paused.notices,[]);assert.deepEqual(paused.baseline,[]);
    const heldAgain=queueNoticeBatch(paused.baseline,[after],'bambu',true);
    assert.deepEqual(heldAgain.baseline,[]);
    const resumed=queueNoticeBatch(heldAgain.baseline,[after],'bambu');
    assert.deepEqual(resumed.notices.map(notice=>notice.phase),[phase]);
    assert.deepEqual(queueNoticeBatch(resumed.baseline,[after],'bambu').notices,[]);
  }
  const startup=queueNoticeBatch(null,[pickup],'bambu',true);
  assert.deepEqual(queueNoticeBatch(startup.baseline,[pickup],'bambu').notices,[]);
  const closed={...pickup,pickup:false};
  assert.deepEqual(queueNoticeBatch([], [closed], 'bambu').notices,[]);
  const legacy=queueNoticeBatch([waiting],[serving],'rolando',true);
  assert.deepEqual(queueNoticeBatch(legacy.baseline,[serving],'rolando').notices,[]);
});

test('Bambu claims each phase once, check current status/source, and defer outside Pacific service hours',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0001_late_gorilla_man.sql',import.meta.url),'utf8'));
  const originalNow=Date.now;
  let clock=parsePrintStart('2026-10-16 18:00'),status='Serving';
  Date.now=()=>clock;
  const env={PRINTER_QUEUE_ID:'bambu',PRINTER_QUEUE_SHEET_ID:`test_${crypto.randomUUID()}`,PRINTER_QUEUE_RANGE:'Queue!A1:C100',PRINTER_QUEUE_PUBLIC_READ:'true',PRINTER_QUEUE_PUBLIC_QUERY:'select A,B,C',PRINTER_QUEUE_COLUMNS:JSON.stringify({...DEFAULT_QUEUE_COLUMNS,id:'Job ID',job:'',printer:'',wait:'',readyValue:'Serving',servingValue:'Serving',pickupValue:'Ready for pickup'}),DB:{prepare(sql){return{bind(...args){return{async run(){return{meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};}};}}};
  const fetcher=async()=>new Response(`"Job ID","Name","Status"\n"job-1","Test student","${status}"\n`,{headers:{'content-type':'text/csv'}});
  try {
    const queue=await readPrinterQueue(env,fetcher);
    assert.ok(queue.source.startsWith('bambu:'));assert.match(queue.configuration,/^[a-f0-9]{64}$/);
    const id=queue.jobs[0].id;
    const claim=(phase,source=queue.source)=>printerQueueRoute(new Request('https://local.invalid/api/queues/bambu',{method:'POST',body:JSON.stringify({id,source,phase})}),env,'lab',fetcher).then(r=>r.json());
    await assert.rejects(claim('other'),error=>error.status===400);
    assert.equal((await claim('turn','other-sheet')).claimed,false);
    assert.equal((await claim('pickup')).claimed,false);
    const simultaneous=await Promise.all([claim('turn'),claim('turn')]);
    assert.equal(simultaneous.filter(item=>item.claimed).length,1);
    assert.equal((await claim('turn')).claimed,false);
    status='Ready for pickup';clock=parsePrintStart('2026-10-16 19:00');
    assert.equal((await claim('pickup')).claimed,false);
    clock=parsePrintStart('2026-10-17 12:00');assert.equal((await claim('pickup')).claimed,false);
    clock=parsePrintStart('2026-10-19 10:29');assert.equal((await claim('pickup')).claimed,false);
    clock=parsePrintStart('2026-10-19 10:30');
    assert.equal((await claim('pickup')).claimed,true);assert.equal((await claim('pickup')).claimed,false);
    assert.deepEqual(db.prepare('SELECT job_id FROM printer_queue_deliveries ORDER BY job_id').all().map(row=>row.job_id),[`pickup:${id}`,`turn:${id}`]);
    assert.equal((await claim('turn')).claimed,false);
    const changed=await readPrinterQueue({...env,PRINTER_QUEUE_COLUMNS:JSON.stringify({...JSON.parse(env.PRINTER_QUEUE_COLUMNS),personKey:'Name'})},fetcher);
    assert.notEqual(changed.configuration,queue.configuration);
  } finally {Date.now=originalNow;db.close();}
});
