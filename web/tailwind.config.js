/** @type {import('tailwindcss').Config} */
// Styling follows nexdev_drugcreator's idiom exactly: Mantine dark hex values
// written inline as Tailwind arbitrary values (bg-[#1a1b1e] etc.), so there
// is no token layer here — just content globs. Keyframes live in styles.css.
export default {
  // src/dev is the browser preview harness — it styles itself inline and is
  // dropped from production builds, so keep its identifiers out of the
  // extractor or its plain words ("fixed", "flex", "hidden") emit dead
  // utilities into the shipped CSS.
  content: ['./index.html', './src/**/*.{ts,tsx}', '!./src/dev/**'],
  theme: {
    extend: {},
  },
  plugins: [],
};
