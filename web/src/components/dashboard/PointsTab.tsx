import { useMemo, useState } from 'react';
import {
  HiOutlineTrash,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineMapPin,
  HiOutlineViewfinderCircle,
  HiOutlineCube,
} from 'react-icons/hi2';
import { useDashboardAction } from '../BusinessDashboard';
import { useLineTargets, pointCoords } from '../ItemPicker';
import type { DashboardPayload, SetupPoint } from '../../types';

// Placed-equipment manager inside /managebusiness. Lets the boss reposition
// (move-here or gizmo) and delete stations, stashes, prep areas, trays, etc.
// without deleting + re-adding them — and every row draws a locator line to
// its point in the world while the tab is open.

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

const MOVABLE = new Set([
  'station', 'stash', 'crafting', 'tray', 'register',
  'orderPoint', 'viewOrders', 'manager', 'offlineshop',
]);

function pointSummary(p: SetupPoint): string {
  const d = p.data ?? {};
  if (p.point_type === 'zone')        return `${d.points?.length ?? 0} corners · ${d.thickness ?? '?'}m thick`;
  if (p.point_type === 'tray')        return `${d.slots ?? '?'} slots · ${d.weight ?? '?'} weight`;
  if (p.point_type === 'manager')     return `size ${d.size ?? '?'}`;
  if (p.point_type === 'chair')       return 'sit anchor';
  if (p.point_type === 'offlineshop') return `${d.label ?? 'Store'} · ${d.enabled === false ? 'disabled' : 'enabled'}`;
  return d.label ?? d.text ?? '—';
}

export default function PointsTab({ payload }: { payload: DashboardPayload }) {
  const action = useDashboardAction();
  const [query, setQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  const points = payload.points ?? [];

  useLineTargets(
    points
      .map((p) => {
        const c = pointCoords(p.data);
        return c ? { ...c, active: p.id === hovered } : null;
      })
      .filter((c): c is NonNullable<typeof c> => c !== null),
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const m = new Map<string, SetupPoint[]>();
    for (const p of points) {
      const summary = pointSummary(p).toLowerCase();
      if (q && !summary.includes(q) && !p.point_type.includes(q)) continue;
      const list = m.get(p.point_type) ?? [];
      list.push(p);
      m.set(p.point_type, list);
    }
    return m;
  }, [points, query]);

  if (points.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center px-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
            <HiOutlineCube size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-bold text-rb-text mb-1">Nothing placed yet</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            Place stations, stashes and other gear via{' '}
            <span className="font-mono text-rb-text">/setupbusiness</span>; you can
            reposition and remove them from here afterwards.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col p-5 gap-3">
      <div className="flex items-center gap-3">
        <div className="rb-glass-input flex items-center gap-2 !py-2 flex-1">
          <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search placed equipment…"
            className="flex-1 bg-transparent outline-none text-[13px] text-rb-text placeholder:text-rb-textMuted/60"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-rb-textMuted hover:text-rb-text">
              <HiOutlineXMark size={13} />
            </button>
          )}
        </div>
        <div className="text-[11px] text-rb-textMuted inline-flex items-center gap-1">
          <HiOutlineMapPin size={12} /> hover a row to locate it in the world
        </div>
      </div>

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-3">
        {Array.from(groups.entries()).map(([type, list]) => (
          <section key={type}>
            <div className="px-1 mb-1.5 text-[11px] tracking-wide text-rb-textMuted/80 flex items-center gap-2">
              <span>{TYPE_LABEL[type] ?? type}</span>
              <span className="font-normal text-rb-textMuted/50 tabular-nums">{list.length}</span>
            </div>
            <div className="space-y-1.5">
              {list.map((p) => {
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
                            type: 'movePoint',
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
                            type: 'movePoint',
                            payload: { type: p.point_type, id: p.id, data: p.data, useGizmo: true },
                          })
                        }
                        className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2"
                        title="Fine-tune with the 3D gizmo (closes the dashboard)"
                      >
                        <HiOutlineViewfinderCircle size={12} />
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
