import { useEffect, useState } from 'react';
import { DISPLAY_THEME_OPTIONS, MONTHLY_THEME, effectiveDisplayTheme, normalizeDisplayTheme } from '../shared/display-theme.js';

const STORAGE_KEY = 'vibes-r-us:display-theme:v1';
const DEFAULT_APPEARANCE = { theme: MONTHLY_THEME, snow: false };

export function useDisplayTheme() {
  const [appearance, setAppearance] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return { theme: normalizeDisplayTheme(saved?.theme), snow: saved?.snow === true };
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
  return { appearance: { ...appearance, theme: effectiveDisplayTheme(appearance.theme, now) }, preference: appearance, update, error };
}

export function DisplayThemeSettings({ settings }) {
  const { appearance, preference, update, error } = settings;
  const activeLabel = DISPLAY_THEME_OPTIONS.find(([id]) => id === appearance.theme)?.[1];
  return <section className="printer-sheet-settings panel" aria-labelledby="display-theme-title">
    <div className="sheet-settings-heading"><h2 id="display-theme-title">Display appearance</h2></div>
    <label htmlFor="display-theme">Notification-mode theme</label>
    <select id="display-theme" value={preference.theme} onChange={event => update({ ...preference, theme: event.target.value })} aria-describedby="display-theme-help">
      {DISPLAY_THEME_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
    {appearance.theme === 'christmas' && <label className="queue-checkbox seasonal-snow-control"><input type="checkbox" checked={appearance.snow} onChange={event => update({ ...preference, snow: event.target.checked })}/>Let it snow</label>}
    <p id="display-theme-help" className="sheet-link-help">{preference.theme === MONTHLY_THEME && <>Active now: <strong>{activeLabel}</strong>. </>}Monthly rotation uses this display’s local date. Choose a specific theme to keep it year-round. Your selection and snow preference are saved in this browser only. Pause background motion stops motion; reduced-motion settings keep decorations still.</p>
    {error && <p className="sheet-link-error" role="alert">{error}</p>}
  </section>;
}

function Snowflake({ style }) {
  return <svg focusable="false" className="christmas-snowflake" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" style={style}>
    {[0, 60, 120, 180, 240, 300].map(angle => <path key={angle} transform={`rotate(${angle} 20 20)`} d="M20 20V3M20 10L15 6M20 10L25 6M20 16L16 13M20 16L24 13"/>)}
  </svg>;
}

export function ChristmasDecorations({ snow, paused }) {
  return <div className={`christmas-decorations ${paused ? 'seasonal-paused' : ''}`} aria-hidden="true">
    <div className="christmas-lights">{Array.from({ length: 18 }, (_, index) => <i key={index}/>)}</div>
    <div className="christmas-ornaments"><i/><i/><i/><i/></div>
    <div className="christmas-snow-pattern">{Array.from({ length: 18 }, (_, index) => <Snowflake key={index} style={{ '--left': `${(index * 43 + 4) % 96}%`, '--top': `${(index * 29 + 9) % 90}%`, '--size': `${28 + index % 4 * 12}px`, '--turn': `${index * 17}deg` }}/>)}</div>
    {snow && <div className="christmas-snow">{Array.from({ length: 24 }, (_, index) => <Snowflake key={index} style={{ '--left': `${(index * 43 + 7) % 100}%`, '--size': `${12 + index % 4 * 4}px`, '--delay': `${-index * 1.7}s`, '--duration': `${14 + index % 9}s` }}/>)}</div>}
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
