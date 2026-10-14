import { useState } from 'react';
import { useQueueSettings } from './queue-settings';
import { queueName } from '../shared/queues.js';

export function QueueSheet({ queueId, queue }) {
  const settings = useQueueSettings(queueId);
  const [embedded, setEmbedded] = useState(false);
  const link = settings.data?.url;
  return <section className="queue-sheet panel" aria-labelledby="staff-sheet-title">
    <div className="sheet-settings-heading"><h2 id="staff-sheet-title">{queueName(queueId)} Sheet</h2>{link && <a href={link} target="_blank" rel="noopener noreferrer">Open in Google Sheets</a>}</div>
    {settings.loading ? <p>Loading the Sheet link…</p> : settings.error ? <div role="alert"><p>{settings.error}</p><button className="outline-button" onClick={settings.retry}>Try again</button></div> : !link ? <p>Save the {queueName(queueId)} Sheet link in queue settings when it is available.</p> : <>
      <p className="sheet-link-help">Google controls viewing and editing permissions. Use the lab’s Google account with access to this Sheet. If Google sign-in or editing is blocked here, choose Open in Google Sheets.</p>
      {!embedded ? <button className="primary-button" onClick={() => setEmbedded(true)}>View / edit Sheet here</button> : <iframe title={`${queueName(queueId)} Google Sheet editor`} className="google-sheet-frame" src={link} referrerPolicy="no-referrer" allow="clipboard-read; clipboard-write"/>}
    </>}
    {queue.error && <p className="sheet-link-error" role="alert">{queue.error}</p>}
  </section>;
}
