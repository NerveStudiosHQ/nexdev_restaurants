/** @type {import('tailwindcss').Config} */
// Every rb-* colour resolves through the CSS variables theme.ts writes, so
// the whole UI re-skins live from Config.UI.colors / the Settings presets.
// rgb-triplet indirection (rather than plain hex vars) keeps Tailwind's
// `/opacity` modifiers working on FiveM's CEF, which lacks color-mix().
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'rb-primary': 'rgb(var(--rb-primary-rgb) / <alpha-value>)',
        'rb-primary-hover': 'rgb(var(--rb-primary-hover-rgb) / <alpha-value>)',
        // camelCase aliases — both spellings appear across the components.
        'rb-primaryHover': 'rgb(var(--rb-primary-hover-rgb) / <alpha-value>)',
        'rb-surfaceAlt': 'rgb(var(--rb-surface-alt-rgb) / <alpha-value>)',
        'rb-textMuted': 'rgb(var(--rb-text-muted-rgb) / <alpha-value>)',
        'rb-accent': 'rgb(var(--rb-accent-rgb) / <alpha-value>)',
        'rb-bg': 'rgb(var(--rb-bg-rgb) / <alpha-value>)',
        'rb-surface': 'rgb(var(--rb-surface-rgb) / <alpha-value>)',
        'rb-surface-alt': 'rgb(var(--rb-surface-alt-rgb) / <alpha-value>)',
        'rb-border': 'rgb(var(--rb-border-rgb) / <alpha-value>)',
        'rb-text': 'rgb(var(--rb-text-rgb) / <alpha-value>)',
        'rb-text-muted': 'rgb(var(--rb-text-muted-rgb) / <alpha-value>)',
        'rb-success': 'rgb(var(--rb-success-rgb) / <alpha-value>)',
        'rb-warning': 'rgb(var(--rb-warning-rgb) / <alpha-value>)',
        'rb-danger': 'rgb(var(--rb-danger-rgb) / <alpha-value>)',
        'rb-panel': 'var(--rb-panel)',
      },
      backgroundImage: {
        'rb-gradient': 'linear-gradient(135deg, var(--rb-primary), var(--rb-accent))',
      },
      boxShadow: {
        // Historically neon glows — the drugcreator design language uses
        // plain soft drop shadows, so these are now subtle and colorless.
        neon: '0 2px 8px rgba(0, 0, 0, 0.35)',
        neonSoft: '0 1px 4px rgba(0, 0, 0, 0.3)',
        panel: '0 20px 60px rgba(0, 0, 0, 0.65)',
      },
      keyframes: {
        'rb-fade': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'rb-fade-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'rb-pulse': {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '0.9' },
        },
        'rb-draw': {
          to: { 'stroke-dashoffset': '0' },
        },
        'rb-scan': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(400%)' },
        },
      },
      animation: {
        'rb-fade': 'rb-fade 0.3s ease-out both',
        'rb-fade-up': 'rb-fade-up 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
        'rb-pulse': 'rb-pulse 2.2s ease-in-out infinite',
        'rb-draw': 'rb-draw 0.9s ease-out forwards',
        'rb-scan': 'rb-scan 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
