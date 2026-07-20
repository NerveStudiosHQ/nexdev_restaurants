// List every placed point grouped by type. Each row has Edit (opens drawer
// reusing the same FormField spec the Place tab uses) and Delete (inline
// confirm).

import { useMemo, useState } from 'react';
import {
  HiOutlinePencilSquare,
  HiOutlineTrash,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
} from 'react-icons/hi2';
import { useSetupAction } from '../SetupTool';
import { PLACE_ACTIONS, type ActionSpec, type FormField } from './actionSpecs';
import FormDrawer from './FormDrawer';
import type { SetupPayload, SetupPoint } from '../../types';

// Map a placed point's type to the matching Place action spec — same fields,
// same titles, just prefilled with the current data on edit.
function specForPointType(pt: string): ActionSpec | null {
  // Special cases: 'zone' has no Place card; manager/orderPoint match by name.
  if (pt === 'zone') {
    return {
      type: 'editPoint',
      title: 'Zone',
      description: 'Polygon corners stay — only thickness is editable here. Re-walk via the Zone tab to change corners.',
      Icon: () => null,
      category: 'foundation',
      fields: [
        { key: 'thickness', label: 'Thickness (m)', type: 'number', defaultValue: 12, min: 1, max: 50, step: 0.5, required: true },
      ],
    };
  }
  const aliasMap: Record<string, string> = {
    station: 'addStation', stash: 'addStash', crafting: 'addCrafting',
    tray: 'addTray', register: 'addRegister', orderPoint: 'addOrderPoint',
    manager: 'setManager', offlineshop: 'addOfflineShop',
  };
  const lookupType = aliasMap[pt];
  if (!lookupType) return null;
  return PLACE_ACTIONS.find((s) => s.type === (lookupType as any)) ?? null;
}

function pointSummary(p: SetupPoint): string {
  const d = p.data ?? {};
  if (p.point_type === 'zone')        return `${d.points?.length ?? 0} corners · ${d.thickness ?? '?'}m thick`;
  if (p.point_type === 'tray')        return `${d.slots ?? '?'} slots · ${d.weight ?? '?'} weight`;
  if (p.point_type === 'manager')     return `size ${d.size ?? '?'}`;
  if (p.point_type === 'chair')       return 'sit anchor';
  if (p.point_type === 'offlineshop') return `${d.label ?? 'Store'} · ${d.enabled === false ? 'disabled' : 'enabled'}`;
  return d.label ?? d.text ?? '—';
}

const TYPE_LABEL: Record<string, string> = {
  zone: 'Zone',
  station: 'Stations',
  stash: 'Stashes',
  crafting: 'Prep stations',
  tray: 'Trays',
  register: 'Registers',
  orderPoint: 'Order counters',
  chair: 'Chairs',
  manager: 'Manager targets',
  offlineshop: 'Offline shops',
};

const NON_EDITABLE = new Set(['chair']);

export default function PointsTab({ payload }: { payload: SetupPayload }) {
  const action = useSetupAction();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ point: SetupPoint; spec: ActionSpec } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, SetupPoint[]>();
    for (const p of payload.points) {
      const label = pointSummary(p).toLowerCase();
      if (q && !label.includes(q) && !p.point_type.includes(q)) continue;
      const list = map.get(p.point_type) ?? [];
      list.push(p);
      map.set(p.point_type, list);
    }
    return map;
  }, [payload.points, query]);

  if (payload.points.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center p-6">
        <div>
          <div className="text-lg font-bold text-rb-text mb-1">No points placed yet</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            Add gear on the Place tab — they'll show up here so you can edit or
            remove them later.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Search */}
        <div className="shrink-0 px-5 py-3 border-b border-rb-border/60">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus-within:border-rb-primary/60 focus-within:shadow-neonSoft transition-shadow">
            <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search points…"
              className="flex-1 bg-transparent outline-none text-sm text-rb-text placeholder:text-rb-textMuted/60"
            />
            {query && (
              <button onClick={() => setQuery('')} className="text-rb-textMuted hover:text-rb-text">
                <HiOutlineXMark size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5 space-y-5">
          {Array.from(groups.entries()).map(([type, points]) => (
            <section key={type}>
              <div className="px-1 mb-2 text-[10px] tracking-widest font-bold text-rb-textMuted/70 flex items-center gap-2">
                <span>{TYPE_LABEL[type] ?? type}</span>
                <span className="font-normal text-rb-textMuted/50 tabular-nums">{points.length}</span>
              </div>
              <div className="space-y-1.5">
                {points.map((p) => {
                  const spec = specForPointType(p.point_type);
                  const canEdit = !!spec && !NON_EDITABLE.has(p.point_type);
                  const canDelete = true;
                  const isConfirming = confirmDelete === p.id;
                  return (
                    <div key={p.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-rb-border bg-rb-surface/60">
                      <span className="grid place-items-center min-w-[42px] h-6 px-2 rounded-md bg-rb-surfaceAlt border border-rb-border text-[10px] font-bold tracking-wider text-rb-textMuted">
                        #{p.id}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-rb-text truncate">
                          {p.data?.label ?? TYPE_LABEL[p.point_type] ?? p.point_type}
                        </div>
                        <div className="text-[11px] text-rb-textMuted truncate">{pointSummary(p)}</div>
                      </div>
                      {canEdit && (
                        <button
                          onClick={() => spec && setEditing({ point: p, spec })}
                          className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-text border border-rb-border inline-flex items-center gap-1"
                        >
                          <HiOutlinePencilSquare size={12} /> Edit
                        </button>
                      )}
                      {canDelete && !isConfirming && (
                        <button
                          onClick={() => setConfirmDelete(p.id)}
                          className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border"
                          title="Delete"
                        >
                          <HiOutlineTrash size={12} />
                        </button>
                      )}
                      {isConfirming && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setConfirmDelete(null)}
                            className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted border border-rb-border"
                          >Cancel</button>
                          <button
                            onClick={() => {
                              action({ type: 'deletePoint', payload: { type: p.point_type, id: p.id } });
                              setConfirmDelete(null);
                            }}
                            className="px-2 py-1.5 rounded-md text-xs bg-rb-danger text-white font-bold inline-flex items-center gap-1"
                          >
                            <HiOutlineTrash size={12} /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {editing && (
        <FormDrawer
          title={`Edit · ${editing.spec.title}`}
          description={editing.spec.description}
          fields={editing.spec.fields as FormField[]}
          submitLabel="Save changes"
          initialValues={editing.point.data}
          onCancel={() => setEditing(null)}
          onSubmit={(values) => {
            action({
              type: 'editPoint',
              payload: {
                type: editing.point.point_type,
                id: editing.point.id,
                data: { ...editing.point.data, ...values },
                // Optional flag the Lua side honors to re-anchor the point at
                // the player's current position. For now we don't expose a
                // "Move here" toggle — bosses re-walk if they want to move
                // (matches the original /setupbusiness behaviour for edits).
                moveHere: false,
              },
            });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
