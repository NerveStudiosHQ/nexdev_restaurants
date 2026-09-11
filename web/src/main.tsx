import { createRoot } from 'react-dom/client';
import App from './App';
import { fetchNui } from './bridge';
import { applyPrefs, loadPrefs } from './components/SettingsPanel';
import './styles.css';

// Per-player preferences (console scale, animations) before the first paint,
// so a player who scaled the UI down doesn't see it flash at full size first.
applyPrefs(loadPrefs());

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// Handshake — Lua responds to 'init' by re-pushing the accent, so a slow page
// load still ends up tinted.
fetchNui('init', {}).catch(() => {});

// Browser preview harness (`bun run dev`). Outside FiveM nothing ever pushes
// a NUI message, so the page would render an empty transparent overlay — the
// dev dock fakes that traffic. `import.meta.env.DEV` is a compile-time false
// in `bun run build`, so this block and everything it imports is dropped.
if (import.meta.env.DEV) {
  import('./dev/DevPreview').then(({ mountDevPreview }) => mountDevPreview());
}
