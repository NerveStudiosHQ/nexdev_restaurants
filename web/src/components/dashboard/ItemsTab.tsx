import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HiOutlinePlus,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlineTrash,
  HiOutlinePhoto,
  HiOutlineSparkles,
  HiOutlineFire,
  HiOutlineWrenchScrewdriver,
  HiOutlineBeaker,
  HiOutlineCake,
  HiOutlineCubeTransparent,
} from 'react-icons/hi2';
import { useDashboardAction } from '../BusinessDashboard';
import { ItemSelectField } from '../ItemPicker';
import type {
  BusinessItem,
  DashboardPayload,
  MenuTypeEntry,
} from '../../types';

const CATEGORY_ICON: Record<string, any> = {
  main: HiOutlineFire,
  side: HiOutlineCubeTransparent,
  drink: HiOutlineBeaker,
  dessert: HiOutlineCake,
};

const CATEGORY_LABEL: Record<string, string> = {
  main: 'Main', side: 'Side', drink: 'Drink', dessert: 'Dessert',
};

export default function ItemsTab({ payload }: { payload: DashboardPayload }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [showInactive, setShowInactive] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  // Snap selection to a still-existing item if the payload mutates (delete /
  // server refresh).
  useEffect(() => {
    if (selectedId != null && !payload.items.find((i) => i.id === selectedId)) {
      setSelectedId(null);
    }
  }, [payload.items, selectedId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payload.items
      .filter((i) => category === 'all' || i.type === category)
      .filter((i) => showInactive || i.inuse === 1)
      .filter((i) =>
        !q
          ? true
          : i.label.toLowerCase().includes(q) ||
            (i.description ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [payload.items, search, category, showInactive]);

  const selected = selectedId != null ? payload.items.find((i) => i.id === selectedId) ?? null : null;

  const categories = ['all', ...payload.menuTypes.map((m) => m.value)];

  return (
    <div className="flex-1 min-h-0 flex">
      {/* Grid pane */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Toolbar */}
        <div className="shrink-0 px-5 py-3 border-b border-rb-border/60 flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[220px] inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus-within:border-rb-primary/60 focus-within:shadow-neonSoft">
            <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items…"
              className="flex-1 bg-transparent outline-none text-sm text-rb-text placeholder:text-rb-textMuted/60"
            />
            {search && (
              <button onClick={() => setSearch('')} className="text-rb-textMuted hover:text-rb-text">
                <HiOutlineXMark size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {categories.map((c) => {
              const active = category === c;
              const label = c === 'all' ? 'All' : CATEGORY_LABEL[c] ?? c;
              return (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={[
                    'px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-all duration-150',
                    active
                      ? 'bg-rb-primary/20 border-rb-primary/60 text-rb-text shadow-neonSoft'
                      : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted hover:text-rb-text',
                  ].join(' ')}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowInactive((v) => !v)}
            className={[
              'px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-all duration-150',
              showInactive
                ? 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted'
                : 'bg-rb-primary/20 border-rb-primary/60 text-rb-text',
            ].join(' ')}
            title={showInactive ? 'Hiding nothing' : 'Active items only'}
          >
            {showInactive ? 'Show all' : 'Active only'}
          </button>

          <button
            onClick={() => { setCreating(true); setSelectedId(null); }}
            className="ml-auto px-3 py-1.5 rounded-md text-xs font-bold bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon inline-flex items-center gap-1.5"
          >
            <HiOutlinePlus size={14} /> New item
          </button>
        </div>

        {/* Grid */}
        <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <EmptyState
              hasItems={payload.items.length > 0}
              onCreate={() => setCreating(true)}
            />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
              {filtered.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  active={selectedId === item.id}
                  onClick={() => { setSelectedId(item.id); setCreating(false); }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Drawer */}
      {selected && (
        <ItemDrawer
          item={selected}
          payload={payload}
          onClose={() => setSelectedId(null)}
        />
      )}
      {creating && (
        <CreateDrawer
          payload={payload}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

function ItemCard({ item, active, onClick }: { item: BusinessItem; active: boolean; onClick: () => void }) {
  const CatIcon = CATEGORY_ICON[item.type] ?? HiOutlineSparkles;
  const inUse = item.inuse === 1;
  const stationsSet = Array.isArray(item.station) && item.station.length > 0;
  const recipeSet = item.recipe && Object.keys(item.recipe).length > 0;
  const completeness =
    (inUse ? 1 : 0) + (stationsSet ? 1 : 0) + (recipeSet ? 1 : 0) + (item.emote ? 1 : 0);
  // 0..4 -> color ramp from danger to success
  const ringColor =
    completeness >= 4 ? 'var(--rb-success)' :
    completeness >= 2 ? 'var(--rb-warning)' :
    'var(--rb-danger)';

  return (
    <button
      onClick={onClick}
      className={[
        'group relative text-left rounded-xl overflow-hidden border transition-all duration-200 bg-rb-surface/70',
        active
          ? 'border-rb-primary/70 shadow-neonSoft -translate-y-0.5'
          : 'border-rb-border hover:border-rb-primary/40 hover:-translate-y-0.5',
      ].join(' ')}
      style={{ boxShadow: active ? undefined : `inset 0 0 0 1px transparent` }}
    >
      {/* Tiny status pip on the corner — flat dot, no gradient wedge. */}
      <span
        className="absolute top-2 right-2 w-2 h-2 rounded-full pointer-events-none"
        style={{ backgroundColor: ringColor }}
      />

      <div className="relative aspect-[5/4] bg-rb-surfaceAlt border-b border-rb-border/60 grid place-items-center overflow-hidden">
        {item.url ? (
          <img
            src={item.url}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <HiOutlinePhoto size={32} className="text-rb-textMuted/40" />
        )}

        {/* Bottom gradient scrim for legibility */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-rb-bg/80 via-rb-bg/30 to-transparent pointer-events-none" />

        {/* Category chip */}
        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] tracking-wide font-bold bg-rb-bg/80 border border-rb-border text-rb-textMuted">
          <CatIcon size={9} />
          {CATEGORY_LABEL[item.type] ?? item.type}
        </span>

        {/* Status dot */}
        <span
          className={[
            'absolute top-1.5 right-1.5 grid place-items-center w-5 h-5 rounded-full border',
            inUse
              ? 'bg-rb-success/25 border-rb-success/60 text-rb-success'
              : 'bg-rb-bg/80 border-rb-border text-rb-textMuted/70',
          ].join(' ')}
          title={inUse ? 'Active' : 'Hidden'}
        >
          {inUse && <span className="w-1.5 h-1.5 rounded-full bg-rb-success shadow-[0_0_6px_var(--rb-success)]" />}
          {!inUse && <span className="w-1.5 h-1.5 rounded-full bg-rb-textMuted/60" />}
        </span>

        {/* Floating price chip */}
        <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-rb-bg/85 border border-rb-primary/40 shadow-neonSoft">
          <span className="text-rb-primary font-bold tabular-nums text-sm">${item.price ?? 0}</span>
        </div>

        {/* Hover hint */}
        <div className="absolute bottom-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-[9px] tracking-wide font-bold text-rb-text bg-rb-primary/80 px-2 py-0.5 rounded-md">
            Edit ›
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="px-2.5 py-2">
        <div className="text-sm font-semibold text-rb-text truncate">{item.label}</div>
        {/* Completeness segmented bar — 4 segments for inUse / station / recipe / emote */}
        <div className="mt-1.5 flex items-center gap-1">
          <Seg ok={inUse}        label="Listed"  />
          <Seg ok={stationsSet}  label="Station" />
          <Seg ok={!!recipeSet}  label="Recipe"  />
          <Seg ok={!!item.emote} label="Emote"   />
        </div>
      </div>
    </button>
  );
}

function Seg({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div
      title={`${label}: ${ok ? 'set' : 'missing'}`}
      className={[
        'flex-1 h-1 rounded-full transition-all',
        ok ? 'bg-rb-success' : 'bg-rb-surfaceAlt',
      ].join(' ')}
      style={ok ? { boxShadow: '0 0 6px rgba(var(--rb-success-rgb), 0.6)' } : undefined}
    />
  );
}

function Dot({ ok, title }: { ok: boolean; title: string }) {
  return (
    <span
      title={title}
      className={[
        'w-1.5 h-1.5 rounded-full',
        ok ? 'bg-rb-success shadow-[0_0_4px_var(--rb-success)]' : 'bg-rb-border',
      ].join(' ')}
    />
  );
}

function EmptyState({ hasItems, onCreate }: { hasItems: boolean; onCreate: () => void }) {
  return (
    <div className="h-full grid place-items-center text-center px-6">
      <div>
        <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
          <HiOutlineSparkles size={28} className="text-rb-primary" />
        </div>
        <div className="text-lg font-bold text-rb-text mb-1">
          {hasItems ? 'No items match' : 'No items yet'}
        </div>
        <div className="text-sm text-rb-textMuted mb-4">
          {hasItems
            ? 'Adjust the filters or search to find what you need.'
            : 'Create your first menu item to get started.'}
        </div>
        {!hasItems && (
          <button
            onClick={onCreate}
            className="px-4 py-2 rounded-lg bg-rb-gradient text-white font-semibold shadow-neonSoft hover:shadow-neon inline-flex items-center gap-2 text-sm"
          >
            <HiOutlinePlus size={14} /> Create your first item
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Side drawer — full inline editor
// ---------------------------------------------------------------------------

function ItemDrawer({
  item,
  payload,
  onClose,
}: {
  item: BusinessItem;
  payload: DashboardPayload;
  onClose: () => void;
}) {
  const action = useDashboardAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Editable scratch copies; we push back to the server on blur / explicit save.
  const [name, setName] = useState(item.label);
  const [desc, setDesc] = useState(item.description ?? '');
  const [image, setImage] = useState(item.url ?? '');
  const [price, setPrice] = useState<number>(item.price ?? 0);
  const [nutrition, setNutrition] = useState<string>(
    item.nutrition_amount != null ? String(item.nutrition_amount) : ''
  );
  const [alcohol, setAlcohol] = useState<string>(
    item.alcohol_amount != null ? String(item.alcohol_amount) : ''
  );

  // Pull state from the latest payload whenever the item changes.
  useEffect(() => {
    setName(item.label);
    setDesc(item.description ?? '');
    setImage(item.url ?? '');
    setPrice(item.price ?? 0);
    setNutrition(item.nutrition_amount != null ? String(item.nutrition_amount) : '');
    setAlcohol(item.alcohol_amount != null ? String(item.alcohol_amount) : '');
    setConfirmDelete(false);
  }, [item.id]);

  const menuType = payload.menuTypes.find((m) => m.value === item.type);
  const isDrink = item.type === 'drink';

  // Stations that match this item's category. The same logic the Lua does:
  // 'food' stations for non-drinks, 'drink' for drinks. 'both' covers either.
  const availableStations = payload.stations.filter((s) =>
    s.type.includes(isDrink ? 'drink' : 'food'),
  );

  const saveBasics = useCallback(() => {
    action({ type: 'editItem', payload: { id: item.id, name, desc, image } });
  }, [action, item.id, name, desc, image]);

  const setPriceAction = useCallback((p: number) => {
    if (p === item.price) return;
    action({ type: 'setPrice', payload: { id: item.id, price: p } });
  }, [action, item.id, item.price]);

  function toggleInUse() {
    action({ type: 'toggleAvailability', payload: { id: item.id } });
  }

  function toggleStation(value: any) {
    const current = Array.isArray(item.station) ? [...item.station] : [];
    const has = current.some((s) => String(s) === String(value));
    const next = has
      ? current.filter((s) => String(s) !== String(value))
      : [...current, value];
    action({ type: 'setStation', payload: { id: item.id, stations: next } });
  }

  function setEmote(value: string) {
    action({ type: 'setEmote', payload: { id: item.id, emote: value } });
  }

  function setNutritionField() {
    const raw = nutrition.trim();
    const newVal = raw === '' ? null : Number(raw);
    if (newVal !== null && !Number.isFinite(newVal)) return;
    if (newVal === (item.nutrition_amount ?? null)) return;
    action({ type: 'setNutrition', payload: { id: item.id, amount: newVal } });
  }

  function setAlcoholField() {
    const raw = alcohol.trim();
    const newVal = raw === '' ? null : Number(raw);
    if (newVal !== null && !Number.isFinite(newVal)) return;
    if (newVal === (item.alcohol_amount ?? null)) return;
    action({ type: 'setAlcohol', payload: { id: item.id, amount: newVal } });
  }

  function deleteItem() {
    action({ type: 'deleteItem', payload: { id: item.id } });
    onClose();
  }

  return (
    <aside className="w-[420px] shrink-0 border-l border-rb-border/60 bg-rb-bg/40 flex flex-col animate-rb-fade">
      {/* Drawer header */}
      <div className="shrink-0 px-4 py-3 border-b border-rb-border/60 flex items-center gap-3">
        <div className="w-14 h-14 shrink-0 rounded-lg bg-rb-surfaceAlt border border-rb-border overflow-hidden grid place-items-center">
          {item.url ? (
            <img src={item.url} alt="" className="w-full h-full object-cover" />
          ) : (
            <HiOutlinePhoto size={20} className="text-rb-textMuted/50" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">
            Editing
          </div>
          <div className="text-base font-bold text-rb-text truncate">{item.label}</div>
        </div>
        <button
          onClick={onClose}
          className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger"
        >
          <HiOutlineXMark size={16} />
        </button>
      </div>

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-4 space-y-5">
        {/* Status / quick controls */}
        <section>
          <SectionTitle>Status</SectionTitle>
          <div
            className="w-full px-3 py-2.5 rounded-lg border inline-flex items-center justify-between gap-3 transition-colors"
            style={{
              background: item.inuse === 1
                ? 'rgba(var(--rb-success-rgb), 0.10)'
                : 'rgba(255, 255, 255, 0.025)',
              borderColor: item.inuse === 1
                ? 'rgba(var(--rb-success-rgb), 0.4)'
                : 'rgba(255, 255, 255, 0.08)',
            }}
          >
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-rb-text">
                {item.inuse === 1 ? 'Available on the menu' : 'Hidden from menu'}
              </div>
              <div className="text-[11px] text-rb-textMuted leading-snug">
                {item.inuse === 1
                  ? 'Customers can order this item.'
                  : 'This item is paused — toggle on to put it back on the menu.'}
              </div>
            </div>
            <Switch value={item.inuse === 1} onChange={() => toggleInUse()} />
          </div>
        </section>

        {/* Basics — name/desc/image autosave on blur */}
        <section>
          <SectionTitle hint="Saved automatically on blur.">Basics</SectionTitle>
          <Field label="Name">
            <input
              className="rb-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={saveBasics}
            />
          </Field>
          <Field label="Description">
            <input
              className="rb-input"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              onBlur={saveBasics}
            />
          </Field>
          <Field label="Image URL">
            <input
              className="rb-input font-mono text-[12px]"
              value={image}
              onChange={(e) => setImage(e.target.value)}
              onBlur={saveBasics}
              placeholder="https://…"
            />
          </Field>
          <Field label="Price">
            <input
              type="number"
              className="rb-input tabular-nums"
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              onBlur={() => setPriceAction(price)}
              min={0}
            />
          </Field>
        </section>

        {/* Stations */}
        <section>
          <SectionTitle hint="Tap to toggle which prep stations this item can be made at.">
            Stations
          </SectionTitle>
          {availableStations.length === 0 ? (
            <p className="text-xs text-rb-textMuted">
              No {isDrink ? 'drink' : 'food'} stations configured. Set them up via /setupbusiness.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {availableStations.map((s) => {
                const has = Array.isArray(item.station) && item.station.some((x) => String(x) === String(s.value));
                return (
                  <button
                    key={String(s.value)}
                    onClick={() => toggleStation(s.value)}
                    className={[
                      'px-2.5 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-all',
                      has
                        ? 'bg-rb-primary/20 border-rb-primary/60 text-rb-text shadow-neonSoft'
                        : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted hover:text-rb-text',
                    ].join(' ')}
                  >
                    <HiOutlineWrenchScrewdriver size={11} />
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Emote */}
        <section>
          <SectionTitle>Consumption emote</SectionTitle>
          <select
            value={item.emote ?? ''}
            onChange={(e) => setEmote(e.target.value)}
            className="rb-input"
          >
            <option value="" disabled>Select…</option>
            {payload.emotes.map((e) => (
              <option key={e.value} value={e.value}>{e.label}</option>
            ))}
          </select>
        </section>

        {/* Recipe */}
        <section>
          <RecipeEditor item={item} menuType={menuType} payload={payload} />
        </section>

        {/* Nutrition + alcohol */}
        <section>
          <SectionTitle hint="Leave blank to auto-calculate from recipe ingredients.">
            {isDrink ? 'Thirst' : 'Hunger'} amount
          </SectionTitle>
          <div className="flex items-center gap-2">
            <input
              type="number"
              className="rb-input flex-1"
              value={nutrition}
              onChange={(e) => setNutrition(e.target.value)}
              onBlur={setNutritionField}
              min={0}
              max={100}
              placeholder="auto"
            />
            {item.nutrition_amount != null && (
              <button
                onClick={() => { setNutrition(''); action({ type: 'setNutrition', payload: { id: item.id, amount: null } }); }}
                className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border"
              >
                Clear
              </button>
            )}
          </div>
        </section>

        <section>
          <SectionTitle hint="Override the recipe's alcohol. Blank = use recipe ingredients.">
            Alcohol amount
          </SectionTitle>
          <div className="flex items-center gap-2">
            <input
              type="number"
              className="rb-input flex-1"
              value={alcohol}
              onChange={(e) => setAlcohol(e.target.value)}
              onBlur={setAlcoholField}
              min={0}
              max={100}
              placeholder="0"
            />
            {item.alcohol_amount != null && (
              <button
                onClick={() => { setAlcohol(''); action({ type: 'setAlcohol', payload: { id: item.id, amount: null } }); }}
                className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border"
              >
                Clear
              </button>
            )}
          </div>
        </section>

        {/* Danger zone */}
        <section className="pt-2 border-t border-rb-border/40">
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="w-full px-3 py-2 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 border border-rb-border hover:border-rb-danger/60 text-rb-textMuted hover:text-rb-danger inline-flex items-center justify-center gap-2 text-sm font-semibold transition-all"
            >
              <HiOutlineTrash size={14} /> Delete item
            </button>
          ) : (
            <div className="space-y-2">
              <div className="text-sm text-rb-text font-semibold">Delete this item permanently?</div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-rb-surfaceAlt text-rb-text border border-rb-border"
                >
                  Cancel
                </button>
                <button
                  onClick={deleteItem}
                  className="flex-1 px-3 py-2 rounded-lg text-sm font-bold bg-rb-danger text-white inline-flex items-center justify-center gap-2"
                >
                  <HiOutlineTrash size={14} /> Confirm delete
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <style>{`
        .rb-input {
          width: 100%;
          padding: 0.55rem 0.75rem;
          border-radius: 0.5rem;
          background: var(--rb-surface-alt);
          border: 1px solid var(--rb-border);
          color: var(--rb-text);
          font-size: 0.875rem;
          outline: none;
          transition: box-shadow 120ms, border-color 120ms;
        }
        .rb-input:focus {
          border-color: rgba(var(--rb-primary-rgb), 0.6);
          box-shadow: 0 0 16px -4px var(--rb-primary);
        }
      `}</style>
    </aside>
  );
}

// Shared switch with rock-solid box-model — same chrome ON and OFF, no
// border-only-on-OFF (which previously caused the thumb to jump 1 px between
// states). 20 px thumb + 4 px gutter × 2 + 20 px travel = 48 px track width.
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
      className="relative shrink-0 w-12 h-7 rounded-full transition-colors duration-200"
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
          transform: value ? 'translateX(20px)' : 'translateX(0)',
          boxShadow: '0 2px 4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
        }}
      />
    </button>
  );
}

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-2">
      <div className="text-[10px] tracking-wider font-bold text-rb-textMuted/80">{children}</div>
      {hint && <div className="text-[11px] text-rb-textMuted mt-0.5">{hint}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block mb-2.5">
      <div className="text-[11px] text-rb-textMuted mb-1">{label}</div>
      {children}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Recipe editor — N ingredient slots based on MenuTypes[item.type]
// ---------------------------------------------------------------------------

function RecipeEditor({
  item,
  menuType,
  payload,
}: {
  item: BusinessItem;
  menuType: MenuTypeEntry | undefined;
  payload: DashboardPayload;
}) {
  const action = useDashboardAction();
  const slotCount = menuType?.amount ?? 0;
  const ingredientPool = payload.ingredients.filter(
    (i) => i.type === (item.type === 'drink' ? 'drink' : 'food'),
  );

  // Flatten current recipe { ingredient: count } into per-slot array.
  const initial = useMemo(() => {
    const slots: string[] = Array(slotCount).fill('');
    let idx = 0;
    const rec = item.recipe;
    if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
      for (const [name, qty] of Object.entries(rec as Record<string, number>)) {
        for (let i = 0; i < qty && idx < slotCount; i++) {
          slots[idx++] = name;
        }
      }
    }
    return slots;
  }, [item.id, item.recipe, slotCount]);

  const [slots, setSlots] = useState<string[]>(initial);
  // Reset when the underlying recipe changes (post-save refresh).
  useEffect(() => { setSlots(initial); }, [initial]);

  if (slotCount === 0) {
    return (
      <>
        <SectionTitle>Recipe</SectionTitle>
        <p className="text-xs text-rb-textMuted">
          No recipe slots configured for the <b>{item.type}</b> category. Set
          one via /setupbusiness ⟶ MenuTypes.
        </p>
      </>
    );
  }

  const dirty = slots.join('|') !== initial.join('|');

  function saveRecipe() {
    // Send as an ordered array of ingredient names (empty string = no ingredient).
    // Lua expects an array indexed 1..N matching the slots.
    action({ type: 'setRecipe', payload: { id: item.id, recipe: slots } });
  }

  function clearRecipe() {
    const empty = Array(slotCount).fill('');
    setSlots(empty);
    action({ type: 'setRecipe', payload: { id: item.id, recipe: empty } });
  }

  return (
    <>
      <SectionTitle hint={`${slotCount} slot${slotCount === 1 ? '' : 's'} for this category.`}>
        Recipe
      </SectionTitle>
      <div className="space-y-1.5">
        {slots.map((slot, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="grid place-items-center w-6 h-6 rounded-md bg-rb-surfaceAlt border border-rb-border text-rb-textMuted text-[11px] font-bold tabular-nums shrink-0">
              {i + 1}
            </span>
            <div className="flex-1 min-w-0">
              <ItemSelectField
                items={ingredientPool}
                value={slot}
                placeholder="— No ingredient —"
                title={`Slot ${i + 1} ingredient`}
                onChange={(name) => {
                  const next = slots.slice();
                  next[i] = name;
                  setSlots(next);
                }}
              />
            </div>
            {slot && (
              <button
                onClick={() => {
                  const next = slots.slice();
                  next[i] = '';
                  setSlots(next);
                }}
                className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt border border-rb-border text-rb-textMuted hover:text-rb-danger shrink-0"
                title="Clear slot"
              >
                <HiOutlineXMark size={13} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={saveRecipe}
          disabled={!dirty}
          className={[
            'flex-1 px-3 py-2 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-all',
            dirty
              ? 'bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon'
              : 'bg-rb-surfaceAlt text-rb-textMuted cursor-not-allowed',
          ].join(' ')}
        >
          <HiOutlineCheck size={14} /> Save recipe
        </button>
        <button
          onClick={clearRecipe}
          className="px-3 py-2 rounded-lg text-xs font-semibold bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-text border border-rb-border"
        >
          Clear
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Create drawer — minimal-required-fields form (matches server's CreatItem
// callback). After creation the user can fill in the rest in the edit drawer.
// ---------------------------------------------------------------------------

function CreateDrawer({
  payload,
  onClose,
}: {
  payload: DashboardPayload;
  onClose: () => void;
}) {
  const action = useDashboardAction();
  const firstType = payload.menuTypes[0]?.value ?? 'main';
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [image, setImage] = useState('');
  const [type, setType] = useState<string>(firstType);
  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);

  const valid = name.trim() && desc.trim() && image.trim() && type;

  function create() {
    if (!valid) return;
    action({ type: 'createItem', payload: { name, desc, image, type } });
    onClose();
  }

  return (
    <aside className="w-[420px] shrink-0 border-l border-rb-border/60 bg-rb-bg/40 flex flex-col animate-rb-fade">
      <div className="shrink-0 px-4 py-3 border-b border-rb-border/60 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg grid place-items-center bg-rb-primary/15 border border-rb-primary/40 shadow-neonSoft">
          <HiOutlinePlus size={16} className="text-rb-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">
            New item
          </div>
          <div className="text-base font-bold text-rb-text">Create a menu item</div>
        </div>
        <button
          onClick={onClose}
          className="grid place-items-center w-7 h-7 rounded-md bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger"
        >
          <HiOutlineXMark size={16} />
        </button>
      </div>

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-4 space-y-3">
        <Field label="Name">
          <input ref={nameRef} className="rb-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Big Mac" />
        </Field>
        <Field label="Description">
          <input className="rb-input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Two all-beef patties…" />
        </Field>
        <Field label="Image URL">
          <input
            className="rb-input font-mono text-[12px]"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            placeholder="https://…"
          />
          {image && (
            <div className="mt-2 rounded-lg overflow-hidden border border-rb-border max-h-40 grid place-items-center bg-rb-surfaceAlt">
              <img src={image} alt="" className="max-h-40 object-contain" />
            </div>
          )}
        </Field>
        <Field label="Category">
          <select className="rb-input" value={type} onChange={(e) => setType(e.target.value)}>
            {payload.menuTypes.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </Field>

        <p className="text-[11px] text-rb-textMuted mt-2">
          After creation you can set the price, recipe, station, emote, and
          hunger/alcohol values from the item editor.
        </p>
      </div>

      <div className="shrink-0 px-4 py-3 border-t border-rb-border/60 flex items-center gap-2">
        <button onClick={onClose} className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-rb-surfaceAlt text-rb-textMuted">
          Cancel
        </button>
        <button
          onClick={create}
          disabled={!valid}
          className={[
            'flex-1 px-3 py-2 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2',
            valid
              ? 'bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon'
              : 'bg-rb-surfaceAlt text-rb-textMuted cursor-not-allowed',
          ].join(' ')}
        >
          <HiOutlinePlus size={14} /> Create
        </button>
      </div>

      <style>{`
        .rb-input {
          width: 100%;
          padding: 0.55rem 0.75rem;
          border-radius: 0.5rem;
          background: var(--rb-surface-alt);
          border: 1px solid var(--rb-border);
          color: var(--rb-text);
          font-size: 0.875rem;
          outline: none;
          transition: box-shadow 120ms, border-color 120ms;
        }
        .rb-input:focus {
          border-color: rgba(var(--rb-primary-rgb), 0.6);
          box-shadow: 0 0 16px -4px var(--rb-primary);
        }
      `}</style>
    </aside>
  );
}
