import { useCallback, useEffect, useRef, useState } from 'react';
import { Printer, RefreshCw, CheckCircle2, AlertCircle, Link2 } from 'lucide-react';
import { loadPrinterQueue, claimReadyPrint, updatePrintStatus } from './state';
import { newlyReadyJobs, printReadyNotification } from '../shared/printer-queue.js';

export function usePrinterQueue(enabled, onReady) {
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
        const data = await loadPrinterQueue(controller.signal);
        if (!alive) return;
        if (source !== data.source) previous = null;
        source = data.source;
        const retry = new Set();
        for (const job of newlyReadyJobs(previous, data.jobs)) {
          try {
            if (await claimReadyPrint(job.id, data.source, controller.signal) && alive) onReady(printReadyNotification(job));
          } catch (error) { if (controller.signal.aborted) return; retry.add(job.id); }
        }
        previous = data.jobs.filter(job => !retry.has(job.id));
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
  }, [enabled, onReady]);
  async function update(job, status) {
    if (writePending.current || !state.data?.canEdit || state.error) return false;
    writePending.current = true; setUpdating(job.id);
    try { await updatePrintStatus(job.id, state.data.source, status, job.status); await refreshRef.current?.(); return true; }
    catch (error) { setState(old => ({ ...old, error: error.message })); return false; }
    finally { writePending.current = false; setUpdating(''); }
  }
  return { ...state, refresh, update, updating };
}

export function PrinterQueue({ queue, scheduleCount, fullScreen }) {
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(false), [changes, setChanges] = useState({});
  const jobs = queue.data?.jobs ?? [], connected = queue.data?.configured;
  const pages = Math.max(1, Math.ceil(jobs.length / 8));
  useEffect(() => { setPage(0); }, [queue.data?.source, pages]);
  useEffect(() => {
    if (pages < 2 || editing) return;
    const timer = setInterval(() => setPage(old => (old + 1) % pages), 12000);
    return () => clearInterval(timer);
  }, [pages, editing]);
  const visiblePage = Math.min(page, pages - 1);
  const ready = jobs.filter(job => job.ready).length;
  return <div className="printer-dashboard">
    <div className="queue-heading"><div><p className="queue-eyebrow">DCI LAB</p><h1>Sticker printer queue</h1><p className="queue-intro">Sticker orders, at a glance.</p></div><div className="queue-connection"><span className={`queue-indicator ${connected && !queue.error ? 'connected' : ''}`}/>{queue.error ? 'Update needed' : connected ? 'Connected to Google Sheets' : 'Awaiting Google Sheet'}<button className="outline-button" onClick={queue.refresh} disabled={queue.loading} aria-label="Refresh printer queue"><RefreshCw size={16} className={queue.loading ? 'queue-refreshing' : ''}/>{queue.loading ? 'Checking…' : 'Refresh'}</button></div></div>
    <div className="queue-toolbar"><span>{queue.data?.canEdit ? 'Changes here are saved to the Google Sheet.' : 'Status editing will be available once sheet access is connected.'}</span><button className="outline-button" disabled={!connected || !queue.data?.canEdit || !!queue.updating || !!queue.error} onClick={() => { setEditing(!editing); setChanges({}); }}>{editing ? 'Done editing' : 'Edit statuses'}</button></div>
    <div className="queue-summary"><div><span>In the queue</span><strong>{connected ? jobs.length : '—'}</strong></div><div><span>Ready to collect</span><strong>{connected ? ready : '—'}</strong><CheckCircle2 size={26}/></div><p>When your stickers are ready,<br/>a full-screen notification will appear.</p></div>
    {queue.error && <div className="queue-error" role="alert"><AlertCircle size={20}/><div><strong>{queue.data?.updatedAt ? 'Showing the last successful update' : 'The queue could not be loaded'}</strong><p>{queue.error}</p></div></div>}
    <section className="queue-board" aria-label="Live printer queue" aria-busy={queue.loading}>
      {connected && jobs.length ? <><div className="queue-table-scroll"><table><thead><tr><th scope="col">Name</th><th scope="col">Sticker job</th><th scope="col">Printer</th><th scope="col">Status</th></tr></thead><tbody>{jobs.slice(visiblePage * 8, (visiblePage + 1) * 8).map(job => <tr className={job.ready ? 'ready-row' : ''} key={job.id}><th scope="row">{job.person}</th><td>{job.job || 'Sticker order'}</td><td>{job.printer || '—'}</td><td><span className={`print-status ${job.ready ? 'ready' : ''}`}>{job.ready && <CheckCircle2 size={18}/ >}{job.status}</span>{editing && <div className="status-edit"><label className="visually-hidden" htmlFor={`status-${job.id}`}>Status for {job.person} ({job.id})</label><select id={`status-${job.id}`} value={changes[job.id] ?? job.status} disabled={!!queue.updating || !!queue.error} onChange={event => setChanges(old => ({ ...old, [job.id]: event.target.value }))}>{[...new Set([job.status, ...(queue.data.statuses || [])])].map(status => <option key={status}>{status}</option>)}</select><button className="primary-button" disabled={!!queue.updating || !!queue.error || !changes[job.id] || changes[job.id] === job.status} onClick={async () => { if (await queue.update(job, changes[job.id])) setChanges(old => { const next = {...old}; delete next[job.id]; return next; }); }}>{queue.updating === job.id ? 'Saving…' : 'Save'}</button></div>}</td></tr>)}</tbody></table></div>{pages > 1 && <div className="queue-pagination"><span>Page {visiblePage + 1} of {pages} · rotates automatically</span><button className="outline-button" onClick={() => setPage(old => (old + 1) % pages)}>Next page</button></div>}</> : <div className="queue-empty">{connected ? <Printer size={52} strokeWidth={1.4}/> : <Link2 size={52} strokeWidth={1.4}/>}<h2>{queue.loading && !queue.data ? 'Checking the printer queue…' : connected ? 'The queue is clear.' : 'The lab’s queue is ready to connect.'}</h2><p>{connected ? 'New sticker orders will appear here as the Sheet changes.' : 'The site monitors the DCI Lab’s Google Sheet to display sticker orders and announce when they’re ready.'}</p>{!connected && <span>Google Sheet link and read access are still needed.</span>}</div>}
    </section>
    <footer className="queue-footer"><span>{connected ? queue.data.updatedAt ? `Last updated ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(queue.data.updatedAt))}${queue.error ? ' · out of date' : ' · checks every 15 seconds'}` : 'Checking for updates' : 'No live queue data connected yet'}</span><span>{scheduleCount} {scheduleCount === 1 ? 'notification schedule' : 'notification schedules'} active · {fullScreen ? 'Full screen' : 'Browser window'}</span></footer>
  </div>;
}
