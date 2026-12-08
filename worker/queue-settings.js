import { DEFAULT_QUEUE_COLUMNS, QUEUES } from '../shared/queues.js';
import { loadPrinterSheet, parseSheetLink, printerSheetRoute } from './printer-sheet.js';
import { printerQueueRoute } from './printer-queue.js';

const json = value => Response.json(value, { headers: { 'cache-control': 'private, no-store' } });
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
const fields = ['id', 'person', 'job', 'quantity', 'printer', 'status', 'wait', 'personKey', 'priority', 'start', 'hours'];

export function validateQueueSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Check the queue settings.');
  const url = input.url === '' ? '' : parseSheetLink(input.url).url;
  if (typeof input.range !== 'string' || input.range.length > 200 || (url && !/^.+!\$?[A-Za-z]+\$?[1-9]\d*:\$?[A-Za-z]+\$?[1-9]\d*$/.test(input.range))) fail('Enter a bounded Sheet range including its header, such as Form Responses 1!A1:Z2000.');
  if (url) {
    const rows = /!\$?[A-Za-z]+\$?([1-9]\d*):\$?[A-Za-z]+\$?([1-9]\d*)$/.exec(input.range);
    if (!rows || !Number.isSafeInteger(Number(rows[1])) || !Number.isSafeInteger(Number(rows[2])) || Number(rows[2]) < Number(rows[1]) || Number(rows[2]) - Number(rows[1]) > 2000) fail('Choose a Sheet range with no more than 2,000 response rows.');
  }
  if (!input.columns || typeof input.columns !== 'object' || Array.isArray(input.columns)) fail('Match the Sheet columns before saving.');
  const columns = { ...DEFAULT_QUEUE_COLUMNS, ...input.columns };
  for (const field of [...fields, 'waitUnit', 'readyValue', 'servingValue', 'nextValue', 'pickupValue', 'priorityValue']) {
    if (typeof columns[field] !== 'string' || columns[field].length > 120) fail('Column names and status labels can have up to 120 characters.');
  }
  if (columns.waitUnit.length > 20) fail('Wait-time units can have up to 20 characters.');
  for (const field of ['readyValue', 'servingValue', 'nextValue', 'pickupValue']) if (columns[field].length > 80) fail('Status labels can have up to 80 characters.');
  for (const field of ['id', 'person', 'status', 'readyValue', 'servingValue', 'pickupValue']) if (!columns[field].trim()) fail('Enter the ID, name, status columns and notification statuses.');
  if (columns.servingValue.trim().toLowerCase() === columns.pickupValue.trim().toLowerCase()) fail('Call-up and pickup need different status labels.');
  for (const field of ['waitingValues', 'ignoredStatuses']) if (!Array.isArray(columns[field]) || columns[field].length > 20 || columns[field].some(value => typeof value !== 'string' || value.length > 80)) fail('Check the waiting and finished status labels.');
  const activeStatuses = [columns.readyValue, columns.servingValue, columns.pickupValue, ...columns.waitingValues].map(value => value.trim().toLowerCase());
  if (columns.ignoredStatuses.some(value => activeStatuses.includes(value.trim().toLowerCase()))) fail('Waiting, call-up, and pickup statuses cannot also be finished statuses.');
  if (columns.priority && !columns.priorityValue.trim()) fail('Enter the Sheet value identifying a class print.');
  const clean = { ...DEFAULT_QUEUE_COLUMNS };
  for (const field of [...fields, 'waitUnit', 'readyValue', 'servingValue', 'nextValue', 'pickupValue', 'priorityValue']) clean[field] = columns[field].trim();
  for (const field of ['waitingValues', 'ignoredStatuses']) clean[field] = [...new Set(columns[field].map(value => value.trim()))];
  clean.allowBlankStatus = columns.allowBlankStatus === true;
  return { url, range: input.range.trim(), publicRead: input.publicRead === true, columns: clean };
}

export function queueRuntime(env, id) {
  if (id === 'rolando') return env;
  const result = { DB: env.DB };
  for (const key of ['SHEET_ID', 'SHEET_URL', 'RANGE', 'GOOGLE_CREDENTIALS', 'COLUMNS', 'PUBLIC_READ', 'PUBLIC_QUERY', 'ALLOWED_STATUSES']) result[`PRINTER_QUEUE_${key}`] = env[`BAMBU_QUEUE_${key}`];
  return result;
}

function runtimeColumnDefaults(runtime, id) {
  // Preserve the existing reader contract for connections created before queue settings.
  const legacy = id === 'rolando' && runtime.PRINTER_QUEUE_SHEET_ID ? { id: 'Job ID', job: 'File', printer: 'Printer', wait: 'Estimated wait', readyValue: 'Ready', servingValue: 'Printing', waitingValues: ['Queued'], allowBlankStatus: false, ignoredStatuses: [] } : {};
  return { ...DEFAULT_QUEUE_COLUMNS, ...(id === 'bambu' ? {wait:'',start:'Start time',hours:'Print hours'} : {}), ...legacy, ...(runtime.PRINTER_QUEUE_COLUMNS ? JSON.parse(runtime.PRINTER_QUEUE_COLUMNS) : {}) };
}

export async function loadQueueSettings(env, user, id) {
  const runtime = queueRuntime(env, id);
  const row = await env.DB.prepare('SELECT payload FROM queue_settings WHERE user_id = ? AND queue_id = ?').bind(user, id).first();
  const saved = row ? JSON.parse(row.payload) : null;
  const runtimeColumns = runtimeColumnDefaults(runtime, id);
  const defaultUrl = id === 'rolando' ? await loadPrinterSheet(env, user) : runtime.PRINTER_QUEUE_SHEET_URL || (runtime.PRINTER_QUEUE_SHEET_ID ? `https://docs.google.com/spreadsheets/d/${runtime.PRINTER_QUEUE_SHEET_ID}/edit` : '');
  const url = id === 'rolando' ? defaultUrl : saved?.url ?? defaultUrl;
  return { url, range: saved?.range ?? runtime.PRINTER_QUEUE_RANGE ?? '', publicRead: saved?.publicRead ?? (runtime.PRINTER_QUEUE_SHEET_ID ? runtime.PRINTER_QUEUE_PUBLIC_READ === 'true' : true), columns: { ...runtimeColumns, ...(saved?.columns ?? {}) }, savedUrl: saved?.url };
}

export async function configuredQueueEnvironment(env, user, id) {
  const runtime = queueRuntime(env, id), settings = await loadQueueSettings(env, user, id);
  const result = { ...runtime, PRINTER_QUEUE_ID: id };
  if (!settings.url) return { ...result, PRINTER_QUEUE_SHEET_ID: undefined };
  const sheet = parseSheetLink(settings.url);
  if (id === 'rolando' && settings.savedUrl && settings.savedUrl !== settings.url) return { ...result, PRINTER_QUEUE_SHEET_ID: undefined };
  // Legacy pasted links cannot reuse an unrelated runtime connection or its credentials.
  if (id === 'rolando' && !settings.savedUrl && sheet.id !== runtime.PRINTER_QUEUE_SHEET_ID) return { ...result, PRINTER_QUEUE_SHEET_ID: undefined };
  result.PRINTER_QUEUE_SHEET_ID = sheet.id;
  result.PRINTER_QUEUE_RANGE = settings.range;
  result.PRINTER_QUEUE_COLUMNS = JSON.stringify(settings.columns);
  result.PRINTER_QUEUE_PUBLIC_READ = String(settings.publicRead);
  if (sheet.id !== runtime.PRINTER_QUEUE_SHEET_ID) result.PRINTER_QUEUE_GOOGLE_CREDENTIALS = undefined;
  const original = runtimeColumnDefaults(runtime, id);
  if (sheet.id !== runtime.PRINTER_QUEUE_SHEET_ID || settings.range !== runtime.PRINTER_QUEUE_RANGE || fields.some(field => (settings.columns[field] || '') !== (original[field] || ''))) result.PRINTER_QUEUE_PUBLIC_QUERY = undefined;
  result.PRINTER_QUEUE_ALLOWED_STATUSES = runtime.PRINTER_QUEUE_ALLOWED_STATUSES || JSON.stringify([...new Set([...settings.columns.waitingValues, settings.columns.servingValue, settings.columns.readyValue, settings.columns.pickupValue, ...settings.columns.ignoredStatuses].filter(Boolean))]);
  return result;
}

export async function queueRoute(request, env, user, fetcher = fetch) {
  const match = /^\/api\/queues\/(rolando|bambu)(?:\/(settings|status))?$/.exec(new URL(request.url).pathname);
  if (!match || !QUEUES.some(queue => queue.id === match[1])) return new Response('Not found.', { status: 404 });
  const [, id, action] = match;
  if (action === 'settings') {
    if (request.method === 'GET') { const { savedUrl, ...settings } = await loadQueueSettings(env, user, id); return json(settings); }
    if (request.method !== 'PUT') return new Response('Not found.', { status: 404 });
    const raw = await request.text();
    if (raw.length > 12000) fail('Queue settings are too large.');
    let value; try { value = JSON.parse(raw); } catch { fail('Check the queue settings.'); }
    const settings = validateQueueSettings(value);
    if (id === 'bambu' && settings.url && (!settings.columns.start || !settings.columns.hours)) fail('Match the 3D printer’s start time and total print-hours columns.');
    if (id === 'rolando' && !settings.url) fail('Keep a Sheet link for the sticker printer.');
    if (id === 'rolando') await printerSheetRoute(new Request(request.url, { method: 'PUT', body: JSON.stringify({ url: settings.url }) }), env, user);
    await env.DB.prepare('INSERT INTO queue_settings(user_id,queue_id,payload) VALUES(?,?,?) ON CONFLICT(user_id,queue_id) DO UPDATE SET payload = excluded.payload').bind(user, id, JSON.stringify(settings)).run();
    return json(settings);
  }
  return printerQueueRoute(request, await configuredQueueEnvironment(env, user, id), user, fetcher);
}
