// Customer-facing offline shop, drawn on the console shell so the storefront
// matches the terminal staff use behind the counter. Lua opens it with the live
// stock payload; buys round-trip through customerShopBuy and the list refreshes
// via customerShopRefresh.

import { useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import { PrimaryButton, Segmented, Stepper } from '../controls';
import { EmptyState, KeyHint, Shell, TextButton } from '../shell';
import { ItemImage } from './ItemPicker';
import type { CustomerShopItem, CustomerShopPayload } from '../types';

export default function CustomerShop({
  payload: initial,
  visible,
  onClose,
}: {
  payload: CustomerShopPayload;
  visible: boolean;
  onClose: () => void;
}) {
  const [payload, setPayload] = useState(initial);
  const [payType, setPayType] = useState<'cash' | 'bank'>('cash');
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [query, setQuery] = useState('');
  const [flash, setFlash] = useState<{ bId: number; ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPayload(initial), [initial]);

  function close() {
    onClose();
    fetchNui('customerShopClose', {});
  }

  useEffect(() => {
    function onEscape() {
      close();
    }
    window.addEventListener('nexdev-shop-escape', onEscape);
    return () => window.removeEventListener('nexdev-shop-escape', onEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    const res = await fetchNui<{ ok: boolean; payload?: CustomerShopPayload }>('customerShopRefresh', {
      business: payload.business,
    });
    if (res?.ok && res.payload) setPayload(res.payload);
  }

  async function buy(item: CustomerShopItem) {
    if (busy) return;
    setBusy(true);
    const count = counts[item.bId] ?? 1;
    const res = await fetchNui<{ ok: boolean; error?: string }>('customerShopBuy', {
      business: payload.business,
      bId: item.bId,
      count,
      mType: payType,
    });
    setBusy(false);
    setFlash({
      bId: item.bId,
      ok: !!res?.ok,
      text: res?.ok ? `Bought ${count}× ${item.label}` : res?.error ?? 'Purchase failed',
    });
    setTimeout(() => setFlash(null), 2500);
    if (res?.ok) refresh();
  }

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return payload.items;
    return payload.items.filter((i) => i.label.toLowerCase().includes(q));
  }, [payload.items, query]);

  const inStock = payload.items.filter((i) => i.stock > 0).length;

  return (
    <Shell
      visible={visible}
      kicker="Storefront"
      title={payload.shopLabel || payload.businessLabel}
      subtitle={`${payload.businessLabel} · ${inStock} of ${payload.items.length} lines in stock`}
      width={1180}
      height={800}
      fit
      status={
        <Segmented
          value={payType}
          onChange={(v) => setPayType(v as 'cash' | 'bank')}
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'bank', label: 'Card' },
          ]}
        />
      }
      actions={<TextButton label="Refresh" title="Refresh stock" onClick={refresh} />}
      onClose={close}
      footerHint={
        <span className="flex items-center flex-wrap">
          <KeyHint keys="Esc">Leave</KeyHint>
          <span className="text-[13px] text-ink-faint">
            Paying with <span className="text-acc font-bold">{payType === 'cash' ? 'cash' : 'card'}</span>. Stock
            is whatever staff left on the shelves.
          </span>
        </span>
      }
    >
      {payload.items.length === 0 ? (
        <EmptyState
          title="Shelves are empty"
          hint="Nothing is stocked right now — staff restock the shelf inventory while they're off shift."
        />
      ) : (
        <>
          {payload.items.length > 8 && (
            <div className="mb-4 flex items-center gap-2.5 h-10 px-3.5 rounded-[10px] bg-nx-500 border border-nx-300 focus-within:border-acc/60 transition-colors"><input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the shelves…"
                className="flex-1 bg-transparent text-[15px] text-ink"
              />
            </div>
          )}

          {items.length === 0 ? (
            <EmptyState title="Nothing matches that" hint="Try a shorter search." />
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {items.map((item) => {
                const qty = counts[item.bId] ?? 1;
                const out = item.stock < 1;
                return (
                  <div
                    key={item.bId}
                    className={`nx-tile rounded-[12px] p-3.5 ${out ? 'is-disabled' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      {item.image ? (
                        <img
                          src={item.image}
                          className="w-12 h-12 object-contain rounded-[9px] bg-nx-700 border border-nx-300/60"
                          draggable={false}
                        />
                      ) : (
                        <ItemImage name={String(item.bId)} size={48} />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] font-bold text-white truncate">{item.label}</div>
                        <div className="text-[13.5px] text-ink-dim mt-0.5">
                          <span className="text-acc font-bold tabular-nums text-[14.5px]">${item.price}</span>
                          <span className="mx-1.5 text-ink-faint">·</span>
                          {out ? (
                            <span className="text-bad font-semibold">Out of stock</span>
                          ) : (
                            <span className="tabular-nums">{item.stock} left</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <Stepper
                        value={qty}
                        min={1}
                        max={Math.max(1, item.stock)}
                        onChange={(v) => setCounts((c) => ({ ...c, [item.bId]: v }))}
                      />
                      <PrimaryButton small className="flex-1" disabled={busy || out} onClick={() => buy(item)}>
                        Buy ${item.price * qty}
                      </PrimaryButton>
                    </div>

                    {flash && flash.bId === item.bId && (
                      <div
                        className={`nexdev-fade-in mt-2 text-[13px] font-semibold ${
                          flash.ok ? 'text-ok' : 'text-bad'
                        }`}
                      >
                        {flash.text}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
