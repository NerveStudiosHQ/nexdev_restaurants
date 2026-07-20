import { useState } from 'react';
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePencilSquare,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlineClock,
} from 'react-icons/hi2';
import { useSetupAction, type SetupNav } from '../../SetupTool';
import { ItemSelectField, ItemMultiField, ItemImage } from '../../ItemPicker';
import type { PrepRecipe, PrepStation, SetupPayload } from '../../../types';

interface Props {
  payload: SetupPayload;
  stationDbId: number;
  nav: SetupNav;
}

export default function RecipesStation({ payload, stationDbId }: Props) {
  const station = payload.prepStations.find((s) => s.dbId === stationDbId);
  const [adding, setAdding] = useState(false);
  if (!station) return null;

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-2">
      <div className="px-1 flex items-center justify-between">
        <div className="text-[12px] text-rb-textMuted">
          {station.items.length === 0
            ? 'No recipes yet — add the first one below.'
            : 'Tap a row to edit, or add another recipe.'}
        </div>
        <button
          onClick={() => setAdding((v) => !v)}
          className="rb-glass-btn"
        >
          <HiOutlinePlus size={14} /> {adding ? 'Cancel' : 'Add recipe'}
        </button>
      </div>

      {adding && (
        <Form
          payload={payload}
          stationDbId={station.dbId}
          mode="add"
          onCancel={() => setAdding(false)}
          onDone={() => setAdding(false)}
        />
      )}

      {station.items.map((r, i) => (
        <Row key={i} payload={payload} stationDbId={station.dbId} idx={i + 1} recipe={r} />
      ))}
    </div>
  );
}

function Row({
  payload,
  stationDbId,
  idx,
  recipe,
}: {
  payload: SetupPayload;
  stationDbId: number;
  idx: number;
  recipe: PrepRecipe;
}) {
  const action = useSetupAction();
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  if (editing) {
    return (
      <Form
        payload={payload} stationDbId={stationDbId} mode="edit" idx={idx} recipe={recipe}
        onCancel={() => setEditing(false)}
        onDone={() => setEditing(false)}
      />
    );
  }

  const ings = Object.entries(recipe.ingredients ?? {});
  return (
    <div className="rb-glass-soft rounded-xl px-3 py-2.5 flex items-center gap-3">
      <span
        className="grid place-items-center w-7 h-7 rounded-md text-[12px] font-medium text-rb-textMuted tabular-nums shrink-0"
        style={{ background: 'rgba(var(--rb-surface-rgb), 0.6)', border: '1px solid rgba(255, 255, 255, 0.06)' }}
      >
        {idx}
      </span>
      <ItemImage name={recipe.name} size={28} />
      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-semibold text-rb-text">
          {recipe.name} <span className="text-rb-textMuted font-normal">× {recipe.count}</span>
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          {ings.length === 0 ? (
            <span className="text-[11.5px] text-rb-textMuted">No ingredients</span>
          ) : (
            ings.map(([name, qty]) => (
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
      <div className="text-[11px] text-rb-textMuted inline-flex items-center gap-1 shrink-0">
        <HiOutlineClock size={11} /> {recipe.duration}ms
      </div>
      <button
        onClick={() => setEditing(true)}
        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
        title="Edit"
      >
        <HiOutlinePencilSquare size={12} /> Edit
      </button>
      {!confirmDel ? (
        <button
          onClick={() => setConfirmDel(true)}
          className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2"
          title="Delete"
        >
          <HiOutlineTrash size={12} />
        </button>
      ) : (
        <div className="flex items-center gap-1">
          <button
            onClick={() => setConfirmDel(false)}
            className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              action({ type: 'deletePrepRecipe', payload: { stationDbId, idx } });
              setConfirmDel(false);
            }}
            className="rb-glass-btn rb-glass-btn-danger !py-1.5 !px-2.5 text-[12px]"
          >
            <HiOutlineTrash size={12} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function Form({
  payload, stationDbId, mode, recipe, idx, onCancel, onDone,
}: {
  payload: SetupPayload;
  stationDbId: number;
  mode: 'add' | 'edit';
  recipe?: PrepRecipe;
  idx?: number;
  onCancel: () => void;
  onDone: () => void;
}) {
  const action = useSetupAction();
  const [name, setName] = useState(recipe?.name ?? '');
  const [ings, setIngs] = useState<Record<string, number>>(recipe?.ingredients ?? {});
  const [count, setCount] = useState(recipe?.count ?? 1);
  const [duration, setDuration] = useState(recipe?.duration ?? 5000);
  const valid = name.trim() && Object.keys(ings).length > 0;

  function submit() {
    if (!valid) return;
    // The server consumes the "item:qty,item:qty" string; build it from the
    // picker selection so no Lua changes are needed.
    const ingredientString = Object.entries(ings)
      .map(([k, v]) => `${k}:${v}`)
      .join(', ');
    action({
      type: mode === 'add' ? 'addPrepRecipe' : 'editPrepRecipe',
      payload: { stationDbId, idx, name, ingredients: ingredientString, count, duration },
    });
    onDone();
  }

  return (
    <div className="rb-glass-soft rounded-xl p-3 space-y-2">
      <div className="grid grid-cols-12 gap-2">
        <label className="col-span-6 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Output item</div>
          <ItemSelectField
            items={payload.ingredients}
            value={name}
            title="Pick the output item"
            onChange={setName}
          />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Count</div>
          <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} className="rb-glass-input tabular-nums" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Duration (ms)</div>
          <input type="number" min={100} max={60000} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="rb-glass-input tabular-nums" />
        </label>
        <label className="col-span-12 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Ingredients</div>
          <ItemMultiField
            items={payload.ingredients}
            value={ings}
            allowDecimal
            title="Pick ingredients"
            onChange={setIngs}
          />
        </label>
      </div>
      <div className="flex items-center gap-2 pt-1">
        <button onClick={onCancel} className="rb-glass-btn rb-glass-btn-ghost">
          <HiOutlineXMark size={13} /> Cancel
        </button>
        <button
          onClick={submit}
          disabled={!valid}
          className="rb-glass-btn ml-auto"
          style={{ opacity: valid ? 1 : 0.45, cursor: valid ? 'pointer' : 'not-allowed' }}
        >
          <HiOutlineCheck size={13} /> {mode === 'add' ? 'Add recipe' : 'Save'}
        </button>
      </div>
    </div>
  );
}
