// Use the display’s local calendar, matching notification scheduling.
export const MONTHLY_DISPLAY_THEMES = ['fresh-build', 'sticker-valentine', 'slice-of-luck', 'poppy-circuit', 'prism-lab', 'tide-pool', 'mission-control', 'rubber-duck', 'workbench', 'halloween', 'christmas', 'christmas'];

export function monthlyDisplayTheme(date = new Date()) {
  return MONTHLY_DISPLAY_THEMES[date.getMonth()] ?? 'standard';
}
