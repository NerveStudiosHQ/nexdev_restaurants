// Standalone craft bench — modeled on nexdev_drugcreator's craft grid.
// Cards show the recipe, live have/need ingredient counts (red when short),
// a quantity stepper capped at what's craftable, and an inline progress bar
// that runs for the recipe duration while the server executes the craft.

import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchNui } from '../bridge';
import { Icon, OutlineButton, PrimaryButton, Stepper } from '../controls';
import { ItemImage } from './ItemPicker';
import type { CraftEntry, CraftPayload } from '../types';

export default function CraftPanel({
  payload: initial,
  visible,
  onClose,
}: {
  payload: CraftPayload;
  visible: boolean;
  onClose: () => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>(initial.counts ?? {});
  const [busyIndex, setBusyIndex] = useState<number | null>(null);

  useEffect(() => setCounts(initial.counts ?? {}), [initial]);

  function close() {
    if (busyIndex !== null) return; // don't abandon a running craft
    onClose();
    fetchNui('craftClose', {});
  }

  useEffect(() => {
    function onEscape() {
      close();
    }
    window.addEventListener('nexdev-craft-escape', onEscape);
    return () => window.removeEventListener('nexdev-craft-escape', onEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyIndex]);

  async function refreshCounts() {
    const names = Array.from(
      new Set(initial.entries.flatMap((e) => e.ingredients.map((i) => i.name))),
    );
    const res = await fetchNui<{ counts: Record<string, number> }>('craftCounts', { names });
    if (res?.counts) setCounts(res.counts);
  }

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[860px] max-w-[94vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}
        style={{ height: 'min(620px, 90vh)' }}
      >
        {/* Header */}
        <div className="h-[56px] px-5 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          <Icon name="flask" className="w-[18px] h-[18px] text-white" />
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-white leading-tight truncate">{initial.label}</div>
            <div className="text-[11px] text-[#909296] leading-tight">
              {initial.entries.length} recipe{initial.entries.length === 1 ? '' : 's'}
            </div>
          </div>
          <OutlineButton muted small onClick={refreshCounts}>
            <Icon name="reset" className="w-3.5 h-3.5" /> Refresh
          </OutlineButton>
          <div
            onClick={close}
            className={`grid place-items-center w-8 h-8 rounded-[8px] cursor-pointer ${
              busyIndex !== null
                ? 'text-[#5c5f66] cursor-not-allowed'
                : 'text-[#909296] hover:text-white hover:bg-[#2c2e33]'
            }`}
          >
            <Icon name="close" />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {initial.entries.length === 0 ? (
            <div className="h-full grid place-items-center text-center">
              <div>
                <Icon name="flask" className="w-8 h-8 text-[#373a40] mx-auto mb-3" />
                <div className="text-[13px] text-[#909296]">Nothing to craft here yet.</div>
                <div className="text-[12px] text-[#5c5f66]">
                  Recipes are managed from /managebusiness.
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {initial.entries.map((entry) => (
                <CraftCard
                  key={entry.index}
                  entry={entry}
                  counts={counts}
                  busy={busyIndex !== null}
                  isRunning={busyIndex === entry.index}
                  onCraft={async (quantity) => {
                    setBusyIndex(entry.index);
                    const res = await fetchNui<{ ok: boolean; error?: string }>('craftItem', {
                      index: entry.index,
                      quantity,
                    });
                    setBusyIndex(null);
                    await refreshCounts();
                    return res ?? { ok: false, error: 'No response' };
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CraftCard({
  entry,
  counts,
  busy,
  isRunning,
  onCraft,
}: {
  entry: CraftEntry;
  counts: Record<string, number>;
  busy: boolean;
  isRunning: boolean;
  onCraft: (quantity: number) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [quantity, setQuantity] = useState(1);
  const [progress, setProgress] = useState(0);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Max craftable from the consumable ingredients (tools only need presence).
  const maxCraftable = useMemo(() => {
    let max = 99;
    for (const ing of entry.ingredients) {
      const have = counts[ing.name] ?? 0;
      if (ing.tool) {
        if (have < 1) return 0;
      } else {
        max = Math.min(max, Math.floor(have / ing.need));
      }
    }
    return Math.max(0, Math.min(max, 25));
  }, [entry.ingredients, counts]);

  useEffect(() => {
    setQuantity((q) => Math.max(1, Math.min(q, Math.max(1, maxCraftable))));
  }, [maxCraftable]);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  async function craft() {
    if (busy || maxCraftable < 1) return;
    setFlash(null);
    setProgress(0);

    // Animate the same duration the server waits.
    const total = Math.min(entry.duration * quantity, 120000);
    const startedAt = Date.now();
    timer.current = setInterval(() => {
      setProgress(Math.min(1, (Date.now() - startedAt) / total));
    }, 50);

    const res = await onCraft(quantity);

    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setProgress(0);
    setFlash({
      ok: res.ok,
      text: res.ok ? `Crafted ${entry.count * quantity}× ${entry.label}` : res.error ?? 'Craft failed',
    });
    setTimeout(() => setFlash(null), 2600);
  }

  return (
    <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] p-3 flex flex-col">
      <div className="flex items-center gap-3">
        {entry.imageUrl ? (
          <img src={entry.imageUrl} className="w-11 h-11 object-contain rounded-[6px]" draggable={false} />
        ) : (
          <ItemImage name={entry.output} size={44} />
        )}
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-medium text-[#c1c2c5] truncate">{entry.label}</div>
          <div className="text-[11px] text-[#909296]">
            makes {entry.count} · {(entry.duration / 1000).toFixed(1)}s
          </div>
        </div>
        <span
          className={`h-[20px] px-2 inline-flex items-center rounded-full border text-[11px] font-semibold ${
            maxCraftable > 0
              ? 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10'
              : 'text-[#909296] border-[#373a40] bg-[#141517]'
          }`}
        >
          max {maxCraftable}
        </span>
      </div>

      {/* Ingredients */}
      <div className="mt-2.5 space-y-1">
        {entry.ingredients.map((ing) => {
          const have = counts[ing.name] ?? 0;
          const needTotal = ing.tool ? 1 : ing.need * quantity;
          const short = have < needTotal;
          return (
            <div key={ing.name} className="flex items-center gap-2 text-[12px]">
              <ItemImage name={ing.name} size={18} />
              <span className={`flex-1 truncate ${short ? 'text-red-400' : 'text-[#c1c2c5]'}`}>
                {ing.label}
                {ing.tool && <span className="text-[#5c5f66]"> (tool)</span>}
              </span>
              <span className={`tabular-nums ${short ? 'text-red-400' : 'text-[#909296]'}`}>
                {have}/{ing.tool ? 1 : needTotal}
              </span>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="mt-3 flex items-center gap-2">
        <Stepper value={quantity} min={1} max={Math.max(1, maxCraftable)} onChange={setQuantity} />
        <div className="relative flex-1">
          <PrimaryButton
            small
            className="w-full"
            disabled={busy || maxCraftable < 1}
            onClick={craft}
          >
            {isRunning ? 'Crafting…' : `Craft${quantity > 1 ? ` ×${quantity}` : ''}`}
          </PrimaryButton>
          {isRunning && (
            <div className="absolute -bottom-[6px] left-0 right-0 h-[3px] rounded-full bg-[#141517] overflow-hidden">
              <div
                className="h-full bg-white transition-[width] duration-75"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}
        </div>
      </div>
      {flash && (
        <div className={`nexdev-fade-in mt-2 text-[11.5px] font-medium ${flash.ok ? 'text-[#909296]' : 'text-red-400'}`}>
          {flash.text}
        </div>
      )}
    </div>
  );
}
