import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import { nextReminder, formatRemaining } from '../shared/reminders.js';

export function NextReminder({ items, fired, loading, failed }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const interval = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', update); };
  }, []);
  const next = nextReminder(items, now, fired);
  return <footer className="next-reminder" aria-label="Next scheduled reminder">
    <Clock3 size={16} aria-hidden="true"/>
    {failed ? <span>Reminders unavailable</span> : loading ? <span>Loading reminders…</span> : next ? <p><span><strong>{formatRemaining(next.startsAt - now.getTime())}</strong> until next reminder</span><span className="next-reminder-title">{next.item.title}</span></p> : <span>No upcoming reminders</span>}
  </footer>;
}
