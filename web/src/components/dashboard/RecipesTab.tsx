import { useState } from 'react';
import {
  HiOutlinePlus,
  HiOutlineBeaker,
  HiOutlineTrash,
  HiOutlinePencilSquare,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlineClock,
  HiOutlineMapPin,
} from 'react-icons/hi2';
import { useDashboardAction } from '../BusinessDashboard';
import { ItemSelectField, ItemMultiField, ItemImage, useLineTargets } from '../ItemPicker';
import type { DashboardPayload, PrepRecipe, PrepStation } from '../../types';

// Per-station prep recipes. Each station shows a card with its current
// recipes; "Add recipe" reveals an inline form; rows have edit + delete.
// Items are picked from the curated registry (no typed item codes), and
// hovering a station card draws a 3D line to it in the world so the boss can
// tell which crafting area each card belongs to.

export default function RecipesTab({ payload }: { payload: DashboardPayload }) {
  const [hovered, setHovered] = useState<number | null>(null);

  useLineTargets(
    payload.prepStations
      .filter((s) => s.coords)
      .map((s) => ({ ...s.coords!, active: s.dbId === hovered })),
  );

  if (payload.prepStations.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center px-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
            <HiOutlineBeaker size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-bold text-rb-text mb-1">No prep stations configured</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            Add a Crafting / Prep station via <span className="font-mono text-rb-text">/setupbusiness</span> before
            you can define recipes here.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5 space-y-5">
      {payload.prepStations.map((station) => (
        <StationCard
          key={station.dbId}
          payload={payload}
          station={station}
          onHover={(on) => setHovered(on ? station.dbId : null)}
        />
      ))}
    </div>
  );
}

function StationCard({
  payload,
  station,
  onHover,
}: {
  payload: DashboardPayload;
  station: PrepStation;
  onHover: (on: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <div
      className="rounded-xl border border-rb-border bg-rb-surface/60 overflow-hidden transition-colors hover:border-rb-primary/40"
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <div className="px-4 py-3 border-b border-rb-border/60 flex items-center gap-3">
        <div className="grid place-items-center w-9 h-9 rounded-lg bg-rb-primary/15 border border-rb-primary/40">
          <HiOutlineBeaker size={16} className="text-rb-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">Station</div>
          <div className="text-base font-bold text-rb-text truncate">{station.label}</div>
        </div>
        {station.coords && (
          <span className="text-[10px] text-rb-textMuted inline-flex items-center gap-1">
            <HiOutlineMapPin size={11} /> hover to locate
          </span>
        )}
        <span className="text-[10px] tracking-wide text-rb-textMuted font-semibold px-2 py-0.5 rounded-full border border-rb-border bg-rb-surfaceAlt">
          {station.items.length} {station.items.length === 1 ? 'recipe' : 'recipes'}
        </span>
        <button
          onClick={() => setAdding((v) => !v)}
          className="px-2.5 py-1.5 rounded-md text-xs font-bold bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon inline-flex items-center gap-1.5"
        >
          <HiOutlinePlus size={12} /> Add
        </button>
      </div>

      <div className="p-3 space-y-2">
        {adding && (
          <RecipeForm
            payload={payload}
            station={station}
            mode="add"
            onCancel={() => setAdding(false)}
            onDone={() => setAdding(false)}
          />
        )}
        {station.items.length === 0 && !adding && (
          <div className="text-xs text-rb-textMuted px-2 py-3">No recipes yet.</div>
        )}
        {station.items.map((r, idx) => (
          <RecipeRow key={idx} payload={payload} station={station} recipe={r} idx={idx + 1} />
        ))}
      </div>
    </div>
  );
}

function RecipeRow({
  payload,
  station,
  recipe,
  idx,
}: {
  payload: DashboardPayload;
  station: PrepStation;
  recipe: PrepRecipe;
  idx: number;
}) {
  const action = useDashboardAction();
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  if (editing) {
    return (
      <RecipeForm
        payload={payload}
        station={station}
        mode="edit"
        idx={idx}
        recipe={recipe}
        onCancel={() => setEditing(false)}
        onDone={() => setEditing(false)}
      />
    );
  }

  const ingredients = Object.entries(recipe.ingredients ?? {});

  return (
    <div className="px-3 py-2 rounded-lg border border-rb-border bg-rb-surfaceAlt/50 flex items-center gap-3">
      <span className="grid place-items-center w-6 h-6 rounded-md bg-rb-surface border border-rb-border text-rb-textMuted text-[11px] font-bold tabular-nums">
        {idx}
      </span>
      <ItemImage name={recipe.name} size={30} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-rb-text flex items-center gap-1.5">
          {recipe.name}
          <span className="text-rb-textMuted font-normal">× {recipe.count}</span>
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          {ingredients.length === 0 ? (
            <span className="text-[11px] text-rb-textMuted">No ingredients</span>
          ) : (
            ingredients.map(([name, qty]) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 pl-0.5 pr-1.5 rounded bg-rb-surface border border-rb-border/60 text-[10.5px] text-rb-textMuted"
              >
                <ItemImage name={name} size={14} />
                {name} × {qty}
              </span>
            ))
          )}
        </div>
      </div>
      <div className="text-[11px] text-rb-textMuted inline-flex items-center gap-1">
        <HiOutlineClock size={11} /> {recipe.duration}ms
      </div>
      <button
        onClick={() => setEditing(true)}
        className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-text border border-rb-border inline-flex items-center gap-1"
      >
        <HiOutlinePencilSquare size={12} /> Edit
      </button>
      {!confirmDel ? (
        <button
          onClick={() => setConfirmDel(true)}
          className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border inline-flex items-center gap-1"
        >
          <HiOutlineTrash size={12} />
        </button>
      ) : (
        <div className="flex items-center gap-1">
          <button
            onClick={() => setConfirmDel(false)}
            className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted border border-rb-border"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              action({ type: 'deletePrepRecipe', payload: { stationDbId: station.dbId, idx } });
              setConfirmDel(false);
            }}
            className="px-2 py-1.5 rounded-md text-xs bg-rb-danger text-white font-bold inline-flex items-center gap-1"
          >
            <HiOutlineTrash size={12} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function RecipeForm({
  payload,
  station,
  mode,
  recipe,
  idx,
  onCancel,
  onDone,
}: {
  payload: DashboardPayload;
  station: PrepStation;
  mode: 'add' | 'edit';
  recipe?: PrepRecipe;
  idx?: number;
  onCancel: () => void;
  onDone: () => void;
}) {
  const action = useDashboardAction();
  const [name, setName] = useState(recipe?.name ?? '');
  const [ings, setIngs] = useState<Record<string, number>>(recipe?.ingredients ?? {});
  const [count, setCount] = useState(recipe?.count ?? 1);
  const [duration, setDuration] = useState(recipe?.duration ?? 5000);

  const valid = name.trim() && Object.keys(ings).length > 0;

  function submit() {
    if (!valid) return;
    // The server still consumes the "item:qty,item:qty" string — build it
    // from the picker selection so no Lua changes are needed.
    const ingredientString = Object.entries(ings)
      .map(([k, v]) => `${k}:${v}`)
      .join(', ');
    action({
      type: mode === 'add' ? 'addPrepRecipe' : 'editPrepRecipe',
      payload: {
        stationDbId: station.dbId,
        idx,
        name,
        ingredients: ingredientString,
        count,
        duration,
      },
    });
    onDone();
  }

  return (
    <div className="p-3 rounded-lg border border-rb-primary/40 bg-rb-primary/5">
      <div className="grid grid-cols-12 gap-2">
        <label className="col-span-6 block">
          <div className="text-[10px] tracking-wide text-rb-textMuted font-bold mb-1">Output item</div>
          <ItemSelectField
            items={payload.ingredients}
            value={name}
            title="Pick the output item"
            onChange={setName}
          />
        </label>
        <label className="col-span-3 block">
          <div className="text-[10px] tracking-wide text-rb-textMuted font-bold mb-1">Count</div>
          <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} className="rb-input-sm w-full" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[10px] tracking-wide text-rb-textMuted font-bold mb-1">Duration (ms)</div>
          <input type="number" min={100} max={60000} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="rb-input-sm w-full" />
        </label>
        <label className="col-span-12 block">
          <div className="text-[10px] tracking-wide text-rb-textMuted font-bold mb-1">Ingredients</div>
          <ItemMultiField
            items={payload.ingredients}
            value={ings}
            allowDecimal
            title="Pick ingredients"
            onChange={setIngs}
          />
        </label>
      </div>
      <div className="flex items-center gap-2 mt-3">
        <button onClick={onCancel} className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-rb-surfaceAlt text-rb-textMuted inline-flex items-center justify-center gap-1.5">
          <HiOutlineXMark size={14} /> Cancel
        </button>
        <button
          onClick={submit}
          disabled={!valid}
          className={[
            'flex-1 px-3 py-2 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5',
            valid
              ? 'bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon'
              : 'bg-rb-surfaceAlt text-rb-textMuted cursor-not-allowed',
          ].join(' ')}
        >
          <HiOutlineCheck size={14} /> {mode === 'add' ? 'Add recipe' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}
