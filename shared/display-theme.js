// Use the display’s local calendar, matching notification scheduling.
export const MONTHLY_DISPLAY_THEMES = ['fresh-build', 'sticker-valentine', 'slice-of-luck', 'poppy-circuit', 'prism-lab', 'tide-pool', 'mission-control', 'rubber-duck', 'workbench', 'halloween', 'riso-night', 'christmas'];

export function monthlyDisplayTheme(date = new Date()) {
  if (date.getMonth() === 11 && date.getDate() > 25) return 'standard';
  return MONTHLY_DISPLAY_THEMES[date.getMonth()] ?? 'standard';
}
