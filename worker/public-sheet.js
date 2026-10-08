export function parseSheetCsv(text) {
  if (text.length > 1000000) throw new Error('The queue Sheet is too large to read.');
  const rows = [], row = []; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (quoted) {
      if (character === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"' && !cell) quoted = true;
    else if (character === ',') { row.push(cell); cell = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push([...row]); row.length = 0; cell = '';
    } else cell += character;
  }
  if (quoted) throw new Error('Google returned an incomplete queue table.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length || rows.length > 2001) throw new Error('Choose a queue range with at most 2,000 responses.');
  return rows;
}

export async function publicQueueRows(values, mapping) {
  if (!values.length) return values;
  const headers = values[0].map(value => String(value).trim().toLowerCase());
  const idIndex = headers.indexOf(mapping.id.toLowerCase()), personIndex = headers.indexOf(mapping.person.toLowerCase()), statusIndex = headers.indexOf(mapping.status.toLowerCase());
  if ([idIndex,personIndex,statusIndex].includes(-1)) return values;
  const ignored = mapping.ignoredStatuses || [];
  if (!Array.isArray(ignored) || ignored.some(value => typeof value !== 'string')) throw new Error('Check the ignored queue statuses.');
  const active = values.slice(1).filter(row => row.some(value => String(value || '').trim()) && !ignored.some(status => status.toLowerCase() === String(row[statusIndex] || '').trim().toLowerCase()));
  return [values[0], ...await Promise.all(active.map(async row => {
    const next = [...row];
    if (!row[idIndex] || !row[personIndex]) return next;
    // Form timestamps can repeat. Combine timestamp and name without exposing student identifiers.
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([String(row[idIndex]).trim(),String(row[personIndex]).trim()])));
    next[idIndex] = [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2,'0')).join('');
    return next;
  }))];
}

export function printerIsDown(values, mapping = {}) {
  const index = values[0]?.findIndex(value => String(value).trim().toLowerCase() === (mapping.status || 'Status').toLowerCase());
  if (index == null || index < 0) return false;
  const down = (mapping.downValue || 'Printer Down').toLowerCase();
  const operating = [mapping.servingValue || 'Printing',mapping.readyValue || 'Ready','Completed'].map(value => value.trim().toLowerCase());
  // New waiting rows do not clear an outage. A later serving/completed entry does.
  for (let row = values.length - 1; row > 0; row--) {
    const status = String(values[row][index] || '').trim().toLowerCase();
    if (status === down) return true;
    if (operating.includes(status)) return false;
  }
  return false;
}
