import { createRoot } from 'react-dom/client';
import App from './App';
import { fetchNui } from './bridge';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// Handshake — Lua responds to 'init' by re-pushing Config.UI so a slow page
// load still receives the font/dispatch config.
fetchNui('init', {}).catch(() => {});

// Browser preview harness (`bun run dev`). Outside FiveM nothing ever pushes
// a NUI message, so the page would render an empty transparent overlay — the
// dev dock fakes that traffic. `import.meta.env.DEV` is a compile-time false
// in `bun run build`, so this block and everything it imports is dropped.
if (import.meta.env.DEV) {
  import('./dev/DevPreview').then(({ mountDevPreview }) => mountDevPreview());
}
