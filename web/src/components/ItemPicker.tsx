// ===========================================================================
// Item picker — the "no more typing item codes" UI.
//
// Every place the script used to ask for a free-typed ox_inventory item name
// (prep-recipe outputs, prep-recipe ingredients, menu-item recipe slots) now
// opens this picker instead. The pool is the curated allowed-item registry
// (install/items.lua seed + in-game admin additions), delivered through the
// payload's `ingredients` array — players can only ever pick from that list.
//
// Item art resolves from the resource's own images/ folder first and falls
// back to ox_inventory's web images, so anything the server's inventory
// already renders shows the same icon here.
// ===========================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlinePlus,
  HiOutlineMinus,
  HiOutlineCube,
} from 'react-icons/hi2';
import { fetchNui, RESOURCE_NAME } from '../bridge';
import type { IngredientOption } from '../types';

// ---------------------------------------------------------------------------
// Item image with graceful fallback: local images/ → ox_inventory → initial.
// ---------------------------------------------------------------------------

function imageCandidates(name: string): string[] {
  return [
    `nui://${RESOURCE_NAME}/images/${name}.png`,
    `nui://ox_inventory/web/images/${name}.png`,
  ];
}

export function ItemImage({
  name,
  size = 40,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const [stage, setStage] = useState(0);
  const candidates = useMemo(() => imageCandidates(name), [name]);
  useEffect(() => setStage(0), [name]);

  if (stage >= candidates.length) {
    return (
      <span
        className={`grid place-items-center rounded-md bg-rb-surfaceAlt border border-rb-border text-rb-textMuted shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        <HiOutlineCube size={Math.max(12, size * 0.45)} />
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
// 3D line targets — streams the world positions the current view refers to
// (prep stations, placed points) to client/lines.lua, which draws a line
// from the player to each one. `active` marks the highlighted target.
// ---------------------------------------------------------------------------

export interface LineTarget {
  x: number;
  y: number;
  z: number;
  active?: boolean;
}

export function useLineTargets(points: LineTarget[] | null) {
  // Serialize for a cheap deep-equality dependency; the arrays are tiny.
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
  const allowDecimal = quantities && !!props.allowDecimal;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [selection, setSelection] = useState<Record<string, number>>(
    quantities ? { ...(props.initial ?? {}) } : {},
  );
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  // Swallow Escape before the parent panels' close cascades see it.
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
    // De-dup by item name — the pool can carry one entry per foodType.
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
      const cur = next[name] ?? 0;
      const step = 1;
      const v = Math.max(0, Math.round((cur + delta * step) * 100) / 100);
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
    if (selection[it.name]) bump(it.name, 0 - selection[it.name]);
    else setSelection((prev) => ({ ...prev, [it.name]: 1 }));
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center rb-modal-bg pointer-events-auto animate-rb-fade">
      <div className="w-[720px] max-w-[94vw] h-[560px] max-h-[90vh] rb-glass rounded-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 border-b border-rb-border/70 flex items-center gap-3 shrink-0">
          <div className="text-sm font-bold text-rb-text">{title ?? 'Pick an item'}</div>
          <div className="text-[11px] text-rb-textMuted">
            {filtered.length} item{filtered.length === 1 ? '' : 's'}
          </div>
          <button
            onClick={onClose}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-8 h-8 ml-auto"
          >
            <HiOutlineXMark size={16} />
          </button>
        </div>

        {/* Search + category filter */}
        <div className="px-4 py-2.5 border-b border-rb-border/50 flex items-center gap-2 shrink-0">
          <div className="rb-glass-input flex items-center gap-2 !py-1.5 flex-1">
            <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted shrink-0" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items…"
              className="flex-1 bg-transparent outline-none text-[13px] text-rb-text placeholder:text-rb-textMuted/60"
            />
            {query && (
              <button onClick={() => setQuery('')} className="text-rb-textMuted hover:text-rb-text">
                <HiOutlineXMark size={13} />
              </button>
            )}
          </div>
          {categories.length > 2 && (
            <div className="flex items-center gap-1">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={[
                    'px-2.5 py-1.5 rounded-md text-[11px] font-semibold capitalize border transition-colors',
                    category === c
                      ? 'bg-rb-primary/15 text-rb-text border-rb-primary/40'
                      : 'bg-rb-surfaceAlt text-rb-textMuted border-rb-border hover:text-rb-text',
                  ].join(' ')}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Grid */}
        <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-3">
          {filtered.length === 0 ? (
            <div className="h-full grid place-items-center text-center">
              <div>
                <div className="text-sm font-semibold text-rb-text mb-1">No items match</div>
                <div className="text-[11px] text-rb-textMuted max-w-xs">
                  The item list is curated by your server admins — ask them to add
                  more via <span className="font-mono text-rb-text">/businessadmin</span>.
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
                    className={[
                      'rounded-xl border p-2.5 cursor-pointer transition-colors select-none',
                      picked
                        ? 'border-rb-primary/60 bg-rb-primary/10'
                        : 'border-rb-border/60 bg-rb-surfaceAlt/50 hover:border-rb-primary/35 hover:bg-rb-surfaceAlt/90',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2.5">
                      <ItemImage name={it.name} size={38} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[12.5px] font-semibold text-rb-text truncate">{it.label}</div>
                        <div className="text-[10px] font-mono text-rb-textMuted truncate">{it.name}</div>
                      </div>
                      {picked && (
                        <span className="grid place-items-center w-5 h-5 rounded-full bg-rb-primary text-[10px]">
                          <HiOutlineCheck size={11} style={{ color: 'var(--rb-on-primary, #fff)' }} />
                        </span>
                      )}
                    </div>

                    {picked && (
                      <div
                        className="mt-2 flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => bump(it.name, -1)}
                          className="grid place-items-center w-6 h-6 rounded-md bg-rb-surface border border-rb-border text-rb-textMuted hover:text-rb-text"
                        >
                          <HiOutlineMinus size={11} />
                        </button>
                        <input
                          value={String(qty)}
                          onChange={(e) => setQty(it.name, e.target.value)}
                          inputMode="decimal"
                          className="rb-input-sm !w-14 text-center tabular-nums"
                        />
                        <button
                          onClick={() => bump(it.name, 1)}
                          className="grid place-items-center w-6 h-6 rounded-md bg-rb-surface border border-rb-border text-rb-textMuted hover:text-rb-text"
                        >
                          <HiOutlinePlus size={11} />
                        </button>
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
          <div className="px-4 py-3 border-t border-rb-border/70 flex items-center gap-3 shrink-0">
            <div className="text-[12px] text-rb-textMuted">
              {selectedCount === 0
                ? 'Click items to add them, then set quantities.'
                : `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`}
            </div>
            <button onClick={onClose} className="rb-glass-btn rb-glass-btn-ghost ml-auto">
              Cancel
            </button>
            <button
              onClick={() => {
                (props as QuantityPickerProps).onConfirm(selection);
                onClose();
              }}
              disabled={selectedCount === 0}
              className="rb-glass-btn"
              style={{ opacity: selectedCount === 0 ? 0.45 : 1 }}
            >
              <HiOutlineCheck size={13} /> Confirm
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Field-style wrappers — drop-in replacements for the old free-text inputs.
// ---------------------------------------------------------------------------

/** Single item select — renders the current pick (icon + label) and opens the
    picker on click. */
export function ItemSelectField({
  items,
  value,
  placeholder = 'Pick an item…',
  title,
  onChange,
}: {
  items: IngredientOption[];
  value: string;
  placeholder?: string;
  title?: string;
  onChange: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = items.find((i) => i.name === value);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rb-glass-input flex items-center gap-2 w-full text-left hover:border-rb-primary/40"
      >
        {value ? (
          <>
            <ItemImage name={value} size={22} />
            <span className="flex-1 min-w-0 truncate text-[13px] text-rb-text">
              {current?.label ?? value}
            </span>
            <span className="text-[10px] font-mono text-rb-textMuted truncate">{value}</span>
          </>
        ) : (
          <span className="flex-1 text-[13px] text-rb-textMuted/70">{placeholder}</span>
        )}
      </button>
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

/** Multi item + quantity select — shows the current selection as chips and
    opens the picker in quantities mode. */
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
        className="rb-glass-input flex items-center flex-wrap gap-1.5 w-full cursor-pointer hover:border-rb-primary/40 min-h-[38px]"
      >
        {entries.length === 0 ? (
          <span className="text-[13px] text-rb-textMuted/70">Pick ingredients…</span>
        ) : (
          entries.map(([name, qty]) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-md bg-rb-surfaceAlt border border-rb-border text-[11.5px] text-rb-text"
            >
              <ItemImage name={name} size={16} />
              {items.find((i) => i.name === name)?.label ?? name}
              <span className="text-rb-textMuted tabular-nums">× {qty}</span>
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
