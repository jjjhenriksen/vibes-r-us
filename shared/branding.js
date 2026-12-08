// Vite replaces this constant at build time. Unbundled modules use neutral defaults.
export const BRAND = typeof __VIBES_BRAND__ === 'undefined' ? {} : __VIBES_BRAND__;
export const DEFAULT_ACCENT = '#2854a3';
export const COLORS = BRAND.colors ?? [
  { value: DEFAULT_ACCENT, name: 'Blue' },
  { value: '#147858', name: 'Green' },
  { value: '#67419b', name: 'Purple' },
  { value: '#252730', name: 'Charcoal' },
];
