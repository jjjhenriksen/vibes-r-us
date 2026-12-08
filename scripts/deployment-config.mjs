import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const hexColor = /^#[0-9a-f]{6}$/i;
const text = (value, field) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) {
    throw new Error(field + ' must contain 1–80 characters.');
  }
  return value.trim();
};

export async function loadBrand(file) {
  if (!file) return {};
  const config = JSON.parse(await readFile(file, 'utf8'));
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Expected a branding JSON object.');
  const brand = {};
  if (config.venueName !== undefined) brand.venueName = text(config.venueName, 'venueName');
  if (config.accent !== undefined) {
    if (typeof config.accent !== 'string' || !hexColor.test(config.accent)) throw new Error('accent must be a #RRGGBB color.');
    brand.accent = config.accent.toLowerCase();
  }
  if (config.colors !== undefined) {
    if (!Array.isArray(config.colors) || config.colors.length !== 4) throw new Error('colors must contain four swatches.');
    brand.colors = config.colors.map(color => {
      if (typeof color?.value !== 'string' || !hexColor.test(color.value)) throw new Error('Swatches must use #RRGGBB colors.');
      return { value: color.value.toLowerCase(), name: text(color.name, 'swatch name') };
    });
    if (new Set(brand.colors.map(color => color.value)).size !== 4) throw new Error('Swatch colors must be distinct.');
  }
  if (config.queueNames !== undefined) {
    if (!config.queueNames || typeof config.queueNames !== 'object' || Array.isArray(config.queueNames)) throw new Error('Expected a queueNames object.');
    brand.queueNames = {};
    for (const id of ['rolando', 'bambu']) {
      if (config.queueNames[id] !== undefined) brand.queueNames[id] = text(config.queueNames[id], 'queueNames.' + id);
    }
  }
  if (config.schedule !== undefined) {
    const input = config.schedule;
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a schedule object.');
    const timeZone = text(input.timeZone, 'schedule.timeZone');
    try { new Intl.DateTimeFormat('en', { timeZone }); } catch { throw new Error('Use a valid IANA schedule time zone.'); }
    brand.schedule = { timeZone };
    if (input.hours !== undefined) {
      const { weekdays, opens, closes } = input.hours ?? {};
      const toMinutes = value => {
        if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Use HH:MM for opening and closing times.');
        const [h, m] = value.split(':').map(Number);
        return h * 60 + m;
      };
      if (!Array.isArray(weekdays) || !weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) throw new Error('Set at least one opening weekday (0 = Sunday, 6 = Saturday).');
      const from = toMinutes(opens), to = toMinutes(closes);
      if (from >= to) throw new Error('Closing time must be later than opening time.');
      brand.schedule.hours = { weekdays: [...new Set(weekdays)], opens: from, closes: to };
    }
  }
  if (config.logo !== undefined) {
    const logo = await readFile(resolve(dirname(file), text(config.logo, 'logo')));
    if (logo.length > 512 * 1024 || !logo.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Use a PNG logo no larger than 512 KiB.');
    brand.logo = { src: 'data:image/png;base64,' + logo.toString('base64'), alt: text(config.logoAlt ?? brand.venueName, 'logoAlt') };
  }
  return brand;
}
