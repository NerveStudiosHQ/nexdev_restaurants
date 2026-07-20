// Offline shop setup. If one already exists, show a status panel + an Edit
// drawer. If not, show a single "Set up" card that opens the same form drawer
// the Place tab would use for addOfflineShop.

import { useState } from 'react';
import {
  HiOutlineBuildingStorefront,
  HiOutlineCheckCircle,
  HiOutlineExclamationTriangle,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import { useSetupAction } from '../SetupTool';
import { PLACE_ACTIONS } from './actionSpecs';
import FormDrawer from './FormDrawer';
import type { SetupPayload } from '../../types';

export default function ShopTab({ payload }: { payload: SetupPayload }) {
  const action = useSetupAction();
  const shopPoint = payload.points.find((p) => p.point_type === 'offlineshop');
  const spec = PLACE_ACTIONS.find((s) => s.type === 'addOfflineShop');
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);

  if (!spec) return null;

  return (
    <div className="flex-1 min-h-0 flex">
      <div className="flex-1 min-w-0 min-h-0 rb-scroll overflow-y-auto p-5">
        {/* Status hero */}
        <div className={[
          'rounded-2xl border p-5 mb-4 flex items-center gap-4',
          shopPoint
            ? 'bg-rb-success/10 border-rb-success/40'
            : 'bg-rb-warning/10 border-rb-warning/40',
        ].join(' ')}>
          <div className={[
            'grid place-items-center w-14 h-14 rounded-2xl border',
            shopPoint
              ? 'bg-rb-success/20 border-rb-success/40 text-rb-success'
              : 'bg-rb-warning/20 border-rb-warning/40 text-rb-warning',
          ].join(' ')}>
            {shopPoint
              ? <HiOutlineCheckCircle size={28} />
              : <HiOutlineExclamationTriangle size={28} />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] tracking-widest text-rb-textMuted/80 font-bold">
              Offline shop
            </div>
            <div className="text-xl font-bold text-rb-text">
              {shopPoint
                ? `${shopPoint.data?.label ?? 'Store'} · ${shopPoint.data?.enabled === false ? 'disabled' : 'enabled'}`
                : 'Not configured'}
            </div>
            <div className="text-sm text-rb-textMuted mt-0.5">
              Spawns a shopkeeper ped near a configured anchor. Customers buy
              from it when no employees are on shift. The day-to-day
              open/close toggle and inventory live in the manager dashboard.
            </div>
          </div>
        </div>

        {/* Action card */}
        <div className="rounded-2xl border border-rb-border bg-rb-surface/60 overflow-hidden">
          <div className="px-5 py-4 border-b border-rb-border/60 flex items-center gap-3">
            <div className="grid place-items-center w-9 h-9 rounded-lg bg-rb-primary/15 border border-rb-primary/40">
              <HiOutlineBuildingStorefront size={16} className="text-rb-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base font-bold text-rb-text">
                {shopPoint ? 'Edit the shop anchor' : 'Place a shop anchor'}
              </div>
              <div className="text-[11px] text-rb-textMuted leading-snug mt-0.5">
                Stand where you want the shopkeeper to spawn, then submit.
                Each business can only have one offline shop — placing again
                replaces the previous anchor.
              </div>
            </div>
            <button
              onClick={() => shopPoint ? setEditing(true) : setCreating(true)}
              className="px-3 py-2 rounded-lg bg-rb-gradient text-white font-bold shadow-neonSoft hover:shadow-neon inline-flex items-center gap-2"
            >
              {shopPoint
                ? <><HiOutlinePencilSquare size={14} /> Edit</>
                : <><HiOutlineBuildingStorefront size={14} /> Set up</>}
            </button>
          </div>
        </div>
      </div>

      {creating && (
        <FormDrawer
          title="Place offline shop"
          description={spec.description}
          fields={spec.fields}
          submitLabel="Place here"
          onCancel={() => setCreating(false)}
          onSubmit={(values) => {
            action({ type: 'addOfflineShop', payload: values });
            setCreating(false);
          }}
        />
      )}
      {editing && shopPoint && (
        <FormDrawer
          title="Edit offline shop"
          description={spec.description}
          fields={spec.fields}
          submitLabel="Save changes"
          initialValues={shopPoint.data}
          onCancel={() => setEditing(false)}
          onSubmit={(values) => {
            action({
              type: 'editPoint',
              payload: {
                type: 'offlineshop',
                id: shopPoint.id,
                data: { ...shopPoint.data, ...values },
              },
            });
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
