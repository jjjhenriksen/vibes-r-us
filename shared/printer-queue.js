import { rolandoMarker, printerStatusLabel } from './rolando-status.js';
import { BRAND, COLORS } from './branding.js';
import { queueName } from './queues.js';
const venue = BRAND.venueName ? ' at ' + BRAND.venueName : '';

export function parsePrinterQueue(values, mapping = {}) {
  if (!Array.isArray(values) || values.some(row => !Array.isArray(row))) throw new Error('The queue sheet returned an unreadable table.');
  if (!values.length) return [];
  if (values.length > 501) throw new Error('The queue range contains more than 500 jobs. Choose a smaller active-queue range.');
  const columns = { id: 'Job ID', person: 'Name', job: 'File', quantity: '', printer: 'Printer', status: 'Status', readyValue: 'Ready', servingValue: 'Printing', nextValue: 'Up Next', waitingValues: ['Queued'], wait: 'Estimated wait', personKey: '', waitUnit: '', start: '', hours: '', priority: '', priorityValue: 'Class', pickupValue: '', ...mapping };
  const headers = values[0].map(value => String(value).trim().toLowerCase());
  const index = {};
  for (const key of ['id', 'person', 'job', 'quantity', 'printer', 'status', 'wait', 'personKey', 'start', 'hours', 'priority']) {
    if (typeof columns[key] !== 'string') throw new Error('Check the printer queue column settings.');
    if (!columns[key].trim()) { index[key] = -1; continue; }
    index[key] = headers.indexOf(columns[key].trim().toLowerCase());
    if (['id', 'person', 'status', 'priority'].includes(key) && index[key] < 0) throw new Error(`The queue needs a ${columns[key]} column. Check the sheet's column mapping.`);
    if (headers.filter(header => header === columns[key].trim().toLowerCase()).length > 1) throw new Error(`The ${columns[key]} header appears more than once.`);
  }
  if (typeof columns.readyValue !== 'string' || !columns.readyValue.trim()) throw new Error('Choose the sheet status that means a print is ready.');
  if (typeof columns.servingValue !== 'string' || typeof columns.nextValue !== 'string' || !Array.isArray(columns.waitingValues) || columns.waitingValues.some(value => typeof value !== 'string') || typeof columns.waitUnit !== 'string' || columns.waitUnit.length > 20) throw new Error('Check the queue display status and wait-time mapping.');
  if (typeof columns.priorityValue !== 'string' || (columns.priority && !columns.priorityValue.trim())) throw new Error('Choose the Sheet value that identifies a class print.');
  if (typeof columns.pickupValue !== 'string') throw new Error('Check the pickup status label.');
  const ids = new Set();
  return values.slice(1).map((row, offset) => {
    if (!row.some(value => String(value ?? '').trim())) return null;
    const get = key => String(row[index[key]] ?? '').trim();
    const id = get('id'), person = get('person'), status = get('status');
    if (rolandoMarker(status, mapping)) return null;
    if (!id || id.length > 128 || !person || person.length > 120 || (!status && columns.allowBlankStatus !== true) || status.length > 80) throw new Error('Each queue row needs a unique Job ID, name, and status.');
    if (ids.has(id)) throw new Error('Each print needs its own unique Job ID. Duplicate IDs were found.');
    ids.add(id);
    return { id, person, isClass: !!columns.priority && get('priority').toLowerCase() === columns.priorityValue.trim().toLowerCase(), startedAt: get('start').slice(0,80), printHours: get('hours').slice(0,80), job: get('job').slice(0, 200), quantity: get('quantity').slice(0,80), printer: get('printer').slice(0, 80), status, pickup: !!columns.pickupValue && status.toLowerCase() === columns.pickupValue.trim().toLowerCase(), upNext: status.toLowerCase() === columns.nextValue.trim().toLowerCase(), ready: status.toLowerCase() === columns.readyValue.trim().toLowerCase(), serving: status.toLowerCase() === columns.servingValue.trim().toLowerCase(), waiting: columns.waitingValues.some(value => value.trim().toLowerCase() === status.toLowerCase()), estimatedWait: get('wait') ? `${get('wait').slice(0,80)}${columns.waitUnit ? ` ${columns.waitUnit}` : ''}` : '', personKey: get('personKey') || person.toLowerCase(), rowOffset: offset + 1, statusIndex: index.status };
  }).filter(Boolean);
}

export function newlyReadyJobs(previous, current) {
  // Establish a baseline on entry, without replaying every already completed print.
  if (!previous) return [];
  const old = new Map(previous.map(job => [job.id, job.ready]));
  return current.filter(job => job.ready && old.get(job.id) !== true);
}

export function printReadyNotification(job) {
  return { id: `print-${job.id}`, title: job.serving ? `${job.person}, it’s your turn!` : `${job.person}, your stickers are ready!`, message: job.serving ? 'Please come to the printer' + venue + '.' : [job.job, job.printer ? `Collect it from ${job.printer}.` : 'Collect your stickers at the printer' + venue + '.'].filter(Boolean).join(' '), color: COLORS[0].value, style: 'bold', duration: 30, sound: false, imageData: '' };
}

export function queueView(jobs) {
  function people(rows) {
    const groups = new Map();
    for (const job of rows) {
      const key = job.personKey || job.person.toLowerCase();
      if (!groups.has(key)) groups.set(key, { ...job, orders: [] });
      groups.get(key).orders.push(job);
      groups.get(key).isClass ||= job.isClass;
    }
    return [...groups.values()];
  }
  const served = people(jobs.filter(job => job.serving));
  const waiting = people(jobs.filter(job => job.waiting && !job.serving && !job.ready && !job.pickup)).sort((a,b) => Number(!!b.isClass)-Number(!!a.isClass));
  const eligible = waiting.some(person => person.isClass) ? waiting.filter(person => person.isClass) : waiting;
  return { current: served.length === 1 ? served[0] : null, next: eligible.find(job => job.upNext) || eligible[0] || null, waiting, ready: people(jobs.filter(job => job.ready)), servingConflict: served.length > 1 };
}

export function currentJobHeading(view, idleMessage) {
  if (view.current) return view.current.person;
  if (view.servingConflict && view.waiting.length) return 'Current job needs updating';
  return idleMessage;
}

export function readableWait(value) {
  const match = /^(\d+(?:\.\d+)?)\s*mins?\.?$/i.exec(value.trim());
  return match ? `${match[1]} ${Number(match[1]) === 1 ? 'minute' : 'minutes'}` : value;
}

function printMinutes(value) {
  const text = String(value ?? '').trim().toLowerCase();
  const amount = '(\\d+(?:\\.\\d+)?)';
  const unit = '(min(?:ute)?s?\\.?|h(?:r|our)?s?\\.?)?';
  const range = new RegExp(`^${amount}\\s*(?:-|–|to)\\s*${amount}\\s*${unit}$`).exec(text);
  const single = new RegExp(`^${amount}\\s*${unit}$`).exec(text);
  if (range) {
    const factor = range[3]?.startsWith('h') ? 60 : 1;
    const low = Number(range[1]) * factor, high = Number(range[2]) * factor;
    return low <= high && Number.isFinite(high) ? [low, high] : null;
  }
  if (single) { const minutes = Number(single[1]) * (single[2]?.startsWith('h') ? 60 : 1); return Number.isFinite(minutes) ? [minutes,minutes] : null; }
  const mixed = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s+(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\.?$/.exec(text);
  if (mixed) { const minutes = Number(mixed[1])*60+Number(mixed[2]); return Number.isFinite(minutes) ? [minutes,minutes] : null; }
  return null;
}

// Rough benchmarks from a small sample of staff-entered times, not measured throughput.
export function roughRolandoMinutes(job) {
  const quantity = /^\s*(\d+)\s*(?:stickers?|posters?|prints?)?\s*$/i.exec(String(job.quantity ?? ''));
  const count = quantity ? Number(quantity[1]) : 0;
  const type = String(job.job ?? '').trim().toLowerCase();
  if (!Number.isSafeInteger(count) || count < 1) return null;
  if (type === 'sticker printing' && count <= 200) return count <= 10 ? 10 : count <= 50 ? 15 : 25;
  if (type === 'poster printing' && count <= 50) return count === 1 ? 10 : count <= 3 ? 15 : 20;
  if (type === 'heat transfer printing' && count <= 35) return 20;
  return null;
}

export function estimatedQueueWait(jobs, printerDown = false, { roughRolando = false } = {}) {
  if (printerDown) return { text: printerStatusLabel('down', queueName('rolando')), reason: 'down' };
  const waiting = jobs.filter(job => job.waiting && !job.serving && !job.ready && !job.pickup);
  const serving = jobs.filter(job => job.serving);
  if (new Set(serving.map(job => job.personKey || job.person.toLowerCase())).size > 1) return { text: 'Not available yet', reason: 'multiple-serving' };
  let approximate = false;
  const durations = [...waiting,...serving].map(job => {
    const known = printMinutes(job.estimatedWait);
    if (known || !roughRolando) return known;
    const guess = roughRolandoMinutes(job);
    approximate = true;
    // A current print may already be almost finished; its elapsed time is unknown.
    return job.serving ? [0, guess ?? 20] : guess === null ? [10, 20] : [guess, guess];
  });
  if (durations.some(duration => duration === null)) return { text: roughRolando ? 'Add print type, quantity or time' : 'Not provided yet', reason: 'missing-time' };
  const minimum = Math.ceil(durations.reduce((sum,duration) => sum + duration[0],0));
  const maximum = Math.ceil(durations.reduce((sum,duration) => sum + duration[1],0));
  const text = maximum === 0 ? 'No wait' : minimum === maximum ? `${maximum} ${maximum === 1 ? 'minute' : 'minutes'}` : `${minimum}–${maximum} minutes`;
  return { minimum, maximum, reason: 'calculated', text: approximate ? `About ${text}` : text, ...(approximate ? {approximate: true} : {}) };
}

export function queueNotices(previous, current, queueId = 'rolando') {
  if (queueId !== 'bambu') return newlyReadyJobs(previous,current).map(job=>({job,phase:job.serving?'turn':'pickup'}));
  if (!previous) return [];
  const old=new Map(previous.map(job=>[job.id,job]));
  return current.flatMap(job=>[...(job.serving&&old.get(job.id)?.serving!==true?[{job,phase:'turn'}]:[]),...(job.pickup&&old.get(job.id)?.pickup!==true?[{job,phase:'pickup'}]:[])]);
}

export function queueNoticeBatch(previous, current, queueId = 'rolando', paused = false) {
  const notices = queueNotices(previous, current, queueId);
  const pending = new Set(paused && queueId === 'bambu' ? notices.map(({job}) => job.id) : []);
  return { notices: paused ? [] : notices, baseline: current.filter(job => !pending.has(job.id)) };
}

export function queueNoticeNotification({job,phase},queueId='rolando') {
  if(queueId!=='bambu')return printReadyNotification(job);
  const name = queueName(queueId);
  return {id:`bambu-${phase}-${job.id}`,title:phase==='turn'?`${job.person}, it’s your turn on ${name}!`:`${job.person}, your print is ready!`,message:phase==='turn'?`Please come to ${name}${venue}.`:`Pick up ${job.job||'your print'} at ${job.printer||name}${venue}.`,color:COLORS[0].value,style:'bold',duration:30,sound:false,imageData:''};
}
