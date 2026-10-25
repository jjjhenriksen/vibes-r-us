// Use the lab display's local calendar, matching notification scheduling.
export function isChristmasSeason(date = new Date()) {
  return date.getMonth() === 10 || (date.getMonth() === 11 && date.getDate() <= 25);
}

export function isHalloweenSeason(date = new Date()) {
  return date.getMonth() === 9;
}

export function seasonalDisplayTheme(date = new Date()) {
  if (isHalloweenSeason(date)) return 'halloween';
  if (isChristmasSeason(date)) return 'christmas';
  return null;
}

export function effectiveDisplayTheme(preferredTheme, date = new Date()) {
  return seasonalDisplayTheme(date) || (['christmas', 'halloween'].includes(preferredTheme) ? preferredTheme : 'standard');
}
