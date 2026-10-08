const json = value => Response.json(value, { headers: { 'cache-control': 'private, no-store' } });
const invalid = () => Object.assign(new Error('Paste a Google Sheet link beginning with https://docs.google.com/spreadsheets/d/.'), { status: 400 });

export function parseSheetLink(value) {
  if (typeof value !== 'string' || value.length > 2000) throw invalid();
  let url;
  try { url = new URL(value.trim()); } catch { throw invalid(); }
  const match = /^\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,200})(?:\/edit|\/view)?\/?$/.exec(url.pathname);
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || url.port || url.username || url.password || !match) throw invalid();
  const gid = url.searchParams.get('gid') || new URLSearchParams(url.hash.slice(1)).get('gid');
  return { id: match[1], url: `https://docs.google.com/spreadsheets/d/${match[1]}/edit${gid && /^\d{1,20}$/.test(gid) ? `#gid=${gid}` : ''}` };
}

export async function loadPrinterSheet(env, user) {
  const row = await env.DB.prepare('SELECT url FROM printer_queue_sources WHERE user_id = ?').bind(user).first();
  return row?.url || (env.PRINTER_QUEUE_SHEET_URL ? parseSheetLink(env.PRINTER_QUEUE_SHEET_URL).url : '') || (/^[a-zA-Z0-9_-]{10,200}$/.test(env.PRINTER_QUEUE_SHEET_ID || '') ? `https://docs.google.com/spreadsheets/d/${env.PRINTER_QUEUE_SHEET_ID}/edit` : '');
}

export async function printerSheetRoute(request, env, user) {
  if (request.method === 'GET') return json({ url: await loadPrinterSheet(env, user) });
  if (request.method !== 'PUT') return new Response('Not found.', { status: 404 });
  const raw = await request.text();
  if (raw.length > 2500) throw invalid();
  let input;
  try { input = JSON.parse(raw); } catch { throw invalid(); }
  const sheet = parseSheetLink(input?.url);
  await env.DB.prepare('INSERT INTO printer_queue_sources(user_id,url) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET url = excluded.url').bind(user, sheet.url).run();
  return json({ url: sheet.url });
}

export async function printerQueueEnvironment(env, user) {
  const url = await loadPrinterSheet(env, user);
  // A new link must not reuse credentials, column mappings or write access for a different Sheet.
  if (url && parseSheetLink(url).id !== env.PRINTER_QUEUE_SHEET_ID) return { ...env, PRINTER_QUEUE_SHEET_ID: undefined };
  return env;
}
