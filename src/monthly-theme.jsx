import freshBuild from './themes/fresh-build.svg?inline';
import stickerValentine from './themes/sticker-valentine.svg?inline';
import sliceOfLuck from './themes/slice-of-luck.svg?inline';
import poppyCircuit from './themes/poppy-circuit.svg?inline';
import prismLab from './themes/prism-lab.svg?inline';
import tidePool from './themes/tide-pool.svg?inline';
import missionControl from './themes/mission-control.svg?inline';
import rubberDuck from './themes/rubber-duck.svg?inline';
import workbench from './themes/workbench.svg?inline';
import risoNight from './themes/riso-night.svg?inline';
import { DISPLAY_THEME_OPTIONS } from '../shared/display-theme.js';
import './monthly-themes.css';

const themes = {
  'fresh-build': ['#23394e', '#e0effb', '#f4faff', '#21567a', '#9fe2f6', 'Build something new', 'plus'],
  'sticker-valentine': ['#693350', '#f8dce6', '#fff5f8', '#8d365a', '#ffb0c6', 'Made with love (and adhesive)', 'heart'],
  'slice-of-luck': ['#244734', '#e0edd2', '#f7faee', '#2f6739', '#ffc96f', 'A little luck. An irrational amount of pie.', 'clover'],
  'poppy-circuit': ['#43523a', '#e7eed7', '#faf9ed', '#566438', '#ffbd69', 'California dreamin’ in copper traces', 'flower'],
  'prism-lab': ['#29385b', '#e8e7f7', '#f8f7ff', '#4c4893', '#cdbbff', 'A little light goes a long way', 'prism'],
  'tide-pool': ['#195352', '#d9efe9', '#f0fcf8', '#1e675d', '#a4ebd9', 'Mind the tiny crabs', 'wave'],
  'mission-control': ['#322a42', '#eae2f2', '#faf6ff', '#604578', '#ffc985', 'All systems go(ish)', 'star'],
  'rubber-duck': ['#263d54', '#deedf6', '#f3faff', '#285b7d', '#ffdf83', 'Have you tried explaining it to the duck?', 'bubble'],
  'workbench': ['#513a2c', '#f0e2ce', '#fff8ed', '#765033', '#f3c77f', 'Prototype 01 · Measure twice, print once', 'peg'],
  'riso-night': ['#512f54', '#f0e1ef', '#fff5fd', '#793f76', '#ffa8d5', 'Perfectly imperfect registration', 'dot'],
};
const artwork = { 'fresh-build':freshBuild, 'sticker-valentine':stickerValentine, 'slice-of-luck':sliceOfLuck, 'poppy-circuit':poppyCircuit, 'prism-lab':prismLab, 'tide-pool':tidePool, 'mission-control':missionControl, 'rubber-duck':rubberDuck, workbench, 'riso-night':risoNight };
const motifs = {
  plus: 'M5 12h14m-7-7v14M2 2h3m-3 0v3',
  heart: 'M12 20S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 12-10 12Z',
  clover: 'M12 12C5 8 7 2 12 5c5-3 7 3 0 7 8-2 12 2 8 6-3 2-6 0-8-6-2 6-5 8-8 6-4-4 0-8 8-6Zm0 0q-1 7-5 11',
  flower: 'M12 16C4 17 0 4 7 5q4-3 5 3 2-6 6-3c7 3 1 13-6 11Zm0 0v7',
  prism: 'm12 2 10 19H2Zm-4 12 5-9m5 12h6',
  wave: 'M0 10q3-4 6 0t6 0 6 0 6 0M0 17q3-4 6 0t6 0 6 0 6 0',
  star: 'm12 1 3 8 8 3-8 3-3 8-3-8-8-3 8-3z',
  bubble: 'M14 13a6 6 0 1 0 0 .1M23 5a3 3 0 1 0 0 .1M20 20a2 2 0 1 0 0 .1',
  peg: 'M7 7h.1M17 7h.1M7 17h.1M17 17h.1',
  dot: 'M5 6h.1M18 7h.1M9 18h.1M21 20h.1',
};
const labels = new Map(DISPLAY_THEME_OPTIONS);

export function monthlySceneProps(theme, paused) {
  const current = themes[theme];
  if (!current) return { className: '' };
  const [sky, ground, paper, accent, highlight] = current;
  return { className: ` monthly-scene${paused ? ' monthly-scene-paused' : ''}`, style: {
    '--scene-sky': sky, '--scene-ground': ground, '--scene-paper': paper, '--scene-accent': accent, '--scene-highlight': highlight,
  } };
}

function Doodles({ motif, count }) {
  return Array.from({length:count}, (_,i) => <svg key={i} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={motif === 'peg' || motif === 'dot' ? 3 : 1.5} strokeLinecap="round" strokeLinejoin="round">
    <path d={motifs[motif]}/>
  </svg>);
}

export function MonthlyThemeScene({ theme }) {
  const current = themes[theme];
  if (!current) return null;
  const [, , , , , line, motif] = current;
  return <div className="monthly-theme-banner">
    <div className="monthly-scene-sky-doodles" aria-hidden="true"><Doodles motif={motif} count={9}/></div>
    <div className="monthly-theme-label"><strong>{labels.get(theme)}</strong><span>{line}</span></div>
    <img className="monthly-theme-art" src={artwork[theme]} alt="" draggable="false"/>
  </div>;
}

export function MonthlyThemeFlourishes({ theme }) {
  const current = themes[theme];
  if (!current) return null;
  return <div className="monthly-scene-flourishes" aria-hidden="true"><Doodles motif={current[6]} count={5}/></div>;
}

export function MonthlyThemeTrim({ theme }) {
  const current = themes[theme];
  if (!current) return null;
  return <div className="monthly-scene-trim" aria-hidden="true"><Doodles motif={current[6]} count={13}/></div>;
}
