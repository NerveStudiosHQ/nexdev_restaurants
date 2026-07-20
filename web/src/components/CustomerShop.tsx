// Customer-facing offline shop UI. Opens when a player interacts with the
// offline ped. Lists the live SQL stock for the business, lets them pick a
// count + payment method (cash / bank) and submit. The server validates
// proximity, decrements stock atomically, adds the item to the player's
// inventory, charges them, and deposits to the society account. Errors and
// successes surface as a per-item flash + a transient toast row.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HiOutlineXMark,
  HiOutlineBuildingStorefront,
  HiOutlineArrowPath,
  HiOutlinePhoto,
  HiOutlinePlusSmall,
  HiOutlineMinusSmall,
  HiOutlineBanknotes,
  HiOutlineWallet,
  HiOutlineShoppingBag,
  HiOutlineExclamationTriangle,
  HiCheck,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useFadeIn } from '../hooks';
import { useSettings } from '../settings';
import type { CustomerShopItem, CustomerShopPayload } from '../types';

type Tone = 'success' | 'danger';

interface Toast {
  id: number;
  tone: Tone;
  text: string;
}

interface Props {
  payload: CustomerShopPayload;
  visible: boolean;
  onClose: () => void;
}

export default function CustomerShop({ payload, visible, onClose }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();

  const [items, setItems] = useState<CustomerShopItem[]>(payload.items);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  // Keep items in sync if the parent payload pushes a fresh snapshot (e.g.
  // server broadcasts a stock change while the customer is browsing).
  useEffect(() => { setItems(payload.items); }, [payload.items]);

  const pushToast = useCallback((tone: Tone, text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const close = useCallback(() => {
    onClose();
    fetchNui('customerShopClose', {});
  }, [onClose]);

  // ESC to close.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const refresh = useCallback(async () => {
    const res = await fetchNui<{ ok: boolean; payload?: CustomerShopPayload; error?: string }>(
      'customerShopRefresh',
      { business: payload.business },
    );
    if (res?.ok && res.payload) {
      setItems(res.payload.items);
    } else if (res?.error) {
      pushToast('danger', res.error);
    }
  }, [payload.business, pushToast]);

  const buy = useCallback(async (bId: number, count: number, mType: 'cash' | 'bank') => {
    const res = await fetchNui<{ ok: boolean; error?: string }>('customerShopBuy', {
      business: payload.business,
      bId,
      count,
      mType,
    });
    if (res?.ok) {
      pushToast('success', `Bought ${count}× — paid from ${mType}.`);
      refresh();
      return true;
    }
    pushToast('danger', res?.error ?? 'Could not complete purchase.');
    return false;
  }, [payload.business, pushToast, refresh]);

  const fadeOn = settings.animations ? (mountedIn && visible) : true;

  const hasStock = items.some((it) => it.stock > 0);

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-auto rb-modal-bg"
      style={{
        zIndex: 40,
        opacity: fadeOn ? 1 : 0,
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div className="rb-glass relative w-[920px] max-w-[94vw] h-[640px] max-h-[92vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3 flex items-center gap-3 border-b border-white/5">
          <div
            className="grid place-items-center w-10 h-10 rounded-lg text-white"
            style={{ backgroundColor: 'var(--rb-primary)' }}
          >
            <HiOutlineBuildingStorefront size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] text-rb-textMuted/80 leading-tight">
              {payload.businessLabel}
            </div>
            <div className="text-lg font-semibold text-rb-text leading-tight truncate rb-glow-text">
              {payload.shopLabel}
            </div>
          </div>
          <button
            onClick={refresh}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="Refresh inventory"
          >
            <HiOutlineArrowPath size={15} />
          </button>
          <button
            onClick={close}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="Close"
            style={{ color: 'var(--rb-text-muted)' }}
          >
            <HiOutlineXMark size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5">
          {!hasStock ? (
            <EmptyShop />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
              {items.map((item) => (
                <ItemCard key={item.bId} item={item} onBuy={buy} />
              ))}
            </div>
          )}
        </div>

        {/* Toast stack */}
        <div className="absolute bottom-4 right-4 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rb-glass-soft rounded-xl px-3 py-2 flex items-center gap-2 text-[12px] pointer-events-auto"
              style={{
                borderColor: `rgba(var(--rb-${t.tone}-rgb), 0.5)`,
                background: `rgba(var(--rb-${t.tone}-rgb), 0.12)`,
                color: 'var(--rb-text)',
                animation: 'rbToastIn 200ms cubic-bezier(0.16,1,0.3,1)',
              }}
            >
              <span
                className="grid place-items-center w-6 h-6 rounded-md shrink-0"
                style={{
                  background: `rgba(var(--rb-${t.tone}-rgb), 0.2)`,
                  color: `var(--rb-${t.tone})`,
                }}
              >
                {t.tone === 'success'
                  ? <HiCheck size={12} />
                  : <HiOutlineExclamationTriangle size={12} />}
              </span>
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes rbToastIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0);  }
        }
      `}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ItemCard({
  item, onBuy,
}: { item: CustomerShopItem; onBuy: (bId: number, count: number, mType: 'cash' | 'bank') => Promise<boolean> }) {
  const [count, setCount] = useState(1);
  const [mType, setMType] = useState<'cash' | 'bank'>('cash');
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);

  const max = Math.max(0, item.stock);
  const clamped = Math.max(1, Math.min(max || 1, count));
  const total = clamped * item.price;
  const soldOut = max <= 0;

  async function submit() {
    if (submitting || soldOut) return;
    setSubmitting(true);
    const ok = await onBuy(item.bId, clamped, mType);
    setFlash(ok ? 'ok' : 'err');
    setSubmitting(false);
    setTimeout(() => setFlash(null), 1200);
  }

  return (
    <div
      className="rb-glass-soft rounded-2xl overflow-hidden flex flex-col transition-colors"
      style={{
        borderColor: flash === 'ok'
          ? 'rgba(var(--rb-success-rgb), 0.55)'
          : flash === 'err'
            ? 'rgba(var(--rb-danger-rgb), 0.55)'
            : undefined,
        opacity: soldOut ? 0.55 : 1,
      }}
    >
      <div className="relative aspect-[5/4] grid place-items-center overflow-hidden"
           style={{
             background: 'rgba(0,0,0,0.3)',
             borderBottom: '1px solid rgba(255,255,255,0.05)',
           }}>
        {item.image ? (
          <img src={item.image} alt="" className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <HiOutlinePhoto size={32} className="text-rb-textMuted/40" />
        )}
        <div
          className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums"
          style={{
            background: 'rgba(0,0,0,0.65)',
            border: '1px solid rgba(var(--rb-primary-rgb), 0.4)',
            color: 'var(--rb-primary)',
            boxShadow: '0 0 14px -6px rgba(var(--rb-primary-rgb), 0.7)',
          }}
        >
          ${item.price}
        </div>
        <div
          className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums"
          style={{
            background: 'rgba(0,0,0,0.65)',
            border: '1px solid',
            borderColor: soldOut
              ? 'rgba(var(--rb-danger-rgb), 0.5)'
              : 'rgba(255,255,255,0.08)',
            color: soldOut ? 'var(--rb-danger)' : 'var(--rb-text-muted)',
          }}
        >
          {soldOut ? 'Sold out' : `Stock ${max}`}
        </div>
      </div>

      <div className="p-3 flex-1 flex flex-col gap-2">
        <div className="text-[14px] font-semibold text-rb-text truncate">{item.label}</div>

        <div className="flex items-center gap-1.5 mt-auto">
          <CountStepper
            value={clamped}
            max={max || 1}
            disabled={soldOut}
            onChange={setCount}
          />
          <PaymentToggle value={mType} disabled={soldOut} onChange={setMType} />
        </div>

        <button
          onClick={submit}
          disabled={submitting || soldOut}
          className="rb-glass-btn justify-center !py-2 text-[13px]"
          style={{
            opacity: submitting || soldOut ? 0.5 : 1,
            cursor: submitting || soldOut ? 'not-allowed' : 'pointer',
          }}
        >
          <HiOutlineShoppingBag size={13} />
          {soldOut
            ? 'Sold out'
            : submitting
              ? 'Buying…'
              : `Buy ${clamped}× · $${total}`}
        </button>
      </div>
    </div>
  );
}

function CountStepper({
  value, max, disabled, onChange,
}: { value: number; max: number; disabled: boolean; onChange: (v: number) => void }) {
  const dec = () => onChange(Math.max(1, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  return (
    <div
      className="inline-flex items-center rounded-lg overflow-hidden shrink-0"
      style={{
        background: 'rgba(0,0,0,0.25)',
        border: '1px solid rgba(255,255,255,0.08)',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <button
        type="button"
        onClick={dec}
        disabled={disabled || value <= 1}
        className="w-7 h-7 grid place-items-center text-rb-textMuted hover:text-rb-text disabled:opacity-30"
      >
        <HiOutlineMinusSmall size={14} />
      </button>
      <input
        type="number"
        min={1}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(1, Math.min(max, n)));
        }}
        className="w-10 h-7 bg-transparent text-center text-[12.5px] text-rb-text tabular-nums outline-none border-x border-white/5"
      />
      <button
        type="button"
        onClick={inc}
        disabled={disabled || value >= max}
        className="w-7 h-7 grid place-items-center text-rb-textMuted hover:text-rb-text disabled:opacity-30"
      >
        <HiOutlinePlusSmall size={14} />
      </button>
    </div>
  );
}

function PaymentToggle({
  value, disabled, onChange,
}: { value: 'cash' | 'bank'; disabled?: boolean; onChange: (v: 'cash' | 'bank') => void }) {
  return (
    <div
      className="inline-flex items-center rounded-lg overflow-hidden shrink-0"
      style={{
        background: 'rgba(0,0,0,0.25)',
        border: '1px solid rgba(255,255,255,0.08)',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <PaymentPill
        active={value === 'cash'}
        disabled={disabled}
        Icon={HiOutlineBanknotes}
        title="Cash"
        onClick={() => onChange('cash')}
      />
      <PaymentPill
        active={value === 'bank'}
        disabled={disabled}
        Icon={HiOutlineWallet}
        title="Bank"
        onClick={() => onChange('bank')}
      />
    </div>
  );
}

function PaymentPill({
  active, disabled, Icon, title, onClick,
}: { active: boolean; disabled?: boolean; Icon: any; title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="w-7 h-7 grid place-items-center transition-colors disabled:opacity-40"
      style={{
        background: active ? 'rgba(var(--rb-primary-rgb), 0.22)' : 'transparent',
        color: active ? 'var(--rb-primary)' : 'var(--rb-text-muted)',
      }}
    >
      <Icon size={13} />
    </button>
  );
}

function EmptyShop() {
  return (
    <div className="h-full grid place-items-center text-center">
      <div>
        <div
          className="inline-grid place-items-center w-16 h-16 rounded-full mb-3"
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <HiOutlineBuildingStorefront size={28} className="text-rb-textMuted/70" />
        </div>
        <div className="text-lg font-semibold text-rb-text mb-1">Shelves are empty</div>
        <div className="text-sm text-rb-textMuted max-w-md mx-auto">
          The staff hasn't stocked anything yet. Come back later or order
          from someone on shift.
        </div>
      </div>
    </div>
  );
}
