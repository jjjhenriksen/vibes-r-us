import test from 'node:test';
import assert from 'node:assert/strict';
import { nextOccurrence, nextReminder, previousReminder, formatRemaining, durationParts, countdownMinutesRemaining, validateReminder } from '../shared/reminders.js';

process.env.TZ = 'America/Los_Angeles';
const base = { id: 'door', enabled: true, title: 'Close Tech Shop Door', time: '17:00' };
const local = (day, hours, minutes = 0) => new Date(2026, 9, day, hours, minutes);

test('previous reminder follows actual schedule boundaries, including countdowns and earlier dates', () => {
  const later = {...base,id:'later',time:'18:00'};
  assert.equal(previousReminder([base,later],local(12,17,30)).item.id,'door');
  assert.equal(previousReminder([base,later],local(12,16)).item.id,'later');
  assert.equal(previousReminder([{...base,enabled:false}],local(12,18)),null);
  assert.equal(previousReminder([{...base,scheduleType:'dates',dates:['2026-10-01']}],local(12,12)).occurrence,'2026-10-01T17:00');
  const midnight={...base,kind:'countdown',time:'00:15',countdownMinutes:30,scheduleType:'dates',dates:['2026-10-13']};
  assert.equal(previousReminder([midnight],local(12,23,50)).startsAt,local(12,23,45).getTime());
  assert.equal(previousReminder([midnight],local(12,23,44)),null);
  assert.equal(previousReminder([{...base,scheduleType:'dates',dates:['2027-03-14'],time:'02:30'}],new Date(2027,2,14,4)),null);
});

test('next-reminder chooses the earliest enabled schedule and skips delivered occurrences', () => {
  const items = [base, { ...base, id: 'later', time: '18:00' }, { ...base, id: 'paused', enabled: false, time: '16:00' }];
  assert.equal(nextReminder(items, local(12, 15, 30)).item.id, 'door');
  assert.equal(formatRemaining(nextReminder(items, local(12, 15, 30)).startsAt - local(12, 15, 30)), '1 hour 30 minutes');
  assert.equal(nextReminder(items, local(12, 17), { door: '2026-10-12T17:00' }).item.id, 'later');
  assert.equal(nextOccurrence({ ...base, lastFired: '2026-10-12T17:00' }, local(12, 17)).occurrence, '2026-10-13T17:00');
  assert.equal(nextReminder([], local(12, 12)), null);
});

test('weekdays, exact calendar dates, past dates and minute boundaries match the existing scheduler', () => {
  assert.equal(nextOccurrence({ ...base, scheduleType: 'weekly', weekdays: [1] }, local(12, 18)).occurrence, '2026-10-19T17:00');
  assert.equal(nextOccurrence({ ...base, scheduleType: 'dates', dates: ['2026-10-01', '2027-01-01'] }, local(12, 12)).occurrence, '2027-01-01T17:00');
  assert.equal(nextOccurrence({ ...base, scheduleType: 'dates', dates: ['2026-10-01'] }, local(12, 12)), null);
  assert.equal(nextOccurrence(base, new Date(2026,9,12,17,0,30)).occurrence, '2026-10-12T17:00');
  assert.equal(nextOccurrence(base, local(12,17,1)).occurrence, '2026-10-13T17:00');
});

test('countdowns start before their target, including across midnight, and use the target date for claims', () => {
  const countdown = { ...base, kind: 'countdown', time: '00:15', countdownMinutes: 30, scheduleType: 'dates', dates: ['2026-10-13'] };
  const next = nextOccurrence(countdown, local(12,23,45));
  assert.equal(next.occurrence, '2026-10-13T00:15');
  assert.equal(next.startsAt, local(12,23,45).getTime());
  assert.equal(countdownMinutesRemaining(next.target, local(12,23,45).getTime()), 30);
  assert.equal(countdownMinutesRemaining(next.target, next.target - 1), 1);
  assert.equal(countdownMinutesRemaining(next.target, next.target + 60000), 0);
  assert.equal(nextOccurrence(countdown, local(12,23,45), next.occurrence), null);
});

test('footer timing includes countdown start, formatting is rounded up, and invalid countdowns are rejected', () => {
  const countdown = { ...base, id: 'closing', kind: 'countdown', time: '18:00', countdownMinutes: 120 };
  assert.equal(nextReminder([base, countdown], local(12,15)).item.id, 'closing');
  assert.equal(formatRemaining(1), '1 minute');
  assert.equal(formatRemaining(0), 'Due now');
  assert.equal(formatRemaining(2*86400000+3600000), '2 days 1 hour');
  assert.equal(formatRemaining(3600000), '1 hour');
  assert.equal(formatRemaining(59*60000), '59 minutes');
  assert.equal(formatRemaining(2*3600000), '2 hours');
  assert.deepEqual(durationParts(0), [{value:0,unit:'minutes'}]);
  for (const minutes of [0, -1, 1441, 1.5, '', '15']) assert.ok(validateReminder({kind:'countdown',countdownMinutes:minutes}));
  assert.equal(validateReminder({kind:'countdown',countdownMinutes:15}), null);
});

test('a nonexistent DST clock time is skipped instead of silently shifting', () => {
  const item = { ...base, time: '02:30', scheduleType: 'dates', dates: ['2027-03-14'] };
  assert.equal(nextOccurrence(item, new Date(2027,2,14,0)), null);
});
