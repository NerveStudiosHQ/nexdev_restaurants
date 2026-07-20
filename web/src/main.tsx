import { createRoot } from 'react-dom/client';
import App from './App';
import { fetchNui } from './bridge';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// Handshake — Lua responds to 'init' by re-pushing Config.UI so a slow page
// load still receives the font/dispatch config.
fetchNui('init', {}).catch(() => {});
