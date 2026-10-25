import { useEffect, useState } from 'react';
import { effectiveDisplayTheme, seasonalDisplayTheme } from '../shared/display-theme.js';

const STORAGE_KEY = 'vibes-r-us:display-theme:v1';
const DEFAULT_APPEARANCE = { theme: 'standard', snow: false };

export function useDisplayTheme() {
  const [appearance, setAppearance] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return { theme: ['christmas', 'halloween'].includes(saved?.theme) ? saved.theme : 'standard', snow: saved?.snow === true };
    } catch { return DEFAULT_APPEARANCE; }
  });
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  function update(next) {
    setAppearance(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setError(''); }
    catch { setError('The theme is active, but this browser could not save it. It may reset after reloading.'); }
  }
  const seasonal = seasonalDisplayTheme(now);
  return { appearance: { ...appearance, theme: effectiveDisplayTheme(appearance.theme, now) }, preference: appearance, seasonal, update, error };
}

export function DisplayThemeSettings({ settings }) {
  const { appearance, preference, seasonal, update, error } = settings;
  return <section className="printer-sheet-settings panel" aria-labelledby="display-theme-title">
    <div className="sheet-settings-heading"><h2 id="display-theme-title">Display appearance</h2></div>
    <label htmlFor="display-theme">Notification-mode theme</label>
    <select id="display-theme" value={appearance.theme} disabled={seasonal} onChange={event => update({ ...preference, theme: event.target.value })} aria-describedby="display-theme-help">
      <option value="standard">Standard</option><option value="halloween">Halloween</option><option value="christmas">Christmas</option>
    </select>
    {appearance.theme === 'christmas' && <label className="queue-checkbox seasonal-snow-control"><input type="checkbox" checked={appearance.snow} onChange={event => update({ ...preference, snow: event.target.checked })}/>Let it snow</label>}
    <p id="display-theme-help" className="sheet-link-help">{seasonal ? `${seasonal === 'halloween' ? 'Halloween season is on: October 1–31' : 'Christmas season is on: November 1–December 25'}. The theme stays on during this period.` : 'Halloween turns on October 1–31 and Christmas November 1–December 25 every year. Outside those dates, choose any theme.'} Uses this display’s local date. Your off-season choice and snow preference are saved on this browser only. Pause motion stops snow; reduced-motion settings keep decorations still.</p>
    {error && <p className="sheet-link-error" role="alert">{error}</p>}
  </section>;
}

export function ChristmasDecorations({ snow, paused }) {
  return <div className={`christmas-decorations ${paused ? 'seasonal-paused' : ''}`} aria-hidden="true">
    <div className="christmas-lights">{Array.from({ length: 18 }, (_, index) => <i key={index}/>)}</div>
    <div className="christmas-ornaments"><i/><i/><i/><i/></div>
    {snow && <div className="christmas-snow">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ '--left': `${(index * 43 + 7) % 100}%`, '--delay': `${-index * 1.7}s`, '--duration': `${14 + index % 9}s` }}/>)}</div>}
  </div>;
}

export function HalloweenDecorations() {
  return <div className="halloween-decorations" aria-hidden="true">
    <div className="halloween-garland">{Array.from({ length: 16 }, (_, index) => <i key={index}/>)}</div>
    <div className="halloween-moon"/>
    <svg className="halloween-bat bat-one" viewBox="0 0 100 40"><path d="M50 16 43 5 41 18C28 5 9 4 0 0L10 30Q24 18 38 34L50 40 62 34Q76 18 90 30L100 0C91 4 72 5 59 18L57 5Z"/></svg>
    <svg className="halloween-bat bat-two" viewBox="0 0 100 40"><path d="M50 16 43 5 41 18C28 5 9 4 0 0L10 30Q24 18 38 34L50 40 62 34Q76 18 90 30L100 0C91 4 72 5 59 18L57 5Z"/></svg>
    <div className="halloween-pumpkin"><i/><span/></div>
  </div>;
}
