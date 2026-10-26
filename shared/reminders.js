import { isScheduledOccurrence, normalizeSchedule, validateSchedule } from './schedule.js';

export function occurrenceForDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}

export function validateReminder(item) {
  if (!['reminder', 'countdown'].includes(item.kind ?? 'reminder')) return 'Choose a notification type.';
  if (item.kind === 'countdown' && (!Number.isInteger(item.countdownMinutes ?? 15) || (item.countdownMinutes ?? 15) < 1 || (item.countdownMinutes ?? 15) > 1440)) return 'Start the countdown 1–1440 minutes before the target time.';
  return null;
}

export function nextOccurrence(item, now = new Date(), firedOccurrence) {
  if (!item.enabled || validateSchedule(item) || validateReminder(item) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) return null;
  const [hours, minutes] = item.time.split(':').map(Number);
  const schedule = normalizeSchedule(item);
  const cutoff = new Date(now); cutoff.setSeconds(0, 0);
  const days = schedule.scheduleType === 'dates' ? schedule.dates.map(day => {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date, 12);
  }) : Array.from({ length: 8 }, (_, offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12));
  for (const day of days) {
    const target = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
    // A nonexistent local clock time (spring DST change) must not shift the reminder.
    if (target.getHours() !== hours || target.getMinutes() !== minutes || target < cutoff) continue;
    const occurrence = occurrenceForDate(target);
    if (occurrence === item.lastFired || occurrence === firedOccurrence || !isScheduledOccurrence(item, occurrence)) continue;
    const startsAt = item.kind === 'countdown' ? target.getTime() - (item.countdownMinutes ?? 15) * 60000 : target.getTime();
    return { item, occurrence, target: target.getTime(), startsAt };
  }
  return null;
}

export function nextReminder(items, now = new Date(), fired = {}) {
  return items.map(item => nextOccurrence(item, now, fired[item.id])).filter(Boolean).sort((a, b) => a.startsAt - b.startsAt || a.target - b.target)[0] ?? null;
}

export function previousReminder(items, now = new Date()) {
  let previous = null;
  for (const item of items) {
    if (!item.enabled || validateSchedule(item) || validateReminder(item) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) continue;
    const [hours, minutes] = item.time.split(':').map(Number);
    const schedule = normalizeSchedule(item);
    const days = schedule.scheduleType === 'dates' ? schedule.dates.map(day => {
      const [year, month, date] = day.split('-').map(Number);
      return new Date(year, month - 1, date, 12);
    }) : Array.from({length: 10}, (_, offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 - offset, 12));
    for (const day of days) {
      const target = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
      if (target.getHours() !== hours || target.getMinutes() !== minutes) continue;
      const occurrence = occurrenceForDate(target);
      if (!isScheduledOccurrence(item, occurrence)) continue;
      const startsAt = target.getTime() - (item.kind === 'countdown' ? (item.countdownMinutes ?? 15) * 60000 : 0);
      if (startsAt <= now.getTime() && (!previous || startsAt > previous.startsAt)) previous = {item, occurrence, target: target.getTime(), startsAt};
    }
  }
  return previous;
}

export function durationParts(milliseconds) {
  const total = Math.max(0, Math.ceil(milliseconds / 60000));
  const days = Math.floor(total / 1440), hours = Math.floor((total % 1440) / 60), minutes = total % 60;
  return [[days, 'day'], [hours, 'hour'], [minutes, 'minute']].filter(([value]) => value > 0).map(([value, unit]) => ({ value, unit: value === 1 ? unit : `${unit}s` })).concat(total === 0 ? [{ value: 0, unit: 'minutes' }] : []);
}

export function formatRemaining(milliseconds) {
  if (milliseconds <= 0) return 'Due now';
  return durationParts(milliseconds).map(({ value, unit }) => `${value} ${unit}`).join(' ');
}

export function countdownMinutesRemaining(target, now = Date.now()) {
  return Math.max(0, Math.ceil((target - now) / 60000));
}
