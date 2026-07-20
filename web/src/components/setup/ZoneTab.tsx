// Zone tab — kicks off the in-world "walk the polygon corners" tool.

import { useState } from 'react';
import {
  HiOutlineMapPin,
  HiOutlineCheckCircle,
  HiOutlineExclamationTriangle,
  HiOutlineArrowRightCircle,
} from 'react-icons/hi2';
import { useSetupAction } from '../SetupTool';
import type { SetupPayload } from '../../types';

export default function ZoneTab({ payload }: { payload: SetupPayload }) {
  const action = useSetupAction();
  const [thickness, setThickness] = useState(12);

  const zoneRow = payload.points.find((p) => p.point_type === 'zone');
  const zoneCorners = zoneRow?.data?.points?.length ?? 0;
  const currentThickness = zoneRow?.data?.thickness ?? null;

  function start() {
    // Closes the tool on Lua side — the player walks the corners freely.
    action({ type: 'setZone', payload: { thickness } });
  }

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5">
      {/* Status hero */}
      <div className={[
        'rounded-2xl border p-5 mb-4 flex items-center gap-4',
        payload.zoneConfigured
          ? 'bg-rb-success/10 border-rb-success/40'
          : 'bg-rb-warning/10 border-rb-warning/40',
      ].join(' ')}>
        <div className={[
          'grid place-items-center w-14 h-14 rounded-2xl border',
          payload.zoneConfigured
            ? 'bg-rb-success/20 border-rb-success/40 text-rb-success'
            : 'bg-rb-warning/20 border-rb-warning/40 text-rb-warning',
        ].join(' ')}>
          {payload.zoneConfigured
            ? <HiOutlineCheckCircle size={28} />
            : <HiOutlineExclamationTriangle size={28} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-widest text-rb-textMuted/80 font-bold">
            Polygon zone
          </div>
          <div className="text-xl font-bold text-rb-text">
            {payload.zoneConfigured
              ? `Set — ${zoneCorners} corners, ${currentThickness ?? '?'}m thickness`
              : 'Not set — define the building outline'}
          </div>
          <div className="text-sm text-rb-textMuted mt-0.5">
            The zone gates which players count as "inside" the business — drives
            job recognition, the order ticket panel, and indicator markers.
          </div>
        </div>
      </div>

      {/* Walker config */}
      <div className="rounded-2xl border border-rb-border bg-rb-surface/60 overflow-hidden">
        <div className="px-5 py-4 border-b border-rb-border/60">
          <div className="text-[10px] tracking-widest text-rb-textMuted/80 font-bold">
            Walker
          </div>
          <div className="text-base font-bold text-rb-text mt-0.5 inline-flex items-center gap-2">
            <HiOutlineMapPin size={14} className="text-rb-primary" /> Walk the corners
          </div>
        </div>
        <div className="p-5 space-y-4">
          <div className="text-sm text-rb-textMuted leading-relaxed">
            Closing this tool puts you in walking mode. Press
            {' '}<kbd className="rb-zone-kbd">E</kbd> at each corner of the
            building's footprint. <kbd className="rb-zone-kbd">G</kbd> finishes
            (needs at least 3 corners). <kbd className="rb-zone-kbd">⌫</kbd>{' '}
            undoes the last corner. <kbd className="rb-zone-kbd">X</kbd> cancels.
            Markers stay visible as you place them.
          </div>

          <label className="block max-w-[280px]">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[11px] tracking-wider font-semibold text-rb-textMuted">
                Vertical thickness (m)
              </span>
              <span className="text-[10px] text-rb-textMuted/60 tabular-nums">1 … 50</span>
            </div>
            <input
              type="number"
              min={1} max={50} step={0.5}
              value={thickness}
              onChange={(e) => setThickness(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-rb-surfaceAlt border border-rb-border focus:border-rb-primary/60 focus:outline-none focus:shadow-neonSoft transition-shadow text-sm text-rb-text tabular-nums"
            />
            <div className="text-[10px] text-rb-textMuted/80 mt-1.5">
              How tall the polygon prism extends above the corners. 12 m covers
              one floor; bump to 24 m+ for multi-story buildings.
            </div>
          </label>

          <button
            onClick={start}
            className="w-full px-4 py-3 rounded-xl bg-rb-gradient text-white font-bold shadow-neonSoft hover:shadow-neon inline-flex items-center justify-center gap-2"
          >
            <HiOutlineArrowRightCircle size={18} />
            Close tool and start walking
          </button>
        </div>
      </div>

      <style>{`
        .rb-zone-kbd {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 4px;
          border: 1px solid rgba(var(--rb-primary-rgb), 0.4);
          background: rgba(var(--rb-primary-rgb), 0.1);
          color: var(--rb-text);
          font-family: var(--rb-font);
          font-size: 11px;
          font-weight: 700;
        }
      `}</style>
    </div>
  );
}
