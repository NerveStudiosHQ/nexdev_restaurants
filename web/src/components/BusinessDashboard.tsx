import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  HiOutlineXMark,
  HiOutlineCog6Tooth,
  HiOutlineSquares2X2,
  HiOutlineBeaker,
  HiOutlinePhoto,
  HiOutlineBuildingStorefront,
  HiOutlineQueueList,
  HiOutlineChartBar,
  HiOutlineMapPin,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useSettings } from '../settings';
import { useFadeIn } from '../hooks';
import type {
  DashboardAction,
  DashboardPayload,
  DispatchOrder,
} from '../types';
import OverviewTab from './dashboard/OverviewTab';
import ItemsTab from './dashboard/ItemsTab';
import RecipesTab from './dashboard/RecipesTab';
import PaintingsTab from './dashboard/PaintingsTab';
import OfflineShopTab from './dashboard/OfflineShopTab';
import OrdersTab from './dashboard/OrdersTab';
import PointsTab from './dashboard/PointsTab';

interface Props {
  payload: DashboardPayload;
  visible: boolean;
  orders: DispatchOrder[];
  onClose: () => void;
  onOpenSettings: () => void;
}

export type TabKey = 'overview' | 'items' | 'recipes' | 'paintings' | 'points' | 'shop' | 'orders';

interface TabDef {
  key: TabKey;
  label: string;
  section: 'overview' | 'catalog' | 'ops';
  Icon: any;
  available: (p: DashboardPayload) => boolean;
  badge?: (p: DashboardPayload, orderCount: number) => string | number | null;
  pulseBadge?: boolean;
}

const TABS: TabDef[] = [
  {
    key: 'overview',
    label: 'Overview',
    section: 'overview',
    Icon: HiOutlineChartBar,
    available: () => true,
  },
  {
    key: 'items',
    label: 'Menu items',
    section: 'catalog',
    Icon: HiOutlineSquares2X2,
    available: () => true,
    badge: (p) => p.items.length,
  },
  {
    key: 'recipes',
    label: 'Prep recipes',
    section: 'catalog',
    Icon: HiOutlineBeaker,
    available: (p) => p.capabilities.canManagePrep,
    badge: (p) => p.prepStations.reduce((a, s) => a + s.items.length, 0) || null,
  },
  {
    key: 'paintings',
    label: 'Wall art',
    section: 'catalog',
    Icon: HiOutlinePhoto,
    available: (p) => p.capabilities.canManagePaintings && p.paintings.length > 0,
    badge: (p) => p.paintings.length,
  },
  {
    key: 'points',
    label: 'Placed equipment',
    section: 'ops',
    Icon: HiOutlineMapPin,
    available: (p) => p.capabilities.isManager && (p.points?.length ?? 0) > 0,
    badge: (p) => p.points?.length ?? null,
  },
  {
    key: 'shop',
    label: 'Offline shop',
    section: 'ops',
    Icon: HiOutlineBuildingStorefront,
    available: (p) => p.capabilities.canManageShop && !!p.shop,
  },
  {
    key: 'orders',
    label: 'Live queue',
    section: 'ops',
    Icon: HiOutlineQueueList,
    available: () => true,
    badge: (_, n) => n || null,
    pulseBadge: true,
  },
];

const SECTION_LABELS: Record<string, string> = {
  overview: 'Dashboard',
  catalog: 'Catalog',
  ops: 'Operations',
};

// Tiny action dispatcher shared by every child tab.
export function useDashboardAction() {
  return useCallback((action: DashboardAction) => {
    return fetchNui('dashboardAction', action);
  }, []);
}

export default function BusinessDashboard({ payload, visible, orders, onClose, onOpenSettings }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();
  const available = useMemo(
    () => TABS.filter((t) => t.available(payload)),
    [payload],
  );
  const [tab, setTab] = useState<TabKey>(available[0]?.key ?? 'items');

  // If the active tab becomes unavailable after a payload refresh, snap to
  // the first available one (e.g., the boss disables the offline shop).
  useEffect(() => {
    if (!available.find((t) => t.key === tab)) {
      setTab(available[0]?.key ?? 'items');
    }
  }, [available, tab]);

  // ESC closes the dashboard. Lua's NUI focus tracker is updated by the
  // `dashboardClose` callback below.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        // Let the per-tab drawer trap Esc first; if no listener prevents the
        // default, dispatch a synthetic event for them. They `preventDefault`
        // on the event when they handle it themselves.
        const ev = new CustomEvent('rb-dashboard-escape', { cancelable: true });
        const handled = !window.dispatchEvent(ev);
        if (!handled) close();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function close() {
    onClose();
    fetchNui('dashboardClose', {});
  }

  const ordersForThisBusiness = orders.filter((o) => o.business === payload.business);
  // `visible` controls hide/show regardless of the animations setting —
  // animations only gate the entry fade. Previously the animations-off path
  // ignored `visible` entirely, so toggling visible=false (e.g. when UI
  // preferences opens on top) wouldn't actually hide the panel.
  const fadeOn = visible && (settings.animations ? mountedIn : true);

  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg z-30"
      style={{
        opacity: fadeOn ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div
        className="w-[1240px] max-w-[97vw] h-[780px] max-h-[95vh] rb-glass rounded-2xl overflow-hidden flex"
      >
        <Sidebar
          payload={payload}
          orderCount={ordersForThisBusiness.length}
          current={tab}
          tabs={available}
          onSelect={setTab}
          onClose={close}
          onOpenSettings={onOpenSettings}
        />

        <div
          key={tab}
          className={[
            'flex-1 min-w-0 min-h-0 flex flex-col bg-rb-bg/20',
            settings.animations ? 'animate-rb-fade' : '',
          ].join(' ')}
        >
          {tab === 'overview'  && <OverviewTab payload={payload} liveOrders={ordersForThisBusiness} />}
          {tab === 'items'     && <ItemsTab payload={payload} />}
          {tab === 'recipes'   && <RecipesTab payload={payload} />}
          {tab === 'paintings' && <PaintingsTab payload={payload} />}
          {tab === 'points'    && <PointsTab payload={payload} />}
          {tab === 'shop'      && <OfflineShopTab payload={payload} />}
          {tab === 'orders'    && <OrdersTab orders={ordersForThisBusiness} payload={payload} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sidebar — SaaS-style nav with sectioned items, active-state accent bar,
// avatar header with live pulse, and a settings/close footer.
// ---------------------------------------------------------------------------

function Sidebar({
  payload,
  orderCount,
  current,
  tabs,
  onSelect,
  onClose,
  onOpenSettings,
}: {
  payload: DashboardPayload;
  orderCount: number;
  current: TabKey;
  tabs: TabDef[];
  onSelect: (k: TabKey) => void;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const groups: Record<string, TabDef[]> = {};
  for (const t of tabs) {
    (groups[t.section] = groups[t.section] || []).push(t);
  }

  const shopState = payload.shop;
  const shopLabel = !shopState
    ? null
    : !shopState.enabled
      ? 'offline'
      : shopState.open
        ? 'serving'
        : 'closed';
  const shopColor =
    shopLabel === 'serving' ? 'var(--rb-success)' :
    shopLabel === 'closed'  ? 'var(--rb-warning)' :
    'var(--rb-text-muted)';

  return (
    <aside className="relative shrink-0 w-[260px] bg-rb-bg/55 border-r border-rb-border/60 flex flex-col">
      {/* Decorative vertical accent line */}
      <div className="absolute inset-y-0 right-0 w-px bg-rb-gradient opacity-40" />

      {/* Avatar header */}
      <div className="px-4 pt-5 pb-4 border-b border-rb-border/40">
        <div className="flex items-center gap-3">
          <div className="relative grid place-items-center w-11 h-11 rounded-2xl bg-rb-gradient text-white shadow-neon shrink-0">
            <span className="text-sm font-extrabold tracking-wider">
              {(payload.businessLabel || '?').slice(0, 1).toUpperCase()}
            </span>
            <span className="absolute -bottom-1 -right-1 grid place-items-center w-4 h-4 rounded-full bg-rb-bg border-2 border-rb-bg">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: shopColor, boxShadow: `0 0 6px ${shopColor}` }}
              />
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[9px] tracking-wider text-rb-textMuted/80 font-bold">
              Business
            </div>
            <div className="text-sm font-bold text-rb-text truncate">{payload.businessLabel}</div>
            {payload.jobName && (
              <div className="text-[10px] text-rb-textMuted/70 font-mono truncate">{payload.jobName}</div>
            )}
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className="flex-1 min-h-0 overflow-y-auto rb-scroll py-3 px-2 space-y-4">
        {Object.entries(groups).map(([section, list]) => (
          <div key={section}>
            <div className="px-3 mb-1.5 text-[9px] tracking-wider text-rb-textMuted/60 font-bold">
              {SECTION_LABELS[section] ?? section}
            </div>
            <div className="space-y-0.5">
              {list.map((t) => {
                const active = current === t.key;
                const badgeValue = t.badge?.(payload, orderCount);
                const Icon = t.Icon;
                return (
                  <button
                    key={t.key}
                    onClick={() => onSelect(t.key)}
                    className="relative w-full text-left rounded-lg px-3 py-2 inline-flex items-center gap-2.5 group"
                  >
                    {/* Active accent bar */}
                    <span
                      className={[
                        'absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full transition-all',
                        active ? 'h-6 bg-rb-primary shadow-[0_0_8px_var(--rb-primary)]' : 'h-0 bg-transparent',
                      ].join(' ')}
                    />
                    <span
                      className={[
                        'absolute inset-0 rounded-lg transition-colors',
                        active ? 'bg-rb-primary/10' : 'bg-transparent group-hover:bg-rb-surfaceAlt/50',
                      ].join(' ')}
                    />
                    <span
                      className={[
                        'relative grid place-items-center w-7 h-7 rounded-md transition-all',
                        active
                          ? 'bg-rb-primary/20 text-rb-primary'
                          : 'bg-rb-surfaceAlt/60 text-rb-textMuted group-hover:text-rb-text',
                      ].join(' ')}
                    >
                      <Icon size={14} />
                    </span>
                    <span className={[
                      'relative flex-1 text-sm font-medium',
                      active ? 'text-rb-text' : 'text-rb-textMuted group-hover:text-rb-text',
                    ].join(' ')}>
                      {t.label}
                    </span>
                    {badgeValue != null && badgeValue !== '' && (
                      <span
                        className={[
                          'relative inline-flex items-center justify-center min-w-[20px] px-1.5 h-[18px] rounded-full text-[10px] font-bold tabular-nums border',
                          t.pulseBadge && Number(badgeValue) > 0
                            ? 'bg-rb-warning/20 text-rb-warning border-rb-warning/40 animate-pulse'
                            : active
                              ? 'bg-rb-primary/25 text-rb-text border-rb-primary/50'
                              : 'bg-rb-surfaceAlt text-rb-textMuted border-rb-border',
                        ].join(' ')}
                      >
                        {badgeValue}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer status + actions */}
      <div className="px-3 py-3 border-t border-rb-border/40 space-y-2">
        {shopLabel && (
          <div className="px-2.5 py-2 rounded-lg bg-rb-surface/60 border border-rb-border/60 flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: shopColor, boxShadow: `0 0 6px ${shopColor}` }}
            />
            <div className="flex-1 min-w-0">
              <div className="text-[9px] tracking-wider text-rb-textMuted/70 font-bold leading-none">Shop status</div>
              <div className="text-xs font-semibold text-rb-text capitalize leading-tight mt-0.5">{shopLabel}</div>
            </div>
          </div>
        )}
        <button
          onClick={onOpenSettings}
          className="w-full px-3 py-2 rounded-lg text-rb-textMuted hover:text-rb-text hover:bg-rb-surfaceAlt inline-flex items-center gap-2 text-xs font-medium"
        >
          <HiOutlineCog6Tooth size={13} />
          UI preferences
        </button>
        <button
          onClick={onClose}
          className="w-full px-3 py-2 rounded-lg text-rb-textMuted hover:text-rb-danger hover:bg-rb-danger/10 inline-flex items-center gap-2 text-xs font-medium border border-rb-border/40"
        >
          <HiOutlineXMark size={13} />
          Close dashboard
        </button>
      </div>
    </aside>
  );
}
