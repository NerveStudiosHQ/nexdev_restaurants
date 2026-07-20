// User-editable preferences. Persisted in localStorage (per client). Server
// owners set the base theme via Config.UI.colors; this layer lets the player
// override it with a preset or fully custom palette, plus a bunch of UX knobs
// the script's existing Lua can't change.
//
// All settings are reactive — components read via useSettings() and re-render
// when anything mutates. The theme is also applied to CSS variables so all
// the existing Tailwind classes (`text-rb-primary` etc.) recolour live.

import { useEffect, useState } from 'react';
import { applyTheme } from './theme';

export interface ThemePreset {
  key: string;
  label: string;
  swatch: string; // hex used in the picker
  colors: Record<string, string>;
}

// Each preset is a complete palette. They mirror the same keys as
// Config.UI.colors so applyTheme(...) writes them out 1:1.
export const THEME_PRESETS: ThemePreset[] = [
  {
    // The nexdev house style — Mantine dark surfaces with a silver/white
    // accent, ported from nexdev_drugcreator. Matches the shipped
    // Config.UI.colors default, but selectable explicitly too.
    key: 'silver-mono',
    label: 'Silver Mono',
    swatch: '#ffffff',
    colors: {
      primary: '#ffffff', primaryHover: '#e6e6e6', accent: '#e9e9ec',
      onPrimary: '#000000',
      bg: '#141517', surface: '#1a1b1e', surfaceAlt: '#25262b',
      border: '#373a40', text: '#c1c2c5', textMuted: '#909296',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'purple-neon',
    label: 'Purple Neon',
    swatch: '#a855f7',
    colors: {
      primary: '#a855f7', primaryHover: '#c084fc', accent: '#7c3aed',
      bg: '#0a0612', surface: '#170d24', surfaceAlt: '#1f1330',
      border: '#3b1f6b', text: '#f3e8ff', textMuted: '#a78bfa',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'cyan-pulse',
    label: 'Cyan Pulse',
    swatch: '#22d3ee',
    colors: {
      primary: '#22d3ee', primaryHover: '#67e8f9', accent: '#0891b2',
      bg: '#04080d', surface: '#0c1620', surfaceAlt: '#13202d',
      border: '#155e75', text: '#e0f7fa', textMuted: '#7dd3fc',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'crimson-edge',
    label: 'Crimson Edge',
    swatch: '#ef4444',
    colors: {
      primary: '#ef4444', primaryHover: '#f87171', accent: '#b91c1c',
      bg: '#0d0606', surface: '#1d0d0d', surfaceAlt: '#291313',
      border: '#7f1d1d', text: '#fee2e2', textMuted: '#fca5a5',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'emerald-grid',
    label: 'Emerald Grid',
    swatch: '#10b981',
    colors: {
      primary: '#10b981', primaryHover: '#34d399', accent: '#047857',
      bg: '#04100a', surface: '#0a1f17', surfaceAlt: '#12291f',
      border: '#065f46', text: '#d1fae5', textMuted: '#6ee7b7',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'amber-flare',
    label: 'Amber Flare',
    swatch: '#f59e0b',
    colors: {
      primary: '#f59e0b', primaryHover: '#fbbf24', accent: '#b45309',
      bg: '#0d0904', surface: '#1d1407', surfaceAlt: '#291c0c',
      border: '#92400e', text: '#fef3c7', textMuted: '#fcd34d',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'rose-bloom',
    label: 'Rose Bloom',
    swatch: '#ec4899',
    colors: {
      primary: '#ec4899', primaryHover: '#f472b6', accent: '#be185d',
      bg: '#0d050a', surface: '#1d0a14', surfaceAlt: '#290e1c',
      border: '#831843', text: '#fce7f3', textMuted: '#f9a8d4',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'midnight-blue',
    label: 'Midnight Blue',
    swatch: '#3b82f6',
    colors: {
      primary: '#3b82f6', primaryHover: '#60a5fa', accent: '#1d4ed8',
      bg: '#040814', surface: '#0a1228', surfaceAlt: '#0f1a38',
      border: '#1e3a8a', text: '#dbeafe', textMuted: '#93c5fd',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
  {
    key: 'ghost-mono',
    label: 'Ghost Mono',
    swatch: '#94a3b8',
    colors: {
      primary: '#cbd5e1', primaryHover: '#e2e8f0', accent: '#94a3b8',
      bg: '#0a0a0c', surface: '#16161c', surfaceAlt: '#1e1e26',
      border: '#3f3f4e', text: '#f8fafc', textMuted: '#94a3b8',
      success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
    },
  },
];

export type PanelPosition = 'top-right' | 'right' | 'left' | 'center';
export type DispatchAnchor = 'left' | 'right';
export type ScaleMode = 'compact' | 'normal' | 'large';

// Free placement coordinates for the dispatch widget. Stored as percentages
// of the viewport (0-100) so the position survives a resolution change /
// aspect ratio difference. `null` means "fall back to dispatchAnchor".
export interface DispatchPosition {
  xPct: number;
  yPct: number;
}

export interface UISettings {
  // Theme — either a preset key from THEME_PRESETS, or 'custom' which uses
  // `customAccent` blended into the base preset colours.
  themePreset: string;
  customAccent: string | null;     // hex; null = use preset's primary
  // Behaviour
  scale: ScaleMode;                // 0.9x / 1x / 1.1x sizing
  contextPosition: PanelPosition;  // where the context menu anchors
  dispatchAnchor: DispatchAnchor;  // 'left' (default) or 'right'
  // When set, the dispatch widget renders at the given viewport-relative
  // position INSTEAD of the side anchor. The placement panel in the Layout
  // tab writes this; clearing it (set to null) reverts to dispatchAnchor.
  dispatchPosition: DispatchPosition | null;
  compactRows: boolean;            // denser rows in context + dispatch
  animations: boolean;             // disable all animations
  dispatchSound: boolean;          // beep on new order
  showShortcuts: boolean;          // show 1-9 hotkey badges
  searchAutofocus: boolean;        // auto-type-to-search in context menus
}

const DEFAULTS: UISettings = {
  // 'server' is a sentinel meaning "use whatever colors Config.UI pushed".
  // Server owners can ship their own base palette this way and we won't
  // stomp on it unless the player explicitly picks a preset.
  themePreset: 'server',
  customAccent: null,
  scale: 'normal',
  // Default to top-right (closer to ox_lib's classic position) instead of
  // vertically-centered, which felt off-balance with longer menus.
  contextPosition: 'top-right',
  dispatchAnchor: 'left',
  dispatchPosition: null,
  compactRows: false,
  animations: true,
  dispatchSound: true,
  showShortcuts: true,
  searchAutofocus: true,
};

// Baseline pushed by Lua via the setTheme message. Settings overlay on top.
// Starts as the same defaults the CSS uses so a no-Lua preview renders.
let serverColors: Record<string, string> = {
  primary: '#ffffff', primaryHover: '#e6e6e6', accent: '#e9e9ec',
  onPrimary: '#000000',
  bg: '#141517', surface: '#1a1b1e', surfaceAlt: '#25262b',
  border: '#373a40', text: '#c1c2c5', textMuted: '#909296',
  success: '#22c55e', warning: '#f59e0b', danger: '#ef4444',
};

export function setServerColors(colors: Record<string, string>) {
  serverColors = { ...serverColors, ...colors };
  applySettingsToDom(current);
}

export function getServerColors(): Record<string, string> {
  return serverColors;
}

const STORAGE_KEY = 'nexdev_businesses-ui:settings:v1';

function loadFromStorage(): UISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<UISettings>;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

// Tiny pub/sub so every component sees changes immediately. Easier than
// hauling in a state library for one shared object.
type Listener = (s: UISettings) => void;
const listeners = new Set<Listener>();
let current: UISettings = loadFromStorage();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Quota / disabled — silently drop. Settings still apply for the session.
  }
}

export function getSettings(): UISettings {
  return current;
}

export function setSettings(patch: Partial<UISettings>) {
  current = { ...current, ...patch };
  persist();
  applySettingsToDom(current);
  listeners.forEach((fn) => fn(current));
}

export function resetSettings() {
  current = { ...DEFAULTS };
  persist();
  applySettingsToDom(current);
  listeners.forEach((fn) => fn(current));
}

export function useSettings(): [UISettings, (patch: Partial<UISettings>) => void] {
  const [snap, setSnap] = useState<UISettings>(current);
  useEffect(() => {
    const fn: Listener = (s) => setSnap(s);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
  return [snap, setSettings];
}

// --------------------------------------------------------------------------
// DOM application — CSS variables + body class for animations.
// Called once on boot AND on every settings change.
// --------------------------------------------------------------------------

const SCALE_VAR: Record<ScaleMode, string> = {
  compact: '0.9',
  normal: '1',
  large: '1.1',
};

// Design baseline. Every panel size in the codebase was authored assuming a
// 1920×1080 window, so we derive the viewport scale from how much room the
// current window has relative to that. This way the UI feels proportional
// at 1080p, 1440p, 4K, ultrawide, anything in between — without rewriting
// every pixel-based width across the components.
//
// The smaller axis wins so the menu never overflows. Floor at 0.7 so a
// player on a tiny window doesn't get a microscopic UI; ceiling at 3.0 so
// extreme 8K setups don't render absurdly large.
const DESIGN_W = 1920;
const DESIGN_H = 1080;

function computeAutoScale(): number {
  if (typeof window === 'undefined') return 1;
  const w = window.innerWidth  || DESIGN_W;
  const h = window.innerHeight || DESIGN_H;
  const raw = Math.min(w / DESIGN_W, h / DESIGN_H);
  return Math.max(0.7, Math.min(3.0, raw));
}

export function applySettingsToDom(s: UISettings = current) {
  const root = document.documentElement;
  root.style.setProperty('--rb-ui-scale', SCALE_VAR[s.scale]);
  root.style.setProperty('--rb-auto-scale', String(computeAutoScale()));
  root.dataset.rbAnimations = s.animations ? 'on' : 'off';
  root.dataset.rbCompact = s.compactRows ? 'on' : 'off';

  // Theme: 'server' uses whatever Lua pushed via Config.UI.colors. Built-in
  // presets supply their full palette. Custom accent overlays whichever base.
  const baseColors = s.themePreset === 'server'
    ? serverColors
    : (THEME_PRESETS.find((p) => p.key === s.themePreset)?.colors ?? serverColors);

  const colors = { ...baseColors };
  if (s.customAccent) {
    colors.primary = s.customAccent;
    // Derive a "hover" tint by mixing 25% white. CSS color-mix would also
    // work at render time but pre-baking keeps the picker preview cheap.
    colors.primaryHover = mixColor(s.customAccent, '#ffffff', 0.25);
    delete colors.onPrimary; // re-derive below for the new accent
  }
  // Filled-button label colour: presets can pin it via `onPrimary`; anything
  // else (server palettes, custom accents) derives it from the accent's
  // luminance so light accents get black labels and dark accents get white.
  if (!colors.onPrimary) {
    colors.onPrimary = isLightColor(colors.primary) ? '#000000' : '#ffffff';
  }
  applyTheme({ colors });
}

// Perceived luminance (ITU-R BT.601). > 0.62 counts as "light".
function isLightColor(hex: string | undefined): boolean {
  if (!hex) return false;
  const p = parseHex(hex);
  if (!p) return false;
  return (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255 > 0.62;
}

// Re-apply when the viewport changes — covers the player switching GTA
// resolution mid-session (FiveM's CEF reacts to that with a resize event)
// and also keeps Vite dev preview honest if you drag-resize the window.
// Debounced so a chain of resize ticks doesn't thrash the DOM.
if (typeof window !== 'undefined') {
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      applySettingsToDom();
    }, 80);
  });
}

// Linear blend of two hex colors in sRGB. Good enough for a hover tint.
function mixColor(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (!pa || !pb) return a;
  const r = Math.round(pa[0] * (1 - t) + pb[0] * t);
  const g = Math.round(pa[1] * (1 - t) + pb[1] * t);
  const bl = Math.round(pa[2] * (1 - t) + pb[2] * t);
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${bl.toString(16).padStart(2,'0')}`;
}

function parseHex(hex: string): [number, number, number] | null {
  const m = hex.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
