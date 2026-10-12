import { useEffect, useState } from 'react';
import { loadIdleMessage, saveIdleMessage } from './state';
import { DEFAULT_IDLE_MESSAGE, MAX_IDLE_MESSAGE_LENGTH } from '../shared/idle-message.js';

export function useIdleMessage() {
  const [message, setMessage] = useState(DEFAULT_IDLE_MESSAGE);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    loadIdleMessage(controller.signal).then(data => {
      if (!controller.signal.aborted) { setMessage(data.message); setLoaded(true); }
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);
  async function save(value) {
    if (loading || saving || !loaded) return false;
    setSaving(true); setError('');
    try { const data = await saveIdleMessage(value); setMessage(data.message); return true; }
    catch (cause) { setError(cause.message); return false; }
    finally { setSaving(false); }
  }
  return { message, loading, saving, loaded, error, save, retry: () => setRetry(value => value + 1) };
}

export function IdleMessageSettings({ settings }) {
  const [draft, setDraft] = useState(settings.message), [saved, setSaved] = useState(false);
  useEffect(() => { setDraft(settings.message); }, [settings.message]);
  async function submit(event) {
    event.preventDefault();
    if (await settings.save(draft)) setSaved(true);
  }
  return <section className="printer-sheet-settings panel" aria-labelledby="idle-message-title">
    <div className="sheet-settings-heading"><h2 id="idle-message-title">Idle screen</h2></div>
    <form onSubmit={submit}>
      <label htmlFor="idle-message">Idle message</label>
      <div className="sheet-link-controls">
        <input id="idle-message" value={draft} onChange={event => { setDraft(event.target.value); setSaved(false); }} maxLength={MAX_IDLE_MESSAGE_LENGTH} required disabled={settings.loading || settings.saving || !settings.loaded} aria-describedby="idle-message-help"/>
        <button className="primary-button" disabled={settings.loading || settings.saving || !settings.loaded || !draft.trim() || draft.trim() === settings.message}>{settings.saving ? 'Saving…' : 'Save message'}</button>
      </div>
    </form>
    <p className="sheet-link-help" id="idle-message-help">Shown in notification mode when no one is printing. Changes appear as soon as you save.</p>
    {saved && <p className="sheet-link-result" role="status">Idle message saved.</p>}
    {settings.error && <div className="sheet-link-error" role="alert"><p>{settings.error}</p><button className="outline-button" disabled={settings.loading || settings.saving} onClick={settings.retry}>Try again</button></div>}
  </section>;
}
