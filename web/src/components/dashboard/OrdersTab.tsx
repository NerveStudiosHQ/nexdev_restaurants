import { useMemo, useState } from 'react';
import {
  HiOutlineBellAlert,
  HiOutlineUser,
  HiOutlineCurrencyDollar,
  HiOutlineClock,
  HiOutlineCheckCircle,
} from 'react-icons/hi2';
import type { DashboardPayload, DispatchOrder } from '../../types';

interface Props {
  orders: DispatchOrder[];
  payload: DashboardPayload;
}

function relTime(ts?: number) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

function ageTint(ts?: number, status?: string) {
  if (status === 'ready') return 'text-rb-success';
  if (!ts) return 'text-rb-textMuted';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'text-rb-textMuted';
  if (diff < 180) return 'text-rb-warning';
  return 'text-rb-danger';
}

export default function OrdersTab({ orders, payload }: Props) {
  // Sort newest-first so the most recent shows up at the top.
  const sorted = useMemo(() => orders.slice().sort((a, b) => b.id - a.id), [orders]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'ready'>('all');

  const filtered = sorted.filter((o) => filter === 'all' || o.status === filter);
  const pending = sorted.filter((o) => o.status === 'pending').length;
  const ready = sorted.filter((o) => o.status === 'ready').length;

  if (sorted.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center px-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
            <HiOutlineBellAlert size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-bold text-rb-text mb-1">Queue is empty</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            When customers place orders at the counter they'll show up here in real time
            — and on the in-game ticket panel for kitchen staff.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="shrink-0 px-5 py-3 border-b border-rb-border/60 flex items-center gap-3">
        <div className="inline-flex rounded-lg border border-rb-border bg-rb-surfaceAlt p-0.5">
          {(['all', 'pending', 'ready'] as const).map((k) => {
            const active = filter === k;
            const count = k === 'all' ? sorted.length : k === 'pending' ? pending : ready;
            return (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={[
                  'px-3 py-1 rounded-md text-xs font-semibold transition-all inline-flex items-center gap-1.5',
                  active
                    ? 'bg-rb-primary/20 text-rb-text shadow-neonSoft'
                    : 'text-rb-textMuted hover:text-rb-text',
                ].join(' ')}
              >
                <span className="capitalize">{k}</span>
                <span className="text-[10px] tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="text-xs text-rb-textMuted ml-auto">
          {payload.businessLabel} · live feed
        </div>
      </div>

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-4 space-y-2">
        {filtered.map((order) => (
          <OrderRow key={`${order.business}:${order.id}`} order={order} />
        ))}
        {filtered.length === 0 && (
          <div className="px-3 py-6 text-center text-sm text-rb-textMuted">No {filter} orders.</div>
        )}
      </div>
    </div>
  );
}

function OrderRow({ order }: { order: DispatchOrder }) {
  const itemCount = order.items?.reduce((a, i) => a + (i.amount || 0), 0) ?? 0;
  const ready = order.status === 'ready';

  return (
    <div
      className={[
        'rounded-xl border bg-rb-surface/70 overflow-hidden',
        ready ? 'border-rb-success/40' : 'border-rb-border',
      ].join(' ')}
    >
      <div className="px-3 py-2.5 flex items-center gap-3 border-b border-rb-border/40">
        <div
          className={[
            'grid place-items-center w-9 h-9 rounded-lg border',
            ready
              ? 'bg-rb-success/15 border-rb-success/40 text-rb-success'
              : 'bg-rb-primary/15 border-rb-primary/40 text-rb-primary',
          ].join(' ')}
        >
          {ready ? <HiOutlineCheckCircle size={18} /> : <HiOutlineBellAlert size={18} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-rb-text tabular-nums">
            Order #{order.id}
            <span className="ml-2 text-[10px] font-bold tracking-wide px-2 py-0.5 rounded-full border align-middle"
              style={{
                background: ready ? 'rgba(var(--rb-success-rgb), 0.18)' : 'rgba(var(--rb-warning-rgb), 0.18)',
                borderColor: ready ? 'rgba(var(--rb-success-rgb), 0.4)' : 'rgba(var(--rb-warning-rgb), 0.4)',
                color: ready ? 'var(--rb-success)' : 'var(--rb-warning)',
              }}
            >
              {order.status}
            </span>
          </div>
          <div className="text-[11px] text-rb-textMuted inline-flex items-center gap-2 mt-0.5">
            <span className="inline-flex items-center gap-1"><HiOutlineUser size={11} />{order.customerName ?? `#${order.customerSrc ?? '?'}`}</span>
            <span>·</span>
            <span>{itemCount} items</span>
            <span>·</span>
            <span className={`inline-flex items-center gap-1 ${ageTint(order.createdAt, order.status)}`}>
              <HiOutlineClock size={11} />{relTime(order.createdAt)}
            </span>
            {order.paymentType && (
              <>
                <span>·</span>
                <span className="tracking-wide font-semibold">
                  {order.paymentType === 'bank' ? 'Card' : order.paymentType}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] tracking-wide text-rb-textMuted">Total</div>
          <div className="text-base font-bold text-rb-text tabular-nums inline-flex items-center gap-1">
            <HiOutlineCurrencyDollar size={14} className="text-rb-primary" />
            {order.total}
          </div>
        </div>
      </div>
      <div className="px-3 py-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {order.items?.map((it, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="shrink-0 inline-grid place-items-center w-4 h-4 rounded bg-rb-primary/15 text-rb-primary text-[9px] font-bold tabular-nums">
                {it.amount}
              </span>
              <span className="truncate text-rb-text">{it.label ?? it.name}</span>
            </div>
            <span className="tabular-nums text-rb-textMuted">${it.price * it.amount}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
