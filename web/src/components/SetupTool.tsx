// /setupbusiness — spec-driven placement tool in the drugcreator shell.
// Every action maps 1:1 onto the setupAction NUI callback; coords are always
// captured Lua-side (player position / gizmo), never trusted from here.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import {
  Badge, Card, Icon, IconButton, NumberField, OutlineButton, PrimaryButton,
  Row, SectionLabel, SelectField, TextField, Toggle,
} from '../controls';
import { ItemImage, ItemSelectField, ItemMultiField, pointCoords, useLineTargets } from './ItemPicker';
import type { PrepRecipe, SetupAction, SetupPayload, SetupPoint } from '../types';

function act(action: SetupAction) {
  return fetchNui('setupAction', action);
}

// ---------------------------------------------------------------------------
// Placement specs — the form fields per point type.
// ---------------------------------------------------------------------------

interface Field {
  key: string;
  label: string;
  type: 'text' | 'number' | 'toggle' | 'select';
  def?: any;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  hint?: string;
}

interface Spec {
  type: SetupAction['type'];
  pointType: string;
  title: string;
  icon: string;
  blurb: string;
  fields: Field[];
}

const SPECS: Spec[] = [
  {
    type: 'addStation', pointType: 'station', title: 'Station', icon: 'flask',
    blurb: 'Where employees craft menu items (grill, coffee machine…).',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Station' },
      { key: 'text', label: 'Interaction text', type: 'text', def: '[E] Use' },
      { key: 'radius', label: 'Radius (m)', type: 'number', def: 0.5, min: 0.1, max: 5, step: 0.1 },
      {
        key: 'stationType', label: 'Type', type: 'select', def: 'food',
        options: [
          { value: 'food', label: 'Food' },
          { value: 'drink', label: 'Drink' },
          { value: 'both', label: 'Food + drink' },
        ],
      },
    ],
  },
  {
    type: 'addStash', pointType: 'stash', title: 'Stash', icon: 'box',
    blurb: 'Shared job storage.',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Stash' },
      { key: 'text', label: 'Interaction text', type: 'text', def: '[E] View Stash' },
      { key: 'slots', label: 'Slots', type: 'number', def: 50, min: 1, max: 500 },
      { key: 'weight', label: 'Weight (kg)', type: 'number', def: 50, min: 1, max: 1000 },
      { key: 'radius', label: 'Radius (m)', type: 'number', def: 0.6, min: 0.1, max: 5, step: 0.1 },
      { key: 'target', label: 'Use ox_target', type: 'toggle', def: false },
    ],
  },
  {
    type: 'addCrafting', pointType: 'crafting', title: 'Prep station', icon: 'flask',
    blurb: 'Ingredient prep (chopping, juicing…). Recipes attach to it afterwards.',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Crafting' },
      { key: 'text', label: 'Interaction text', type: 'text', def: '[E] Craft' },
      { key: 'radius', label: 'Radius (m)', type: 'number', def: 0.5, min: 0.1, max: 5, step: 0.1 },
      { key: 'target', label: 'Use ox_target', type: 'toggle', def: false },
    ],
  },
  {
    type: 'addTray', pointType: 'tray', title: 'Tray', icon: 'grid',
    blurb: 'Counter tray for handing food over.',
    fields: [
      { key: 'slots', label: 'Slots', type: 'number', def: 20, min: 1, max: 100 },
      { key: 'weight', label: 'Weight (kg)', type: 'number', def: 100, min: 1, max: 1000 },
      { key: 'size', label: 'Zone size', type: 'number', def: 0.3, min: 0.1, max: 3, step: 0.05 },
    ],
  },
  {
    type: 'addRegister', pointType: 'register', title: 'Register', icon: 'dollar',
    blurb: 'Billing point for charging customers.',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Register' },
      { key: 'size', label: 'Zone size', type: 'number', def: 0.22, min: 0.1, max: 3, step: 0.01 },
    ],
  },
  {
    type: 'addOrderPoint', pointType: 'orderPoint', title: 'Order counter', icon: 'clipboard',
    blurb: 'Customer-facing ordering spot.',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Order Counter' },
      { key: 'size', label: 'Zone size', type: 'number', def: 0.5, min: 0.1, max: 3, step: 0.05 },
      { key: 'handoverDistance', label: 'Handover distance (m)', type: 'number', def: 3, min: 1, max: 10, step: 0.5 },
    ],
  },
  {
    type: 'addViewOrders', pointType: 'viewOrders', title: 'Order queue terminal', icon: 'list',
    blurb: 'Back-of-house ticket screen for staff.',
    fields: [
      { key: 'label', label: 'Label', type: 'text', def: 'Order Queue' },
      { key: 'size', label: 'Zone size', type: 'number', def: 0.5, min: 0.1, max: 3, step: 0.05 },
    ],
  },
  {
    type: 'setManager', pointType: 'manager', title: 'Manager spot', icon: 'users',
    blurb: 'Where /managebusiness and the boss menu live. One per business.',
    fields: [{ key: 'size', label: 'Zone size', type: 'number', def: 0.4, min: 0.1, max: 3, step: 0.05 }],
  },
  {
    type: 'addOfflineShop', pointType: 'offlineshop', title: 'Offline shop ped', icon: 'store',
    blurb: 'A shopkeeper ped that sells stocked items while nobody is on shift. One per business.',
    fields: [
      { key: 'label', label: 'Shop label', type: 'text', def: 'Store' },
      { key: 'model', label: 'Ped model', type: 'text', def: 'mp_m_shopkeep_01' },
      { key: 'scenario', label: 'Scenario (optional)', type: 'text', def: '' },
      { key: 'slots', label: 'Slots', type: 'number', def: 30, min: 1, max: 500 },
      { key: 'weight', label: 'Weight (kg)', type: 'number', def: 50, min: 1, max: 1000 },
      { key: 'distance', label: 'Interact distance (m)', type: 'number', def: 1.5, min: 0.5, max: 5, step: 0.1 },
    ],
  },
];

type Page =
  | { kind: 'hub' }
  | { kind: 'place' }
  | { kind: 'form'; spec: Spec }
  | { kind: 'zone' }
  | { kind: 'points' }
  | { kind: 'point-edit'; point: SetupPoint; spec: Spec }
  | { kind: 'recipes' }
  | { kind: 'recipes-station'; stationDbId: number };

export default function SetupTool({
  payload,
  visible,
  onClose,
  onOpenSettings,
}: {
  payload: SetupPayload;
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const [stack, setStack] = useState<Page[]>([{ kind: 'hub' }]);
  const page = stack[stack.length - 1];
  const push = (p: Page) => setStack((s) => [...s, p]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));

  const close = useCallback(() => {
    onClose();
    fetchNui('setupClose', {});
  }, [onClose]);

  useEffect(() => {
    function onEscape() {
      setStack((s) => {
        if (s.length > 1) return s.slice(0, -1);
        close();
        return s;
      });
    }
    window.addEventListener('nexdev-setup-escape', onEscape);
    return () => window.removeEventListener('nexdev-setup-escape', onEscape);
  }, [close]);

  const NAV: { key: Page['kind']; label: string; icon: string }[] = [
    { key: 'hub', label: 'Overview', icon: 'grid' },
    { key: 'place', label: 'Place', icon: 'plus' },
    { key: 'zone', label: 'Zone', icon: 'target' },
    { key: 'points', label: 'Points', icon: 'pin' },
    { key: 'recipes', label: 'Prep recipes', icon: 'flask' },
  ];

  const title =
    page.kind === 'form' ? `Place — ${page.spec.title}` :
    page.kind === 'point-edit' ? `Edit — ${page.spec.title} #${page.point.id}` :
    page.kind === 'recipes-station'
      ? payload.prepStations.find((s) => s.dbId === page.stationDbId)?.label ?? 'Prep station'
      : NAV.find((n) => n.key === page.kind)?.label ?? 'Setup';

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[900px] max-w-[94vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}
        style={{ height: 'min(640px, 90vh)' }}
      >
        {/* Header */}
        <div className="h-[56px] px-5 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          {stack.length > 1 && <IconButton icon="chevronLeft" title="Back" onClick={pop} />}
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-white leading-tight truncate">{title}</div>
            <div className="text-[11px] text-[#909296] leading-tight truncate">
              {payload.businessLabel}
              {payload.jobName ? <span className="font-mono"> · {payload.jobName}</span> : null}
            </div>
          </div>
          {payload.capabilities.isAdmin && <Badge tone="white">admin</Badge>}
          <IconButton
            icon="gear"
            title="UI preferences"
            onClick={() => {
              onOpenSettings();
              fetchNui('settingsOpen', {});
            }}
          />
          <IconButton icon="close" title="Close" onClick={close} />
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* Sidebar */}
          <div className="w-[196px] shrink-0 bg-[#141517] border-r border-[#2c2e33] py-3 px-2 flex flex-col gap-0.5">
            {NAV.map((n) => {
              const active =
                page.kind === n.key ||
                (n.key === 'place' && page.kind === 'form') ||
                (n.key === 'points' && page.kind === 'point-edit') ||
                (n.key === 'recipes' && page.kind === 'recipes-station');
              return (
                <div
                  key={n.key}
                  onClick={() => setStack([{ kind: n.key } as Page])}
                  className={`h-9 px-3 rounded-[8px] flex items-center gap-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-[#25262b] text-white' : 'text-[#909296] hover:text-[#c1c2c5] hover:bg-[#1e1f23]'
                  }`}
                >
                  <Icon name={n.icon} className="w-4 h-4" />
                  <span className="text-[13px] font-medium">{n.label}</span>
                </div>
              );
            })}
          </div>

          {/* Content */}
          <div key={JSON.stringify({ k: page.kind, i: (page as any).spec?.type, s: (page as any).stationDbId, p: (page as any).point?.id })} className="nexdev-tab-in flex-1 min-w-0 min-h-0 overflow-y-auto p-5">
            {page.kind === 'hub' && <HubPage payload={payload} go={(k) => setStack([{ kind: k } as Page])} />}
            {page.kind === 'place' && <PlacePage onPick={(spec) => push({ kind: 'form', spec })} />}
            {page.kind === 'form' && <PlaceForm payload={payload} spec={page.spec} onDone={pop} />}
            {page.kind === 'zone' && <ZonePage payload={payload} />}
            {page.kind === 'points' && (
              <PointsPage payload={payload} onEdit={(point, spec) => push({ kind: 'point-edit', point, spec })} />
            )}
            {page.kind === 'point-edit' && (
              <PointEditForm payload={payload} point={page.point} spec={page.spec} onDone={pop} />
            )}
            {page.kind === 'recipes' && (
              <RecipesPage payload={payload} onPick={(id) => push({ kind: 'recipes-station', stationDbId: id })} />
            )}
            {page.kind === 'recipes-station' && (
              <RecipesStationPage payload={payload} stationDbId={page.stationDbId} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

function HubPage({ payload, go }: { payload: SetupPayload; go: (k: Page['kind']) => void }) {
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of payload.points) m[p.point_type] = (m[p.point_type] ?? 0) + 1;
    return m;
  }, [payload.points]);

  const checks: { label: string; ok: boolean; hint: string }[] = [
    { label: 'Business zone', ok: payload.zoneConfigured, hint: 'Walk the corners on the Zone screen.' },
    { label: 'Manager spot', ok: (counts.manager ?? 0) > 0, hint: 'Place one so /managebusiness works.' },
    { label: 'At least one station', ok: (counts.station ?? 0) > 0, hint: 'Menu items are crafted at stations.' },
    { label: 'Register or order counter', ok: (counts.register ?? 0) + (counts.orderPoint ?? 0) > 0, hint: 'Customers need a way to pay.' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <SectionLabel>Setup checklist</SectionLabel>
        <Card>
          {checks.map((c) => (
            <Row key={c.label} label={c.label} hint={c.ok ? undefined : c.hint}>
              {c.ok ? <Badge tone="success">done</Badge> : <Badge tone="warning">missing</Badge>}
            </Row>
          ))}
          <Row label="Offline shop" hint="Optional — sells stocked items while off shift.">
            <Badge tone={payload.shopStatus === 'live' ? 'success' : payload.shopStatus === 'broken' ? 'danger' : 'default'}>
              {payload.shopStatus}
            </Badge>
          </Row>
        </Card>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'Place equipment', icon: 'plus', k: 'place' as const },
          { label: 'Manage points', icon: 'pin', k: 'points' as const },
          { label: 'Prep recipes', icon: 'flask', k: 'recipes' as const },
        ].map((b) => (
          <div
            key={b.k}
            onClick={() => go(b.k)}
            className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3.5 flex items-center gap-3 cursor-pointer hover:bg-[#2c2e33] hover:border-white/25 transition-colors"
          >
            <Icon name={b.icon} className="w-[18px] h-[18px] text-white" />
            <span className="text-[13px] font-medium text-[#c1c2c5]">{b.label}</span>
            <Icon name="chevronRight" className="w-3.5 h-3.5 text-[#5c5f66] ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Place
// ---------------------------------------------------------------------------

function PlacePage({ onPick }: { onPick: (spec: Spec) => void }) {
  return (
    <div>
      <div className="text-[12px] text-[#909296] mb-3">
        Stand where the equipment should go, then pick a type. The point drops
        at your feet — fine-tune with the gizmo if it's running.
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {SPECS.map((s) => (
          <div
            key={s.type}
            onClick={() => onPick(s)}
            className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3 flex items-start gap-3 cursor-pointer hover:bg-[#2c2e33] hover:border-white/25 transition-colors"
          >
            <Icon name={s.icon} className="w-[18px] h-[18px] text-white mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[#c1c2c5]">{s.title}</div>
              <div className="text-[11.5px] text-[#909296] leading-snug mt-0.5">{s.blurb}</div>
            </div>
          </div>
        ))}
        {/* Chair is special: no form, two placement modes. */}
        <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3">
          <div className="flex items-start gap-3">
            <Icon name="chair" className="w-[18px] h-[18px] text-white mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium text-[#c1c2c5]">Chair</div>
              <div className="text-[11.5px] text-[#909296] leading-snug mt-0.5">
                A sit anchor for customers.
              </div>
              <div className="flex gap-2 mt-2.5">
                <OutlineButton small onClick={() => act({ type: 'addChair' })}>
                  At my position
                </OutlineButton>
                <OutlineButton small onClick={() => act({ type: 'pickChairProp' })}>
                  Aim at a prop
                </OutlineButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function fieldControls(
  fields: Field[],
  values: Record<string, any>,
  set: (k: string, v: any) => void,
) {
  return fields.map((f) => (
    <Row key={f.key} label={f.label} hint={f.hint}>
      {f.type === 'text' && (
        <TextField value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} />
      )}
      {f.type === 'number' && (
        <NumberField
          value={values[f.key] ?? f.def ?? 0}
          onChange={(v) => set(f.key, v)}
          min={f.min}
          max={f.max}
          step={f.step}
        />
      )}
      {f.type === 'toggle' && (
        <Toggle checked={!!values[f.key]} onChange={(v) => set(f.key, v)} />
      )}
      {f.type === 'select' && (
        <SelectField value={values[f.key] ?? f.def} onChange={(v) => set(f.key, v)} className="w-[180px]">
          {(f.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </SelectField>
      )}
    </Row>
  ));
}

function PlaceForm({ payload, spec, onDone }: { payload: SetupPayload; spec: Spec; onDone: () => void }) {
  const [values, setValues] = useState<Record<string, any>>(() =>
    Object.fromEntries(spec.fields.map((f) => [f.key, f.def])),
  );
  const [useGizmo, setUseGizmo] = useState(false);
  const set = (k: string, v: any) => setValues((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="space-y-3">
      <div className="text-[12px] text-[#909296]">{spec.blurb}</div>
      <Card>{fieldControls(spec.fields, values, set)}</Card>
      {payload.gizmoAvailable && (
        <Card>
          <Row label="Fine-tune position" hint="Closes this panel and hands you 3D gizmo handles.">
            <Toggle checked={useGizmo} onChange={setUseGizmo} />
          </Row>
        </Card>
      )}
      <div className="flex items-center justify-end gap-2">
        <OutlineButton muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          onClick={() => {
            act({ type: spec.type, payload: { ...values, useGizmo } });
            onDone();
          }}
        >
          <Icon name="pin" className="w-3.5 h-3.5" /> Place at my position
        </PrimaryButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Zone
// ---------------------------------------------------------------------------

function ZonePage({ payload }: { payload: SetupPayload }) {
  const [thickness, setThickness] = useState(12);
  return (
    <div className="space-y-3 max-w-[560px]">
      <Card>
        <Row label="Current zone">
          {payload.zoneConfigured ? <Badge tone="success">configured</Badge> : <Badge tone="warning">not set</Badge>}
        </Row>
        <Row label="Wall height / thickness (m)" hint="How tall the invisible zone walls are.">
          <NumberField value={thickness} onChange={setThickness} min={1} max={50} step={0.5} />
        </Row>
      </Card>
      <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3 text-[12.5px] text-[#909296] leading-relaxed">
        The zone editor puts you in a flying camera:{' '}
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">WASD</kbd>{' '}
        to fly (<kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">Q</kbd>/
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">E</kbd>{' '}
        down/up, hold SHIFT for speed), mouse to aim.{' '}
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">LMB</kbd>{' '}
        places a corner under the crosshair (3 minimum),{' '}
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">RMB</kbd>{' '}
        removes the last one, walls draw live.{' '}
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">ENTER</kbd>{' '}
        confirms,{' '}
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">X</kbd>/
        <kbd className="px-1.5 py-0.5 rounded-[4px] bg-[#141517] border border-[#373a40] text-[11px] text-[#c1c2c5] font-mono">ESC</kbd>{' '}
        cancels. The saved area runs as a normal ox_lib poly zone.
      </div>
      <div className="flex justify-end">
        {/* The Lua handler closes the panel itself before starting the
            editor — sending setupClose from here too would race it and the
            zone action could be dropped by the setupOpen guard. */}
        <PrimaryButton onClick={() => act({ type: 'setZone', payload: { thickness } })}>
          <Icon name="target" className="w-3.5 h-3.5" /> Open zone editor
        </PrimaryButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Points — list / move / edit / delete, with locator lines.
// ---------------------------------------------------------------------------

const TYPE_LABEL: Record<string, string> = {
  zone: 'Zone', station: 'Stations', stash: 'Stashes', crafting: 'Prep stations',
  tray: 'Trays', register: 'Registers', orderPoint: 'Order counters',
  viewOrders: 'Order queue terminals', chair: 'Chairs', manager: 'Manager targets',
  offlineshop: 'Offline shops',
};

const MOVABLE = new Set([
  'station', 'stash', 'crafting', 'tray', 'register',
  'orderPoint', 'viewOrders', 'manager', 'offlineshop',
]);

function specForPointType(pt: string): Spec | null {
  return SPECS.find((s) => s.pointType === pt) ?? null;
}

function pointSummary(p: SetupPoint): string {
  const d = p.data ?? {};
  if (p.point_type === 'zone') return `${d.points?.length ?? 0} corners · ${d.thickness ?? '?'}m thick`;
  if (p.point_type === 'tray') return `${d.slots ?? '?'} slots · ${d.weight ?? '?'} weight`;
  if (p.point_type === 'chair') return 'sit anchor';
  if (p.point_type === 'offlineshop') return `${d.label ?? 'Store'} · ${d.enabled === false ? 'disabled' : 'enabled'}`;
  return d.label ?? d.text ?? '—';
}

function PointsPage({
  payload,
  onEdit,
}: {
  payload: SetupPayload;
  onEdit: (p: SetupPoint, spec: Spec) => void;
}) {
  const [query, setQuery] = useState('');
  const [hovered, setHovered] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);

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
      if (q && !pointSummary(p).toLowerCase().includes(q) && !p.point_type.includes(q)) continue;
      const list = m.get(p.point_type) ?? [];
      list.push(p);
      m.set(p.point_type, list);
    }
    return m;
  }, [payload.points, query]);

  if (payload.points.length === 0) {
    return (
      <div className="h-full grid place-items-center text-center">
        <div>
          <Icon name="pin" className="w-8 h-8 text-[#373a40] mx-auto mb-3" />
          <div className="text-[13px] text-[#909296]">Nothing placed yet — use the Place screen.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1 h-9 px-3 bg-[#141517] border border-[#373a40] rounded-[8px] flex items-center gap-2">
          <Icon name="search" className="w-3.5 h-3.5 text-[#5c5f66]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search points…"
            className="flex-1 bg-transparent text-[13px] text-[#c1c2c5]"
          />
        </div>
        <span className="text-[11.5px] text-[#5c5f66] inline-flex items-center gap-1">
          <Icon name="pin" className="w-3 h-3" /> hover to locate
        </span>
      </div>

      {Array.from(groups.entries()).map(([type, list]) => (
        <div key={type}>
          <SectionLabel>
            {TYPE_LABEL[type] ?? type} · {list.length}
          </SectionLabel>
          <div className="space-y-1.5">
            {list.map((p) => {
              const spec = specForPointType(p.point_type);
              return (
                <div
                  key={p.id}
                  className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3 py-2 flex items-center gap-2.5"
                  onMouseEnter={() => setHovered(p.id)}
                  onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
                >
                  <span className="grid place-items-center min-w-[42px] h-6 px-1.5 rounded-[6px] bg-[#141517] border border-[#373a40] text-[10px] font-semibold text-[#909296] tabular-nums shrink-0">
                    #{p.id}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium text-[#c1c2c5] truncate">
                      {p.data?.label ?? TYPE_LABEL[p.point_type] ?? p.point_type}
                    </div>
                    <div className="text-[11px] text-[#909296] truncate">{pointSummary(p)}</div>
                  </div>
                  {MOVABLE.has(p.point_type) && (
                    <OutlineButton
                      small
                      onClick={() =>
                        act({ type: 'editPoint', payload: { type: p.point_type, id: p.id, data: p.data, moveHere: true } })
                      }
                    >
                      <Icon name="pin" className="w-3.5 h-3.5" /> Move here
                    </OutlineButton>
                  )}
                  {MOVABLE.has(p.point_type) && payload.gizmoAvailable && (
                    <OutlineButton
                      small
                      onClick={() =>
                        act({ type: 'editPoint', payload: { type: p.point_type, id: p.id, data: p.data, useGizmo: true } })
                      }
                    >
                      <Icon name="target" className="w-3.5 h-3.5" /> Gizmo
                    </OutlineButton>
                  )}
                  {spec && p.point_type !== 'chair' && (
                    <IconButton icon="pencil" title="Edit fields" onClick={() => onEdit(p, spec)} />
                  )}
                  {confirmDel !== p.id ? (
                    <IconButton icon="trash" danger title="Delete" onClick={() => setConfirmDel(p.id)} />
                  ) : (
                    <div className="flex items-center gap-1">
                      <OutlineButton small muted onClick={() => setConfirmDel(null)}>Cancel</OutlineButton>
                      <OutlineButton
                        small
                        danger
                        onClick={() => {
                          act({ type: 'deletePoint', payload: { type: p.point_type, id: p.id } });
                          setConfirmDel(null);
                        }}
                      >
                        Delete
                      </OutlineButton>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PointEditForm({
  payload,
  point,
  spec,
  onDone,
}: {
  payload: SetupPayload;
  point: SetupPoint;
  spec: Spec;
  onDone: () => void;
}) {
  const [values, setValues] = useState<Record<string, any>>(() => {
    const v: Record<string, any> = {};
    for (const f of spec.fields) {
      // The stored key for stationType is `type` after sanitize — map back.
      if (f.key === 'stationType') {
        const t = point.data?.type;
        v[f.key] = Array.isArray(t) ? (t.length > 1 ? 'both' : t[0]) : (t ?? f.def);
      } else {
        v[f.key] = point.data?.[f.key] ?? f.def;
      }
    }
    return v;
  });
  const set = (k: string, v: any) => setValues((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="space-y-3 max-w-[600px]">
      <div className="text-[12px] text-[#909296]">
        Position stays where it is — use “Move here” / gizmo on the Points list
        to reposition. This form only edits the fields.
      </div>
      <Card>{fieldControls(spec.fields, values, set)}</Card>
      <div className="flex items-center justify-end gap-2">
        <OutlineButton muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          onClick={() => {
            act({
              type: 'editPoint',
              payload: { type: point.point_type, id: point.id, data: { ...point.data, ...values } },
            });
            onDone();
          }}
        >
          <Icon name="check" className="w-3.5 h-3.5" /> Save changes
        </PrimaryButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Prep recipes
// ---------------------------------------------------------------------------

function RecipesPage({ payload, onPick }: { payload: SetupPayload; onPick: (dbId: number) => void }) {
  const [hovered, setHovered] = useState<number | null>(null);

  useLineTargets(
    payload.prepStations
      .filter((s) => s.coords)
      .map((s) => ({ ...s.coords!, active: s.dbId === hovered })),
  );

  if (payload.prepStations.length === 0) {
    return (
      <div className="h-full grid place-items-center text-center">
        <div>
          <Icon name="flask" className="w-8 h-8 text-[#373a40] mx-auto mb-3" />
          <div className="text-[13px] text-[#909296]">No prep stations yet — place one first.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="text-[12px] text-[#909296] mb-1">
        Pick a station — hover to draw a line to it in the world.
      </div>
      {payload.prepStations.map((s) => (
        <div
          key={s.dbId}
          onClick={() => onPick(s.dbId)}
          onMouseEnter={() => setHovered(s.dbId)}
          onMouseLeave={() => setHovered((h) => (h === s.dbId ? null : h))}
          className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-[#2c2e33] hover:border-white/25 transition-colors"
        >
          <Icon name="flask" className="w-[18px] h-[18px] text-white" />
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-medium text-[#c1c2c5] truncate">{s.label}</div>
            <div className="text-[11.5px] text-[#909296]">
              {s.items.length} recipe{s.items.length === 1 ? '' : 's'}
            </div>
          </div>
          {s.coords && (
            <Icon name="pin" className={`w-3.5 h-3.5 ${hovered === s.dbId ? 'text-white' : 'text-[#5c5f66]'}`} />
          )}
          <Icon name="chevronRight" className="w-3.5 h-3.5 text-[#5c5f66]" />
        </div>
      ))}
    </div>
  );
}

function RecipesStationPage({ payload, stationDbId }: { payload: SetupPayload; stationDbId: number }) {
  const station = payload.prepStations.find((s) => s.dbId === stationDbId);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  if (!station) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-[#909296]">
          {station.items.length === 0 ? 'No recipes yet — add the first one.' : 'Recipes craftable at this station.'}
        </span>
        <PrimaryButton small onClick={() => setAdding((v) => !v)}>
          <Icon name="plus" className="w-3.5 h-3.5" /> {adding ? 'Cancel' : 'Add recipe'}
        </PrimaryButton>
      </div>

      {adding && (
        <SetupRecipeForm payload={payload} stationDbId={stationDbId} mode="add" onDone={() => setAdding(false)} />
      )}

      {station.items.map((r, i) => {
        const idx = i + 1;
        if (editing === idx) {
          return (
            <SetupRecipeForm
              key={i}
              payload={payload}
              stationDbId={stationDbId}
              mode="edit"
              idx={idx}
              recipe={r}
              onDone={() => setEditing(null)}
            />
          );
        }
        return (
          <div key={i} className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3 py-2.5 flex items-center gap-3">
            <ItemImage name={r.name} size={30} />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-[#c1c2c5]">
                {r.name} <span className="text-[#909296] font-normal">× {r.count}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                {Object.entries(r.ingredients ?? {}).map(([n, q]) => (
                  <span key={n} className="inline-flex items-center gap-1 pl-0.5 pr-1.5 rounded-[5px] bg-[#1a1b1e] border border-[#373a40] text-[10.5px] text-[#909296]">
                    <ItemImage name={n} size={14} /> {n} × {q}
                  </span>
                ))}
              </div>
            </div>
            <span className="text-[11px] text-[#5c5f66] tabular-nums inline-flex items-center gap-1">
              <Icon name="clock" className="w-3 h-3" /> {r.duration}ms
            </span>
            <IconButton icon="pencil" title="Edit" onClick={() => setEditing(idx)} />
            {confirmDel !== idx ? (
              <IconButton icon="trash" danger title="Delete" onClick={() => setConfirmDel(idx)} />
            ) : (
              <div className="flex items-center gap-1">
                <OutlineButton small muted onClick={() => setConfirmDel(null)}>Cancel</OutlineButton>
                <OutlineButton
                  small
                  danger
                  onClick={() => {
                    act({ type: 'deletePrepRecipe', payload: { stationDbId, idx } });
                    setConfirmDel(null);
                  }}
                >
                  Delete
                </OutlineButton>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SetupRecipeForm({
  payload,
  stationDbId,
  mode,
  recipe,
  idx,
  onDone,
}: {
  payload: SetupPayload;
  stationDbId: number;
  mode: 'add' | 'edit';
  recipe?: PrepRecipe;
  idx?: number;
  onDone: () => void;
}) {
  const [name, setName] = useState(recipe?.name ?? '');
  const [ings, setIngs] = useState<Record<string, number>>(recipe?.ingredients ?? {});
  const [count, setCount] = useState(recipe?.count ?? 1);
  const [duration, setDuration] = useState(recipe?.duration ?? 5000);
  const valid = name.trim() && Object.keys(ings).length > 0;

  return (
    <div className="rounded-[8px] border border-white/25 bg-[#25262b] p-3 space-y-2.5">
      <div className="grid grid-cols-12 gap-2.5">
        <label className="col-span-6 block">
          <div className="text-[11px] font-medium text-[#909296] mb-1">Output item</div>
          <ItemSelectField items={payload.ingredients} value={name} title="Pick the output item" onChange={setName} />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-[#909296] mb-1">Count</div>
          <NumberField value={count} onChange={setCount} min={1} max={100} className="w-full" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-[#909296] mb-1">Duration (ms)</div>
          <NumberField value={duration} onChange={setDuration} min={100} max={60000} className="w-full" />
        </label>
        <label className="col-span-12 block">
          <div className="text-[11px] font-medium text-[#909296] mb-1">Ingredients</div>
          <ItemMultiField items={payload.ingredients} value={ings} allowDecimal title="Pick ingredients" onChange={setIngs} />
        </label>
      </div>
      <div className="flex items-center justify-end gap-2">
        <OutlineButton small muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          small
          disabled={!valid}
          onClick={() => {
            const ingredients = Object.entries(ings).map(([k, v]) => `${k}:${v}`).join(', ');
            act({
              type: mode === 'add' ? 'addPrepRecipe' : 'editPrepRecipe',
              payload: { stationDbId, idx, name, ingredients, count, duration },
            });
            onDone();
          }}
        >
          <Icon name="check" className="w-3.5 h-3.5" /> {mode === 'add' ? 'Add recipe' : 'Save'}
        </PrimaryButton>
      </div>
    </div>
  );
}
