import { useRef, useState, useEffect } from 'react';
import { Bell, Clock3, Eye, Save, Check, Upload, X, Trash2, Pencil, Copy } from 'lucide-react';
import { COLORS, uploadImage, formatTime } from './state';
import { BRAND } from '../shared/branding.js';
import { WEEKDAYS, isCalendarDate, formatCalendarDate, scheduleLabel } from '../shared/schedule.js';
export function Switch({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${checked ? 'checked' : ''}`} onClick={() => onChange(!checked)}><span/></button>;
}
export function Editor({ draft, onChange, onSave, onShow, onError, busy, error, dirty, editing }) {
  const imageInput = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingDate, setPendingDate] = useState('');
  useEffect(() => setPendingDate(''), [draft.id]);
  function addDate() {
    if (!isCalendarDate(pendingDate)) { onError('Choose a calendar date to add.'); return; }
    const dates = [...new Set([...(draft.dates || []), pendingDate])].sort();
    if (dates.length > 100) { onError('You can add up to 100 calendar dates.'); return; }
    onChange({ ...draft, dates });
    setPendingDate('');
  }
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) { onError('Choose a PNG, JPG, WebP, or GIF image smaller than 10 MB.'); return; }
    setIsUploading(true);
    try {
      const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('This image could not be read.')); reader.readAsDataURL(file); });
      await new Promise((resolve, reject) => { const image = new Image(); image.onload = resolve; image.onerror = () => reject(new Error('This file could not be opened as an image.')); image.src = data; });
      const imageUrl = await uploadImage(file);
      onChange(previous => previous.id !== draft.id ? previous : ({ ...previous, title: previous.title.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Image notification', imageData: imageUrl, imageOnly: true, imageFit: previous.imageFit || 'contain' }));
    } catch (err) { onError(err.message); } finally { setIsUploading(false); }
  }
  const set = (key, value) => onChange({ ...draft, [key]: value });
  return <form className="editor panel" onSubmit={event => { event.preventDefault(); onSave(); }}>
    <div className="section-heading"><h2>{editing ? 'Edit notification' : 'New notification'}</h2>{dirty && <span className="unsaved">Unsaved</span>}</div>
    <div className="field"><label htmlFor="notification-kind">Notification type</label><select id="notification-kind" value={draft.kind || 'reminder'} onChange={event => onChange({ ...draft, kind: event.target.value, title: event.target.value === 'countdown' && !draft.title.trim() ? (BRAND.venueName ? BRAND.venueName + ' is closing in:' : 'Closing in:') : draft.title, countdownMinutes: draft.countdownMinutes ?? 15, duration: event.target.value === 'countdown' ? 0 : draft.duration })}><option value="reminder">Reminder</option><option value="countdown">Countdown</option></select></div>
    <div className="field"><label htmlFor="title">Title</label><input id="title" value={draft.title} maxLength={80} onChange={event => set('title', event.target.value)} placeholder="What should it say?" /></div>
    <div className="field"><label htmlFor="message">Message <span className="optional">(optional)</span></label><textarea id="message" value={draft.message} maxLength={400} rows={3} onChange={event => set('message', event.target.value)} placeholder="Add a little more detail." /></div>
    <div className="image-field"><label htmlFor="popup-image">Popup image <span className="optional">(optional)</span></label><input className="hidden-input" ref={imageInput} id="popup-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={upload}/>
      {draft.imageData ? <><div className="uploaded-image"><img src={draft.imageData} alt="Uploaded popup"/><button type="button" className="outline-button" disabled={isUploading} onClick={() => imageInput.current.click()}>Replace image</button><button type="button" className="icon-button" aria-label="Remove image" onClick={() => onChange({ ...draft, imageData: '', imageOnly: false })}><X size={18}/></button></div><div className="image-settings"><label htmlFor="image-fit">Image fit</label><select id="image-fit" value={draft.imageFit || 'contain'} onChange={event => set('imageFit', event.target.value)}><option value="contain">Fit entire image</option><option value="cover">Fill screen (crop)</option></select></div><p className="help">Images automatically hide the title and message.</p></> : <button type="button" className="upload-button" disabled={isUploading} onClick={() => imageInput.current.click()}><Upload size={20}/><span>{isUploading ? 'Uploading…' : 'Upload image'}<small>PNG, JPG, WebP or GIF · up to 10 MB</small></span></button>}
    </div>
    <fieldset className="color-field"><legend>Accent color</legend><div className="swatches">{COLORS.map(color => <button type="button" key={color.value} className={`swatch ${draft.color === color.value ? 'selected' : ''}`} aria-label={color.name} aria-pressed={draft.color === color.value} disabled={!!draft.imageData} style={{ '--swatch': color.value }} onClick={() => set('color', color.value)}>{draft.color === color.value && <Check size={17}/>}</button>)}</div></fieldset>
    <div className="schedule-controls"><h2>When should it appear?</h2>
      <div className="field"><label htmlFor="schedule-type">Schedule</label><select id="schedule-type" value={draft.scheduleType || 'daily'} onChange={event => set('scheduleType', event.target.value)}><option value="daily">Every day</option><option value="weekly">Selected weekdays</option><option value="dates">Specific calendar dates</option></select></div>
      {draft.scheduleType === 'weekly' && <fieldset className="weekday-field"><legend>Choose days</legend><div className="weekday-options">{WEEKDAYS.map(day => { const selected = (draft.weekdays || []).includes(day.value); return <button key={day.value} type="button" aria-label={day.name} aria-pressed={selected} className={selected ? 'selected' : ''} onClick={() => set('weekdays', selected ? draft.weekdays.filter(value => value !== day.value) : [...(draft.weekdays || []), day.value].sort((a, b) => a - b))}>{day.short}</button>; })}</div><p className="help">Repeats each week on your selected days</p></fieldset>}
      {draft.scheduleType === 'dates' && <div className="calendar-field"><label htmlFor="calendar-date">Add calendar dates</label><div className="date-entry"><input id="calendar-date" type="date" value={pendingDate} onInput={event => setPendingDate(event.target.value)} onChange={event => setPendingDate(event.target.value)}/><button type="button" className="outline-button" onClick={addDate}>Add date</button></div><div className="date-chips">{(draft.dates || []).map(date => <span className="date-chip" key={date}>{formatCalendarDate(date)}<button type="button" aria-label={`Remove ${formatCalendarDate(date)}`} onClick={() => set('dates', draft.dates.filter(value => value !== date))}><X size={14}/></button></span>)}</div><p className="help">Appears once on each date, at the time below</p></div>}

      <div className="setting"><label htmlFor="time">{draft.kind === 'countdown' ? 'Target time' : 'Time'}</label><div><input id="time" type="time" value={draft.time} onInput={event => set('time', event.target.value)} onChange={event => set('time', event.target.value)} onBlur={event => set('time', event.target.value)}/><p className="help">Uses your device’s local time</p></div></div>
      <div className="setting"><span>Screen</span><span className="screen-setting">This browser window</span></div>
      {draft.kind === 'countdown' && <div className="field"><label htmlFor="countdown-minutes">Start countdown before target</label><div className="countdown-start"><input id="countdown-minutes" type="number" min={1} max={1440} step={1} value={draft.countdownMinutes ?? 15} onChange={event => set('countdownMinutes',event.target.value === '' ? '' : Number(event.target.value))}/><span>minutes</span></div><p className="help">Stays on screen until dismissed, including after reaching zero.</p></div>}
      {draft.kind !== 'countdown' && <div className="setting"><label htmlFor="duration">Auto-dismiss</label><select id="duration" value={draft.duration} onChange={event => set('duration', Number(event.target.value))}><option value={0}>Until dismissed</option><option value={15}>After 15 seconds</option><option value={30}>After 30 seconds</option><option value={60}>After 1 minute</option><option value={120}>After 2 minutes</option></select></div>}
      <div className="sound-setting"><label id="sound-label">Play a sound</label><Switch checked={draft.sound} onChange={checked => set('sound', checked)} label="Play a sound"/></div>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="editor-actions"><button className="primary-button" type="submit" disabled={busy || isUploading}><Save size={17}/>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save & schedule'}</button><button className="outline-button" type="button" onClick={onShow} disabled={busy || isUploading}><Eye size={17}/>Show now</button></div>
  </form>;
}
export function ScheduleList({ items, selectedId, onEdit, onDuplicate, onToggle, onDelete, busy }) {
  return <section className="schedule-list panel" aria-labelledby="schedules-title">
    <div className="list-heading"><h2 id="schedules-title">Scheduled notifications</h2><p>Runs while this website stays open</p></div>
    {!items.length ? <div className="empty-state"><Clock3 size={24}/><p>Your first full-screen moment starts here.</p><span>Write a message, pick a time, and save it.</span></div> : <div className="schedule-rows">{items.map(item => <div className={`schedule-row ${selectedId === item.id ? 'active-row' : ''}`} key={item.id}>
      <div className="schedule-details"><span className="schedule-icon" style={{ color: item.color, background: `color-mix(in srgb, ${item.color} 10%, white)` }}><Bell size={24} strokeWidth={1.6}/></span><span className="schedule-title">{item.title}</span><span className="schedule-time">{scheduleLabel(item)} · {formatTime(item.time)}{item.kind === 'countdown' ? ` · Countdown starts ${item.countdownMinutes ?? 15} min before` : ''}</span></div>
      <button className="outline-button schedule-edit-button" disabled={busy} onClick={() => onEdit(item)} aria-label={`Edit ${item.title}`}><Pencil size={15}/>Edit</button>
      <button className="outline-button schedule-duplicate-button" disabled={busy} onClick={() => onDuplicate(item)} aria-label={`Duplicate ${item.title}`}><Copy size={15}/>Duplicate</button>
      <Switch checked={item.enabled} label={`${item.enabled ? 'Pause' : 'Enable'} ${item.title}`} onChange={checked => onToggle(item.id, checked)}/>
      <button className="icon-button delete-button" title="Delete notification" aria-label={`Delete ${item.title}`} disabled={busy} onClick={() => onDelete(item.id)}><Trash2 size={16}/></button>
    </div>)}</div>}
  </section>;
}
