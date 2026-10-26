import { estimatedBambuWait, formatLabTime, labIsOpen, printDurationHours } from '../shared/bambu-wait.js';
import { formatRemaining } from '../shared/reminders.js';
import { queueName } from '../shared/queues.js';
import { DEFAULT_IDLE_MESSAGE } from '../shared/idle-message.js';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { RefreshCw, AlertCircle, ExternalLink } from 'lucide-react';
import { loadPrinterQueue, claimReadyPrint, updatePrintStatus, loadPrinterSheet, savePrinterSheet } from './state';
import { queueNoticeBatch, queueNoticeNotification, queueView, currentJobHeading, estimatedQueueWait } from '../shared/printer-queue.js';
import { ROLANDO_LABELS } from '../shared/rolando-status.js';

export function usePrinterQueue(enabled, onReady, queueId = 'rolando') {
  const [state, setState] = useState({ loading: false, data: null, error: '' });
  const refreshRef = useRef(null);
  const [updating, setUpdating] = useState('');
  const writePending = useRef(false);
  const refresh = useCallback(() => refreshRef.current?.(), []);
  useEffect(() => {
    if (!enabled) return;
    let alive = true, running = false, previous = null, source = null;
    const controller = new AbortController();
    async function read() {
      if (running || !alive) return;
      running = true;
      setState(old => ({ ...old, loading: true }));
      try {
        const data = await loadPrinterQueue(controller.signal,queueId);
        if (!alive) return;
        const currentSource = `${data.source}:${data.configuration||''}`;
        if (source !== currentSource) previous = null;
        source = currentSource;
        const retry = new Set(), deferred = new Set();
        const batch = queueNoticeBatch(previous, data.jobs, queueId, data.printerPaused || data.printerDown);
        for (const notice of batch.notices) {
          const {job,phase}=notice;
          if(queueId==='bambu'&&!labIsOpen(Date.now())){deferred.add(job.id);continue;}
          try {
            if (await claimReadyPrint(job.id, data.source, controller.signal,queueId,phase) && alive) onReady(queueNoticeNotification(notice,queueId));
          } catch (error) { if (controller.signal.aborted) return; retry.add(job.id); }
        }
        previous = batch.baseline.filter(job => !retry.has(job.id) && !deferred.has(job.id));
        setState({ loading: false, data, error: retry.size ? 'The queue is current, but a ready alert could not be confirmed. It will retry shortly.' : '' });
      } catch (error) {
        if (alive && !controller.signal.aborted) setState(old => ({ ...old, loading: false, error: error.message }));
      } finally { running = false; }
    }
    refreshRef.current = read;
    read();
    const timer = setInterval(read, 15000);
    const wake = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', wake);
    return () => { alive = false; controller.abort(); clearInterval(timer); refreshRef.current = null; document.removeEventListener('visibilitychange', wake); };
  }, [enabled, onReady, queueId]);
  async function update(job, status) {
    if (writePending.current || !state.data?.canEdit || state.error) return false;
    writePending.current = true; setUpdating(job.id);
    try { await updatePrintStatus(job.id, state.data.source, status, job.status,queueId); await refreshRef.current?.(); return true; }
    catch (error) { setState(old => ({ ...old, error: error.message })); return false; }
    finally { writePending.current = false; setUpdating(''); }
  }
  return { ...state, refresh, update, updating };
}

export function PrinterDisplays({ queues, queueId, children, ...props }) {
  if (queueId !== 'both') return <PrinterQueue queue={queues[queueId]} queueId={queueId} {...props}>{children}</PrinterQueue>;
  return <div className="both-printers-grid" aria-label="Both printer queues">
    {['rolando', 'bambu'].map(id => <section className="printer-display-panel" aria-label={`${queueName(id)} queue`} key={id}>
      <PrinterQueue queue={queues[id]} queueId={id} {...props} showName>{children}</PrinterQueue>
    </section>)}
  </div>;
}

export function PrinterQueue({ queue, bubblesPaused = false, idleMessage = DEFAULT_IDLE_MESSAGE, queueId = 'rolando', children, showName = false }) {
  const waitingTitleId = useId();
  const jobs = queue.data?.jobs ?? [], connected = queue.data?.configured;
  const view = queueView(jobs);
  const printerStatus = queue.data?.printerStatus || (queue.data?.printerDown ? 'down' : 'available');
  const paused = printerStatus !== 'available';
  const estimate = queueId === 'bambu' ? estimatedBambuWait(jobs) : estimatedQueueWait(jobs, paused, {roughRolando:true});
  return <div className={`printer-dashboard quiet-queue simple-queue rolando-rest ${bubblesPaused ? 'bubbles-paused' : ''}`}>
    {children}
    {showName && <h2 className="printer-panel-name">{queueName(queueId)}<span>{queueId === 'bambu' ? '3D printer' : 'Sticker printer'}</span></h2>}
    <div className="rest-bubbles" aria-hidden="true"><span/><span/><span/><span/></div>
    <h1 className="visually-hidden">{queueName(queueId)} printer queue</h1>
    {queue.error && <div className="queue-error" role="alert"><AlertCircle size={20}/><div><strong>{queue.data?.updatedAt ? 'Showing the last update' : 'Queue unavailable'}</strong><p>{queue.error}</p></div></div>}
    {connected ? paused ? <div className="queue-connection-pending printer-down-display" role="status"><h2>{queueId === 'rolando' ? ROLANDO_LABELS[printerStatus] : { down: 'Bowser is out of service', maintenance: 'Bowser is being worked on', workshop: 'Bowser is in a workshop', staff: 'Bowser is being used by staff' }[printerStatus]}</h2></div> : <div className="rolando-live">
      <section className={`rolando-current ${view.current ? 'has-current-job' : ''}`} aria-label="Current job" aria-live="polite" aria-atomic="true">
        {view.current && <p className="rolando-eyebrow">{queueName(queueId)} is printing for</p>}
        <h2>{currentJobHeading(view, idleMessage)}</h2>
        {view.servingConflict && !view.waiting.length && <p className="rolando-job">Multiple jobs are marked Serving. Check their statuses.</p>}
        {view.current?.job && <p className="rolando-job">{view.current.job}</p>}
      </section>
      <div className="simple-queue-facts"><section aria-label="People in the queue"><h2 className="visually-hidden">People waiting</h2><p className="queue-count-sentence"><strong>{view.waiting.length}</strong><span>{view.waiting.length === 1 ? 'person is waiting' : 'people are waiting'}</span></p></section><section aria-label="Estimated wait"><h2>Estimated wait</h2><strong className={`wait-in-words ${estimate.reason !== 'calculated' ? 'unavailable' : ''}`}>{estimate.text}</strong>{queueId==='bambu'&&estimate.availableAt&&estimate.text!=='No wait'&&<p className="bambu-availability">Earliest start: {formatLabTime(estimate.availableAt)} Pacific</p>}</section></div>
      {view.waiting.length > 0 && <section className="waiting-preview" aria-labelledby={waitingTitleId}>
        <h2 id={waitingTitleId}>Waiting in line</h2>
        <ol role="list">{view.waiting.slice(0, 3).map((person, index) => {
          const times = person.orders.map(job => printDurationHours(job.printHours));
          const jobEstimate = queueId === 'bambu'
            ? times.every(time => time !== null) ? `Estimated print time: ${formatRemaining(times.reduce((sum,time)=>sum+time,0)*3600000)}` : 'Add slicer estimate'
            : `Estimated print time: ${estimatedQueueWait(person.orders, false, {roughRolando:true}).text}`;
          return <li key={person.personKey || person.id}>
            <span className="waiting-position" aria-hidden="true">{index + 1}</span><span className="waiting-person">{person.person}{person.isClass && <small className="class-print-badge">Class print</small>}<small className="class-print-badge">{jobEstimate}</small></span>
          </li>;
        })}</ol>
      </section>}
    </div> : <div className="queue-connection-pending"><h2>{queue.loading && !queue.error ? 'Loading the printer queue…' : 'The printer queue isn’t connected yet.'}</h2><p>Waiting for the {queueName(queueId)} Google Sheet.</p></div>}
    {connected && !paused && queue.error && <footer className="quiet-footer"><span>The displayed queue may be out of date.</span></footer>}
  </div>;
}

export function PrinterSheetSettings({ queue }) {
  const [link, setLink] = useState(''), [saved, setSaved] = useState(''), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    loadPrinterSheet(controller.signal).then(data => { if (!controller.signal.aborted) { setLink(data.url); setSaved(data.url); } }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try { const data = await savePrinterSheet(link); setLink(data.url); setSaved(data.url); setMessage('Sheet link saved.'); queue.refresh(); }
    catch (cause) { setError(cause.message); }
    finally { setSaving(false); }
  }
  return <section className="printer-sheet-settings panel" aria-labelledby="sheet-settings-title">
    <div className="sheet-settings-heading"><h2 id="sheet-settings-title">Printer queue Sheet</h2>{saved && <a href={saved} target="_blank" rel="noopener noreferrer">Open Sheet<ExternalLink size={16}/><span className="visually-hidden"> (opens in a new tab)</span></a>}</div>
    <form onSubmit={save}><label htmlFor="printer-sheet-link">Google Sheet link</label><div className="sheet-link-controls"><input id="printer-sheet-link" type="url" placeholder="Paste the DCI Lab’s Google Sheet link" value={link} onChange={event => { setLink(event.target.value); setMessage(''); }} required maxLength={2000} disabled={loading || saving}/><button className="primary-button" disabled={loading || saving || !link.trim() || link===saved}>{saving ? 'Saving…' : 'Save link'}</button></div></form>
    <p className="sheet-link-help">{loading ? 'Loading the saved link…' : queue.data?.configured ? 'The site monitors this Sheet for queue updates.' : 'Save the link here. Live queue updates need the lab’s Sheet connection to be set up.'}</p>
    <p className="sheet-link-help">Wait for someone joining now = total Est. Time for waiting prints + the Serving print’s listed time. Enter minutes per print in the Sheet; update the Serving time as the print progresses.</p>
    <details className="rolando-sheet-help"><summary>Rolando’s status</summary><p>In the Sheet’s Status column, use <strong>Printer Down</strong>, <strong>Being worked on</strong>, <strong>Workshop</strong>, or <strong>Being used by staff</strong>. These pause the queue display and call-up alerts. A later <strong>Available</strong>, <strong>Serving</strong>, or <strong>Completed</strong> row returns Rolando to service. Waiting rows don’t change his status.</p></details>
    {queue.data?.configured && !queue.data?.printerDown && estimatedQueueWait(queue.data.jobs).reason === 'multiple-serving' && <p className="sheet-link-error">More than one person is marked Serving. Mark only the current person Serving so the wait can be estimated.</p>}
    {message && <p className="sheet-link-result" role="status">{message}</p>}
    {error && <div className="sheet-link-error" role="alert"><p>{error}</p>{!saved && !link && <button className="outline-button" disabled={loading} onClick={() => setRetry(value => value + 1)}>Try again</button>}</div>}
  </section>;
}

export function PrinterStatusEditor({ queue }) {
  const [open, setOpen] = useState(false), [changes, setChanges] = useState({});
  const jobs = queue.data?.jobs ?? [], connected = queue.data?.configured;
  if (!connected) return null;
  return <div className="printer-status-settings"><button className="outline-button" onClick={() => setOpen(!open)}>{open ? 'Close printer statuses' : 'Edit printer statuses'}</button>
    {open && <section className="status-manager" aria-label="Edit printer statuses"><div className="manager-heading"><h2>Printer statuses</h2><div className="manager-actions"><button className="outline-button" disabled={queue.loading} onClick={queue.refresh}><RefreshCw size={16}/>Refresh queue</button></div></div>{connected && queue.data?.canEdit ? <div className="queue-table-scroll"><table><thead><tr><th scope="col">Name</th><th scope="col">Print job</th><th scope="col">Status</th></tr></thead><tbody>{jobs.map(job=><tr key={job.id}><th scope="row">{job.person}</th><td>{job.job || 'Print'}</td><td><div className="status-edit"><label className="visually-hidden" htmlFor={`status-${job.id}`}>Status for {job.person} ({job.id})</label><select id={`status-${job.id}`} value={changes[job.id] ?? job.status} disabled={!!queue.updating || !!queue.error} onChange={event=>setChanges(old=>({...old,[job.id]:event.target.value}))}>{[...new Set([job.status,...(queue.data.statuses||[])])].map(status=><option key={status}>{status}</option>)}</select><button className="primary-button" disabled={!!queue.updating || !!queue.error || !changes[job.id] || changes[job.id]===job.status} onClick={async()=>{if(await queue.update(job,changes[job.id]))setChanges(old=>{const next={...old};delete next[job.id];return next;});}}>{queue.updating===job.id?'Saving…':'Save'}</button></div></td></tr>)}</tbody></table></div> : <p className="manager-pending">Editing statuses here still needs Google write access. Use Open Sheet to edit in Google Sheets.</p>}</section>}
  </div>;
}
