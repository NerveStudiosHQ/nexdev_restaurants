import type { ThemeConfig } from './types';

const KEY_TO_CSS: Record<string, string> = {
  primary:       '--rb-primary',
  primaryHover:  '--rb-primary-hover',
  accent:        '--rb-accent',
  // Label colour on filled/primary (bg-rb-gradient) elements. Black on the
  // silver default theme, white on the coloured presets.
  onPrimary:     '--rb-on-primary',
  bg:            '--rb-bg',
  surface:       '--rb-surface',
  surfaceAlt:    '--rb-surface-alt',
  border:        '--rb-border',
  text:          '--rb-text',
  textMuted:     '--rb-text-muted',
  success:       '--rb-success',
  warning:       '--rb-warning',
  danger:        '--rb-danger',
};

// Which colours also get an `r, g, b` triplet variable. FiveM's CEF on older
// builds doesn't support `color-mix()`, so we tint by hand via
// `rgba(var(--rb-*-rgb), 0.16)`. Only the keys that actually get tinted are
// in this set — bg/surface/text don't need the triplet form.
const RGB_TRIPLET_KEYS = new Set([
  'primary', 'primaryHover', 'accent',
  'bg', 'surface', 'surfaceAlt', 'border',
  'success', 'warning', 'danger',
  'text', 'textMuted',
]);

const KEY_TO_RGB_CSS: Record<string, string> = {
  primary:       '--rb-primary-rgb',
  primaryHover:  '--rb-primary-hover-rgb',
  accent:        '--rb-accent-rgb',
  bg:            '--rb-bg-rgb',
  surface:       '--rb-surface-rgb',
  surfaceAlt:    '--rb-surface-alt-rgb',
  border:        '--rb-border-rgb',
  success:       '--rb-success-rgb',
  warning:       '--rb-warning-rgb',
  danger:        '--rb-danger-rgb',
  text:          '--rb-text-rgb',
  textMuted:     '--rb-text-muted-rgb',
};

function hexToRgbTriplet(hex: string): string | null {
  const m = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function applyTheme(theme: Partial<Pick<ThemeConfig, 'font' | 'colors'>> | undefined) {
  if (!theme) return;
  const root = document.documentElement;
  if (theme.font) root.style.setProperty('--rb-font', `'${theme.font}', system-ui, sans-serif`);
  if (theme.colors) {
    for (const [key, value] of Object.entries(theme.colors)) {
      const css = KEY_TO_CSS[key];
      if (css && typeof value === 'string') root.style.setProperty(css, value);

      if (RGB_TRIPLET_KEYS.has(key) && typeof value === 'string') {
        const triplet = hexToRgbTriplet(value);
        const rgbCss = KEY_TO_RGB_CSS[key];
        if (triplet && rgbCss) root.style.setProperty(rgbCss, triplet);
      }
    }
  }
}
