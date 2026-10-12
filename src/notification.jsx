import { useEffect, useState } from 'react';
import { countdownMinutesRemaining, durationParts } from '../shared/reminders.js';
import { Bell } from 'lucide-react';
export function Notification({ notification, onDismiss, preview = false }) {
  const countdown = notification.kind === 'countdown';
  const [now, setNow] = useState(Date.now);
  useEffect(() => { if (!countdown || preview) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [countdown, preview]);
  const remaining = notification.countdownEnd ? countdownMinutesRemaining(notification.countdownEnd, now) : (notification.countdownMinutes ?? 15);
  const titleScale = notification.title.length > 55 ? .65 : notification.title.length > 36 ? .8 : 1;
  const messageScale = notification.message.length > 240 ? .65 : notification.message.length > 120 ? .8 : 1;
  const isImageOnly = !!notification.imageData;
  return <section className={`notification notification-bold ${notification.imageData ? 'has-image' : ''} ${isImageOnly ? 'image-only' : ''} ${preview ? 'is-preview' : 'is-overlay'}`} style={{ '--alert-color': notification.color, '--title-scale': titleScale, '--message-scale': messageScale }} aria-label="Full-screen notification">
    {notification.imageData && <img className="popup-image" src={notification.imageData} alt={notification.title} style={{ objectFit: notification.imageFit || 'contain' }}/ >}
    <div className="notification-orbit orbit-one"/><div className="notification-orbit orbit-two"/><div className="notification-orbit orbit-three"/>
    {!isImageOnly && <div className="notification-content">
      <Bell className="notification-bell" strokeWidth={1.65} aria-hidden="true"/>
      <h1>{notification.title || 'Your notification title'}</h1>
      {countdown && <p className="countdown-number" role="timer">{durationParts(remaining * 60000).map(({ value, unit }) => <span key={unit}><strong>{value}</strong> {unit}{' '}</span>)}</p>}
      {notification.message && <p>{notification.message}</p>}
      <button className="dismiss-button" onClick={onDismiss} autoFocus={!preview}>Dismiss</button>
    </div>}
    {isImageOnly && <button className="image-dismiss" onClick={onDismiss} autoFocus={!preview}>Dismiss</button>}
    <span className="escape-hint">Esc to dismiss</span>
    {!preview && !countdown && notification.duration > 0 && <div className="dismiss-progress" style={{ animationDuration: `${notification.duration}s` }}/ >}
  </section>;
}
