export const WEEKDAYS = [
  { value: 1, short: 'M', name: 'Monday', label: 'Mon' },
  { value: 2, short: 'T', name: 'Tuesday', label: 'Tue' },
  { value: 3, short: 'W', name: 'Wednesday', label: 'Wed' },
  { value: 4, short: 'Th', name: 'Thursday', label: 'Thu' },
  { value: 5, short: 'F', name: 'Friday', label: 'Fri' },
  { value: 6, short: 'Sa', name: 'Saturday', label: 'Sat' },
  { value: 0, short: 'Su', name: 'Sunday', label: 'Sun' },
];

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function normalizeSchedule(value) {
  return {
    scheduleType: value.scheduleType ?? 'daily',
    weekdays: [...new Set(value.weekdays ?? [1, 2, 3, 4, 5])].sort((a, b) => a - b),
    dates: [...new Set(value.dates ?? [])].sort(),
  };
}

export function validateSchedule(value) {
  const type = value.scheduleType ?? 'daily';
  if (!['daily', 'weekly', 'dates'].includes(type)) return 'Choose a schedule type.';
  if (value.weekdays !== undefined && (!Array.isArray(value.weekdays) || value.weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6))) return 'Choose valid weekdays.';
  if (value.dates !== undefined && (!Array.isArray(value.dates) || value.dates.length > 100 || value.dates.some(date => !isCalendarDate(date)))) return 'Choose valid calendar dates (up to 100).';
  if (type === 'weekly' && !(value.weekdays ?? [1, 2, 3, 4, 5]).length) return 'Select at least one weekday.';
  if (type === 'dates' && !value.dates?.length) return 'Add at least one calendar date.';
  return null;
}

export function isScheduledOccurrence(item, occurrence) {
  if (!item.enabled || typeof occurrence !== 'string' || !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(occurrence)) return false;
  const day = occurrence.slice(0, 10);
  if (!isCalendarDate(day) || item.time !== occurrence.slice(11) || validateSchedule(item)) return false;
  const schedule = normalizeSchedule(item);
  if (schedule.scheduleType === 'weekly') return schedule.weekdays.includes(new Date(`${day}T12:00:00Z`).getUTCDay());
  if (schedule.scheduleType === 'dates') return schedule.dates.includes(day);
  return true;
}

export function formatCalendarDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
}

export function scheduleLabel(item) {
  const schedule = normalizeSchedule(item);
  if (schedule.scheduleType === 'weekly') return WEEKDAYS.filter(day => schedule.weekdays.includes(day.value)).map(day => day.label).join(', ') || 'No weekdays selected';
  if (schedule.scheduleType === 'dates') return schedule.dates.length === 1 ? formatCalendarDate(schedule.dates[0]) : `${schedule.dates.length} calendar dates`;
  return 'Every day';
}
