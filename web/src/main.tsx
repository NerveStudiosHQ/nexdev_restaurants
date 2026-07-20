import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { fetchNui } from './bridge';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// Handshake — Lua side responds to 'init' by re-pushing Config.UI so the
// theme arrives even if the boot order has React mounting after Lua's first
// SendNUIMessage. Safe to call repeatedly; Lua just resends.
fetchNui('init', {}).catch(() => {});
