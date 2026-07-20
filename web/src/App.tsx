import { useCallback, useEffect, useState } from 'react';
import { useNuiMessage } from './bridge';
import { applySettingsToDom, setServerColors, useSettings } from './settings';
import { newOrderCue } from './sound';
import { useDelayedUnmount } from './hooks';
import ContextMenu from './components/ContextMenu';
import InputDialog from './components/InputDialog';
import AlertDialog from './components/AlertDialog';
import OrderDispatch from './components/OrderDispatch';
import Settings from './components/Settings';
import BusinessDashboard from './components/BusinessDashboard';
import SetupTool from './components/SetupTool';
import CustomerShop from './components/CustomerShop';
import AdminPanel from './components/AdminPanel';
import type {
  AdminPayload,
  AlertPayload,
  ContextPayload,
  CustomerShopPayload,
  DashboardPayload,
  DispatchConfig,
  DispatchOrder,
  InputPayload,
  SetupPayload,
  ThemeConfig,
} from './types';

const DEFAULT_DISPATCH: DispatchConfig = {
  enabled: true,
  toggleKey: 'U',
  altToggleKey: 'I',
  prevKey: 'LEFT',
  nextKey: 'RIGHT',
  autoShowOnNewOrder: true,
  width: 340,
};

export default function App() {
  const [context, setContext] = useState<ContextPayload | null>(null);
  const [input, setInput] = useState<InputPayload | null>(null);
  const [alert, setAlert] = useState<AlertPayload | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [setupTool, setSetupTool] = useState<SetupPayload | null>(null);
  const [customerShop, setCustomerShop] = useState<CustomerShopPayload | null>(null);
  const [adminPanel, setAdminPanel] = useState<AdminPayload | null>(null);

  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [dispatchVisible, setDispatchVisible] = useState(false);
  const [dispatchCfg, setDispatchCfg] = useState<DispatchConfig>(DEFAULT_DISPATCH);

  const [settings] = useSettings();

  // Hydrate CSS variables from settings on first paint so the theme is correct
  // even before Lua's setTheme message arrives.
  useEffect(() => {
    applySettingsToDom();
  }, []);

  // ---- Theme push from Lua ----
  useNuiMessage('setTheme', useCallback((data: ThemeConfig) => {
    if (data?.colors) {
      // Store as the baseline. Settings will overlay on top via applySettingsToDom.
      setServerColors(data.colors);
    }
    if (data?.font) {
      document.documentElement.style.setProperty(
        '--rb-font',
        `'${data.font}', system-ui, sans-serif`,
      );
    }
    if (data?.dispatch) {
      setDispatchCfg((prev) => ({ ...prev, ...data.dispatch }));
    }
  }, []));

  // ---- Context menu ----
  useNuiMessage('openContext', useCallback((data: ContextPayload) => {
    setContext(data);
  }, []));
  useNuiMessage('closeContext', useCallback(() => setContext(null), []));

  // ---- Input dialog ----
  useNuiMessage('openInput', useCallback((data: InputPayload) => {
    setInput(data);
  }, []));
  useNuiMessage('closeInput', useCallback(() => setInput(null), []));

  // ---- Alert dialog ----
  useNuiMessage('openAlert', useCallback((data: AlertPayload) => {
    setAlert(data);
  }, []));
  useNuiMessage('closeAlert', useCallback(() => setAlert(null), []));

  // ---- Settings panel ----
  useNuiMessage('openSettings', useCallback(() => setSettingsOpen(true), []));
  useNuiMessage('closeSettings', useCallback(() => setSettingsOpen(false), []));

  // ---- Business manager dashboard ----
  useNuiMessage('openManagerDashboard', useCallback((data: DashboardPayload) => {
    setDashboard(data);
  }, []));
  useNuiMessage('updateManagerDashboard', useCallback((data: DashboardPayload) => {
    setDashboard(data);
  }, []));
  useNuiMessage('closeManagerDashboard', useCallback(() => setDashboard(null), []));

  // ---- Setup tool ----
  useNuiMessage('openSetupTool', useCallback((data: SetupPayload) => {
    setSetupTool(data);
  }, []));
  useNuiMessage('updateSetupTool', useCallback((data: SetupPayload) => {
    setSetupTool(data);
  }, []));
  useNuiMessage('closeSetupTool', useCallback(() => setSetupTool(null), []));

  // ---- Customer-facing offline shop ----
  useNuiMessage('openCustomerShop', useCallback((data: CustomerShopPayload) => {
    setCustomerShop(data);
  }, []));
  useNuiMessage('closeCustomerShop', useCallback(() => setCustomerShop(null), []));

  // ---- Admin panel (/businessadmin) ----
  useNuiMessage('openAdminPanel', useCallback((data: AdminPayload) => {
    setAdminPanel(data);
  }, []));
  useNuiMessage('updateAdminPanel', useCallback((data: AdminPayload) => {
    setAdminPanel(data);
  }, []));
  useNuiMessage('closeAdminPanel', useCallback(() => setAdminPanel(null), []));

  // ---- Order dispatch ----
  useNuiMessage('dispatchAdd', useCallback((order: DispatchOrder) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === order.id && o.business === order.business);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = order;
        return next;
      }
      return [...prev, order];
    });
  }, []));

  useNuiMessage('dispatchUpdate', useCallback((order: DispatchOrder) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === order.id && o.business === order.business);
      if (idx < 0) return [...prev, order];
      const next = prev.slice();
      next[idx] = { ...next[idx], ...order };
      return next;
    });
  }, []));

  useNuiMessage('dispatchRemove', useCallback((data: { id: number; business: string }) => {
    setOrders((prev) => prev.filter((o) => !(o.id === data.id && o.business === data.business)));
  }, []));

  useNuiMessage('dispatchReset', useCallback(() => setOrders([]), []));

  useNuiMessage('dispatchSetVisible', useCallback((data: { visible: boolean }) => {
    setDispatchVisible(!!data?.visible);
  }, []));

  useNuiMessage('dispatchNudge', useCallback((data: { delta: number }) => {
    window.dispatchEvent(new CustomEvent('rb-dispatch-nudge', { detail: data?.delta ?? 1 }));
  }, []));

  // ESC keyboard close cascade.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      // Priority: settings > alert > input > context.
      if (settingsOpen) {
        setSettingsOpen(false);
      } else if (alert) {
        window.dispatchEvent(new CustomEvent('rb-alert-cancel'));
      } else if (input) {
        window.dispatchEvent(new CustomEvent('rb-input-cancel'));
      } else if (context) {
        window.dispatchEvent(new CustomEvent('rb-context-escape'));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [context, input, alert, settingsOpen]);

  // Beep when a new order lands and the player has the sound preference on.
  const onNewOrderArrived = useCallback(() => {
    if (settings.dispatchSound) newOrderCue();
  }, [settings.dispatchSound]);

  // Delayed unmount so each overlay can play its fade-out before being removed
  // from the DOM. The visible= prop tells the component which direction to
  // fade in; the cached payload keeps rendering during the 200ms grace.
  const FADE_MS = 200;
  const ctxCached      = useDelayedUnmount(context, FADE_MS);
  const inputCached    = useDelayedUnmount(input, FADE_MS);
  const alertCached    = useDelayedUnmount(alert, FADE_MS);
  const dashboardCached = useDelayedUnmount(dashboard, FADE_MS);
  const setupCached    = useDelayedUnmount(setupTool, FADE_MS);
  const shopCached     = useDelayedUnmount(customerShop, FADE_MS);
  const adminCached    = useDelayedUnmount(adminPanel, FADE_MS);
  const settingsCached = useDelayedUnmount(settingsOpen ? true : null, FADE_MS);

  return (
    <div className="absolute inset-0 pointer-events-none select-none">
      {ctxCached && (
        <ContextMenu
          payload={ctxCached}
          visible={!!context}
          onClose={() => setContext(null)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}
      {inputCached && (
        <InputDialog
          payload={inputCached}
          visible={!!input}
          onClose={() => setInput(null)}
        />
      )}
      {alertCached && (
        <AlertDialog
          payload={alertCached}
          visible={!!alert}
          onClose={() => setAlert(null)}
        />
      )}

      <OrderDispatch
        orders={orders}
        visible={dispatchVisible}
        config={dispatchCfg}
        onClose={() => setDispatchVisible(false)}
        onNewOrderArrived={onNewOrderArrived}
      />

      {dashboardCached && (
        <BusinessDashboard
          payload={dashboardCached}
          // The underlying menu disappears while UI preferences is open and
          // fades back in when the user closes preferences. The dashboard
          // payload stays mounted (state isn't reset), only the visibility
          // toggles — so reopening preferences a second time picks up right
          // where the user left off.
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

      {shopCached && (
        <CustomerShop
          payload={shopCached}
          visible={!!customerShop}
          onClose={() => setCustomerShop(null)}
        />
      )}

      {adminCached && (
        <AdminPanel
          payload={adminCached}
          visible={!!adminPanel && !settingsOpen}
          onClose={() => setAdminPanel(null)}
        />
      )}

      {settingsCached && (
        <Settings
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          dispatchCfg={dispatchCfg}
        />
      )}
    </div>
  );
}
