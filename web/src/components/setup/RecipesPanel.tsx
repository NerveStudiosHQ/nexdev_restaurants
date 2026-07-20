// Prep recipes per station. Inline add / edit / delete forms (no modals).

import { useState } from 'react';
import {
  HiOutlineBeaker,
  HiOutlinePlus,
  HiOutlinePencilSquare,
  HiOutlineTrash,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlineClock,
} from 'react-icons/hi2';
import { useSetupAction } from '../SetupTool';
import type { PrepRecipe, PrepStation, SetupPayload } from '../../types';

export default function RecipesPanel({ payload }: { payload: SetupPayload }) {
  if (payload.prepStations.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center p-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
            <HiOutlineBeaker size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-bold text-rb-text mb-1">No prep stations placed</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            Add a <b>Prep station</b> on the Place tab first — recipes attach to a station, so they need somewhere to live.
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5 space-y-4">
      {payload.prepStations.map((s) => <StationBlock key={s.dbId} station={s} />)}
    </div>
  );
}

function StationBlock({ station }: { station: PrepStation }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="rounded-2xl border border-rb-border bg-rb-surface/60 overflow-hidden">
      <div className="px-4 py-3 border-b border-rb-border/60 flex items-center gap-3">
        <div className="grid place-items-center w-9 h-9 rounded-lg bg-rb-primary/15 border border-rb-primary/40">
          <HiOutlineBeaker size={16} className="text-rb-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-widest text-rb-textMuted/80 font-bold">Prep station</div>
          <div className="text-base font-bold text-rb-text truncate">{station.label}</div>
        </div>
        <span className="text-[10px] tracking-wider text-rb-textMuted font-semibold px-2 py-0.5 rounded-full border border-rb-border bg-rb-surfaceAlt">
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
            station={station}
            mode="add"
            onCancel={() => setAdding(false)}
            onDone={() => setAdding(false)}
          />
        )}
        {!adding && station.items.length === 0 && (
          <div className="px-2 py-3 text-xs text-rb-textMuted">No recipes yet.</div>
        )}
        {station.items.map((r, i) => (
          <RecipeRow key={i} station={station} idx={i + 1} recipe={r} />
        ))}
      </div>
    </div>
  );
}

function RecipeRow({ station, idx, recipe }: { station: PrepStation; idx: number; recipe: PrepRecipe }) {
  const action = useSetupAction();
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  if (editing) {
    return (
      <RecipeForm
        station={station} mode="edit" idx={idx} recipe={recipe}
        onCancel={() => setEditing(false)}
        onDone={() => setEditing(false)}
      />
    );
  }
  const ings = Object.entries(recipe.ingredients ?? {}).map(([k, v]) => `${k}:${v}`).join(', ');
  return (
    <div className="px-3 py-2 rounded-lg border border-rb-border bg-rb-surfaceAlt/50 flex items-center gap-3">
      <span className="grid place-items-center w-6 h-6 rounded-md bg-rb-surface border border-rb-border text-rb-textMuted text-[11px] font-bold tabular-nums">
        {idx}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-rb-text">
          {recipe.name} <span className="text-rb-textMuted font-normal">× {recipe.count}</span>
        </div>
        <div className="text-[11px] text-rb-textMuted truncate">{ings || 'No ingredients'}</div>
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
          className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border"
        >
          <HiOutlineTrash size={12} />
        </button>
      ) : (
        <div className="flex items-center gap-1">
          <button
            onClick={() => setConfirmDel(false)}
            className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted border border-rb-border"
          >Cancel</button>
          <button
            onClick={() => {
              action({ type: 'deletePrepRecipe', payload: { stationDbId: station.dbId, idx } });
              setConfirmDel(false);
            }}
            className="px-2 py-1.5 rounded-md text-xs bg-rb-danger text-white font-bold inline-flex items-center gap-1"
          ><HiOutlineTrash size={12} /> Delete</button>
        </div>
      )}
    </div>
  );
}

function RecipeForm({
  station, mode, recipe, idx, onCancel, onDone,
}: {
  station: PrepStation;
  mode: 'add' | 'edit';
  recipe?: PrepRecipe;
  idx?: number;
  onCancel: () => void;
  onDone: () => void;
}) {
  const action = useSetupAction();
  const [name, setName] = useState(recipe?.name ?? '');
  const [ings, setIngs] = useState(
    recipe?.ingredients
      ? Object.entries(recipe.ingredients).map(([k, v]) => `${k}:${v}`).join(', ')
      : '',
  );
  const [count, setCount] = useState(recipe?.count ?? 1);
  const [duration, setDuration] = useState(recipe?.duration ?? 5000);
  const valid = name.trim() && ings.trim();

  function submit() {
    if (!valid) return;
    const p = { stationDbId: station.dbId, idx, name, ingredients: ings, count, duration };
    action({ type: mode === 'add' ? 'addPrepRecipe' : 'editPrepRecipe', payload: p });
    onDone();
  }

  return (
    <div className="p-3 rounded-lg border border-rb-primary/40 bg-rb-primary/5">
      <div className="grid grid-cols-12 gap-2">
        <label className="col-span-6 block">
          <div className="text-[10px] tracking-wider text-rb-textMuted font-bold mb-1">Output item</div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="cutstrawberry" className="rb-recipe-input w-full" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[10px] tracking-wider text-rb-textMuted font-bold mb-1">Count</div>
          <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} className="rb-recipe-input w-full" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[10px] tracking-wider text-rb-textMuted font-bold mb-1">Duration (ms)</div>
          <input type="number" min={100} max={60000} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="rb-recipe-input w-full" />
        </label>
        <label className="col-span-12 block">
          <div className="text-[10px] tracking-wider text-rb-textMuted font-bold mb-1">
            Ingredients <span className="text-rb-textMuted/70 normal-case font-normal tracking-normal">— format: item:qty, item:qty</span>
          </div>
          <input value={ings} onChange={(e) => setIngs(e.target.value)} placeholder="strawberry:1, kitchenknife:0.01" className="rb-recipe-input w-full font-mono text-[12px]" />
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
      <style>{`
        .rb-recipe-input {
          padding: 0.4rem 0.6rem; border-radius: 0.4rem;
          background: var(--rb-surface-alt);
          border: 1px solid var(--rb-border);
          color: var(--rb-text);
          font-size: 0.8125rem; outline: none;
        }
        .rb-recipe-input:focus {
          border-color: rgba(var(--rb-primary-rgb), 0.6);
          box-shadow: 0 0 12px -4px var(--rb-primary);
        }
      `}</style>
    </div>
  );
}
