import { useEffect, useMemo, useState } from 'react';
import {
  HiOutlineArrowTrendingUp,
  HiOutlineBolt,
  HiOutlineSparkles,
  HiOutlineCurrencyDollar,
  HiOutlineUserGroup,
  HiOutlineTrophy,
  HiOutlineQueueList,
  HiOutlineFire,
  HiOutlineBeaker,
  HiOutlineCake,
  HiOutlineCubeTransparent,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlinePlus,
  HiOutlineClock,
  HiOutlineBellAlert,
} from 'react-icons/hi2';
import type {
  ActivityEntry,
  ActivityType,
  DashboardPayload,
  DispatchOrder,
  TopSeller,
} from '../../types';
import Sparkline from './charts/Sparkline';
import RevenueChart from './charts/RevenueChart';
import DonutChart from './charts/DonutChart';
import CountUp from '../CountUp';
import { useSettings } from '../../settings';

interface Props {
  payload: DashboardPayload;
  liveOrders: DispatchOrder[];
}

const CAT_COLOR: Record<string, string> = {
  main:    'var(--rb-primary)',
  side:    'var(--rb-warning)',
  drink:   'var(--rb-success)',
  dessert: 'var(--rb-danger)',
};

const ACTIVITY_META: Record<ActivityType, { Icon: any; cls: string; label: (e: ActivityEntry) => string }> = {
  order_placed:    { Icon: HiOutlineBellAlert, cls: 'text-rb-primary border-rb-primary/40 bg-rb-primary/10',
                     label: (e) => `Order #${e.orderId ?? '?'} placed by ${e.customer ?? 'someone'}` },
  order_ready:     { Icon: HiOutlineSparkles, cls: 'text-rb-warning border-rb-warning/40 bg-rb-warning/10',
                     label: (e) => `Order #${e.orderId ?? '?'} marked ready` },
  order_completed: { Icon: HiOutlineCheckCircle, cls: 'text-rb-success border-rb-success/40 bg-rb-success/10',
                     label: (e) => `Order #${e.orderId ?? '?'} delivered · $${e.total ?? 0}` },
  order_cancelled: { Icon: HiOutlineXCircle, cls: 'text-rb-danger border-rb-danger/40 bg-rb-danger/10',
                     label: (e) => `Order #${e.orderId ?? '?'} cancelled` },
  item_created:    { Icon: HiOutlinePlus, cls: 'text-rb-textMuted border-rb-border bg-rb-surfaceAlt',
                     label: (e) => `New item created · ${e.itemLabel ?? '?'}` },
  shop_opened:     { Icon: HiOutlineBolt, cls: 'text-rb-success border-rb-success/40 bg-rb-success/10',
                     label: () => `Offline shop opened` },
  shop_closed:     { Icon: HiOutlineBolt, cls: 'text-rb-textMuted border-rb-border bg-rb-surfaceAlt',
                     label: () => `Offline shop closed` },
};

function relTime(ts: number) {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s`;
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h`;
}

// Lua sends `ageMs` (monotonic clock delta) but for display we want a value
// against Date.now(). Compute it once on payload arrival; subsequent ticks
// then animate the "X ago" naturally as Date.now() advances.
function localTsFromEntry(e: ActivityEntry): number {
  if (e.ts) return e.ts;
  if (e.ageMs != null) return Date.now() - e.ageMs;
  return Date.now();
}

export default function OverviewTab({ payload, liveOrders }: Props) {
  const [settings] = useSettings();
  // Tick every 10s so the activity feed's relative times stay fresh.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 10000);
    return () => window.clearInterval(id);
  }, []);

  // Lock each activity entry's display ts to Date.now() at the moment the
  // payload arrives. Memo keyed on the activity array reference so a new
  // payload (from a server-side mutation) recomputes once and the feed
  // animates from there.
  const activityWithTs = useMemo(() => {
    return payload.history.activity.map((e) => ({ ...e, ts: localTsFromEntry(e) }));
  }, [payload.history.activity]);

  const revenueSpark = payload.history.hourly.map((b) => b.revenue);
  const ordersSpark = payload.history.hourly.map((b) => b.orders);

  const segments = useMemo(() => {
    const counts: Record<string, number> = { main: 0, side: 0, drink: 0, dessert: 0 };
    for (const it of payload.items) {
      if (it.inuse !== 1) continue;
      counts[it.type] = (counts[it.type] ?? 0) + 1;
    }
    return Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => ({
        label: k.charAt(0).toUpperCase() + k.slice(1),
        value: n,
        color: CAT_COLOR[k] ?? 'var(--rb-primary)',
      }));
  }, [payload.items]);

  const pendingOrders = liveOrders.filter((o) => o.status === 'pending').length;
  const readyOrders = liveOrders.filter((o) => o.status === 'ready').length;
  const coveragePct = payload.stats.totalItems > 0
    ? Math.round((payload.stats.activeItems / payload.stats.totalItems) * 100)
    : 0;

  // Staggered mount animation index. Each child fades-up with a tiny delay
  // so the dashboard reads as "assembling itself" instead of popping.
  const animate = settings.animations;

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto">
      <div className="p-5 grid grid-cols-12 gap-4 auto-rows-min">
        <Reveal index={0} animate={animate} cols={12}>
          <HeroStrip payload={payload} liveCount={liveOrders.length} />
        </Reveal>

        <Reveal index={1} animate={animate} cols={3}>
          <KpiCard
            accent="primary"
            Icon={HiOutlineCurrencyDollar}
            label="Today's revenue"
            valueNode={
              <CountUp
                value={payload.stats.todayRevenue}
                prefix="$"
                className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums leading-none"
                static={!animate}
              />
            }
            delta={payload.stats.todayRevenue > 0 ? 'live' : 'idle'}
            spark={revenueSpark}
          />
        </Reveal>
        <Reveal index={2} animate={animate} cols={3}>
          <KpiCard
            accent="success"
            Icon={HiOutlineCheckCircle}
            label="Orders today"
            valueNode={
              <CountUp
                value={payload.stats.todayOrders}
                className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums leading-none"
                static={!animate}
              />
            }
            delta={`${pendingOrders + readyOrders} active`}
            spark={ordersSpark}
          />
        </Reveal>
        <Reveal index={3} animate={animate} cols={3}>
          <KpiCard
            accent="warning"
            Icon={HiOutlineSparkles}
            label="Menu coverage"
            valueNode={
              <span className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums leading-none">
                <CountUp value={payload.stats.activeItems} static={!animate} />/<CountUp value={payload.stats.totalItems} static={!animate} />
              </span>
            }
            delta={payload.stats.totalItems > 0 ? `${coveragePct}% live` : 'no items'}
          />
        </Reveal>
        <Reveal index={4} animate={animate} cols={3}>
          <KpiCard
            accent="danger"
            Icon={HiOutlineQueueList}
            label="Live queue"
            valueNode={
              <CountUp
                value={liveOrders.length}
                className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums leading-none"
                static={!animate}
              />
            }
            delta={pendingOrders > 0 ? `${pendingOrders} pending` : 'queue clear'}
            highlight={liveOrders.length > 0}
          />
        </Reveal>

        <Reveal index={5} animate={animate} cols={8} rows={2}>
          <Card>
            <RevenueChart hourly={payload.history.hourly} peakHour={payload.history.peakHour} />
          </Card>
        </Reveal>
        <Reveal index={6} animate={animate} cols={4}>
          <Card title="Menu mix" hint="Active items by category">
            <DonutChart segments={segments} centerLabel={`${payload.stats.activeItems}`} centerSub="active" />
          </Card>
        </Reveal>

        <Reveal index={7} animate={animate} cols={4}>
          <Card title="Top sellers" hint="By units this session">
            <TopSellersList sellers={payload.history.topSellers} />
          </Card>
        </Reveal>
        <Reveal index={8} animate={animate} cols={8}>
          <Card title="Live activity" hint="Real-time events from the floor">
            <ActivityFeed entries={activityWithTs} />
          </Card>
        </Reveal>
      </div>
    </div>
  );
}

// Small wrapper that owns the grid sizing + a staggered fade-up entry.
// Keeps each child component agnostic about its layout slot.
function Reveal({
  index,
  animate,
  cols,
  rows,
  children,
}: {
  index: number;
  animate: boolean;
  cols: number;
  rows?: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={animate ? 'animate-rb-fade-up' : ''}
      style={{
        gridColumn: `span ${cols} / span ${cols}`,
        gridRow: rows ? `span ${rows} / span ${rows}` : undefined,
        animationDelay: animate ? `${index * 40}ms` : undefined,
      }}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hero strip across the full width
// ---------------------------------------------------------------------------

function HeroStrip({ payload, liveCount }: { payload: DashboardPayload; liveCount: number }) {
  const shopState =
    !payload.shop ? null :
      !payload.shop.enabled ? 'master_off' :
      payload.shop.open ? 'open' : 'closed';

  const statusBadge: Record<string, { label: string; cls: string; dot: string }> = {
    open:       { label: 'Open',    cls: 'text-rb-success border-rb-success/40 bg-rb-success/15',  dot: 'var(--rb-success)' },
    closed:     { label: 'Closed',  cls: 'text-rb-warning border-rb-warning/40 bg-rb-warning/15',  dot: 'var(--rb-warning)' },
    master_off: { label: 'Offline', cls: 'text-rb-textMuted border-rb-border bg-rb-surfaceAlt',    dot: 'var(--rb-text-muted)' },
  };

  return (
    <div className="col-span-12 rounded-2xl border border-rb-border bg-rb-surface/70 overflow-hidden relative">
      {/* Decorative diagonals */}
      <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-rb-primary/10 blur-3xl pointer-events-none" />
      <div className="absolute -left-8 bottom-0 w-48 h-48 rounded-full bg-rb-accent/15 blur-2xl pointer-events-none" />

      <div className="relative px-5 py-4 flex items-center gap-5">
        <div className="flex items-center gap-3">
          {/* Avatar */}
          <div className="relative grid place-items-center w-14 h-14 rounded-2xl bg-rb-gradient text-white shadow-neon">
            <HiOutlineFire size={26} />
            <span className="absolute -bottom-1 -right-1 grid place-items-center w-5 h-5 rounded-full bg-rb-bg border-2 border-rb-bg">
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ background: 'var(--rb-success)' }}
              />
            </span>
          </div>
          <div>
            <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">
              {payload.jobName ?? 'business'}
            </div>
            <div className="text-2xl font-bold text-rb-text rb-glow-text">
              {payload.businessLabel}
            </div>
          </div>
        </div>

        {/* Live ticker */}
        <div className="flex-1 min-w-0 px-4 flex items-center gap-3 overflow-hidden">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-rb-primary/40 bg-rb-primary/10 text-rb-text">
            <span className="relative grid place-items-center w-2 h-2 rounded-full bg-rb-primary">
              <span className="absolute w-2 h-2 rounded-full bg-rb-primary animate-ping" />
            </span>
            <span className="text-[10px] tracking-wider font-bold">Live</span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-[12px] text-rb-textMuted">
            <HiOutlineUserGroup size={12} />
            <span>{liveCount} active orders</span>
          </div>
        </div>

        {/* Shop status pill */}
        {shopState && (
          <div className={`px-3 py-1.5 rounded-full border text-xs font-bold tracking-wider inline-flex items-center gap-2 ${statusBadge[shopState].cls}`}>
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: statusBadge[shopState].dot, boxShadow: `0 0 8px ${statusBadge[shopState].dot}` }}
            />
            Shop · {statusBadge[shopState].label}
          </div>
        )}
        {payload.capabilities.isManager && (
          <div className="px-3 py-1.5 rounded-full border border-rb-primary/40 bg-rb-primary/10 text-rb-text text-xs font-bold tracking-wider">
            Owner
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card primitive — every dashboard tile reuses this
// ---------------------------------------------------------------------------

function Card({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative h-full p-4 rounded-2xl border border-rb-border bg-rb-surface/70 overflow-hidden">
      {/* Corner clip line — decorative */}
      <div className="absolute top-0 left-0 w-12 h-px bg-rb-gradient" />
      {title && (
        <div className="mb-3">
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">{title}</div>
          {hint && <div className="text-[11px] text-rb-textMuted mt-0.5">{hint}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI card with sparkline
// ---------------------------------------------------------------------------

function KpiCard({
  accent,
  Icon,
  label,
  valueNode,
  delta,
  spark,
  highlight,
}: {
  accent: 'primary' | 'success' | 'warning' | 'danger';
  Icon: any;
  label: string;
  valueNode: React.ReactNode;
  delta?: string;
  spark?: number[];
  highlight?: boolean;
}) {
  const colorVar = `var(--rb-${accent})`;
  // Map the chosen accent to its rgb-triplet variable so rgba() can tint
  // without color-mix (which old CEF builds drop).
  const rgbVar: Record<typeof accent, string> = {
    primary: 'var(--rb-primary-rgb)',
    success: 'var(--rb-success-rgb)',
    warning: 'var(--rb-warning-rgb)',
    danger:  'var(--rb-danger-rgb)',
  };
  const rgb = rgbVar[accent];
  const cardCls = [
    'group relative h-full p-4 rounded-2xl border bg-rb-surface/70 overflow-hidden',
    'transition-transform duration-200 ease-butter will-change-transform hover:-translate-y-0.5',
    highlight ? 'border-rb-primary/60 shadow-neonSoft' : 'border-rb-border',
  ].join(' ');

  return (
    <div className={cardCls}>
      {/* Top accent line — flat color, no gradient. */}
      <div className="absolute inset-x-0 top-0 h-px" style={{ backgroundColor: colorVar, opacity: 0.5 }} />

      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold inline-flex items-center gap-1.5">
            <Icon size={11} style={{ color: colorVar }} />
            {label}
          </div>
          <div className="mt-1">
            {valueNode}
          </div>
        </div>
        <div
          className="relative grid place-items-center w-9 h-9 rounded-lg border transition-transform duration-200 ease-butter group-hover:scale-105"
          style={{
            background: `rgba(${rgb}, 0.18)`,
            borderColor: `rgba(${rgb}, 0.45)`,
            color: colorVar,
          }}
        >
          <Icon size={16} />
          {highlight && (
            <span
              className="absolute inset-0 rounded-lg animate-rb-pulse pointer-events-none"
              style={{ background: `rgba(${rgb}, 0.32)` }}
            />
          )}
        </div>
      </div>

      {spark && spark.length > 0 && (
        <div className="mt-2 -mx-1">
          <Sparkline values={spark} stroke={colorVar} height={36} />
        </div>
      )}

      {delta && (
        <div className="mt-1 text-[11px] inline-flex items-center gap-1" style={{ color: colorVar }}>
          <HiOutlineArrowTrendingUp size={10} />
          <span className="font-semibold tracking-wide">{delta}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Top sellers leaderboard
// ---------------------------------------------------------------------------

function TopSellersList({ sellers }: { sellers: TopSeller[] }) {
  if (sellers.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-rb-textMuted">
        <HiOutlineTrophy size={20} className="mx-auto mb-2 opacity-40" />
        No sales yet this session.
      </div>
    );
  }
  const maxCount = Math.max(...sellers.map((s) => s.count), 1);
  return (
    <div className="space-y-2">
      {sellers.map((s, i) => {
        const w = (s.count / maxCount) * 100;
        // Pair the rank color with its rgb-triplet variable so the tinted
        // pill / bar / glow render without color-mix.
        const rank =
          i === 0 ? { color: 'var(--rb-primary)',    rgb: 'var(--rb-primary-rgb)' } :
          i === 1 ? { color: 'var(--rb-warning)',    rgb: 'var(--rb-warning-rgb)' } :
          i === 2 ? { color: 'var(--rb-success)',    rgb: 'var(--rb-success-rgb)' } :
                    { color: 'var(--rb-text-muted)', rgb: 'var(--rb-text-muted-rgb)' };
        return (
          <div key={s.label} className="relative">
            <div className="flex items-center gap-2 mb-1 text-xs">
              <span
                className="grid place-items-center w-5 h-5 rounded-md font-bold tabular-nums text-[10px]"
                style={{
                  background: `rgba(${rank.rgb}, 0.20)`,
                  color: rank.color,
                  border: `1px solid rgba(${rank.rgb}, 0.45)`,
                }}
              >
                {i + 1}
              </span>
              <span className="flex-1 min-w-0 truncate font-semibold text-rb-text">{s.label}</span>
              <span className="tabular-nums text-rb-text">×{s.count}</span>
              <span className="tabular-nums text-rb-textMuted text-[10px] w-12 text-right">${s.revenue}</span>
            </div>
            <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${w}%`,
                  backgroundColor: rank.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

function ActivityFeed({ entries }: { entries: ActivityEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-rb-textMuted">
        <HiOutlineClock size={20} className="mx-auto mb-2 opacity-40" />
        Activity will appear here as orders come in.
      </div>
    );
  }
  return (
    <div className="rb-scroll max-h-[260px] overflow-y-auto pr-1 -mr-1 space-y-1.5">
      {entries.map((e, i) => {
        const meta = ACTIVITY_META[e.type];
        if (!meta) return null;
        const Icon = meta.Icon;
        return (
          <div
            // Use ts as the stable key so new entries get fresh animation
            // instead of recycling an existing row.
            key={`${e.type}-${e.ts ?? i}`}
            className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border animate-rb-fade-up ${meta.cls}`}
            style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
          >
            <div className="grid place-items-center w-6 h-6 rounded-md bg-black/20 shrink-0">
              <Icon size={12} />
            </div>
            <div className="flex-1 min-w-0 text-xs font-medium truncate">{meta.label(e)}</div>
            <div className="text-[10px] text-rb-textMuted/80 tabular-nums shrink-0">{relTime(e.ts ?? Date.now())}</div>
          </div>
        );
      })}
    </div>
  );
}
