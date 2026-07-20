/** @type {import('tailwindcss').Config} */
// Styling follows nexdev_drugcreator's idiom exactly: Mantine dark hex values
// written inline as Tailwind arbitrary values (bg-[#1a1b1e] etc.), so there
// is no token layer here — just content globs. Keyframes live in styles.css.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};
