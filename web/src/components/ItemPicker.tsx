// ===========================================================================
// Item picker — the "no more typing item codes" UI.
//
// Every place that used to ask for a free-typed ox_inventory item name opens
// this picker instead. The pool is the curated allowed-item registry
// (install/items.lua seed + in-game admin additions); players can only ever
// pick from that list. Item art resolves from the resource's own images/
// folder first, then ox_inventory's web images.
// ===========================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchNui, RESOURCE_NAME } from '../bridge';
import { Icon, OutlineButton, PrimaryButton } from '../controls';
import type { IngredientOption } from '../types';

// ---------------------------------------------------------------------------
// Item image with graceful fallback: local images/ → ox_inventory → cube.
// ---------------------------------------------------------------------------

export function ItemImage({
  name,
  size = 40,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const candidates = useMemo(
    () => [
      // Dev preview: vite.config.ts serves the resource's images/ folder at
      // /images, since nui:// URLs resolve to nothing in a browser tab.
      ...(import.meta.env.DEV ? [`/images/${name}.png`] : []),
      `nui://${RESOURCE_NAME}/images/${name}.png`,
      `nui://ox_inventory/web/images/${name}.png`,
    ],
    [name],
  );
  const [stage, setStage] = useState(0);
  useEffect(() => setStage(0), [name]);

  if (stage >= candidates.length) {
    return (
      <span
        className={`grid place-items-center rounded-[6px] bg-[#25262b] border border-[#373a40] text-[#5c5f66] shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        <Icon name="box" className="w-1/2 h-1/2" />
      </span>
    );
  }
  return (
    <img
      src={candidates[stage]}
      onError={() => setStage((s) => s + 1)}
      alt={name}
      className={`object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

// ---------------------------------------------------------------------------
// 3D line targets — streams world positions to client/lines.lua, which draws
// a line from the player to each one; `active` marks the highlighted target.
// ---------------------------------------------------------------------------

export interface LineTarget {
  x: number;
  y: number;
  z: number;
  active?: boolean;
}

export function useLineTargets(points: LineTarget[] | null) {
  const key = JSON.stringify(points ?? []);
  useEffect(() => {
    fetchNui('setLineTargets', { points: points ?? [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    return () => {
      fetchNui('setLineTargets', { points: [] });
    };
  }, []);
}

// Pull a drawable coordinate out of a business point's data blob. Vectors
// cross the NUI boundary as {x,y,z(,w)} tables; zones carry a corner array.
export function pointCoords(data: Record<string, any> | undefined): LineTarget | null {
  if (!data) return null;
  const c = data.coords ?? data.pos ?? (Array.isArray(data.points) ? data.points[0] : null);
  if (!c || typeof c.x !== 'number' || typeof c.y !== 'number' || typeof c.z !== 'number') return null;
  return { x: c.x, y: c.y, z: c.z };
}

// ---------------------------------------------------------------------------
// The picker modal.
// ---------------------------------------------------------------------------

interface PickerBaseProps {
  items: IngredientOption[];
  title?: string;
  onClose: () => void;
}

interface SinglePickerProps extends PickerBaseProps {
  mode: 'single';
  onPick: (item: IngredientOption) => void;
}

interface QuantityPickerProps extends PickerBaseProps {
  mode: 'quantities';
  initial?: Record<string, number>;
  allowDecimal?: boolean;
  onConfirm: (selection: Record<string, number>) => void;
}

type ItemPickerProps = SinglePickerProps | QuantityPickerProps;

export default function ItemPicker(props: ItemPickerProps) {
  const { items, title, onClose } = props;
  const quantities = props.mode === 'quantities';
  const allowDecimal = quantities && !!(props as QuantityPickerProps).allowDecimal;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selection, setSelection] = useState<Record<string, number>>(
    quantities ? { ...((props as QuantityPickerProps).initial ?? {}) } : {},
  );
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  // Swallow Escape before parent panels' close cascades see it.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) set.add(it.type || 'other');
    return ['all', ...Array.from(set).sort()];
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seen = new Set<string>();
    const out: IngredientOption[] = [];
    for (const it of items) {
      if (seen.has(it.name)) continue;
      if (category !== 'all' && (it.type || 'other') !== category) continue;
      if (q && !it.name.toLowerCase().includes(q) && !it.label.toLowerCase().includes(q)) continue;
      seen.add(it.name);
      out.push(it);
    }
    return out;
  }, [items, query, category]);

  const selectedCount = Object.keys(selection).length;

  function bump(name: string, delta: number) {
    setSelection((prev) => {
      const next = { ...prev };
      const v = Math.max(0, Math.round(((next[name] ?? 0) + delta) * 100) / 100);
      if (v <= 0) delete next[name];
      else next[name] = v;
      return next;
    });
  }

  function setQty(name: string, raw: string) {
    const v = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
    setSelection((prev) => {
      const next = { ...prev };
      if (!Number.isFinite(v) || v <= 0) delete next[name];
      else next[name] = Math.round(v * 100) / 100;
      return next;
    });
  }

  function cardClicked(it: IngredientOption) {
    if (props.mode === 'single') {
      props.onPick(it);
      onClose();
      return;
    }
    if (selection[it.name]) bump(it.name, -selection[it.name]);
    else setSelection((prev) => ({ ...prev, [it.name]: 1 }));
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center pointer-events-auto">
      <div className="nexdev-panel-in w-[720px] max-w-[94vw] h-[560px] max-h-[90vh] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="h-[52px] px-4 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          <span className="text-[14px] font-semibold text-white">{title ?? 'Pick an item'}</span>
          <span className="text-[12px] text-[#909296]">
            {filtered.length} item{filtered.length === 1 ? '' : 's'}
          </span>
          <div
            onClick={onClose}
            className="ml-auto grid place-items-center w-8 h-8 rounded-[8px] text-[#909296] hover:text-white hover:bg-[#2c2e33] cursor-pointer"
          >
            <Icon name="close" />
          </div>
        </div>

        {/* Search + category chips */}
        <div className="px-4 py-2.5 border-b border-[#2c2e33] flex items-center gap-2 shrink-0">
          <div className="flex-1 h-9 px-3 bg-[#141517] border border-[#373a40] rounded-[8px] flex items-center gap-2">
            <Icon name="search" className="w-3.5 h-3.5 text-[#5c5f66]" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items…"
              className="flex-1 bg-transparent text-[13px] text-[#c1c2c5]"
            />
            {query && (
              <span onClick={() => setQuery('')} className="cursor-pointer text-[#5c5f66] hover:text-white">
                <Icon name="close" className="w-3 h-3" />
              </span>
            )}
          </div>
          {categories.length > 2 &&
            categories.map((c) => (
              <div
                key={c}
                onClick={() => setCategory(c)}
                className={`h-8 px-3 inline-flex items-center rounded-[8px] text-[12px] font-medium capitalize cursor-pointer transition-colors ${
                  category === c
                    ? 'bg-white text-black'
                    : 'bg-[#25262b] border border-[#373a40] text-[#909296] hover:text-[#c1c2c5]'
                }`}
              >
                {c}
              </div>
            ))}
        </div>

        {/* Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div className="h-full grid place-items-center text-center">
              <div>
                <div className="text-[14px] font-semibold text-[#c1c2c5] mb-1">No items match</div>
                <div className="text-[12px] text-[#909296] max-w-xs">
                  The item list is curated by your server admins — they can add more
                  via <span className="font-mono text-[#c1c2c5]">/businessadmin</span>.
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {filtered.map((it) => {
                const qty = selection[it.name];
                const picked = quantities && qty != null;
                return (
                  <div
                    key={it.name}
                    onClick={() => cardClicked(it)}
                    className={`rounded-[8px] border p-2.5 cursor-pointer transition-colors select-none ${
                      picked
                        ? 'border-white/60 bg-[#2c2e33]'
                        : 'border-[#373a40] bg-[#25262b] hover:bg-[#2c2e33] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ItemImage name={it.name} size={36} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[12.5px] font-medium text-[#c1c2c5] truncate">{it.label}</div>
                        <div className="text-[10px] font-mono text-[#5c5f66] truncate">{it.name}</div>
                      </div>
                      {picked && (
                        <span className="grid place-items-center w-5 h-5 rounded-full bg-white text-black">
                          <Icon name="check" className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    {picked && (
                      <div className="mt-2 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <span
                          onClick={() => bump(it.name, -1)}
                          className="grid place-items-center w-6 h-6 rounded-[6px] bg-[#141517] border border-[#373a40] text-[#909296] hover:text-white cursor-pointer"
                        >
                          <Icon name="minus" className="w-3 h-3" />
                        </span>
                        <input
                          value={String(qty)}
                          onChange={(e) => setQty(it.name, e.target.value)}
                          inputMode="decimal"
                          className="w-14 h-6 px-1 text-center tabular-nums bg-[#141517] border border-[#373a40] rounded-[6px] text-[12px] text-[#c1c2c5]"
                        />
                        <span
                          onClick={() => bump(it.name, 1)}
                          className="grid place-items-center w-6 h-6 rounded-[6px] bg-[#141517] border border-[#373a40] text-[#909296] hover:text-white cursor-pointer"
                        >
                          <Icon name="plus" className="w-3 h-3" />
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer (quantities mode) */}
        {quantities && (
          <div className="px-4 py-3 bg-[#141517] border-t border-[#2c2e33] flex items-center gap-3 shrink-0">
            <span className="text-[12px] text-[#909296]">
              {selectedCount === 0
                ? 'Click items to add them, then set quantities.'
                : `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`}
            </span>
            <OutlineButton muted small className="ml-auto" onClick={onClose}>
              Cancel
            </OutlineButton>
            <PrimaryButton
              small
              disabled={selectedCount === 0}
              onClick={() => {
                (props as QuantityPickerProps).onConfirm(selection);
                onClose();
              }}
            >
              <Icon name="check" className="w-3.5 h-3.5" /> Confirm
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Field-style wrappers — drop-in replacements for free-text item inputs.
// ---------------------------------------------------------------------------

export function ItemSelectField({
  items,
  value,
  placeholder = 'Pick an item…',
  title,
  onChange,
  className = '',
}: {
  items: IngredientOption[];
  value: string;
  placeholder?: string;
  title?: string;
  onChange: (name: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = items.find((i) => i.name === value);

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className={`h-9 px-2.5 bg-[#25262b] border border-[#373a40] rounded-[8px] flex items-center gap-2 cursor-pointer hover:border-white/40 transition-colors ${className || 'w-full'}`}
      >
        {value ? (
          <>
            <ItemImage name={value} size={22} />
            <span className="flex-1 min-w-0 truncate text-[13px] text-[#c1c2c5]">
              {current?.label ?? value}
            </span>
            <span className="text-[10px] font-mono text-[#5c5f66] truncate">{value}</span>
          </>
        ) : (
          <span className="flex-1 text-[13px] text-[#5c5f66]">{placeholder}</span>
        )}
        <Icon name="chevronDown" className="w-3.5 h-3.5 text-[#5c5f66]" />
      </div>
      {open && (
        <ItemPicker
          mode="single"
          items={items}
          title={title ?? 'Pick an item'}
          onClose={() => setOpen(false)}
          onPick={(it) => onChange(it.name)}
        />
      )}
    </>
  );
}

export function ItemMultiField({
  items,
  value,
  title,
  allowDecimal,
  onChange,
}: {
  items: IngredientOption[];
  value: Record<string, number>;
  title?: string;
  allowDecimal?: boolean;
  onChange: (sel: Record<string, number>) => void;
}) {
  const [open, setOpen] = useState(false);
  const entries = Object.entries(value);

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className="min-h-[38px] px-2.5 py-1.5 bg-[#25262b] border border-[#373a40] rounded-[8px] flex items-center flex-wrap gap-1.5 cursor-pointer hover:border-white/40 transition-colors"
      >
        {entries.length === 0 ? (
          <span className="text-[13px] text-[#5c5f66]">Pick ingredients…</span>
        ) : (
          entries.map(([name, qty]) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-[6px] bg-[#141517] border border-[#373a40] text-[11.5px] text-[#c1c2c5]"
            >
              <ItemImage name={name} size={16} />
              {items.find((i) => i.name === name)?.label ?? name}
              <span className="text-[#909296] tabular-nums">× {qty}</span>
            </span>
          ))
        )}
      </div>
      {open && (
        <ItemPicker
          mode="quantities"
          items={items}
          title={title ?? 'Pick ingredients'}
          initial={value}
          allowDecimal={allowDecimal}
          onClose={() => setOpen(false)}
          onConfirm={onChange}
        />
      )}
    </>
  );
}
