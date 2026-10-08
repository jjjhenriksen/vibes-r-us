import test from 'node:test';
import assert from 'node:assert/strict';
import { isCalendarDate, normalizeSchedule, validateSchedule, isScheduledOccurrence, scheduleLabel } from '../shared/schedule.js';

const base = { enabled: true, time: '14:30' };
test('old schedules remain daily and only fire at their saved time', () => {
  assert.equal(normalizeSchedule(base).scheduleType, 'daily');
  assert.equal(isScheduledOccurrence(base, '2026-10-07T14:30'), true);
  assert.equal(isScheduledOccurrence(base, '2026-10-07T14:31'), false);
  assert.equal(isScheduledOccurrence({ ...base, enabled: false }, '2026-10-07T14:30'), false);
});
test('selected weekdays match the local calendar day, including weekends', () => {
  const item = { ...base, scheduleType: 'weekly', weekdays: [1, 3, 5] };
  assert.equal(isScheduledOccurrence(item, '2026-10-07T14:30'), true);
  assert.equal(isScheduledOccurrence(item, '2026-10-08T14:30'), false);
  assert.equal(isScheduledOccurrence(item, '2026-10-12T14:30'), true);
  assert.equal(isScheduledOccurrence({ ...item, weekdays: [0] }, '2026-10-11T14:30'), true);
  assert.equal(scheduleLabel(item), 'Mon, Wed, Fri');
});
test('calendar dates fire only on the exact chosen date and year', () => {
  const item = { ...base, scheduleType: 'dates', dates: ['2026-12-25', '2027-01-01'] };
  assert.equal(isScheduledOccurrence(item, '2026-12-25T14:30'), true);
  assert.equal(isScheduledOccurrence(item, '2027-01-01T14:30'), true);
  assert.equal(isScheduledOccurrence(item, '2027-12-25T14:30'), false);
  assert.equal(isScheduledOccurrence(item, '2026-12-24T14:30'), false);
});
test('reject invalid dates, empty selections, malformed fields and impossible occurrences', () => {
  assert.equal(isCalendarDate('2028-02-29'), true);
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '10/7/2026']) assert.equal(isCalendarDate(date), false);
  for (const item of [{scheduleType:'weekly',weekdays:[]}, {scheduleType:'dates',dates:[]}, {weekdays:'Monday'}, {weekdays:[8]}, {dates:['2026-02-29']}, {scheduleType:'other'}]) assert.ok(validateSchedule(item));
  assert.equal(isScheduledOccurrence(base, '2026-02-30T14:30'), false);
  assert.equal(isScheduledOccurrence(base, '2026-10-07T24:30'), false);
});
test('normalization sorts and deduplicates selections', () => {
  assert.deepEqual(normalizeSchedule({ scheduleType: 'dates', weekdays: [5, 1, 5], dates: ['2027-01-01', '2026-12-25', '2027-01-01'] }), { scheduleType: 'dates', weekdays: [1, 5], dates: ['2026-12-25', '2027-01-01'] });
});
