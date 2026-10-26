import { parseSheetCsv } from './public-sheet.js';

const fail = message => { throw Object.assign(new Error(message), { status: 503 }); };
export async function publicQueueQuery(url, mapping, range, fetcher, { ignoreIdOnly = false } = {}) {
  const probe = new URL(url);
  probe.searchParams.set('tq', 'select * limit 0');
  const response = await fetcher(probe.href, { signal: AbortSignal.timeout(10000) });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/csv')) fail('The queue Sheet cannot be read through its shared link. Check Google access.');
  const headers = parseSheetCsv(await response.text())[0].map(value => value.trim().toLowerCase());
  const firstColumn = /^.+!\$?([A-Za-z]+)\$?[1-9]\d*:/.exec(range)?.[1];
  if (!firstColumn) fail('Choose a bounded Sheet range including its header row.');
  const start = [...firstColumn.toUpperCase()].reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0);
  const indexes = [], meaningful = [];
  for (const field of ['id', 'person', 'job', 'quantity', 'printer', 'status', 'wait', 'personKey', 'priority', 'start', 'hours']) {
    const name = mapping[field];
    if (!name) continue;
    const index = headers.indexOf(name.trim().toLowerCase());
    if (index < 0) {
      if (['id', 'person', 'status', 'priority'].includes(field)) fail(`Check the ${name} column in the queue settings.`);
      continue;
    }
    if (headers.lastIndexOf(name.trim().toLowerCase()) !== index) fail(`Check the ${name} column in the queue settings.`);
    indexes.push(index);
    if (field !== 'id') meaningful.push(index);
  }
  if (!indexes.length) fail('Match the queue Sheet columns before connecting.');
  const column = index => {
    let value = start + index, letter = '';
    while (value) { letter = String.fromCharCode(65 + (value - 1) % 26) + letter; value = Math.floor((value - 1) / 26); }
    return letter;
  };
  const selected = [...new Set(indexes)].sort((a,b) => a-b).map(column);
  const nonId = [...new Set(meaningful)].sort((a,b) => a-b).map(column);
  return 'select ' + selected.join(',') + (ignoreIdOnly && nonId.length ? ' where ' + nonId.map(name => `${name} is not null`).join(' or ') : '');
}
