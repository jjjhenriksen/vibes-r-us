export function parsePrinterQueue(values, mapping = {}) {
  if (!Array.isArray(values) || values.some(row => !Array.isArray(row))) throw new Error('The queue sheet returned an unreadable table.');
  if (!values.length) return [];
  if (values.length > 501) throw new Error('The queue range contains more than 500 jobs. Choose a smaller active-queue range.');
  const columns = { id: 'Job ID', person: 'Name', job: 'File', printer: 'Printer', status: 'Status', readyValue: 'Ready', ...mapping };
  const headers = values[0].map(value => String(value).trim().toLowerCase());
  const index = {};
  for (const key of ['id', 'person', 'job', 'printer', 'status']) {
    if (typeof columns[key] !== 'string') throw new Error('Check the printer queue column settings.');
    index[key] = headers.indexOf(columns[key].trim().toLowerCase());
    if (['id', 'person', 'status'].includes(key) && index[key] < 0) throw new Error(`The queue needs a ${columns[key]} column. Check the sheet's column mapping.`);
    if (headers.filter(header => header === columns[key].trim().toLowerCase()).length > 1) throw new Error(`The ${columns[key]} header appears more than once.`);
  }
  if (typeof columns.readyValue !== 'string' || !columns.readyValue.trim()) throw new Error('Choose the sheet status that means a print is ready.');
  const ids = new Set();
  return values.slice(1).map((row, offset) => {
    if (!row.some(value => String(value ?? '').trim())) return null;
    const get = key => String(row[index[key]] ?? '').trim();
    const id = get('id'), person = get('person'), status = get('status');
    if (!id || id.length > 128 || !person || person.length > 120 || !status || status.length > 80) throw new Error('Each queue row needs a unique Job ID, name, and status.');
    if (ids.has(id)) throw new Error('Each print needs its own unique Job ID. Duplicate IDs were found.');
    ids.add(id);
    return { id, person, job: get('job').slice(0, 200), printer: get('printer').slice(0, 80), status, ready: status.toLowerCase() === columns.readyValue.trim().toLowerCase(), rowOffset: offset + 1, statusIndex: index.status };
  }).filter(Boolean);
}

export function newlyReadyJobs(previous, current) {
  // Establish a baseline on entry, without replaying every already completed print.
  if (!previous) return [];
  const old = new Map(previous.map(job => [job.id, job.ready]));
  return current.filter(job => job.ready && old.get(job.id) !== true);
}

export function printReadyNotification(job) {
  return { id: `print-${job.id}`, title: `${job.person}, your stickers are ready!`, message: [job.job, job.printer ? `Collect it from ${job.printer}.` : 'Collect your stickers at the DCI Lab.'].filter(Boolean).join(' '), color: '#a50034', style: 'bold', duration: 30, sound: false, imageData: '' };
}
