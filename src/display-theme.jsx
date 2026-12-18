import { useEffect, useState } from 'react';
import { monthlyDisplayTheme } from '../shared/display-theme.js';
import pumpkinVignette from './themes/halloween.svg';
import ornamentVignette from './themes/christmas.svg';

function HolidayVignette({ src }) {
  return <img className="queue-theme-vignette holiday-vignette" src={src} alt="" draggable="false"/>;
}

export function useDisplayTheme() {
  const [theme, setTheme] = useState(monthlyDisplayTheme);
  useEffect(() => {
    const refresh = () => setTheme(monthlyDisplayTheme());
    const timer = setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return theme;
}

function Snowflake({ style }) {
  return <svg focusable="false" className="christmas-snowflake" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" style={style}>
    {[0, 60, 120, 180, 240, 300].map(angle => <path key={angle} transform={`rotate(${angle} 20 20)`} d="M20 20V3M20 10L15 6M20 10L25 6M20 16L16 13M20 16L24 13"/>)}
  </svg>;
}

export function ChristmasDecorations({ paused }) {
  return <div className={`queue-artwork christmas-decorations ${paused ? 'seasonal-paused' : ''}`} aria-hidden="true">
    <div className="christmas-lights">{Array.from({ length: 18 }, (_, index) => <i key={index}/>)}</div>
    <div className="christmas-ornaments"><i/><i/></div>
    <HolidayVignette src={ornamentVignette}/>
    <div className="christmas-snow-pattern">{Array.from({ length: 18 }, (_, index) => <Snowflake key={index} style={{ '--left': `${(index * 43 + 4) % 96}%`, '--top': `${(index * 29 + 9) % 90}%`, '--size': `${28 + index % 4 * 12}px`, '--turn': `${index * 17}deg` }}/>)}</div>
    <div className="christmas-snow">{Array.from({ length: 24 }, (_, index) => <Snowflake key={index} style={{ '--left': `${(index * 43 + 7) % 100}%`, '--size': `${12 + index % 4 * 4}px`, '--delay': `${-index * 1.7}s`, '--duration': `${14 + index % 9}s` }}/>)}</div>
  </div>;
}

export function HalloweenDecorations() {
  return <div className="queue-artwork halloween-decorations" aria-hidden="true">
    <div className="halloween-garland">{Array.from({ length: 16 }, (_, index) => <i key={index}/>)}</div>
    <div className="halloween-moon"/>
    <svg className="halloween-bat bat-one" viewBox="0 0 100 40"><path d="M50 16 43 5 41 18C28 5 9 4 0 0L10 30Q24 18 38 34L50 40 62 34Q76 18 90 30L100 0C91 4 72 5 59 18L57 5Z"/></svg>
    <svg className="halloween-bat bat-two" viewBox="0 0 100 40"><path d="M50 16 43 5 41 18C28 5 9 4 0 0L10 30Q24 18 38 34L50 40 62 34Q76 18 90 30L100 0C91 4 72 5 59 18L57 5Z"/></svg>
    <HolidayVignette src={pumpkinVignette}/>
  </div>;
}
