// Customer-facing offline shop. Lua opens it with the live stock payload;
// buys round-trip through customerShopBuy and the list refreshes via
// customerShopRefresh.

import { useEffect, useState } from 'react';
import { fetchNui } from '../bridge';
import { Icon, OutlineButton, PrimaryButton, Segmented, Stepper } from '../controls';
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

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[760px] max-w-[94vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`} style={{ height: 'min(600px, 90vh)' }}>
        {/* Header */}
        <div className="h-[56px] px-5 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          <Icon name="store" className="w-[18px] h-[18px] text-white" />
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-white leading-tight truncate">
              {payload.shopLabel || payload.businessLabel}
            </div>
            <div className="text-[11px] text-[#909296] leading-tight truncate">{payload.businessLabel}</div>
          </div>
          <Segmented
            value={payType}
            onChange={(v) => setPayType(v as 'cash' | 'bank')}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'bank', label: 'Bank' },
            ]}
          />
          <div
            onClick={close}
            className="grid place-items-center w-8 h-8 rounded-[8px] text-[#909296] hover:text-white hover:bg-[#2c2e33] cursor-pointer"
          >
            <Icon name="close" />
          </div>
        </div>

        {/* Items */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {payload.items.length === 0 ? (
            <div className="h-full grid place-items-center text-center">
              <div>
                <div className="text-[14px] font-semibold text-[#c1c2c5] mb-1">Shelves are empty</div>
                <div className="text-[12px] text-[#909296]">Check back later — staff restock while off shift.</div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {payload.items.map((item) => (
                <div key={item.bId} className="rounded-[8px] border border-[#373a40] bg-[#25262b] p-3">
                  <div className="flex items-center gap-3">
                    {item.image ? (
                      <img src={item.image} className="w-11 h-11 object-contain rounded-[6px]" draggable={false} />
                    ) : (
                      <ItemImage name={String(item.bId)} size={44} />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-medium text-[#c1c2c5] truncate">{item.label}</div>
                      <div className="text-[12px] text-[#909296]">
                        <span className="text-white font-semibold tabular-nums">${item.price}</span>
                        {' · '}
                        {item.stock} in stock
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Stepper
                      value={counts[item.bId] ?? 1}
                      min={1}
                      max={Math.max(1, item.stock)}
                      onChange={(v) => setCounts((c) => ({ ...c, [item.bId]: v }))}
                    />
                    <PrimaryButton small className="flex-1" disabled={busy || item.stock < 1} onClick={() => buy(item)}>
                      Buy — ${item.price * (counts[item.bId] ?? 1)}
                    </PrimaryButton>
                  </div>
                  {flash && flash.bId === item.bId && (
                    <div className={`nexdev-fade-in mt-1.5 text-[11.5px] font-medium ${flash.ok ? 'text-[#909296]' : 'text-red-400'}`}>
                      {flash.text}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#141517] border-t border-[#2c2e33] flex items-center shrink-0">
          <span className="text-[11px] text-[#5c5f66]">Paying with {payType}. ESC to close.</span>
          <OutlineButton muted small className="ml-auto" onClick={refresh}>
            <Icon name="reset" className="w-3.5 h-3.5" /> Refresh
          </OutlineButton>
        </div>
      </div>
    </div>
  );
}
