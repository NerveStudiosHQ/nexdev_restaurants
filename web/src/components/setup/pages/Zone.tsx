import { useState } from 'react';
import {
  HiOutlineCheckCircle,
  HiOutlineExclamationTriangle,
  HiOutlineArrowRightCircle,
} from 'react-icons/hi2';
import { useSetupAction, type SetupNav } from '../../SetupTool';
import type { SetupPayload } from '../../../types';

export default function Zone({ payload }: { payload: SetupPayload; nav: SetupNav }) {
  const action = useSetupAction();
  const zone = payload.points.find((p) => p.point_type === 'zone');
  const corners = zone?.data?.points?.length ?? 0;
  const currentThickness = zone?.data?.thickness ?? 12;
  const [thickness, setThickness] = useState<number>(currentThickness);

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-4">
      {/* Status */}
      <div
        className="rb-glass-soft rounded-2xl p-4 flex items-center gap-3"
        style={{
          borderColor: payload.zoneConfigured
            ? 'rgba(var(--rb-success-rgb), 0.4)'
            : 'rgba(var(--rb-warning-rgb), 0.4)',
        }}
      >
        <div
          className="grid place-items-center w-11 h-11 rounded-xl shrink-0"
          style={{
            background: payload.zoneConfigured
              ? 'rgba(var(--rb-success-rgb), 0.18)'
              : 'rgba(var(--rb-warning-rgb), 0.18)',
            color: payload.zoneConfigured ? 'var(--rb-success)' : 'var(--rb-warning)',
          }}
        >
          {payload.zoneConfigured
            ? <HiOutlineCheckCircle size={22} />
            : <HiOutlineExclamationTriangle size={22} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-semibold text-rb-text">
            {payload.zoneConfigured ? 'Zone is set' : 'Zone is not set'}
          </div>
          <div className="text-[12px] text-rb-textMuted">
            {payload.zoneConfigured
              ? `${corners} corners · ${currentThickness}m thick`
              : 'Walk the building outline to define which players are inside.'}
          </div>
        </div>
      </div>

      {/* Walker config */}
      <div className="rb-glass-soft rounded-2xl p-4 space-y-3">
        <div className="text-[13px] font-semibold text-rb-text">Walk the corners</div>
        <p className="text-[12.5px] text-rb-textMuted leading-relaxed">
          The tool closes and you'll get free movement. Press{' '}
          <kbd className="rb-mini-kbd">E</kbd> at each corner of the building,
          {' '}<kbd className="rb-mini-kbd">⌫</kbd> to undo,
          {' '}<kbd className="rb-mini-kbd">G</kbd> to confirm (needs 3+ corners),
          {' '}<kbd className="rb-mini-kbd">X</kbd> to cancel.
        </p>
        <label className="block max-w-xs">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-[12px] font-medium text-rb-textMuted">Vertical thickness (m)</span>
            <span className="text-[10px] text-rb-textMuted/60 tabular-nums">1 … 50</span>
          </div>
          <input
            type="number" min={1} max={50} step={0.5}
            value={thickness}
            onChange={(e) => setThickness(Number(e.target.value))}
            className="rb-glass-input tabular-nums"
          />
          <div className="text-[11px] text-rb-textMuted/80 mt-1.5">
            12m fits a single floor. Bump to 24m+ for multi-story buildings.
          </div>
        </label>
        <button
          onClick={() => action({ type: 'setZone', payload: { thickness } })}
          className="rb-glass-btn w-full"
        >
          <HiOutlineArrowRightCircle size={16} />
          Close tool and start walking
        </button>
      </div>

      <style>{`
        .rb-mini-kbd {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 4px;
          border: 1px solid rgba(var(--rb-primary-rgb), 0.4);
          background: rgba(var(--rb-primary-rgb), 0.1);
          color: var(--rb-text);
          font-family: var(--rb-font);
          font-size: 11px;
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
