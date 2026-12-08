import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.__VIBES_BRAND__ = { schedule: { timeZone: 'America/Los_Angeles', hours: { weekdays: [1,2,3,4,5], opens: 630, closes: 1140 } } };
const { parsePrintStart, printDurationHours, labIsOpen, nextLabOpening, estimatedBambuWait } = await import('../shared/bambu-wait.js');
const time = text => parsePrintStart(text);
const serving = (start,hours) => ({id:'current',person:'Current',serving:true,startedAt:start,printHours:hours});
const queued = (id,hours,isClass=false) => ({id,person:id,waiting:true,printHours:hours,isClass});

test('lab hours are Pacific weekdays 10:30–19:00, including weekend and daylight-saving boundaries',()=>{
  assert.equal(labIsOpen(time('2026-10-14 10:29')),false);
  assert.equal(labIsOpen(time('2026-10-14 10:30')),true);
  assert.equal(labIsOpen(time('2026-10-14 19:00')),false);
  assert.equal(nextLabOpening(time('2026-10-16 19:00')),time('2026-10-19 10:30'));
  assert.equal(nextLabOpening(time('2026-10-30 19:00')),time('2026-11-02 10:30'));
  assert.equal(parsePrintStart('10/14/2026 10:30:00 AM'),time('2026-10-14 10:30'));
  assert.equal(parsePrintStart('2026-10-14T17:30:00Z'),time('2026-10-14 10:30'));
  for(const value of ['2026-02-30 10:30','2026-02-30T10:30:00Z','2027-03-14 02:30','not a time']) assert.equal(time(value),null);
});

test('current prints continue after closing; queued jobs and new arrivals wait for opening',()=>{
  const now=time('2026-10-14 18:30');
  const result=estimatedBambuWait([serving('2026-10-14 18:00','3'),queued('next','1.5')],now);
  assert.equal(result.availableAt,time('2026-10-15 12:00'));
  assert.equal(result.minutes,1050);
  assert.equal(estimatedBambuWait([serving('2026-10-16 18:00','20')],time('2026-10-16 18:30')).availableAt,time('2026-10-19 10:30'));
  assert.equal(estimatedBambuWait([],time('2026-10-14 12:00')).text,'No wait');
  assert.equal(estimatedBambuWait([],time('2026-10-17 12:00')).availableAt,time('2026-10-19 10:30'));
});

test('class jobs go first without changing the current finish, and bad/stale timing never becomes a fake wait',()=>{
  const result=estimatedBambuWait([serving('2026-10-14 17:30','1'),queued('general','1'),queued('class','2',true)],time('2026-10-14 18:00'));
  assert.equal(result.availableAt,time('2026-10-15 11:30'));
  assert.equal(estimatedBambuWait([serving('2026-10-14 10:30','1')],time('2026-10-14 12:00')).reason,'overdue');
  assert.equal(estimatedBambuWait([serving('2026-10-15 10:30','1')],time('2026-10-14 12:00')).reason,'future-start');
  assert.equal(estimatedBambuWait([queued('missing','')],time('2026-10-14 12:00')).reason,'missing-duration');
  assert.equal(estimatedBambuWait([serving('','2')],time('2026-10-14 12:00')).reason,'missing-current-time');
  assert.equal(printDurationHours('90 min'),1.5);assert.equal(printDurationHours('1 hour 30 minutes'),1.5);assert.equal(printDurationHours('0'),null);
});
