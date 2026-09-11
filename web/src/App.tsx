// Root message router. Lua → NUI messages land here and toggle the panels;
// each panel talks back through its own NUI callbacks. Everything is drawn
// on the shared console shell (see shell.tsx). The only themed value is the
// accent colour, which Config.Accent drives (see applyAccent below).

import { useCallback, useEffect, useState } from 'react';
import { fetchNui, useNuiMessage } from './bridge';
import { useDelayedUnmount } from './hooks';
import ContextMenu from './components/ContextMenu';
import InputDialog from './components/InputDialog';
import AlertDialog from './components/AlertDialog';
import SettingsPanel from './components/SettingsPanel';
import Dispatch from './components/Dispatch';
import CustomerShop from './components/CustomerShop';
import ManagerDashboard from './components/ManagerDashboard';
import SetupTool from './components/SetupTool';
import AdminPanel from './components/AdminPanel';
import CraftPanel from './components/CraftPanel';
import type {
  AdminPayload, AlertPayload, ContextPayload, CraftPayload, CustomerShopPayload,
  DashboardPayload, DispatchOrder, InputPayload, SetupPayload,
} from './types';

const FADE_MS = 160;

// ---------------------------------------------------------------------------
// Config.Accent -> CSS custom properties.
//
// The accent is the only thing a server owner styles. Everything else is flat
// black with white text, fixed in styles.css. Tailwind resolves the accent as
// `rgb(var(--nx-acc) / <alpha-value>)` (see tailwind.config.js), so the vars
// hold a space-separated RGB triplet rather than a hex string — that is what
// keeps opacity modifiers like `bg-acc/20` working.
//
// Two shades come off the one value:
//   --nx-acc-soft  hover / secondary fill, mixed toward white
//   --nx-acc-ink   the label ON a filled accent button, black or white
//                  whichever stays readable, so a pale accent doesn't end up
//                  with white-on-white buttons.
// ---------------------------------------------------------------------------

/** '#ffb03a' | '#fb3' | 'rgb(255,176,58)' -> [255,176,58], or null. */
function toRgb(raw: unknown): [number, number, number] | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();

  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }

  const nums = s.match(/-?\d+(\.\d+)?/g);
  if (s.toLowerCase().startsWith('rgb') && nums && nums.length >= 3) {
    return nums.slice(0, 3).map((n) =>
      Math.max(0, Math.min(255, Math.round(parseFloat(n)))),
    ) as [number, number, number];
  }
  return null;
}

/** WCAG relative luminance, used to pick a readable label on the accent. */
function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function applyAccent(accent: unknown) {
  const rgb = toRgb(accent);
  if (!rgb) return; // Unparseable — keep the built-in default from styles.css.

  const root = document.documentElement;
  const set = (name: string, [r, g, b]: [number, number, number]) =>
    root.style.setProperty(name, `${r} ${g} ${b}`);

  set('--nx-acc', rgb);
  set(
    '--nx-acc-soft',
    rgb.map((c) => Math.round(c + (255 - c) * 0.28)) as [number, number, number],
  );
  // 0.45 sits between amber (readable with black on it) and a mid blue
  // (which needs white).
  set('--nx-acc-ink', luminance(rgb) > 0.45 ? [0, 0, 0] : [255, 255, 255]);
}

export default function App() {
  const [context, setContext] = useState<ContextPayload | null>(null);
  const [input, setInput] = useState<InputPayload | null>(null);
  const [alert, setAlert] = useState<AlertPayload | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [setupTool, setSetupTool] = useState<SetupPayload | null>(null);
  const [customerShop, setCustomerShop] = useState<CustomerShopPayload | null>(null);
  const [adminPanel, setAdminPanel] = useState<AdminPayload | null>(null);
  const [craftPanel, setCraftPanel] = useState<CraftPayload | null>(null);

  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [dispatchVisible, setDispatchVisible] = useState(false);

  // ---- Accent push. Config.Accent in config.lua is the whole theme surface;
  // writing it here re-tints every panel at once with no rebuild.
  useNuiMessage('setTheme', useCallback((data: any) => {
    applyAccent(data?.accent);
  }, []));

  // ---- ox_lib bridge surfaces ----
  useNuiMessage('openContext', useCallback((d: ContextPayload) => setContext(d), []));
  useNuiMessage('closeContext', useCallback(() => setContext(null), []));
  useNuiMessage('openInput', useCallback((d: InputPayload) => setInput(d), []));
  useNuiMessage('closeInput', useCallback(() => setInput(null), []));
  useNuiMessage('openAlert', useCallback((d: AlertPayload) => setAlert(d), []));
  useNuiMessage('closeAlert', useCallback(() => setAlert(null), []));
  useNuiMessage('openSettings', useCallback(() => setSettingsOpen(true), []));
  useNuiMessage('closeSettings', useCallback(() => setSettingsOpen(false), []));

  // ---- Panels ----
  useNuiMessage('openManagerDashboard', useCallback((d: DashboardPayload) => setDashboard(d), []));
  useNuiMessage('updateManagerDashboard', useCallback((d: DashboardPayload) => setDashboard(d), []));
  useNuiMessage('closeManagerDashboard', useCallback(() => setDashboard(null), []));
  useNuiMessage('openSetupTool', useCallback((d: SetupPayload) => setSetupTool(d), []));
  useNuiMessage('updateSetupTool', useCallback((d: SetupPayload) => setSetupTool(d), []));
  useNuiMessage('closeSetupTool', useCallback(() => setSetupTool(null), []));
  useNuiMessage('openCustomerShop', useCallback((d: CustomerShopPayload) => setCustomerShop(d), []));
  useNuiMessage('closeCustomerShop', useCallback(() => setCustomerShop(null), []));
  useNuiMessage('openAdminPanel', useCallback((d: AdminPayload) => setAdminPanel(d), []));
  useNuiMessage('updateAdminPanel', useCallback((d: AdminPayload) => setAdminPanel(d), []));
  useNuiMessage('closeAdminPanel', useCallback(() => setAdminPanel(null), []));
  useNuiMessage('openCraftPanel', useCallback((d: CraftPayload) => setCraftPanel(d), []));
  useNuiMessage('closeCraftPanel', useCallback(() => setCraftPanel(null), []));

  // ---- Dispatch ----
  useNuiMessage('dispatchAdd', useCallback((order: DispatchOrder) => {
    setOrders((prev) => {
      const i = prev.findIndex((o) => o.id === order.id && o.business === order.business);
      if (i >= 0) {
        const next = prev.slice();
        next[i] = order;
        return next;
      }
      return [...prev, order];
    });
  }, []));
  useNuiMessage('dispatchUpdate', useCallback((order: DispatchOrder) => {
    setOrders((prev) => {
      const i = prev.findIndex((o) => o.id === order.id && o.business === order.business);
      if (i < 0) return [...prev, order];
      const next = prev.slice();
      next[i] = { ...next[i], ...order };
      return next;
    });
  }, []));
  useNuiMessage('dispatchRemove', useCallback((d: { id: number; business: string }) => {
    setOrders((prev) => prev.filter((o) => !(o.id === d.id && o.business === d.business)));
  }, []));
  useNuiMessage('dispatchReset', useCallback(() => setOrders([]), []));
  useNuiMessage('dispatchSetVisible', useCallback((d: { visible: boolean }) => {
    setDispatchVisible(!!d?.visible);
  }, []));
  useNuiMessage('dispatchNudge', useCallback((d: { delta: number }) => {
    window.dispatchEvent(new CustomEvent('nexdev-dispatch-nudge', { detail: d?.delta ?? 1 }));
  }, []));

  // ---- Escape cascade: dialogs first, then whichever panel is open. The
  // item picker swallows Escape itself (capture listener) before this runs.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (settingsOpen) {
        setSettingsOpen(false);
        // Lua tracks settings state through the settingsClose callback.
        fetchNui('settingsClose', {});
      } else if (alert) window.dispatchEvent(new CustomEvent('nexdev-alert-cancel'));
      else if (input) window.dispatchEvent(new CustomEvent('nexdev-input-cancel'));
      else if (context) window.dispatchEvent(new CustomEvent('nexdev-context-escape'));
      else if (craftPanel) window.dispatchEvent(new CustomEvent('nexdev-craft-escape'));
      else if (adminPanel) window.dispatchEvent(new CustomEvent('nexdev-admin-escape'));
      else if (setupTool) window.dispatchEvent(new CustomEvent('nexdev-setup-escape'));
      else if (dashboard) window.dispatchEvent(new CustomEvent('nexdev-dashboard-escape'));
      else if (customerShop) window.dispatchEvent(new CustomEvent('nexdev-shop-escape'));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, alert, input, context, craftPanel, adminPanel, setupTool, dashboard, customerShop]);

  // Cache payloads briefly so panels can fade out before unmounting.
  const ctxCached = useDelayedUnmount(context, FADE_MS);
  const inputCached = useDelayedUnmount(input, FADE_MS);
  const alertCached = useDelayedUnmount(alert, FADE_MS);
  const dashCached = useDelayedUnmount(dashboard, FADE_MS);
  const setupCached = useDelayedUnmount(setupTool, FADE_MS);
  const shopCached = useDelayedUnmount(customerShop, FADE_MS);
  const adminCached = useDelayedUnmount(adminPanel, FADE_MS);
  const craftCached = useDelayedUnmount(craftPanel, FADE_MS);
  const settingsCached = useDelayedUnmount(settingsOpen ? true : null, FADE_MS);

  return (
    <div className="absolute inset-0 pointer-events-none select-none text-ink">
      <Dispatch orders={orders} visible={dispatchVisible} />

      {shopCached && (
        <CustomerShop payload={shopCached} visible={!!customerShop && !settingsOpen} onClose={() => setCustomerShop(null)} />
      )}

      {dashCached && (
        <ManagerDashboard
          payload={dashCached}
          visible={!!dashboard && !settingsOpen}
          orders={orders}
          onClose={() => setDashboard(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {setupCached && (
        <SetupTool
          payload={setupCached}
          visible={!!setupTool && !settingsOpen}
          onClose={() => setSetupTool(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {adminCached && (
        <AdminPanel payload={adminCached} visible={!!adminPanel && !settingsOpen} onClose={() => setAdminPanel(null)} />
      )}

      {craftCached && (
        <CraftPanel payload={craftCached} visible={!!craftPanel && !settingsOpen} onClose={() => setCraftPanel(null)} />
      )}

      {ctxCached && (
        <ContextMenu
          payload={ctxCached}
          visible={!!context && !settingsOpen}
          onClose={() => setContext(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {inputCached && <InputDialog payload={inputCached} visible={!!input && !settingsOpen} onClose={() => setInput(null)} />}
      {alertCached && <AlertDialog payload={alertCached} visible={!!alert} onClose={() => setAlert(null)} />}

      {settingsCached && <SettingsPanel visible={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
