import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import { nextReminder, previousReminder, formatRemaining } from '../shared/reminders.js';

export function NextReminder({ items, fired, loading, failed }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const interval = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', update); };
  }, []);
  const next = nextReminder(items, now, fired);
  const previous = previousReminder(items, now);
  const previousDate = previous && new Date(previous.startsAt);
  const sameDay = previousDate && previousDate.toDateString() === now.toDateString();
  const previousTime = previousDate && new Intl.DateTimeFormat(undefined, { ...(sameDay ? {} : {month:'short',day:'numeric'}), hour:'numeric',minute:'2-digit' }).format(previousDate);
  return <footer className="next-reminder" aria-label="Scheduled reminders">
    {failed ? <span>Reminders unavailable</span> : loading ? <span>Loading reminders…</span> : <>
      <div className="reminder-part previous-reminder" aria-label="Previous scheduled reminder">{previous ? <p><span>Previous</span><span className="next-reminder-title">{previous.item.title}</span><strong>{previousTime}</strong></p> : <span>No previous reminder</span>}</div>
      <div className="reminder-part reminder-countdown"><Clock3 size={16} aria-hidden="true"/>{next ? <span><strong>{formatRemaining(next.startsAt - now.getTime())}</strong> until next reminder</span> : <span>No upcoming reminders</span>}</div>
      <div className="reminder-part upcoming-reminder" aria-label="Next scheduled reminder">{next ? <p><span>Next</span><span className="next-reminder-title">{next.item.title}</span></p> : <span>Next: —</span>}</div>
    </>}
  </footer>;
}
