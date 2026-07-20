import { useState } from 'react';
import { HiChevronRight, HiOutlineBeaker, HiOutlineMapPin } from 'react-icons/hi2';
import type { SetupNav } from '../../SetupTool';
import type { SetupPayload } from '../../../types';
import { useLineTargets } from '../../ItemPicker';

export default function Recipes({ payload, nav }: { payload: SetupPayload; nav: SetupNav }) {
  const [hovered, setHovered] = useState<number | null>(null);

  // While this picker is on screen, draw a 3D line from the player to every
  // prep station — the hovered card's line lights up so the boss can see
  // exactly which crafting area they're about to configure.
  useLineTargets(
    payload.prepStations
      .filter((s) => s.coords)
      .map((s) => ({ ...s.coords!, active: s.dbId === hovered })),
  );

  if (payload.prepStations.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center">
        <div>
          <div className="inline-grid place-items-center w-14 h-14 rounded-2xl rb-glass-soft mb-3">
            <HiOutlineBeaker size={22} className="text-rb-primary" />
          </div>
          <div className="text-base font-semibold text-rb-text mb-1">No prep stations yet</div>
          <div className="text-[12px] text-rb-textMuted max-w-xs">
            Add a Prep station from the Place screen first — recipes attach to a station.
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-2">
      <div className="px-1 text-[12.5px] text-rb-textMuted">
        Pick a prep station to manage its recipes — hover one to see a line to
        it in the world.
      </div>
      {payload.prepStations.map((s) => (
        <button
          key={s.dbId}
          onClick={() => nav.push({ kind: 'recipes-station', stationDbId: s.dbId })}
          onMouseEnter={() => setHovered(s.dbId)}
          onMouseLeave={() => setHovered((h) => (h === s.dbId ? null : h))}
          className="rb-glass-card w-full text-left rounded-2xl px-4 py-3 flex items-center gap-3 group"
        >
          <div
            className="grid place-items-center w-10 h-10 rounded-lg shrink-0"
            style={{
              background: 'rgba(var(--rb-primary-rgb), 0.18)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: 'var(--rb-primary)',
            }}
          >
            <HiOutlineBeaker size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-rb-text leading-tight truncate">{s.label}</div>
            <div className="text-[11.5px] text-rb-textMuted">
              {s.items.length} {s.items.length === 1 ? 'recipe' : 'recipes'}
            </div>
          </div>
          {s.coords && (
            <HiOutlineMapPin
              size={14}
              className={hovered === s.dbId ? 'text-rb-primary' : 'text-rb-textMuted/50'}
            />
          )}
          <HiChevronRight size={15} className="text-rb-textMuted/60 group-hover:text-rb-primary transition-colors" />
        </button>
      ))}
    </div>
  );
}
