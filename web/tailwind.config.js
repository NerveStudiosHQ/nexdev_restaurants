/** @type {import('tailwindcss').Config} */
// Colors are declared once here and resolved at runtime from CSS custom
// properties, so `Config.UI.colors` in config.lua can re-skin the whole UI on
// resource restart without a rebuild (see App.tsx -> applyTheme).
//
// Each var holds a SPACE-SEPARATED RGB triplet ("24 25 28"), not a hex string.
// That is what lets Tailwind's `<alpha-value>` placeholder work, so opacity
// modifiers (`bg-acc/20`, `border-acc/30`) keep functioning on themed colors.
// Defaults live in src/styles.css.
const themed = (name) => `rgb(var(--nx-${name}) / <alpha-value>)`;

export default {
  // src/dev is the browser preview harness — it styles itself inline and is
  // dropped from production builds, so keep its identifiers out of the
  // extractor or its plain words ("fixed", "flex", "hidden") emit dead
  // utilities into the shipped CSS.
  content: ['./index.html', './src/**/*.{ts,tsx}', '!./src/dev/**'],
  theme: {
    extend: {
      colors: {
        // Neutral ramp, darkest -> lightest. 900 is the device bezel, 800 the
        // chrome (status bar / rail / footer), 700 the screen, 600/500 raised
        // surfaces, 400 dividers and hovers, 300 hairline borders.
        nx: {
          900: themed('900'),
          800: themed('800'),
          700: themed('700'),
          600: themed('600'),
          500: themed('500'),
          400: themed('400'),
          300: themed('300'),
        },
        ink: {
          DEFAULT: themed('text'),
          dim: themed('text-dim'),
          faint: themed('text-faint'),
        },
        acc: {
          DEFAULT: themed('acc'),
          soft: themed('acc-soft'),
          ink: themed('acc-ink'),
        },
        ok: themed('ok'),
        warn: themed('warn'),
        bad: themed('bad'),
      },
      boxShadow: {
        // Floating popovers (chart tooltips) need to separate from the content
        // under them. Everything else is flat: separation comes from borders.
        tile: '0 2px 8px rgb(0 0 0 / 0.6)',
      },
    },
  },
  plugins: [],
};
