import { useMemo, useState } from 'react';
import {
  HiOutlinePencilSquare,
  HiOutlineTrash,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineMapPin,
  HiOutlineViewfinderCircle,
} from 'react-icons/hi2';
import { useSetupAction, type SetupNav } from '../../SetupTool';
import { useLineTargets, pointCoords } from '../../ItemPicker';
import type { SetupPayload, SetupPoint } from '../../../types';
import { PLACE_ACTIONS, type ActionSpec, type FormField } from '../actionSpecs';

// Point types whose position can be re-anchored without a full re-add.
// Zones re-walk their corners instead; chairs re-run the aim picker.
const MOVABLE = new Set([
  'station', 'stash', 'crafting', 'tray', 'register',
  'orderPoint', 'viewOrders', 'manager', 'offlineshop',
]);

const TYPE_LABEL: Record<string, string> = {
  zone: 'Zone',
  station: 'Stations',
  stash: 'Stashes',
  crafting: 'Prep stations',
  tray: 'Trays',
  register: 'Registers',
  orderPoint: 'Order counters',
  viewOrders: 'Order queue terminals',
  chair: 'Chairs',
  manager: 'Manager targets',
  offlineshop: 'Offline shops',
};

const NON_EDITABLE = new Set(['chair']);

function specForPointType(pt: string): ActionSpec | null {
  if (pt === 'zone') {
    return {
      type: 'editPoint',
      title: 'Zone',
      description: 'Only thickness is editable here. Re-walk the corners on the Zone screen to change the polygon.',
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
    viewOrders: 'addViewOrders',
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

export default function Points({ payload, nav }: { payload: SetupPayload; nav: SetupNav }) {
  const action = useSetupAction();
  const [query, setQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  // Locator lines: while this list is open, every placed point gets a 3D
  // line from the player; the hovered row's line lights up.
  useLineTargets(
    payload.points
      .map((p) => {
        const c = pointCoords(p.data);
        return c ? { ...c, active: p.id === hovered } : null;
      })
      .filter((c): c is NonNullable<typeof c> => c !== null),
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const m = new Map<string, SetupPoint[]>();
    for (const p of payload.points) {
      const summary = pointSummary(p).toLowerCase();
      if (q && !summary.includes(q) && !p.point_type.includes(q)) continue;
      const list = m.get(p.point_type) ?? [];
      list.push(p);
      m.set(p.point_type, list);
    }
    return m;
  }, [payload.points, query]);

  if (payload.points.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center">
        <div>
          <div className="text-base font-semibold text-rb-text mb-1">Nothing placed yet</div>
          <div className="text-[12px] text-rb-textMuted max-w-xs">
            Equipment shows up here as you place it from the Place screen.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="rb-glass-input flex items-center gap-2 !py-2">
        <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search points…"
          className="flex-1 bg-transparent outline-none text-[13px] text-rb-text placeholder:text-rb-textMuted/60"
        />
        {query && (
          <button onClick={() => setQuery('')} className="text-rb-textMuted hover:text-rb-text">
            <HiOutlineXMark size={13} />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-3">
        {Array.from(groups.entries()).map(([type, points]) => (
          <section key={type}>
            <div className="px-1 mb-1.5 text-[11px] tracking-wide text-rb-textMuted/80 flex items-center gap-2">
              <span>{TYPE_LABEL[type] ?? type}</span>
              <span className="font-normal text-rb-textMuted/50 tabular-nums">{points.length}</span>
            </div>
            <div className="space-y-1.5">
              {points.map((p) => {
                const spec = specForPointType(p.point_type);
                const canEdit = !!spec && !NON_EDITABLE.has(p.point_type);
                const canMove = MOVABLE.has(p.point_type);
                const isConfirming = confirmDelete === p.id;
                return (
                  <div
                    key={p.id}
                    className="rb-glass-soft rounded-xl px-3 py-2 flex items-center gap-2"
                    onMouseEnter={() => setHovered(p.id)}
                    onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
                  >
                    <span
                      className="grid place-items-center min-w-[44px] h-6 px-2 rounded-md text-[10px] font-medium tracking-wide text-rb-textMuted shrink-0"
                      style={{
                        background: 'rgba(var(--rb-surface-rgb), 0.6)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                      }}
                    >
                      #{p.id}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-semibold text-rb-text truncate">
                        {p.data?.label ?? TYPE_LABEL[p.point_type] ?? p.point_type}
                      </div>
                      <div className="text-[11px] text-rb-textMuted truncate">{pointSummary(p)}</div>
                    </div>
                    {canMove && (
                      <button
                        onClick={() =>
                          action({
                            type: 'editPoint',
                            payload: { type: p.point_type, id: p.id, data: p.data, moveHere: true },
                          })
                        }
                        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
                        title="Move this point to where you're standing"
                      >
                        <HiOutlineMapPin size={12} /> Move here
                      </button>
                    )}
                    {canMove && payload.gizmoAvailable && (
                      <button
                        onClick={() =>
                          action({
                            type: 'editPoint',
                            payload: { type: p.point_type, id: p.id, data: p.data, useGizmo: true },
                          })
                        }
                        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2"
                        title="Fine-tune with the 3D gizmo"
                      >
                        <HiOutlineViewfinderCircle size={12} />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        onClick={() => spec && nav.push({ kind: 'point-edit', point: p, spec })}
                        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
                      >
                        <HiOutlinePencilSquare size={12} /> Edit
                      </button>
                    )}
                    {!isConfirming ? (
                      <button
                        onClick={() => setConfirmDelete(p.id)}
                        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2"
                        title="Delete"
                      >
                        <HiOutlineTrash size={12} />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setConfirmDelete(null)}
                          className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => {
                            action({ type: 'deletePoint', payload: { type: p.point_type, id: p.id } });
                            setConfirmDelete(null);
                          }}
                          className="rb-glass-btn rb-glass-btn-danger !py-1.5 !px-2.5 text-[12px]"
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
  );
}
