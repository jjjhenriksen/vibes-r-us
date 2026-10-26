import { labIsOpen } from '../shared/bambu-wait.js';
import { publicQueueQuery } from './queue-projection.js';
import { parsePrinterQueue } from '../shared/printer-queue.js';
import { parseSheetCsv, publicQueueRows } from './public-sheet.js';
import { rolandoStatus } from '../shared/rolando-status.js';

let tokenCache;
let queueCache;
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const encode = value => base64url(new TextEncoder().encode(JSON.stringify(value)));
const error = (message, status = 503) => Object.assign(new Error(message), { status });

async function accessToken(raw, fetcher, write = false) {
  const scope = write ? 'https://www.googleapis.com/auth/spreadsheets' : 'https://www.googleapis.com/auth/spreadsheets.readonly';
  if (tokenCache?.credential === raw && tokenCache.scope === scope && tokenCache.expires > Date.now()) return tokenCache.token;
  let credential;
  try { credential = JSON.parse(raw); } catch { throw error('The printer queue connection needs to be checked by the site owner.'); }
  if (typeof credential.client_email !== 'string' || typeof credential.private_key !== 'string') throw error('The printer queue connection needs to be checked by the site owner.');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: credential.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const pem = credential.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  let key;
  try { key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), character => character.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']); } catch { throw error('The printer queue connection needs to be checked by the site owner.'); }
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const response = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${base64url(new Uint8Array(signature))}` }), signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw error('Google could not authorize the printer queue connection. Ask the site owner to check its read access.');
  const result = await response.json();
  if (typeof result.access_token !== 'string' || !Number.isFinite(result.expires_in) || result.expires_in <= 120) throw error('Google returned an incomplete printer queue connection.');
  tokenCache = { credential: raw, scope, token: result.access_token, expires: Date.now() + (result.expires_in - 120) * 1000 };
  return result.access_token;
}

export async function readPrinterQueue(env, fetcher = fetch, fresh = false) {
  if (!env.PRINTER_QUEUE_SHEET_ID) return { configured: false, jobs: [] };
  const publicRead = env.PRINTER_QUEUE_PUBLIC_READ === 'true';
  if (!/^[a-zA-Z0-9_-]{10,200}$/.test(env.PRINTER_QUEUE_SHEET_ID) || !env.PRINTER_QUEUE_RANGE || env.PRINTER_QUEUE_RANGE.length > 200 || (!publicRead && !env.PRINTER_QUEUE_GOOGLE_CREDENTIALS)) throw error('The queue sheet is selected, but its read connection still needs to be completed.');
  const source = `${env.PRINTER_QUEUE_ID === 'bambu' ? 'bambu:' : ''}${env.PRINTER_QUEUE_SHEET_ID}:${env.PRINTER_QUEUE_RANGE}`;
  const key = JSON.stringify([source, env.PRINTER_QUEUE_COLUMNS, env.PRINTER_QUEUE_GOOGLE_CREDENTIALS, publicRead, env.PRINTER_QUEUE_PUBLIC_QUERY]);
  if (!fresh && queueCache?.key === key && queueCache.expires > Date.now()) return queueCache.result;
  let mapping;
  try { mapping = env.PRINTER_QUEUE_COLUMNS ? JSON.parse(env.PRINTER_QUEUE_COLUMNS) : {}; } catch { throw error('Check the printer queue column settings.'); }
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) throw error('Check the printer queue column settings.');
  let response;
  if (publicRead) {
    const url = new URL(`https://docs.google.com/spreadsheets/d/${env.PRINTER_QUEUE_SHEET_ID}/gviz/tq`);
    url.search = new URLSearchParams({tqx:'out:csv',headers:'1',range:env.PRINTER_QUEUE_RANGE,tq:env.PRINTER_QUEUE_PUBLIC_QUERY || 'select *'}).toString();
    if (!env.PRINTER_QUEUE_PUBLIC_QUERY) url.searchParams.set('tq', await publicQueueQuery(url, mapping, env.PRINTER_QUEUE_RANGE, fetcher, { ignoreIdOnly: env.PRINTER_QUEUE_ID === 'bambu' }));
    response = await fetcher(url.href, {signal:AbortSignal.timeout(10000)});
    if (!response.headers.get('content-type')?.includes('text/csv')) throw error('The queue Sheet is no longer readable through its shared link. The site owner needs to check Google access.');
  } else {
    const token = await accessToken(env.PRINTER_QUEUE_GOOGLE_CREDENTIALS, fetcher);
    response = await fetcher(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env.PRINTER_QUEUE_SHEET_ID)}/values/${encodeURIComponent(env.PRINTER_QUEUE_RANGE)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  }
  if (!response.ok) {
    if (response.status === 401) tokenCache = null;
    throw error(response.status === 403 || response.status === 404 ? 'The site cannot read the lab’s queue sheet. Ask the sheet owner to check its viewer access.' : 'Google Sheets is temporarily unavailable. The queue will retry shortly.');
  }
  const result = publicRead ? {values:parseSheetCsv(await response.text())} : await response.json();
  let jobs;
  try { jobs = parsePrinterQueue(publicRead ? await publicQueueRows(result.values ?? [], mapping) : result.values ?? [], mapping); } catch (cause) { throw error(cause.message); }
  const printerStatus = rolandoStatus(result.values ?? [], mapping);
  const configuration = [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(mapping))))].map(value=>value.toString(16).padStart(2,'0')).join('');
  const queue = { configured: true, source, configuration, jobs, printerStatus, printerDown: printerStatus === 'down', printerPaused: printerStatus !== 'available', updatedAt: new Date().toISOString() };
  queueCache = { key, expires: Date.now() + 10000, result: queue };
  return queue;
}

export async function printerQueueRoute(request, env, user, fetcher = fetch) {
  if (request.method === 'GET') {
    const queue = await readPrinterQueue(env, fetcher);
    const { canEdit, statuses } = editOptions(env);
    return Response.json({ ...queue, jobs: queue.jobs.map(({rowOffset,statusIndex,...job}) => job), canEdit, statuses }, { headers: { 'cache-control': 'private, no-store' } });
  }
  if (request.method !== 'POST') return Response.json({ error: 'Not found.' }, { status: 404 });
  const raw = await request.text();
  if (raw.length > 1024) throw error('Invalid print notification.', 400);
  let input;
  try { input = JSON.parse(raw); } catch { throw error('Invalid print notification.', 400); }
  const { id, source, phase } = input || {};
  if (new URL(request.url).pathname.endsWith('/status')) return updateStatus(input, env, user, fetcher);
  if (typeof id !== 'string' || !id || id.length > 128 || typeof source !== 'string' || source.length > 500) throw error('Invalid print notification.', 400);
  const queue = await readPrinterQueue(env, fetcher);
  const bambu = env.PRINTER_QUEUE_ID === 'bambu';
  if (bambu && !['turn','pickup'].includes(phase)) throw error('Choose a call-up or pickup notification.',400);
  if (!queue.configured || queue.printerPaused || queue.source !== source || (bambu&&!labIsOpen(Date.now())) || !queue.jobs.some(job => job.id === id && (bambu ? phase === 'turn' ? job.serving : job.pickup : job.ready))) return Response.json({ claimed: false }, { headers: { 'cache-control': 'no-store' } });
  const result = await env.DB.prepare('INSERT OR IGNORE INTO printer_queue_deliveries(user_id,source,job_id,delivered_at) VALUES(?,?,?,?)').bind(user, source, bambu ? `${phase}:${id}` : id, new Date().toISOString()).run();
  return Response.json({ claimed: result.meta.changes === 1 }, { headers: { 'cache-control': 'private, no-store' } });
}

function editOptions(env) {
  let statuses;
  try { statuses = JSON.parse(env.PRINTER_QUEUE_ALLOWED_STATUSES || '[]'); } catch { return { canEdit: false, statuses: [] }; }
  if (!Array.isArray(statuses) || !statuses.length || statuses.length > 20 || statuses.some(value => typeof value !== 'string' || !value.trim() || value.length > 80)) return { canEdit: false, statuses: [] };
  return { canEdit: env.PRINTER_QUEUE_PUBLIC_READ !== 'true' && !!env.PRINTER_QUEUE_SHEET_ID && !!env.PRINTER_QUEUE_GOOGLE_CREDENTIALS, statuses: [...new Set(statuses)] };
}

function statusCell(range, job) {
  const match = /^(.+)!\$?([A-Za-z]+)\$?([1-9]\d*):\$?([A-Za-z]+)\$?([1-9]\d*)$/.exec(range);
  if (!match) throw error('The queue needs a bounded sheet range before statuses can be edited.');
  let column = [...match[2].toUpperCase()].reduce((value, character) => value * 26 + character.charCodeAt(0) - 64, 0) + job.statusIndex;
  let letter = '';
  while (column > 0) { letter = String.fromCharCode(65 + (column - 1) % 26) + letter; column = Math.floor((column - 1) / 26); }
  return `${match[1]}!${letter}${Number(match[3]) + job.rowOffset}`;
}

async function updateStatus(input, env, user, fetcher) {
  const { canEdit, statuses } = editOptions(env);
  if (!canEdit) throw error('The sheet connection is not ready for status editing yet.', 403);
  const { id, source, status, expectedStatus } = input;
  if (typeof id !== 'string' || !id || id.length > 128 || typeof source !== 'string' || source.length > 500 || !statuses.includes(status) || typeof expectedStatus !== 'string' || expectedStatus.length > 80) throw error('Choose an allowed print status.', 400);
  const queue = await readPrinterQueue(env, fetcher, true);
  if (!queue.configured || queue.source !== source) throw error('The queue source changed. Refresh before editing.', 409);
  const job = queue.jobs.find(job => job.id === id);
  if (!job || job.status !== expectedStatus) throw error('This job changed in the sheet. Refresh before editing it.', 409);
  if (job.status === status) return Response.json({ updated: true }, { headers: { 'cache-control': 'private, no-store' } });
  const cell = statusCell(env.PRINTER_QUEUE_RANGE, job);
  const token = await accessToken(env.PRINTER_QUEUE_GOOGLE_CREDENTIALS, fetcher, true);
  let response;
  try { response = await fetcher(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env.PRINTER_QUEUE_SHEET_ID)}/values/${encodeURIComponent(cell)}?valueInputOption=RAW`, { method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ range: cell, majorDimension: 'ROWS', values: [[status]] }), signal: AbortSignal.timeout(10000) }); }
  catch { queueCache = null; throw error('The change was not confirmed. Refresh the queue before trying again.'); }
  queueCache = null;
  if (!response.ok) throw error(response.status === 403 ? 'The Google connection needs permission to edit this sheet. The change was not saved.' : 'The change was not confirmed. Refresh the queue before trying again.');
  const result = await response.json();
  if (result.updatedCells !== 1) throw error('The change was not confirmed. Refresh the queue before trying again.');
  const confirmed = await readPrinterQueue(env, fetcher, true);
  if (!confirmed.jobs.some(current => current.id === id && current.status === status)) throw error('The change was not confirmed. Refresh the queue before trying again.');
  return Response.json({ updated: true }, { headers: { 'cache-control': 'private, no-store' } });
}
