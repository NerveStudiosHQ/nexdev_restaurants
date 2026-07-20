import {
  HiOutlineCheckCircle,
  HiOutlineExclamationTriangle,
  HiOutlineBuildingStorefront,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import type { SetupNav } from '../../SetupTool';
import type { SetupPayload } from '../../../types';

export default function Shop({ payload, nav }: { payload: SetupPayload; nav: SetupNav }) {
  const shopPoint = payload.points.find((p) => p.point_type === 'offlineshop');
  const exists = !!shopPoint;
  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-3">
      {/* Status — driven by the server's shopStatus enum so the banner can't
          lie about whether the ped is actually up. */}
      {(() => {
        const status = payload.shopStatus;
        const tone =
          status === 'live'     ? 'success' :
          status === 'disabled' ? 'warning' :
          status === 'broken'   ? 'danger'  :
                                  'warning';

        const title =
          status === 'live'     ? `${shopPoint?.data?.label ?? 'Store'} · live for customers` :
          status === 'disabled' ? `${shopPoint?.data?.label ?? 'Store'} · master switch is off` :
          status === 'broken'   ? `${shopPoint?.data?.label ?? 'Store'} · setup failed` :
                                  'Offline shop is not configured';

        const subtitle =
          status === 'broken'
            ? 'A point row exists but the shop failed to register. Check the server console — setupOfflineShop prints which field is missing.'
            : 'Spawns a shopkeeper ped. Day-to-day open/close and inventory live in the manager dashboard.';

        return (
          <div
            className="rb-glass-soft rounded-2xl p-4 flex items-center gap-3"
            style={{ borderColor: `rgba(var(--rb-${tone}-rgb), 0.4)` }}
          >
            <div
              className="grid place-items-center w-11 h-11 rounded-xl shrink-0"
              style={{
                background: `rgba(var(--rb-${tone}-rgb), 0.18)`,
                color: `var(--rb-${tone})`,
              }}
            >
              {status === 'live'
                ? <HiOutlineCheckCircle size={22} />
                : <HiOutlineExclamationTriangle size={22} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-rb-text">{title}</div>
              <div className="text-[12px] text-rb-textMuted">{subtitle}</div>
            </div>
          </div>
        );
      })()}

      {/* Action card */}
      <button
        onClick={() => nav.push({ kind: 'shop-form', mode: exists ? 'edit' : 'create' })}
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
          {exists ? <HiOutlinePencilSquare size={15} /> : <HiOutlineBuildingStorefront size={15} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold text-rb-text">
            {exists ? 'Edit shop anchor' : 'Place a shop anchor'}
          </div>
          <div className="text-[12px] text-rb-textMuted">
            Stand where the shopkeeper ped should spawn, then submit.
          </div>
        </div>
      </button>
    </div>
  );
}
