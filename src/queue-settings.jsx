import { useEffect, useState } from 'react';
import { loadQueueSettings, saveQueueSettings } from './state';
import { queueName } from '../shared/queues.js';

const columnFields = [['id','Job ID or timestamp column'],['person','Name column'],['status','Status column'],['job','Print / file column (optional)'],['quantity','Quantity column (optional)'],['printer','Printer name column (optional)'],['wait','Estimated time column'],['personKey','Person identifier column (optional)'],['priority','Class print column (optional)']];
export function useQueueSettings(queueId) {
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setData(null); setError('');
    loadQueueSettings(queueId, controller.signal).then(value => { if (!controller.signal.aborted) setData(value); }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [queueId, retry]);
  return { data, loading, error, retry: () => setRetry(value => value + 1), setData };
}

export function QueueSelector({ value, onChange, allowBoth = false }) {
  return <div className="queue-selector" role="group" aria-label="Printer queue">{(allowBoth ? ['both','rolando','bambu'] : ['rolando','bambu']).map(id => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{id === 'both' ? 'Both printers' : queueName(id)}</button>)}</div>;
}

export function QueueSettings({ queueId, onSaved }) {
  const settings = useQueueSettings(queueId);
  const [draft, setDraft] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const [statusText, setStatusText] = useState({ waitingValues: '', ignoredStatuses: '' });
  useEffect(() => { setDraft(settings.data); setStatusText({ waitingValues: settings.data?.columns.waitingValues.filter(Boolean).join(', ') || '', ignoredStatuses: settings.data?.columns.ignoredStatuses.join(', ') || '' }); setError(''); }, [settings.data]);
  const set = (field, value) => { setDraft(old => ({ ...old, [field]: value })); setSaved(false); };
  const column = (field, value) => { setDraft(old => ({ ...old, columns: { ...old.columns, [field]: value } })); setSaved(false); };
  const statuses = (field, value) => {
    setStatusText(old => ({ ...old, [field]: value }));
    column(field, [...value.split(',').map(value => value.trim()).filter(Boolean), ...(field === 'waitingValues' && draft.columns.allowBlankStatus ? [''] : [])]);
  };
  async function submit(event) {
    event.preventDefault(); if (!draft || busy) return; setBusy(true); setError(''); setSaved(false);
    try { const value = await saveQueueSettings(queueId, draft); settings.setData(value); setSaved(true); onSaved(); }
    catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  return <section className="printer-sheet-settings panel" aria-labelledby={`queue-settings-${queueId}`}>
    <div className="sheet-settings-heading"><h2 id={`queue-settings-${queueId}`}>{queueName(queueId)} queue Sheet</h2>{settings.data?.url && <a href={settings.data.url} target="_blank" rel="noopener noreferrer">Open Sheet</a>}</div>
    {settings.loading ? <p>Loading queue settings…</p> : settings.error ? <div role="alert"><p>{settings.error}</p><button className="outline-button" onClick={settings.retry}>Try again</button></div> : draft && <form className="queue-settings-form" onSubmit={submit}>
      <div className="field"><label htmlFor={`sheet-link-${queueId}`}>Google Sheet link</label><input id={`sheet-link-${queueId}`} type="url" value={draft.url} placeholder="Paste the queue Sheet link when available" onChange={event => set('url', event.target.value)} disabled={busy} maxLength={2000}/></div>
      <details><summary>Match the Sheet</summary><div className="queue-mapping-fields">
        <div className="field"><label htmlFor={`range-${queueId}`}>Tab and range, including column headers</label><input id={`range-${queueId}`} value={draft.range} placeholder="Form Responses 1!A1:Z2000" onChange={event => set('range',event.target.value)} disabled={busy} maxLength={200}/></div>
        {[...columnFields.filter(([field])=>queueId!=='bambu'||field!=='wait'),...(queueId==='bambu'?[['start','Print start time column'],['hours','Total print duration column (hours)']]:[])].map(([field,label]) => <div className="field" key={field}><label htmlFor={`${queueId}-${field}`}>{label}</label><input id={`${queueId}-${field}`} value={draft.columns[field]} onChange={event => column(field,event.target.value)} disabled={busy} maxLength={120}/></div>)}
        <div className="field"><label htmlFor={`${queueId}-priorityValue`}>Class print marker</label><input id={`${queueId}-priorityValue`} value={draft.columns.priorityValue} onChange={event => column('priorityValue',event.target.value)} disabled={busy} maxLength={120}/><p className="help">Use the exact class value from the Sheet, such as Class, Yes, or TRUE. Class prints move ahead of other waiting prints; the current job is uninterrupted.</p></div>
        <div className="field"><label htmlFor={`${queueId}-waiting`}>Waiting statuses (comma separated)</label><input id={`${queueId}-waiting`} value={statusText.waitingValues} onChange={event => statuses('waitingValues', event.target.value)} disabled={busy}/></div>
        <label className="queue-checkbox"><input type="checkbox" checked={draft.columns.allowBlankStatus} onChange={event => { column('allowBlankStatus',event.target.checked); column('waitingValues',event.target.checked ? [...draft.columns.waitingValues,''] : draft.columns.waitingValues.filter(Boolean)); }} disabled={busy}/>Blank status means waiting</label>
        <div className="field"><label htmlFor={`${queueId}-serving`}>Being served / call-up status</label><input id={`${queueId}-serving`} value={draft.columns.servingValue} onChange={event => { column('servingValue',event.target.value); column('readyValue',event.target.value); }} disabled={busy} maxLength={80}/></div>
        <div className="field"><label htmlFor={`${queueId}-pickup`}>Ready for pickup status</label><input id={`${queueId}-pickup`} value={draft.columns.pickupValue} onChange={event => column('pickupValue',event.target.value)} disabled={busy} maxLength={80}/></div>
        <div className="field"><label htmlFor={`${queueId}-finished`}>Finished / excluded statuses (comma separated)</label><input id={`${queueId}-finished`} value={statusText.ignoredStatuses} onChange={event => statuses('ignoredStatuses',event.target.value)} disabled={busy}/></div>
        <div className="field"><label htmlFor={`${queueId}-access`}>Google read connection</label><select id={`${queueId}-access`} value={draft.publicRead ? 'shared' : 'private'} onChange={event => set('publicRead',event.target.value === 'shared')} disabled={busy}><option value="shared">Existing shared Sheet link</option><option value="private">Private Sheet connection configured by the site owner</option></select></div>
      </div></details>
      <p className="sheet-link-help">The Sheet stays the source of truth. {queueId==='bambu' ? 'Enter the slicer’s total print time for each job and the start time for the current print. Wait estimates use lab hours (Mon–Fri, 10:30 a.m.–7 p.m. Pacific). Prints continue overnight; new jobs wait until opening.' : 'Entered print times take priority. Otherwise, the app estimates from print type and quantity or uses 10–20 minutes per job.'} Pasting a link does not change Google permissions.</p>
      {!draft.url && <p className="sheet-link-help">Waiting for the {queueName(queueId)} Sheet link.</p>}
      <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save queue settings'}</button>
    </form>}
    {saved && <p className="sheet-link-result" role="status">Queue settings saved.</p>}{error && <p className="sheet-link-error" role="alert">{error}</p>}
  </section>;
}
