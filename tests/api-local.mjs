import assert from 'node:assert/strict';
const url = process.env.POP_STUDIO_TEST_API || 'http://127.0.0.1:8788';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error('This integration check is restricted to a local test server.');
const user = `schedule-test-${crypto.randomUUID()}`;
async function call(path, method = 'GET', value) {
 const response = await fetch(url + path, { method, headers: { 'oai-authenticated-user-id': user, 'content-type': 'application/json' }, body: value ? JSON.stringify(value) : undefined });
 return { status: response.status, body: await response.json() };
}
const item = { id: 'test', title: 'Schedule check', message: '', style: 'soft', color: '#a50034', time: '14:30', duration: 30, enabled: true, scheduleType: 'weekly', weekdays: [1, 3, 5], dates: [], imageData: '', imageFit: 'contain' };
try {
 let result = await call('/api/notifications', 'PUT', { changes: [item], removed: [] });
 assert.equal(result.status, 200); assert.equal(result.body.notifications[0].style, 'bold');
 assert.deepEqual(result.body.notifications[0].weekdays, [1,3,5]);
 for (const [occurrence, claimed] of [['2026-10-08T14:30',false],['2026-10-07T14:30',true],['2026-10-07T14:30',false],['2026-10-09T14:31',false]]) {
  assert.equal((await call('/api/claim', 'POST', {id:item.id,occurrence})).body.claimed, claimed);
 }
 result = await call('/api/notifications', 'PUT', { changes: [{...item, scheduleType:'dates', dates:['2026-12-25','2027-01-01']}], removed:[] });
 assert.equal(result.status, 200);
 assert.equal((await call('/api/claim','POST',{id:item.id,occurrence:'2026-12-24T14:30'})).body.claimed,false);
 assert.equal((await call('/api/claim','POST',{id:item.id,occurrence:'2026-12-25T14:30'})).body.claimed,true);
 assert.equal((await call('/api/claim','POST',{id:item.id,occurrence:'2026-12-25T14:30'})).body.claimed,false);
 assert.equal((await call('/api/claim','POST',{id:item.id,occurrence:'2027-12-25T14:30'})).body.claimed,false);
 result=await call('/api/notifications','PUT',{changes:[{...item,scheduleType:'dates',dates:['2026-02-29']}],removed:[]});
 assert.equal(result.status,400);
 assert.equal((await call('/api/claim','POST',{id:item.id,occurrence:'2026-02-30T14:30'})).status,400);
 console.log('Local API verified: Bold conversion, weekday/date eligibility, persistence, duplicate prevention, invalid-date rejection.');
} finally { await call('/api/notifications','PUT',{changes:[],removed:[item.id]}); }
