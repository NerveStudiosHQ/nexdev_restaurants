// ===========================================================================
// DEV ONLY — browser preview harness.
//
// Mounted from main.tsx behind `import.meta.env.DEV`, into its own host node
// outside #root so it can never interfere with the real UI tree. It does two
// things:
//
//   1. Paints a backdrop, because the NUI page is transparent by design and
//      would otherwise render dark-on-white in a browser tab.
//   2. Replays the `SendNUIMessage` traffic Lua would normally push, so each
//      panel can be opened and clicked through without running FiveM.
//
// Nothing here ships: Vite folds `import.meta.env.DEV` to false for `build`
// and Rollup drops the dynamic import along with this whole module.
// ===========================================================================

import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { setDevResponder } from '../bridge';
import { BLUE } from './themeProbe';
import {
  adminPayload, alertPayload, contextPayload, craftPayload, customerShopPayload,
  dashboardPayload, dispatchOrders, inputPayload, mockNuiResponse, setupPayload,
  themePayload,
} from './fixtures';

function post(action: string, data?: unknown) {
  window.postMessage({ action, data }, '*');
}

type Scene = {
  key: string;
  label: string;
  hint: string;
  open: () => void;
  close: () => void;
};

const SCENES: Scene[] = [
  {
    key: 'dashboard',
    label: 'Manager dashboard',
    hint: 'menu editor, stats, prep, equipment, shop, wall art',
    open: () => post('openManagerDashboard', dashboardPayload),
    close: () => post('closeManagerDashboard'),
  },
  {
    key: 'setup',
    label: 'Setup tool',
    hint: '/setupbusiness — place points, zones, recipes',
    open: () => post('openSetupTool', setupPayload),
    close: () => post('closeSetupTool'),
  },
  {
    key: 'shop',
    label: 'Customer shop',
    hint: 'offline ped storefront',
    open: () => post('openCustomerShop', customerShopPayload),
    close: () => post('closeCustomerShop'),
  },
  {
    key: 'craft',
    label: 'Craft panel',
    hint: 'prep station bench',
    open: () => post('openCraftPanel', craftPayload),
    close: () => post('closeCraftPanel'),
  },
  {
    key: 'admin',
    label: 'Admin panel',
    hint: '/businessadmin — businesses + item registry',
    open: () => post('openAdminPanel', adminPayload),
    close: () => post('closeAdminPanel'),
  },
  {
    key: 'context',
    label: 'Context menu',
    hint: 'ox_lib bridge',
    open: () => post('openContext', contextPayload),
    close: () => post('closeContext'),
  },
  {
    key: 'input',
    label: 'Input dialog',
    hint: 'every field type at once',
    open: () => post('openInput', inputPayload),
    close: () => post('closeInput'),
  },
  {
    key: 'alert',
    label: 'Alert dialog',
    hint: 'confirm / cancel',
    open: () => post('openAlert', alertPayload),
    close: () => post('closeAlert'),
  },
  {
    key: 'settings',
    label: 'Settings panel',
    hint: 'client-side prefs',
    open: () => post('openSettings'),
    close: () => post('closeSettings'),
  },
];

const BACKDROPS = [
  { key: 'street', label: 'Street', css: 'radial-gradient(120% 90% at 20% 0%, #4a5568 0%, #1f2430 45%, #0b0d12 100%)' },
  { key: 'night', label: 'Night', css: 'radial-gradient(120% 90% at 70% 10%, #17233a 0%, #0a0f1a 55%, #05070b 100%)' },
  { key: 'daylight', label: 'Daylight', css: 'linear-gradient(180deg, #9fc5e8 0%, #cfe3d4 55%, #b7a888 100%)' },
  { key: 'flat', label: 'Flat grey', css: '#3a3d42' },
] as const;

export default function DevPreview() {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState(false);
  const [backdrop, setBackdrop] = useState<string>(BACKDROPS[0].key);
  const [dispatchOn, setDispatchOn] = useState(false);
  const [orderSeq, setOrderSeq] = useState(0);

  // Lua pushes setTheme right after the page loads; mirror that once so the
  // font/dispatch config path is exercised in the preview too. Then honour
  // ?scene=dashboard,craft&dispatch=1 so a panel can be deep-linked / reloaded
  // straight into the state you were looking at.
  useEffect(() => {
    post('setTheme', new URLSearchParams(window.location.search).get('theme') === 'blue' ? BLUE : themePayload);

    const params = new URLSearchParams(window.location.search);
    const wanted = (params.get('scene') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hit = SCENES.filter((s) => wanted.includes(s.key));
    if (hit.length) {
      hit.forEach((s) => s.open());
      setOpen(new Set(hit.map((s) => s.key)));
    }
    if (params.get('open') === 'select') {
      // Let the scene mount and the portal root settle first.
      setTimeout(() => {
        document.querySelector<HTMLElement>('[data-nx-select]')?.click();
      }, 400);
    }
    if (params.get('dispatch') === '1') {
      setDispatchOn(true);
      post('dispatchSetVisible', { visible: true });
      dispatchOrders.forEach((o, i) => {
        post('dispatchAdd', { ...o, createdAt: Date.now() - (i + 1) * 75_000 });
      });
      setOrderSeq(dispatchOrders.length);
    }
  }, []);

  // Ctrl+` gets the bar out of the way when it covers something. Escape is
  // off-limits — the panels own it.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        setCollapsed((c) => !c);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Panels can also close themselves (Escape, their own X button). We do not
  // get told about that, so treat the toolbar's idea of "open" as a request
  // rather than truth: clicking an already-open scene re-sends the payload.
  function toggle(scene: Scene) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(scene.key)) {
        scene.close();
        next.delete(scene.key);
      } else {
        scene.open();
        next.add(scene.key);
      }
      return next;
    });
  }

  function closeAll() {
    SCENES.forEach((s) => s.close());
    setOpen(new Set());
    post('dispatchReset');
    post('dispatchSetVisible', { visible: false });
    setDispatchOn(false);
    setOrderSeq(0);
  }

  function toggleDispatch() {
    const next = !dispatchOn;
    setDispatchOn(next);
    post('dispatchSetVisible', { visible: next });
    if (next && orderSeq === 0) {
      // `createdAt` is a Lua timestamp; the board ages orders against
      // Date.now(), so stamp them here with staggered ages.
      dispatchOrders.forEach((o, i) => {
        post('dispatchAdd', { ...o, createdAt: Date.now() - (i + 1) * 75_000 });
      });
      setOrderSeq(dispatchOrders.length);
    }
  }

  function addOrder() {
    const base = dispatchOrders[orderSeq % dispatchOrders.length];
    const id = 2000 + orderSeq;
    post('dispatchAdd', { ...base, id, createdAt: Date.now() });
    setOrderSeq((n) => n + 1);
    if (!dispatchOn) {
      setDispatchOn(true);
      post('dispatchSetVisible', { visible: true });
    }
  }

  const bg = BACKDROPS.find((b) => b.key === backdrop) ?? BACKDROPS[0];

  return (
    <>
      {/* Fake game world. z-index -1 keeps it strictly behind the NUI tree. */}
      <div style={{ position: 'fixed', inset: 0, zIndex: -1, background: bg.css }} />

      <div style={{ ...S.dock, ...(collapsed ? S.dockCollapsed : null) }}>
        <button style={S.header} onClick={() => setCollapsed((c) => !c)} title="Collapse / expand (Ctrl+`)">
          <span style={S.dot} />
          <span>NUI preview</span>
          <span style={{ opacity: 0.45, fontSize: 10 }}>{collapsed ? '▲' : '▼'}</span>
        </button>

        {!collapsed && (
          <div style={S.body}>
            <div style={S.line}>
              <span style={S.sectionLabel}>Panels</span>
              {SCENES.map((s) => {
                const isOpen = open.has(s.key);
                return (
                  <button
                    key={s.key}
                    onClick={() => toggle(s)}
                    style={{ ...S.row, ...(isOpen ? S.rowOn : null) }}
                    title={s.hint}
                  >
                    <span style={{ ...S.pip, background: isOpen ? '#4ade80' : '#4b5058' }} />
                    {s.label}
                  </button>
                );
              })}
            </div>

            <div style={S.line}>
              <span style={S.sectionLabel}>Dispatch</span>
              <button
                onClick={toggleDispatch}
                style={{ ...S.row, ...(dispatchOn ? S.rowOn : null) }}
                title="Toggles the always-on order board (F6 in game)"
              >
                <span style={{ ...S.pip, background: dispatchOn ? '#4ade80' : '#4b5058' }} />
                Board
              </button>
              <button style={S.row} onClick={addOrder} title="Push another ticket onto the board">
                + Order
              </button>
              <button style={S.row} onClick={() => post('dispatchNudge', { delta: -1 })} title="Previous ticket">
                ◀
              </button>
              <button style={S.row} onClick={() => post('dispatchNudge', { delta: 1 })} title="Next ticket">
                ▶
              </button>

              <span style={{ ...S.sectionLabel, marginLeft: 10 }}>Backdrop</span>
              {BACKDROPS.map((b) => (
                <button
                  key={b.key}
                  onClick={() => setBackdrop(b.key)}
                  style={{ ...S.chip, ...(b.key === backdrop ? S.chipOn : null) }}
                >
                  {b.label}
                </button>
              ))}

              <span style={{ flex: 1 }} />
              <button style={{ ...S.row, color: '#f87171' }} onClick={closeAll}>
                Close everything
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

const S: Record<string, React.CSSProperties> = {
  dock: {
    // A bottom strip, not a corner box. The dispatch board is pinned left and
    // the context menu right — both vertically centred — so the only region
    // the real UI never touches is the bottom edge.
    position: 'fixed',
    left: 12,
    right: 12,
    bottom: 12,
    zIndex: 9999,
    background: 'rgba(20,21,23,0.94)',
    border: '1px solid #373a40',
    borderRadius: 10,
    boxShadow: '0 18px 50px rgba(0,0,0,0.55)',
    backdropFilter: 'blur(6px)',
    color: '#c1c2c5',
    font: '500 12px/1.3 Inter, system-ui, sans-serif',
    userSelect: 'none',
    overflow: 'hidden',
  },
  dockCollapsed: { right: 'auto', width: 'max-content' },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '7px 12px',
    background: 'transparent',
    border: 0,
    color: '#fff',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
  },
  body: { padding: '0 10px 10px', display: 'flex', flexDirection: 'column', gap: 6 },
  line: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  sectionLabel: {
    color: '#5c5f66',
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginRight: 2,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    padding: '6px 10px',
    background: '#25262b',
    border: '1px solid #373a40',
    borderRadius: 6,
    color: '#c1c2c5',
    fontSize: 12,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  },
  rowOn: { background: '#2f3540', borderColor: '#5c6470', color: '#fff' },
  pip: { width: 6, height: 6, borderRadius: '50%', flexShrink: 0 },
  chip: {
    padding: '5px 9px',
    background: '#25262b',
    border: '1px solid #373a40',
    borderRadius: 5,
    color: '#909296',
    fontSize: 11,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  },
  chipOn: { background: '#fff', borderColor: '#fff', color: '#141517' },
};

export function mountDevPreview() {
  setDevResponder(mockNuiResponse);
  const host = document.createElement('div');
  host.id = 'nexdev-dev-preview';
  document.body.appendChild(host);
  createRoot(host).render(<DevPreview />);
}
