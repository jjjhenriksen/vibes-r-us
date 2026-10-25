// Use the lab display's local calendar, matching notification scheduling.
export function isChristmasSeason(date = new Date()) {
  return date.getMonth() === 10 || (date.getMonth() === 11 && date.getDate() <= 25);
}

export function effectiveDisplayTheme(preferredTheme, date = new Date()) {
  return isChristmasSeason(date) || preferredTheme === 'christmas' ? 'christmas' : 'standard';
}
