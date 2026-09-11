// Standalone craft bench — modeled on nexdev_drugcreator's craft grid.
// Cards show the recipe, live have/need ingredient counts (red when short),
// a quantity stepper capped at what's craftable, and an inline progress bar
// that runs for the recipe duration while the server executes the craft.

import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchNui } from '../bridge';
import { OutlineButton, PrimaryButton, Stepper } from '../controls';
import { EmptyState, KeyHint, Shell, TextButton } from '../shell';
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
    <Shell
      visible={visible}
      kicker="Prep station"
      title={initial.label}
      subtitle={`${initial.entries.length} recipe${initial.entries.length === 1 ? '' : 's'} available here`}
      width={1180}
      height={800}
      fit
      actions={<TextButton label="Refresh" title="Recount ingredients" onClick={refreshCounts} />}
      onClose={busyIndex === null ? close : undefined}
      footerHint={
        <span className="flex items-center flex-wrap">
          <KeyHint keys="Esc">{busyIndex === null ? 'Leave station' : 'Locked while crafting'}</KeyHint>
          <span className="text-[13px] text-ink-faint">
            Ingredient counts read your inventory live — red means you are short.
          </span>
        </span>
      }
    >
      {initial.entries.length === 0 ? (
        <EmptyState
          title="Nothing to craft here yet"
          hint="Recipes for this station are added from the business console (/managebusiness)."
        />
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
    </Shell>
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
    <div className="rounded-[8px] border border-nx-300 bg-nx-500 p-3 flex flex-col">
      <div className="flex items-center gap-3">
        {entry.imageUrl ? (
          <img src={entry.imageUrl} className="w-11 h-11 object-contain rounded-[6px]" draggable={false} />
        ) : (
          <ItemImage name={entry.output} size={44} />
        )}
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold text-ink truncate">{entry.label}</div>
          <div className="text-[13px] text-ink-dim">
            makes {entry.count} · {(entry.duration / 1000).toFixed(1)}s
          </div>
        </div>
        <span
          className={`h-[20px] px-2 inline-flex items-center rounded-full border text-[13px] font-bold ${
            maxCraftable > 0
              ? 'text-ok border-ok/35 bg-ok/12'
              : 'text-ink-dim border-nx-300 bg-nx-800'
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
            <div key={ing.name} className="flex items-center gap-2 text-[13.5px]">
              <ItemImage name={ing.name} size={18} />
              <span className={`flex-1 truncate ${short ? 'text-bad' : 'text-ink'}`}>
                {ing.label}
                {ing.tool && <span className="text-ink-faint"> (tool)</span>}
              </span>
              <span className={`tabular-nums ${short ? 'text-bad' : 'text-ink-dim'}`}>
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
            <div className="absolute -bottom-[6px] left-0 right-0 h-[3px] rounded-full bg-nx-800 overflow-hidden">
              <div
                className="h-full bg-acc transition-[width] duration-75"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}
        </div>
      </div>
      {flash && (
        <div className={`nexdev-fade-in mt-2 text-[13px] font-semibold ${flash.ok ? 'text-ink-dim' : 'text-bad'}`}>
          {flash.text}
        </div>
      )}
    </div>
  );
}
