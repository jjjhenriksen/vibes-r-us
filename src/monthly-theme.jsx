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
  'fresh-build': [freshBuild, '#142b49', '#83cfef'],
  'sticker-valentine': [stickerValentine, '#661d46', '#f9a1bd'],
  'slice-of-luck': [sliceOfLuck, '#244734', '#c6edbe'],
  'poppy-circuit': [poppyCircuit, '#46523b', '#ffc05e'],
  'prism-lab': [prismLab, '#20324d', '#a3d7ff'],
  'tide-pool': [tidePool, '#124343', '#90e0d0'],
  'mission-control': [missionControl, '#392b21', '#ffc973'],
  'rubber-duck': [rubberDuck, '#263a51', '#ffe08a'],
  'workbench': [workbench, '#4f3829', '#f5ce89'],
  'riso-night': [risoNight, '#442443', '#ffc0d8'],
};
const labels = new Map(DISPLAY_THEME_OPTIONS);

export function MonthlyThemeBanner({ theme, paused }) {
  const current = themes[theme];
  if (!current) return null; // Standard and the original Halloween/Christmas treatments.
  const [art, background, highlight] = current;
  return <div className={`monthly-theme-banner monthly-theme-${theme}${paused ? ' monthly-theme-paused' : ''}`}
    style={{ '--theme-background': background, '--theme-highlight': highlight }}>
    <div className="monthly-theme-label"><span>Display theme</span><strong>{labels.get(theme)}</strong></div>
    <img className="monthly-theme-art" src={art} alt="" draggable="false"/>
  </div>;
}
