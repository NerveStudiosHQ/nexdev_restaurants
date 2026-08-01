// Root message router. Lua → NUI messages land here and toggle the panels;
// each panel talks back through its own NUI callbacks. Everything is drawn
// in the nexdev_drugcreator design language (see controls.tsx).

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

  // ---- Theme push: the look is fixed, but Lua still sends setTheme — accept
  // the font so server owners can swap Inter out via Config.UI.font.
  useNuiMessage('setTheme', useCallback((data: any) => {
    if (data?.font && data.font !== 'Inter') {
      document.body.style.fontFamily = `'${data.font}', 'Inter', system-ui, sans-serif`;
    }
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
    <div className="absolute inset-0 pointer-events-none select-none text-[#c1c2c5]">
      <Dispatch orders={orders} visible={dispatchVisible} />

      {shopCached && (
        <CustomerShop payload={shopCached} visible={!!customerShop} onClose={() => setCustomerShop(null)} />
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
        <CraftPanel payload={craftCached} visible={!!craftPanel} onClose={() => setCraftPanel(null)} />
      )}

      {ctxCached && (
        <ContextMenu
          payload={ctxCached}
          visible={!!context}
          onClose={() => setContext(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {inputCached && <InputDialog payload={inputCached} visible={!!input} onClose={() => setInput(null)} />}
      {alertCached && <AlertDialog payload={alertCached} visible={!!alert} onClose={() => setAlert(null)} />}

      {settingsCached && <SettingsPanel visible={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
