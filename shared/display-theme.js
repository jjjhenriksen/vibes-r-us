// Use the display’s local calendar, matching notification scheduling.
export const MONTHLY_THEME = 'monthly';
export const DISPLAY_THEME_OPTIONS = [
  [MONTHLY_THEME, 'Monthly rotation'], ['standard', 'Standard'],
  ['fresh-build', 'Fresh Build'],
  ['sticker-valentine', 'Sticker Valentine'],
  ['slice-of-luck', 'Slice of Luck'],
  ['poppy-circuit', 'Poppy Circuit'],
  ['prism-lab', 'Prism Lab'],
  ['tide-pool', 'Tide Pool'],
  ['mission-control', 'Mission Control'],
  ['rubber-duck', 'Rubber Duck Debugging'],
  ['workbench', 'Back to the Workbench'],
  ['halloween', 'Halloween'],
  ['riso-night', 'Riso Night'],
  ['christmas', 'Christmas'],
];
const THEME_IDS = new Set(DISPLAY_THEME_OPTIONS.map(([id]) => id));
const MONTHS = DISPLAY_THEME_OPTIONS.slice(2).map(([id]) => id);

export function normalizeDisplayTheme(value) {
  return THEME_IDS.has(value) ? value : MONTHLY_THEME;
}

export function monthlyDisplayTheme(date = new Date()) {
  if (date.getMonth() === 11 && date.getDate() > 25) return 'standard';
  return MONTHS[date.getMonth()] ?? 'standard';
}

export function effectiveDisplayTheme(preferredTheme, date = new Date()) {
  const choice = normalizeDisplayTheme(preferredTheme);
  return choice === MONTHLY_THEME ? monthlyDisplayTheme(date) : choice;
}
