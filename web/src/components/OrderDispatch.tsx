import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HiOutlineBellAlert,
  HiOutlineUser,
  HiOutlineCurrencyDollar,
  HiOutlineClock,
  HiChevronLeft,
  HiChevronRight,
  HiOutlineXMark,
  HiOutlineShoppingBag,
} from 'react-icons/hi2';
import { useSettings } from '../settings';
import type { DispatchConfig, DispatchOrder } from '../types';

interface Props {
  orders: DispatchOrder[];
  visible: boolean;
  config: DispatchConfig;
  onClose: () => void;
  onNewOrderArrived?: () => void;
}

function statusBadge(status: string) {
  const map: Record<string, { label: string; cls: string }> = {
    pending: {
      label: 'Pending',
      cls: 'bg-rb-warning/20 text-rb-warning border-rb-warning/40',
    },
    ready: {
      label: 'Ready',
      cls: 'bg-rb-success/20 text-rb-success border-rb-success/40',
    },
  };
  return map[status] ?? {
    label: status || 'Unknown',
    cls: 'bg-rb-surfaceAlt text-rb-textMuted border-rb-border',
  };
}

function relTime(ts?: number) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}

// Age in seconds → colour ramp so the cashier can spot stale orders at a glance.
function ageTint(ts?: number, status?: string): string {
  if (!ts) return 'text-rb-textMuted';
  if (status === 'ready') return 'text-rb-success';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'text-rb-textMuted';
  if (diff < 180) return 'text-rb-warning';
  return 'text-rb-danger';
}

export default function OrderDispatch({ orders, visible, config, onNewOrderArrived }: Props) {
  const [settings] = useSettings();
  const [index, setIndex] = useState(0);
  const [, setTick] = useState(0);
  const prevOrderCount = useRef(orders.length);

  const sorted = useMemo(() => {
    return orders.slice().sort((a, b) => b.id - a.id);
  }, [orders]);

  useEffect(() => {
    if (index >= sorted.length) {
      setIndex(Math.max(0, sorted.length - 1));
    }
  }, [sorted.length, index]);

  useEffect(() => {
    if (sorted.length > prevOrderCount.current) {
      setIndex(0);
      onNewOrderArrived?.();
    }
    prevOrderCount.current = sorted.length;
  }, [sorted.length, onNewOrderArrived]);

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 10000);
    return () => window.clearInterval(id);
  }, [visible]);

  useEffect(() => {
    function onNudge(e: Event) {
      const delta = (e as CustomEvent<number>).detail || 1;
      setIndex((i) => {
        const len = sorted.length;
        if (len === 0) return 0;
        return ((i + delta) % len + len) % len;
      });
    }
    window.addEventListener('rb-dispatch-nudge', onNudge);
    return () => window.removeEventListener('rb-dispatch-nudge', onNudge);
  }, [sorted.length]);

  const current = sorted[index];
  const total = sorted.length;

  if (!visible || total === 0) return null;

  const itemCount = current?.items?.reduce((s, i) => s + (i.amount || 0), 0) ?? 0;
  const badge = statusBadge(current.status);
  const compact = settings.compactRows;

  // Free-positioned dispatch wins over the side anchor. The xPct/yPct are
  // anchor points for the TOP-LEFT corner of the widget — we don't try to
  // be smart about edge clipping here; the layout-tab placement pad clamps
  // the percentages so the panel always stays on-screen.
  const customPos = settings.dispatchPosition;
  const useCustom = !!customPos;

  const anchorCls = useCustom
    ? ''
    : settings.dispatchAnchor === 'right'
      ? 'right-4 top-1/2 -translate-y-1/2'
      : 'left-4 top-1/2 -translate-y-1/2';

  const customStyle: React.CSSProperties = useCustom
    ? {
        left:  `${customPos!.xPct}%`,
        top:   `${customPos!.yPct}%`,
        width: config.width,
      }
    : { width: config.width };

  // Pure fade-up entrance — no horizontal slide. Renders identically whether
  // the panel docks left or right.
  const slideCls = settings.animations ? 'animate-rb-fade-up' : '';

  return (
    <div
      className={`absolute pointer-events-auto z-10 ${anchorCls}`}
      style={customStyle}
    >
      <div className={`rb-glass rounded-2xl overflow-hidden ${slideCls}`}>
        {/* Top scan bar */}
        <div className="relative h-1 overflow-hidden bg-rb-surfaceAlt">
          {settings.animations && (
            <div className="absolute inset-y-0 w-1/3 bg-rb-gradient animate-rb-scan" />
          )}
          {!settings.animations && (
            <div className="absolute inset-0 bg-rb-gradient opacity-60" />
          )}
        </div>

        {/* Header */}
        <div className={`${compact ? 'px-3 py-2' : 'px-4 py-3'} flex items-center justify-between border-b border-rb-border/60`}>
          <div className="flex items-center gap-2">
            <div className="relative grid place-items-center w-8 h-8 rounded-lg bg-rb-primary/15 border border-rb-primary/40">
              <HiOutlineBellAlert size={16} className="text-rb-primary" />
              {settings.animations && <span className="absolute inset-0 rounded-lg animate-rb-pulse" />}
            </div>
            <div>
              <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold leading-none">
                Tickets
              </div>
              <div className="text-[11px] text-rb-textMuted leading-none mt-1">
                Pending orders
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIndex((i) => (i - 1 + total) % total)}
              className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt hover:bg-rb-primary/20 text-rb-textMuted hover:text-rb-text transition-colors"
              aria-label="Previous order"
            >
              <HiChevronLeft size={16} />
            </button>
            <div className="text-[11px] font-semibold tabular-nums text-rb-text px-1.5 min-w-[40px] text-center">
              {index + 1}<span className="text-rb-textMuted/60">/{total}</span>
            </div>
            <button
              onClick={() => setIndex((i) => (i + 1) % total)}
              className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt hover:bg-rb-primary/20 text-rb-textMuted hover:text-rb-text transition-colors"
              aria-label="Next order"
            >
              <HiChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Order body */}
        <div className={`${compact ? 'px-3 py-2.5' : 'px-4 py-3'}`}>
          <div className="flex items-center justify-between mb-2.5">
            <div className="text-[10px] tracking-wider text-rb-textMuted">
              Order
            </div>
            <span
              className={`text-[10px] tracking-wide font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}
            >
              {badge.label}
            </span>
          </div>

          <div className="flex items-baseline justify-between mb-3">
            <div className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums">
              #{current.id}
            </div>
            <div className="text-right">
              <div className="text-[10px] tracking-wide text-rb-textMuted">Total</div>
              <div className="text-lg font-bold text-rb-text tabular-nums inline-flex items-center gap-1">
                <HiOutlineCurrencyDollar size={16} className="text-rb-primary" />
                {current.total}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="px-2.5 py-2 rounded-lg bg-rb-surfaceAlt/70 border border-rb-border/60">
              <div className="flex items-center gap-1.5 text-[10px] tracking-wide text-rb-textMuted/80">
                <HiOutlineUser size={11} /> Customer
              </div>
              <div className="text-sm font-semibold text-rb-text mt-0.5 truncate">
                {current.customerName || (current.customerSrc ? `#${current.customerSrc}` : 'Unknown')}
              </div>
            </div>
            <div className="px-2.5 py-2 rounded-lg bg-rb-surfaceAlt/70 border border-rb-border/60">
              <div className="flex items-center gap-1.5 text-[10px] tracking-wide text-rb-textMuted/80">
                <HiOutlineShoppingBag size={11} /> Items
              </div>
              <div className="text-sm font-semibold text-rb-text mt-0.5 tabular-nums">
                {itemCount}
              </div>
            </div>
          </div>

          <div className={`rb-scroll ${compact ? 'max-h-36' : 'max-h-48'} overflow-y-auto rounded-lg border border-rb-border/60 bg-rb-bg/40`}>
            {current.items?.length ? current.items.map((it, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs ${
                  i !== 0 ? 'border-t border-rb-border/40' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0 inline-grid place-items-center w-5 h-5 rounded bg-rb-primary/15 text-rb-primary text-[10px] font-bold tabular-nums">
                    {it.amount}
                  </span>
                  <span className="truncate text-rb-text">{it.label || it.name}</span>
                </div>
                <span className="shrink-0 tabular-nums text-rb-textMuted">${it.price * it.amount}</span>
              </div>
            )) : (
              <div className="px-3 py-2 text-xs text-rb-textMuted">No items</div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px]">
            <div className={`inline-flex items-center gap-1 ${ageTint(current.createdAt, current.status)}`}>
              <HiOutlineClock size={12} />
              {relTime(current.createdAt)}
            </div>
            {current.paymentType && (
              <div className="tracking-wide text-[10px] font-semibold text-rb-textMuted">
                {current.paymentType === 'bank' ? 'Card' : current.paymentType}
              </div>
            )}
          </div>
        </div>

        <div className="px-3 py-2 border-t border-rb-border/60 bg-rb-surface/80 flex items-center justify-between text-[10px] tracking-wider text-rb-textMuted/70">
          <span>
            <kbd className="rb-kbd">{config.prevKey}</kbd>
            <span className="mx-1">/</span>
            <kbd className="rb-kbd">{config.nextKey}</kbd>
            <span className="ml-1.5">cycle</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <HiOutlineXMark size={12} />
            <kbd className="rb-kbd">{config.toggleKey}</kbd>
            <span>/</span>
            <kbd className="rb-kbd">{config.altToggleKey}</kbd>
          </span>
        </div>
      </div>

      <style>{`
        .rb-kbd {
          display: inline-block;
          padding: 1px 5px;
          border-radius: 4px;
          border: 1px solid rgba(var(--rb-primary-rgb), 0.4);
          background: rgba(var(--rb-primary-rgb), 0.1);
          color: var(--rb-text);
          font-family: var(--rb-font);
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.06em;
        }
      `}</style>
    </div>
  );
}
