import { useCallback, useEffect, useState } from 'react';
import {
  HiOutlineBuildingStorefront,
  HiOutlineCube,
  HiOutlinePower,
  HiOutlineLockOpen,
  HiOutlineLockClosed,
  HiOutlineArrowPath,
  HiOutlinePhoto,
  HiOutlinePlusSmall,
  HiOutlineMinusSmall,
  HiOutlineTrash,
  HiOutlineExclamationTriangle,
  HiOutlineXMark,
  HiOutlineArrowUpTray,
  HiCheck,
} from 'react-icons/hi2';
import { useDashboardAction } from '../BusinessDashboard';
import { fetchNui } from '../../bridge';
import type { DashboardPayload } from '../../types';

interface StockableItem {
  bId: number;
  label: string;
  image?: string;
  price: number;
  type?: string;
  count: number;
}

interface ShelfItem {
  bId: number;
  label: string;
  image?: string;
  price: number;
  stock: number;
}

export default function OfflineShopTab({ payload }: { payload: DashboardPayload }) {
  const action = useDashboardAction();
  const shop = payload.shop;
  const [items, setItems] = useState<StockableItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Current shelves (what's already stocked + sellable to customers). Lets
  // the boss yank specific items back out without nuking the whole shop.
  const [shelves, setShelves] = useState<ShelfItem[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(false);

  const fetchStockable = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchNui<{ items: StockableItem[] }>('shopFetchStockable', {
        business: payload.business,
      });
      setItems(res?.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [payload.business]);

  const fetchShelves = useCallback(async () => {
    setShelvesLoading(true);
    try {
      const res = await fetchNui<{ items: ShelfItem[] }>('shopFetchShelves', {
        business: payload.business,
      });
      setShelves(res?.items ?? []);
    } finally {
      setShelvesLoading(false);
    }
  }, [payload.business]);

  const clearShelves = useCallback(async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await fetchNui<{ ok: boolean; error?: string }>('shopClearStock', {
        business: payload.business,
      });
    } finally {
      setClearing(false);
      setConfirmClear(false);
      fetchStockable();
      fetchShelves();
    }
  }, [clearing, payload.business, fetchStockable, fetchShelves]);

  useEffect(() => {
    if (shop) {
      fetchStockable();
      fetchShelves();
    }
  }, [shop, fetchStockable, fetchShelves]);

  if (!shop) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center px-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full mb-4"
               style={{
                 background: 'rgba(var(--rb-primary-rgb), 0.12)',
                 border: '1px solid rgba(var(--rb-primary-rgb), 0.3)',
               }}>
            <HiOutlineBuildingStorefront size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-semibold text-rb-text mb-1">No offline shop configured</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            Add an offline shop via <span className="font-mono text-rb-text">/setupbusiness</span> so customers
            can buy when nobody is on shift.
          </div>
        </div>
      </div>
    );
  }

  const statusTone =
    !shop.enabled ? 'muted' :
    shop.open    ? 'success' :
                   'warning';
  const statusTitle =
    !shop.enabled ? 'Master switch is off' :
    shop.open     ? 'Open · customers can buy' :
                    'Enabled · currently closed';
  const statusHint =
    !shop.enabled ? 'Flip the master switch to allow the offline shop to operate at all.' :
    shop.open     ? 'Customers are walking in. Keep the shelves stocked with cooked menu items.' :
                    'Reopen the shop when you have items ready to sell.';

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5 space-y-4">
      {/* Status row — compact, rb-glass-soft */}
      <div
        className="rb-glass-soft rounded-2xl px-4 py-3 flex items-center gap-3"
        style={{ borderColor: statusTone === 'muted' ? undefined : `rgba(var(--rb-${statusTone}-rgb), 0.4)` }}
      >
        <div
          className="grid place-items-center w-11 h-11 rounded-xl shrink-0"
          style={{
            background: statusTone === 'muted'
              ? 'rgba(255, 255, 255, 0.05)'
              : `rgba(var(--rb-${statusTone}-rgb), 0.18)`,
            color: statusTone === 'muted' ? 'var(--rb-text-muted)' : `var(--rb-${statusTone})`,
          }}
        >
          <HiOutlineBuildingStorefront size={22} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-semibold text-rb-text">{statusTitle}</div>
          <div className="text-[12px] text-rb-textMuted leading-snug">{statusHint}</div>
        </div>
      </div>

      {/* Controls row — master switch + open/close, side by side */}
      <div className="grid grid-cols-2 gap-3">
        <ControlCard
          Icon={HiOutlinePower}
          title="Master switch"
          hint="Disables the offline shop entirely. Customers won't see the ped at all."
          value={shop.enabled}
          onChange={(v) => action({ type: 'shopMasterToggle', payload: { enabled: v } })}
        />
        <ControlCard
          Icon={shop.open ? HiOutlineLockClosed : HiOutlineLockOpen}
          title="Open for customers"
          hint="Quick close for restocks — no need to toggle the master switch."
          value={shop.open}
          disabled={!shop.enabled}
          onChange={(v) => action({ type: 'shopOpenToggle', payload: { open: v } })}
        />
      </div>

      {/* Stock section — always visible, full width */}
      <div className="rb-glass-soft rounded-2xl overflow-hidden">
        <div className="px-4 py-3 flex items-center gap-2 border-b border-white/5">
          <div
            className="grid place-items-center w-7 h-7 rounded-md shrink-0"
            style={{
              background: 'rgba(var(--rb-primary-rgb), 0.16)',
              color: 'var(--rb-primary)',
            }}
          >
            <HiOutlineCube size={14} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold text-rb-text">Restock from your inventory</div>
            <div className="text-[11px] text-rb-textMuted">
              Cooked menu items in your pockets that customers can buy.
            </div>
          </div>
          <button
            onClick={fetchStockable}
            disabled={loading}
            className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
            title="Refresh inventory"
          >
            <HiOutlineArrowPath size={12} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="p-3">
          {loading && items.length === 0 ? (
            <div className="px-3 py-8 text-center text-[12px] text-rb-textMuted">Loading inventory…</div>
          ) : items.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <div className="inline-grid place-items-center w-12 h-12 rounded-full mb-2"
                   style={{
                     background: 'rgba(255, 255, 255, 0.04)',
                     border: '1px solid rgba(255, 255, 255, 0.08)',
                   }}>
                <HiOutlineCube size={20} className="text-rb-textMuted/70" />
              </div>
              <div className="text-[13px] text-rb-text font-medium mb-0.5">Nothing to stock</div>
              <div className="text-[11px] text-rb-textMuted max-w-sm mx-auto">
                Cook menu items at a prep + cook station, then come back here to push them onto the
                shelves.
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((it) => (
                <StockRow
                  key={it.bId}
                  item={it}
                  business={payload.business}
                  onSuccess={fetchStockable}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Shelves section — what's currently on the customer-facing shop.
          Mirrors the Restock panel but in the reverse direction: each row
          has a count stepper + "Take N" button that pulls items off the
          shelves back into the employee's pockets. */}
      <div className="rb-glass-soft rounded-2xl overflow-hidden">
        <div className="px-4 py-3 flex items-center gap-2 border-b border-white/5">
          <div
            className="grid place-items-center w-7 h-7 rounded-md shrink-0"
            style={{
              background: 'rgba(var(--rb-warning-rgb), 0.16)',
              color: 'var(--rb-warning)',
            }}
          >
            <HiOutlineArrowUpTray size={14} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold text-rb-text">Take items off the shelves</div>
            <div className="text-[11px] text-rb-textMuted">
              Pull a specific item back into your pockets — useful for adjusting the menu without wiping everything.
            </div>
          </div>
          <button
            onClick={() => { fetchShelves(); fetchStockable(); }}
            disabled={shelvesLoading}
            className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
            title="Refresh shelves"
          >
            <HiOutlineArrowPath size={12} className={shelvesLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="p-3">
          {shelvesLoading && shelves.length === 0 ? (
            <div className="px-3 py-8 text-center text-[12px] text-rb-textMuted">Loading shelves…</div>
          ) : shelves.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <div className="inline-grid place-items-center w-12 h-12 rounded-full mb-2"
                   style={{
                     background: 'rgba(255, 255, 255, 0.04)',
                     border: '1px solid rgba(255, 255, 255, 0.08)',
                   }}>
                <HiOutlineArrowUpTray size={20} className="text-rb-textMuted/70" />
              </div>
              <div className="text-[13px] text-rb-text font-medium mb-0.5">Shelves are empty</div>
              <div className="text-[11px] text-rb-textMuted max-w-sm mx-auto">
                Stock something using the panel above and it'll show here, ready to take back off.
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {shelves.map((it) => (
                <ShelfRow
                  key={it.bId}
                  item={it}
                  business={payload.business}
                  onSuccess={() => { fetchShelves(); fetchStockable(); }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Danger zone — wipes every item from the shelves. The DB row drops,
          the customer ped re-registers with an empty inventory, and any
          stock counts are gone (no refund to the boss). Two-step confirm
          to avoid an accidental click. */}
      <div
        className="rounded-2xl px-4 py-3 flex items-center gap-3"
        style={{
          background: confirmClear
            ? 'rgba(var(--rb-danger-rgb), 0.10)'
            : 'rgba(255, 255, 255, 0.025)',
          border: '1px solid',
          borderColor: confirmClear
            ? 'rgba(var(--rb-danger-rgb), 0.4)'
            : 'rgba(255, 255, 255, 0.06)',
          transition: 'background 200ms, border-color 200ms',
        }}
      >
        <div
          className="grid place-items-center w-10 h-10 rounded-xl shrink-0"
          style={{
            background: 'rgba(var(--rb-danger-rgb), 0.16)',
            color: 'var(--rb-danger)',
          }}
        >
          <HiOutlineExclamationTriangle size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-semibold text-rb-text">
            {confirmClear ? 'Wipe every item on the shelves?' : 'Clear the shelves'}
          </div>
          <div className="text-[11px] text-rb-textMuted leading-snug">
            {confirmClear
              ? 'This deletes every stocked unit. Nothing is refunded to anyone. Customers will see an empty shop immediately.'
              : 'Remove all stock from the customer ped\'s shop in one click. Useful before a menu rework.'}
          </div>
        </div>
        {confirmClear ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setConfirmClear(false)}
              disabled={clearing}
              className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
            >
              <HiOutlineXMark size={12} />
              Cancel
            </button>
            <button
              onClick={clearShelves}
              disabled={clearing}
              className="rb-glass-btn !py-1.5 !px-3 text-[12px]"
              style={{
                background: 'rgba(var(--rb-danger-rgb), 0.85)',
                color: 'white',
                opacity: clearing ? 0.6 : 1,
                cursor: clearing ? 'wait' : 'pointer',
              }}
            >
              <HiOutlineTrash size={12} />
              {clearing ? 'Wiping…' : 'Wipe shelves'}
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmClear(true)}
            className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px] shrink-0"
            style={{ color: 'var(--rb-danger)' }}
          >
            <HiOutlineTrash size={12} />
            Clear shelves
          </button>
        )}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// Controls
// --------------------------------------------------------------------------

function ControlCard({
  Icon, title, hint, value, disabled, onChange,
}: {
  Icon: any;
  title: string;
  hint: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      className="rb-glass-soft rounded-2xl p-4 flex items-center gap-3"
      style={{ opacity: disabled ? 0.55 : 1 }}
    >
      <div
        className="grid place-items-center w-10 h-10 rounded-xl shrink-0"
        style={{
          background: value && !disabled
            ? 'rgba(var(--rb-primary-rgb), 0.18)'
            : 'rgba(255, 255, 255, 0.05)',
          color: value && !disabled ? 'var(--rb-primary)' : 'var(--rb-text-muted)',
        }}
      >
        <Icon size={18} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold text-rb-text">{title}</div>
        <div className="text-[11px] text-rb-textMuted leading-snug">{hint}</div>
      </div>
      <Switch value={value} onChange={onChange} disabled={disabled} />
    </div>
  );
}

// Shared switch with rock-solid box-model — same chrome ON and OFF, no
// border-only-on-OFF (which previously caused the thumb to jump 1 px between
// states). 24 px thumb + 4 px gutter × 2 + 20 px travel = 52 px track width.
function Switch({
  value, onChange, disabled,
}: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => !disabled && onChange(!value)}
      disabled={disabled}
      className="relative shrink-0 w-[52px] h-7 rounded-full transition-colors duration-200"
      style={{
        cursor: disabled ? 'not-allowed' : 'pointer',
        background: value ? 'var(--rb-primary)' : 'rgba(255, 255, 255, 0.06)',
        boxShadow: value
          ? '0 0 12px -3px rgba(var(--rb-primary-rgb), 0.6)'
          : 'inset 0 0 0 1px rgba(255, 255, 255, 0.10)',
      }}
    >
      <span
        className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform duration-200"
        style={{
          transform: value ? 'translateX(24px)' : 'translateX(0)',
          boxShadow: '0 2px 4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
        }}
      />
    </button>
  );
}

// --------------------------------------------------------------------------
// Stock row
// --------------------------------------------------------------------------

function StockRow({
  item, business, onSuccess,
}: { item: StockableItem; business: string; onSuccess: () => void }) {
  const [count, setCount] = useState<number>(Math.min(item.count, item.count));
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clamped = Math.max(1, Math.min(item.count, count || 1));

  async function stock() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetchNui<{ ok: boolean; error?: string }>('shopStock', {
        business,
        bId: item.bId,
        count: clamped,
      });
      if (res?.ok) {
        setFlash('ok');
        setTimeout(() => setFlash(null), 1200);
        onSuccess();
      } else {
        setFlash('err');
        setError(res?.error ?? 'Failed to stock.');
        setTimeout(() => setFlash(null), 1600);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors"
      style={{
        background: 'rgba(255, 255, 255, 0.025)',
        border: '1px solid',
        borderColor: flash === 'ok'
          ? 'rgba(var(--rb-success-rgb), 0.5)'
          : flash === 'err'
            ? 'rgba(var(--rb-danger-rgb), 0.5)'
            : 'rgba(255, 255, 255, 0.06)',
      }}
    >
      <div
        className="grid place-items-center w-11 h-11 rounded-lg overflow-hidden shrink-0"
        style={{
          background: 'rgba(0, 0, 0, 0.25)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
        }}
      >
        {item.image ? (
          <img src={item.image} alt="" className="w-full h-full object-cover" />
        ) : (
          <HiOutlinePhoto size={18} className="text-rb-textMuted" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-semibold text-rb-text truncate">{item.label}</div>
        <div className="text-[11px] text-rb-textMuted">
          You have <span className="text-rb-text font-medium tabular-nums">{item.count}</span>
          <span className="text-rb-textMuted/60"> · sells for </span>
          <span className="text-rb-primary font-medium tabular-nums">${item.price}</span>
        </div>
        {error && <div className="text-[11px] text-rb-danger mt-1">{error}</div>}
      </div>

      <CountStepper value={clamped} max={item.count} onChange={setCount} />

      <button
        onClick={stock}
        disabled={submitting || item.count <= 0}
        className="rb-glass-btn !py-1.5 !px-3 text-[12px]"
        style={{
          opacity: submitting || item.count <= 0 ? 0.5 : 1,
          cursor: submitting || item.count <= 0 ? 'not-allowed' : 'pointer',
        }}
      >
        <HiCheck size={12} />
        Stock {clamped}
      </button>
    </div>
  );
}

// --------------------------------------------------------------------------
// Shelf row — reverse of StockRow. Shows what's currently on the shelves
// and lets the employee pull N back into their pockets.
// --------------------------------------------------------------------------

function ShelfRow({
  item, business, onSuccess,
}: { item: ShelfItem; business: string; onSuccess: () => void }) {
  const [count, setCount] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clamped = Math.max(1, Math.min(item.stock || 1, count || 1));

  async function withdraw() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetchNui<{ ok: boolean; error?: string }>('shopWithdraw', {
        business,
        bId: item.bId,
        count: clamped,
      });
      if (res?.ok) {
        setFlash('ok');
        setTimeout(() => setFlash(null), 1200);
        onSuccess();
      } else {
        setFlash('err');
        setError(res?.error ?? 'Failed to withdraw.');
        setTimeout(() => setFlash(null), 1600);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors"
      style={{
        background: 'rgba(255, 255, 255, 0.025)',
        border: '1px solid',
        borderColor: flash === 'ok'
          ? 'rgba(var(--rb-success-rgb), 0.5)'
          : flash === 'err'
            ? 'rgba(var(--rb-danger-rgb), 0.5)'
            : 'rgba(255, 255, 255, 0.06)',
      }}
    >
      <div
        className="grid place-items-center w-11 h-11 rounded-lg overflow-hidden shrink-0"
        style={{
          background: 'rgba(0, 0, 0, 0.25)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
        }}
      >
        {item.image ? (
          <img src={item.image} alt="" className="w-full h-full object-cover" />
        ) : (
          <HiOutlinePhoto size={18} className="text-rb-textMuted" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-semibold text-rb-text truncate">{item.label}</div>
        <div className="text-[11px] text-rb-textMuted">
          On shelves <span className="text-rb-text font-medium tabular-nums">{item.stock}</span>
          <span className="text-rb-textMuted/60"> · sells for </span>
          <span className="text-rb-primary font-medium tabular-nums">${item.price}</span>
        </div>
        {error && <div className="text-[11px] text-rb-danger mt-1">{error}</div>}
      </div>

      <CountStepper value={clamped} max={item.stock} onChange={setCount} />

      <button
        onClick={withdraw}
        disabled={submitting || item.stock <= 0}
        className="rb-glass-btn !py-1.5 !px-3 text-[12px]"
        style={{
          opacity: submitting || item.stock <= 0 ? 0.5 : 1,
          cursor: submitting || item.stock <= 0 ? 'not-allowed' : 'pointer',
        }}
      >
        <HiOutlineArrowUpTray size={12} />
        Take {clamped}
      </button>
    </div>
  );
}

// Minus / value / plus stepper. Keyboard-friendly and clamps to max.
function CountStepper({
  value, max, onChange,
}: { value: number; max: number; onChange: (v: number) => void }) {
  const dec = () => onChange(Math.max(1, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  return (
    <div
      className="inline-flex items-center rounded-lg overflow-hidden shrink-0"
      style={{
        background: 'rgba(0, 0, 0, 0.25)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <button
        type="button"
        onClick={dec}
        disabled={value <= 1}
        className="w-7 h-7 grid place-items-center text-rb-textMuted hover:text-rb-text disabled:opacity-30"
        title="Decrease"
      >
        <HiOutlineMinusSmall size={14} />
      </button>
      <input
        type="number"
        min={1}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(1, Math.min(max, n)));
        }}
        className="w-10 h-7 bg-transparent text-center text-[12.5px] text-rb-text tabular-nums outline-none border-x border-white/5"
      />
      <button
        type="button"
        onClick={inc}
        disabled={value >= max}
        className="w-7 h-7 grid place-items-center text-rb-textMuted hover:text-rb-text disabled:opacity-30"
        title="Increase"
      >
        <HiOutlinePlusSmall size={14} />
      </button>
    </div>
  );
}
