// /managebusiness — the boss dashboard, drawn in the drugcreator shell:
// fixed centered panel, dark header, 196px sidebar nav, scrollable content.
// Every mutation goes through the single dashboardAction NUI callback and the
// Lua side pushes a fresh payload via updateManagerDashboard.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import {
  Badge, Card, Icon, IconButton, NumberField, OutlineButton, PrimaryButton,
  Row, SectionLabel, SelectField, Stepper, TextField, Toggle,
} from '../controls';
import ItemPicker, { ItemImage, ItemSelectField, ItemMultiField, pointCoords, useLineTargets } from './ItemPicker';
import type {
  BusinessItem, DashboardAction, DashboardPayload, DispatchOrder,
  PrepRecipe, PrepStation, SetupPoint,
} from '../types';

function act(action: DashboardAction) {
  return fetchNui('dashboardAction', action);
}

type TabKey = 'overview' | 'items' | 'prep' | 'equipment' | 'shop' | 'art' | 'queue';

const TABS: { key: TabKey; label: string; icon: string; show: (p: DashboardPayload) => boolean }[] = [
  { key: 'overview', label: 'Overview', icon: 'grid', show: () => true },
  { key: 'items', label: 'Menu items', icon: 'list', show: () => true },
  { key: 'prep', label: 'Prep recipes', icon: 'flask', show: (p) => p.capabilities.canManagePrep },
  { key: 'equipment', label: 'Equipment', icon: 'pin', show: (p) => p.capabilities.isManager && (p.points?.length ?? 0) > 0 },
  { key: 'shop', label: 'Offline shop', icon: 'store', show: (p) => p.capabilities.canManageShop && !!p.shop },
  { key: 'art', label: 'Wall art', icon: 'image', show: (p) => p.capabilities.canManagePaintings && p.paintings.length > 0 },
  { key: 'queue', label: 'Live queue', icon: 'clipboard', show: () => true },
];

export default function ManagerDashboard({
  payload,
  visible,
  orders,
  onClose,
  onOpenSettings,
}: {
  payload: DashboardPayload;
  visible: boolean;
  orders: DispatchOrder[];
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const tabs = useMemo(() => TABS.filter((t) => t.show(payload)), [payload]);
  const [tab, setTab] = useState<TabKey>('overview');

  useEffect(() => {
    if (!tabs.find((t) => t.key === tab)) setTab(tabs[0]?.key ?? 'overview');
  }, [tabs, tab]);

  const close = useCallback(() => {
    onClose();
    fetchNui('dashboardClose', {});
  }, [onClose]);

  useEffect(() => {
    function onEscape() {
      close();
    }
    window.addEventListener('nexdev-dashboard-escape', onEscape);
    return () => window.removeEventListener('nexdev-dashboard-escape', onEscape);
  }, [close]);

  const bizOrders = orders.filter((o) => o.business === payload.business);

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[1100px] max-w-[96vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}
        style={{ height: 'min(740px, 92vh)' }}
      >
        {/* Header */}
        <div className="h-[56px] px-5 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          <div className="grid place-items-center w-8 h-8 rounded-[8px] bg-white text-black font-bold text-[13px]">
            {(payload.businessLabel || '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-white leading-tight truncate">
              {payload.businessLabel}
            </div>
            <div className="text-[11px] text-[#909296] leading-tight font-mono truncate">
              {payload.jobName ?? payload.business}
            </div>
          </div>
          {payload.shop && (
            <Badge tone={payload.shopStatus === 'live' ? 'success' : payload.shopStatus === 'broken' ? 'danger' : 'default'}>
              shop {payload.shopStatus}
            </Badge>
          )}
          <IconButton icon="reset" title="Refresh" onClick={() => act({ type: 'refresh' })} />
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

        {/* Body */}
        <div className="flex-1 min-h-0 flex">
          {/* Sidebar */}
          <div className="w-[196px] shrink-0 bg-[#141517] border-r border-[#2c2e33] py-3 px-2 flex flex-col gap-0.5">
            {tabs.map((t) => {
              const active = t.key === tab;
              return (
                <div
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`h-9 px-3 rounded-[8px] flex items-center gap-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-[#25262b] text-white' : 'text-[#909296] hover:text-[#c1c2c5] hover:bg-[#1e1f23]'
                  }`}
                >
                  <Icon name={t.icon} className="w-4 h-4" />
                  <span className="text-[13px] font-medium">{t.label}</span>
                  {t.key === 'queue' && bizOrders.length > 0 && (
                    <span className="ml-auto min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-white text-black text-[10px] font-bold tabular-nums">
                      {bizOrders.length}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Content */}
          <div key={tab} className="nexdev-tab-in flex-1 min-w-0 min-h-0 overflow-y-auto p-5">
            {tab === 'overview' && <OverviewTab payload={payload} liveCount={bizOrders.length} />}
            {tab === 'items' && <ItemsTab payload={payload} />}
            {tab === 'prep' && <PrepTab payload={payload} />}
            {tab === 'equipment' && <EquipmentTab payload={payload} />}
            {tab === 'shop' && <ShopTab payload={payload} />}
            {tab === 'art' && <ArtTab payload={payload} />}
            {tab === 'queue' && <QueueTab orders={bizOrders} />}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3">
      <div className="text-[11px] text-[#909296] font-medium">{label}</div>
      <div className="text-[22px] font-semibold text-white tabular-nums leading-tight mt-0.5">{value}</div>
    </div>
  );
}

function OverviewTab({ payload, liveCount }: { payload: DashboardPayload; liveCount: number }) {
  const s = payload.stats;
  const activityLabel: Record<string, string> = {
    order_placed: 'Order placed',
    order_ready: 'Order ready',
    order_completed: 'Order completed',
    order_cancelled: 'Order cancelled',
    item_created: 'Item created',
    shop_opened: 'Shop opened',
    shop_closed: 'Shop closed',
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-3">
        <Stat label="Orders today" value={s.todayOrders} />
        <Stat label="Revenue today" value={`$${s.todayRevenue}`} />
        <Stat label="Menu items live" value={`${s.activeItems}/${s.totalItems}`} />
        <Stat label="Open tickets" value={liveCount} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <SectionLabel>Top sellers</SectionLabel>
          <Card>
            {payload.history.topSellers.length === 0 && (
              <div className="py-4 text-[12px] text-[#5c5f66]">No sales recorded this session.</div>
            )}
            {payload.history.topSellers.map((t, i) => (
              <div key={i} className="py-2.5 flex items-center gap-3">
                <span className="w-5 text-[12px] text-[#5c5f66] tabular-nums">{i + 1}.</span>
                <span className="flex-1 text-[13px] text-[#c1c2c5] truncate">{t.label}</span>
                <span className="text-[12px] text-[#909296] tabular-nums">{t.count} sold</span>
                <span className="text-[12.5px] text-white font-medium tabular-nums">${t.revenue}</span>
              </div>
            ))}
          </Card>
        </div>
        <div>
          <SectionLabel>Recent activity</SectionLabel>
          <Card className="max-h-[320px] overflow-y-auto">
            {payload.history.activity.length === 0 && (
              <div className="py-4 text-[12px] text-[#5c5f66]">Nothing yet this session.</div>
            )}
            {payload.history.activity.map((a, i) => (
              <div key={i} className="py-2 flex items-center gap-3">
                <span className="flex-1 text-[12.5px] text-[#c1c2c5]">
                  {activityLabel[a.type] ?? a.type}
                  {a.customer ? <span className="text-[#909296]"> — {a.customer}</span> : null}
                  {a.itemLabel ? <span className="text-[#909296]"> — {a.itemLabel}</span> : null}
                </span>
                {a.total != null && <span className="text-[12px] text-[#909296] tabular-nums">${a.total}</span>}
                <span className="text-[11px] text-[#5c5f66] tabular-nums">
                  {Math.max(0, Math.round((a.ageMs ?? 0) / 1000))}s ago
                </span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Menu items — list + editor.
// ---------------------------------------------------------------------------

function ItemsTab({ payload }: { payload: DashboardPayload }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const selected = payload.items.find((i) => i.id === selectedId) ?? null;

  return (
    <div className="flex gap-4 h-full min-h-0">
      {/* List */}
      <div className="w-[340px] shrink-0 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-2">
          <SectionLabel>Menu ({payload.items.length})</SectionLabel>
          <PrimaryButton small onClick={() => { setCreating(true); setSelectedId(null); }}>
            <Icon name="plus" className="w-3.5 h-3.5" /> New item
          </PrimaryButton>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
          {payload.items.map((item) => (
            <div
              key={item.id}
              onClick={() => { setSelectedId(item.id); setCreating(false); }}
              className={`rounded-[8px] border px-3 py-2.5 cursor-pointer transition-colors ${
                selectedId === item.id
                  ? 'border-white/50 bg-[#2c2e33]'
                  : 'border-[#373a40] bg-[#25262b] hover:bg-[#2c2e33]'
              }`}
            >
              <div className="flex items-center gap-3">
                {item.url ? (
                  <img src={item.url} className="w-9 h-9 object-contain rounded-[6px]" draggable={false} />
                ) : (
                  <span className="grid place-items-center w-9 h-9 rounded-[6px] bg-[#141517] border border-[#373a40] text-[#5c5f66]">
                    <Icon name="box" className="w-4 h-4" />
                  </span>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-[#c1c2c5] truncate">{item.label}</div>
                  <div className="text-[11px] text-[#909296]">
                    ${item.price} · {item.type}
                  </div>
                </div>
                <Badge tone={item.inuse === 1 ? 'success' : 'default'}>
                  {item.inuse === 1 ? 'live' : 'off'}
                </Badge>
              </div>
            </div>
          ))}
          {payload.items.length === 0 && (
            <div className="py-8 text-center text-[12px] text-[#5c5f66]">
              No menu items yet — create the first one.
            </div>
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto pr-1">
        {creating ? (
          <CreateItemForm payload={payload} onDone={() => setCreating(false)} />
        ) : selected ? (
          <ItemEditor key={selected.id} payload={payload} item={selected} onDeleted={() => setSelectedId(null)} />
        ) : (
          <div className="h-full grid place-items-center text-center">
            <div>
              <Icon name="list" className="w-8 h-8 text-[#373a40] mx-auto mb-3" />
              <div className="text-[13px] text-[#909296]">Select a menu item to edit it,</div>
              <div className="text-[13px] text-[#909296]">or create a new one.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CreateItemForm({ payload, onDone }: { payload: DashboardPayload; onDone: () => void }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [image, setImage] = useState('');
  const [type, setType] = useState(payload.menuTypes[0]?.value ?? 'main');
  const valid = name.trim() && desc.trim() && image.trim();

  return (
    <div>
      <SectionLabel>Create menu item</SectionLabel>
      <Card>
        <Row label="Name" hint="Shown on the menu (max 40 chars).">
          <TextField value={name} onChange={setName} placeholder="Cheeseburger" />
        </Row>
        <Row label="Description">
          <TextField value={desc} onChange={setDesc} placeholder="A classic." />
        </Row>
        <Row label="Image URL" hint="https:// — ibb.co, i.postimg.cc or r2.fivemanage.com.">
          <TextField value={image} onChange={setImage} placeholder="https://r2.fivemanage.com/…png" />
        </Row>
        <Row label="Category">
          <SelectField value={type} onChange={setType} className="w-[160px]">
            {payload.menuTypes.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </SelectField>
        </Row>
      </Card>
      <div className="flex items-center justify-end gap-2 mt-3">
        <OutlineButton muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          disabled={!valid}
          onClick={() => {
            act({ type: 'createItem', payload: { name, desc, image, type } });
            onDone();
          }}
        >
          <Icon name="check" className="w-3.5 h-3.5" /> Create
        </PrimaryButton>
      </div>
    </div>
  );
}

function ItemEditor({
  payload,
  item,
  onDeleted,
}: {
  payload: DashboardPayload;
  item: BusinessItem;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(item.label ?? '');
  const [desc, setDesc] = useState(item.description ?? '');
  const [image, setImage] = useState(item.url ?? '');
  const [price, setPrice] = useState(item.price);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const menuType = payload.menuTypes.find((m) => m.value === item.type);
  const slotCount = menuType?.amount ?? 0;
  // Offer the WHOLE curated registry. The old food/drink foodType filter
  // predates the registry and starves the pool on servers where items don't
  // carry ox foodType tags (e.g. only mustard shows). The picker's category
  // chips handle narrowing instead.
  const poolAll = payload.ingredients;

  // Recipe map → per-slot array (Lua expects an ordered array sized slotCount).
  const initialSlots = useMemo(() => {
    const slots: string[] = Array(slotCount).fill('');
    let idx = 0;
    const rec = item.recipe;
    if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
      for (const [n, q] of Object.entries(rec as Record<string, number>)) {
        for (let k = 0; k < q && idx < slotCount; k++) slots[idx++] = n;
      }
    }
    return slots;
  }, [item.id, item.recipe, slotCount]);
  const [slots, setSlots] = useState(initialSlots);
  useEffect(() => setSlots(initialSlots), [initialSlots]);

  const stationValues: (string | number)[] = Array.isArray(item.station) ? item.station : [];
  const stationOptions = payload.stations.filter((s) =>
    s.type.includes(item.type === 'drink' ? 'drink' : 'food'),
  );

  const detailsDirty = name !== (item.label ?? '') || desc !== (item.description ?? '') || image !== (item.url ?? '');
  const recipeDirty = slots.join('|') !== initialSlots.join('|');

  return (
    <div className="space-y-4">
      {/* Identity */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <SectionLabel>Details</SectionLabel>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[#909296]">Available</span>
            <Toggle
              checked={item.inuse === 1}
              onChange={() => act({ type: 'toggleAvailability', payload: { id: item.id } })}
            />
          </div>
        </div>
        <Card>
          <Row label="Name">
            <TextField value={name} onChange={setName} />
          </Row>
          <Row label="Description">
            <TextField value={desc} onChange={setDesc} />
          </Row>
          <Row label="Image URL">
            <TextField value={image} onChange={setImage} />
          </Row>
        </Card>
        {detailsDirty && (
          <div className="flex justify-end mt-2">
            <PrimaryButton
              small
              onClick={() => act({ type: 'editItem', payload: { id: item.id, name, desc, image } })}
            >
              <Icon name="check" className="w-3.5 h-3.5" /> Save details
            </PrimaryButton>
          </div>
        )}
      </div>

      {/* Price / emote / stations */}
      <div>
        <SectionLabel>Selling</SectionLabel>
        <Card>
          <Row label="Price" hint="Charged at registers, orders and the offline shop.">
            <NumberField value={price} onChange={setPrice} min={0} max={99999} />
            {price !== item.price && (
              <PrimaryButton small onClick={() => act({ type: 'setPrice', payload: { id: item.id, price } })}>
                Save
              </PrimaryButton>
            )}
          </Row>
          <Row label="Consume emote" hint="Played when a customer uses the item.">
            <SelectField
              value={item.emote ?? ''}
              onChange={(v) => act({ type: 'setEmote', payload: { id: item.id, emote: v } })}
            >
              <option value="" disabled>Select emote…</option>
              {payload.emotes.map((e) => (
                <option key={e.value} value={e.value}>{e.label}</option>
              ))}
            </SelectField>
          </Row>
          <Row label="Stations" hint="Where employees craft this item.">
            <div className="flex flex-wrap gap-1.5 justify-end max-w-[340px]">
              {stationOptions.length === 0 && (
                <span className="text-[12px] text-[#5c5f66]">No stations placed yet.</span>
              )}
              {stationOptions.map((s) => {
                const on = stationValues.includes(s.value);
                return (
                  <div
                    key={String(s.value)}
                    onClick={() => {
                      const next = on
                        ? stationValues.filter((v) => v !== s.value)
                        : [...stationValues, s.value];
                      act({ type: 'setStation', payload: { id: item.id, stations: next } });
                    }}
                    className={`h-8 px-3 inline-flex items-center rounded-[8px] text-[12.5px] font-medium cursor-pointer transition-colors ${
                      on ? 'bg-white text-black' : 'bg-[#25262b] border border-[#373a40] text-[#909296] hover:text-[#c1c2c5]'
                    }`}
                  >
                    {s.label}
                  </div>
                );
              })}
            </div>
          </Row>
        </Card>
      </div>

      {/* Recipe */}
      <div>
        <SectionLabel>
          Recipe — {slotCount} slot{slotCount === 1 ? '' : 's'}
        </SectionLabel>
        {slotCount === 0 ? (
          <div className="text-[12px] text-[#909296]">
            No recipe slots configured for the <b className="text-[#c1c2c5]">{item.type}</b> category — set
            MenuTypes via /setupbusiness.
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              {slots.map((slot, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="grid place-items-center w-7 h-7 rounded-[6px] bg-[#25262b] border border-[#373a40] text-[#909296] text-[11px] font-semibold tabular-nums shrink-0">
                    {i + 1}
                  </span>
                  <ItemSelectField
                    items={poolAll}
                    value={slot}
                    placeholder="— empty slot —"
                    title={`Slot ${i + 1} ingredient`}
                    onChange={(n) => {
                      const next = slots.slice();
                      next[i] = n;
                      setSlots(next);
                    }}
                  />
                  {slot && (
                    <IconButton
                      icon="close"
                      title="Clear slot"
                      onClick={() => {
                        const next = slots.slice();
                        next[i] = '';
                        setSlots(next);
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 mt-2">
              <OutlineButton
                small
                muted
                onClick={() => {
                  const empty = Array(slotCount).fill('');
                  setSlots(empty);
                  act({ type: 'setRecipe', payload: { id: item.id, recipe: empty } });
                }}
              >
                Clear recipe
              </OutlineButton>
              <PrimaryButton
                small
                disabled={!recipeDirty}
                onClick={() => act({ type: 'setRecipe', payload: { id: item.id, recipe: slots } })}
              >
                <Icon name="check" className="w-3.5 h-3.5" /> Save recipe
              </PrimaryButton>
            </div>
          </>
        )}
      </div>

      {/* Overrides */}
      <div>
        <SectionLabel>Overrides</SectionLabel>
        <Card>
          <OverrideRow
            label="Nutrition"
            hint="0–100. Blank = derive from recipe ingredients."
            current={item.nutrition_amount ?? null}
            onSave={(v) => act({ type: 'setNutrition', payload: { id: item.id, amount: v } })}
          />
          <OverrideRow
            label="Alcohol"
            hint="0–100. Blank = derive from recipe ingredients."
            current={item.alcohol_amount ?? null}
            onSave={(v) => act({ type: 'setAlcohol', payload: { id: item.id, amount: v } })}
          />
        </Card>
      </div>

      {/* Danger zone */}
      <div className="flex items-center justify-end gap-2 pt-1 pb-2">
        {!confirmDelete ? (
          <OutlineButton danger small onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" className="w-3.5 h-3.5" /> Delete item
          </OutlineButton>
        ) : (
          <>
            <span className="text-[12px] text-[#909296]">Delete “{item.label}” permanently?</span>
            <OutlineButton small muted onClick={() => setConfirmDelete(false)}>Keep it</OutlineButton>
            <OutlineButton
              danger
              small
              onClick={() => {
                act({ type: 'deleteItem', payload: { id: item.id } });
                onDeleted();
              }}
            >
              <Icon name="trash" className="w-3.5 h-3.5" /> Yes, delete
            </OutlineButton>
          </>
        )}
      </div>
    </div>
  );
}

function OverrideRow({
  label,
  hint,
  current,
  onSave,
}: {
  label: string;
  hint: string;
  current: number | null;
  onSave: (v: number | null) => void;
}) {
  const [raw, setRaw] = useState(current == null ? '' : String(current));
  useEffect(() => setRaw(current == null ? '' : String(current)), [current]);
  const parsed = raw.trim() === '' ? null : Math.max(0, Math.min(100, parseInt(raw, 10) || 0));
  const dirty = parsed !== (current ?? null);
  return (
    <Row label={label} hint={hint}>
      <input
        value={raw}
        onChange={(e) => setRaw(e.target.value.replace(/[^0-9]/g, ''))}
        placeholder="auto"
        className="h-9 w-[90px] px-3 bg-[#25262b] border border-[#373a40] rounded-[8px] text-[#c1c2c5] text-[14px] focus:border-white/40 transition-colors"
      />
      {dirty && (
        <PrimaryButton small onClick={() => onSave(parsed)}>
          Save
        </PrimaryButton>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Prep recipes — stations with locator lines, picker-driven forms.
// ---------------------------------------------------------------------------

function PrepTab({ payload }: { payload: DashboardPayload }) {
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
          <div className="text-[13px] text-[#909296]">No prep stations placed yet.</div>
          <div className="text-[12px] text-[#5c5f66]">Add one via /setupbusiness → Place.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-[12px] text-[#909296] flex items-center gap-1.5">
        <Icon name="pin" className="w-3.5 h-3.5" />
        Hover a station to draw a line to it in the world.
      </div>
      {payload.prepStations.map((station) => (
        <PrepStationCard
          key={station.dbId}
          payload={payload}
          station={station}
          onHover={(on) => setHovered(on ? station.dbId : null)}
        />
      ))}
    </div>
  );
}

function PrepStationCard({
  payload,
  station,
  onHover,
}: {
  payload: DashboardPayload;
  station: PrepStation;
  onHover: (on: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);

  return (
    <div
      className="rounded-[8px] border border-[#373a40] bg-[#25262b] overflow-hidden hover:border-white/25 transition-colors"
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <div className="px-4 py-3 bg-[#141517]/60 border-b border-[#2c2e33] flex items-center gap-3">
        <Icon name="flask" className="w-4 h-4 text-white" />
        <span className="flex-1 text-[14px] font-semibold text-white truncate">{station.label}</span>
        <Badge>{station.items.length} recipe{station.items.length === 1 ? '' : 's'}</Badge>
        <PrimaryButton small onClick={() => setAdding((v) => !v)}>
          <Icon name="plus" className="w-3.5 h-3.5" /> Add
        </PrimaryButton>
      </div>

      <div className="p-3 space-y-2">
        {adding && (
          <PrepRecipeForm
            payload={payload}
            stationDbId={station.dbId}
            mode="add"
            onDone={() => setAdding(false)}
          />
        )}
        {station.items.length === 0 && !adding && (
          <div className="px-1 py-2 text-[12px] text-[#5c5f66]">No recipes yet.</div>
        )}
        {station.items.map((r, i) => {
          const idx = i + 1;
          if (editing === idx) {
            return (
              <PrepRecipeForm
                key={i}
                payload={payload}
                stationDbId={station.dbId}
                mode="edit"
                idx={idx}
                recipe={r}
                onDone={() => setEditing(null)}
              />
            );
          }
          return (
            <div key={i} className="rounded-[8px] border border-[#373a40] bg-[#1a1b1e] px-3 py-2 flex items-center gap-3">
              <ItemImage name={r.name} size={30} />
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium text-[#c1c2c5]">
                  {r.name} <span className="text-[#909296] font-normal">× {r.count}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  {Object.entries(r.ingredients ?? {}).map(([n, q]) => (
                    <span key={n} className="inline-flex items-center gap-1 pl-0.5 pr-1.5 rounded-[5px] bg-[#25262b] border border-[#373a40] text-[10.5px] text-[#909296]">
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
                <IconButton icon="trash" title="Delete" danger onClick={() => setConfirmDel(idx)} />
              ) : (
                <div className="flex items-center gap-1">
                  <OutlineButton small muted onClick={() => setConfirmDel(null)}>Cancel</OutlineButton>
                  <OutlineButton
                    small
                    danger
                    onClick={() => {
                      act({ type: 'deletePrepRecipe', payload: { stationDbId: station.dbId, idx } });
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
  );
}

function PrepRecipeForm({
  payload,
  stationDbId,
  mode,
  recipe,
  idx,
  onDone,
}: {
  payload: DashboardPayload;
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
    <div className="rounded-[8px] border border-white/25 bg-[#1a1b1e] p-3 space-y-2.5">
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
            // Server consumes the "item:qty,item:qty" string — build it here.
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

// ---------------------------------------------------------------------------
// Equipment — reposition / delete placed points with locator lines.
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

function pointSummary(p: SetupPoint): string {
  const d = p.data ?? {};
  if (p.point_type === 'zone') return `${d.points?.length ?? 0} corners · ${d.thickness ?? '?'}m thick`;
  if (p.point_type === 'tray') return `${d.slots ?? '?'} slots · ${d.weight ?? '?'} weight`;
  if (p.point_type === 'chair') return 'sit anchor';
  if (p.point_type === 'offlineshop') return `${d.label ?? 'Store'} · ${d.enabled === false ? 'disabled' : 'enabled'}`;
  return d.label ?? d.text ?? '—';
}

function EquipmentTab({ payload }: { payload: DashboardPayload }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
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
    const m = new Map<string, SetupPoint[]>();
    for (const p of points) {
      const list = m.get(p.point_type) ?? [];
      list.push(p);
      m.set(p.point_type, list);
    }
    return m;
  }, [points]);

  return (
    <div className="space-y-4">
      <div className="text-[12px] text-[#909296] flex items-center gap-1.5">
        <Icon name="pin" className="w-3.5 h-3.5" />
        Hover a row to draw a line to it. “Move here” re-anchors it to where you're standing — no re-adding.
      </div>
      {Array.from(groups.entries()).map(([type, list]) => (
        <div key={type}>
          <SectionLabel>
            {TYPE_LABEL[type] ?? type} · {list.length}
          </SectionLabel>
          <div className="space-y-1.5">
            {list.map((p) => (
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
                      act({ type: 'movePoint', payload: { type: p.point_type, id: p.id, data: p.data, moveHere: true } })
                    }
                  >
                    <Icon name="pin" className="w-3.5 h-3.5" /> Move here
                  </OutlineButton>
                )}
                {MOVABLE.has(p.point_type) && payload.gizmoAvailable && (
                  <OutlineButton
                    small
                    onClick={() =>
                      act({ type: 'movePoint', payload: { type: p.point_type, id: p.id, data: p.data, useGizmo: true } })
                    }
                  >
                    <Icon name="target" className="w-3.5 h-3.5" /> Gizmo
                  </OutlineButton>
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
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Offline shop
// ---------------------------------------------------------------------------

interface StockRow {
  bId: number;
  label?: string;
  name?: string;
  count?: number;
  price?: number;
  url?: string;
}

function ShopTab({ payload }: { payload: DashboardPayload }) {
  const shop = payload.shop!;
  const [stockable, setStockable] = useState<StockRow[] | null>(null);
  const [shelves, setShelves] = useState<StockRow[] | null>(null);
  const [amounts, setAmounts] = useState<Record<number, number>>({});
  const [withdrawals, setWithdrawals] = useState<Record<number, number>>({});
  const [confirmClear, setConfirmClear] = useState(false);

  const loadStockable = useCallback(async () => {
    const res = await fetchNui<{ items: StockRow[] }>('shopFetchStockable', { business: payload.business });
    setStockable(res?.items ?? []);
  }, [payload.business]);

  const loadShelves = useCallback(async () => {
    const res = await fetchNui<{ items: StockRow[] }>('shopFetchShelves', { business: payload.business });
    setShelves(res?.items ?? []);
  }, [payload.business]);

  useEffect(() => {
    loadStockable();
    loadShelves();
  }, [loadStockable, loadShelves]);

  async function stock(row: StockRow) {
    const count = amounts[row.bId] ?? 1;
    const res = await fetchNui<{ ok: boolean; error?: string }>('shopStock', {
      business: payload.business,
      bId: row.bId,
      count,
    });
    if (res?.ok) {
      loadStockable();
      loadShelves();
    }
  }

  async function withdraw(row: StockRow) {
    const count = withdrawals[row.bId] ?? 1;
    const res = await fetchNui<{ ok: boolean; error?: string }>('shopWithdraw', {
      business: payload.business,
      bId: row.bId,
      count,
    });
    if (res?.ok) {
      loadStockable();
      loadShelves();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <SectionLabel>Status</SectionLabel>
        <Card>
          <Row label="Master switch" hint="Off = the shop ped never spawns, even off-shift.">
            <Toggle
              checked={shop.enabled}
              onChange={(v) => act({ type: 'shopMasterToggle', payload: { enabled: v } })}
            />
          </Row>
          <Row label="Serving customers" hint="Open or close the shop right now.">
            <Badge tone={shop.open ? 'success' : 'default'}>{shop.open ? 'open' : 'closed'}</Badge>
            <Toggle
              checked={shop.open}
              onChange={(v) => act({ type: 'shopOpenToggle', payload: { open: v } })}
            />
          </Row>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Stock shelves */}
        <div>
          <SectionLabel>Stock the shelves</SectionLabel>
          <div className="space-y-1.5">
            {stockable === null && <div className="text-[12px] text-[#5c5f66]">Loading…</div>}
            {stockable?.length === 0 && (
              <div className="text-[12px] text-[#5c5f66]">
                Nothing stockable — craft menu items first; finished products in your inventory appear here.
              </div>
            )}
            {stockable?.map((row) => (
              <div key={row.bId} className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3 py-2 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] text-[#c1c2c5] truncate">{row.label ?? row.name ?? `#${row.bId}`}</div>
                  {row.count != null && <div className="text-[11px] text-[#909296]">{row.count} in your inventory</div>}
                </div>
                <Stepper
                  value={amounts[row.bId] ?? 1}
                  min={1}
                  max={Math.max(1, row.count ?? 99)}
                  onChange={(v) => setAmounts((a) => ({ ...a, [row.bId]: v }))}
                />
                <PrimaryButton small onClick={() => stock(row)}>Stock</PrimaryButton>
              </div>
            ))}
          </div>
        </div>

        {/* Shelves */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <SectionLabel>On the shelves</SectionLabel>
            {!confirmClear ? (
              <OutlineButton small muted onClick={() => setConfirmClear(true)}>
                Clear all
              </OutlineButton>
            ) : (
              <div className="flex items-center gap-1">
                <OutlineButton small muted onClick={() => setConfirmClear(false)}>Keep</OutlineButton>
                <OutlineButton
                  small
                  danger
                  onClick={async () => {
                    setConfirmClear(false);
                    await fetchNui('shopClearStock', { business: payload.business });
                    loadShelves();
                  }}
                >
                  Wipe stock
                </OutlineButton>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            {shelves === null && <div className="text-[12px] text-[#5c5f66]">Loading…</div>}
            {shelves?.length === 0 && <div className="text-[12px] text-[#5c5f66]">Shelves are empty.</div>}
            {shelves?.map((row) => (
              <div key={row.bId} className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3 py-2 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] text-[#c1c2c5] truncate">{row.label ?? `#${row.bId}`}</div>
                  <div className="text-[11px] text-[#909296]">
                    {row.count ?? 0} stocked{row.price != null ? ` · $${row.price}` : ''}
                  </div>
                </div>
                <Stepper
                  value={withdrawals[row.bId] ?? 1}
                  min={1}
                  max={Math.max(1, row.count ?? 1)}
                  onChange={(v) => setWithdrawals((a) => ({ ...a, [row.bId]: v }))}
                />
                <OutlineButton small onClick={() => withdraw(row)}>Take back</OutlineButton>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wall art
// ---------------------------------------------------------------------------

function ArtTab({ payload }: { payload: DashboardPayload }) {
  return (
    <div>
      <SectionLabel>Wall art</SectionLabel>
      <div className="space-y-2">
        {payload.paintings.map((p) => (
          <PaintingRow key={p.id} id={p.id} label={p.label} url={p.url ?? ''} />
        ))}
      </div>
    </div>
  );
}

function PaintingRow({ id, label, url: initial }: { id: number; label: string; url: string }) {
  const [url, setUrl] = useState(initial);
  useEffect(() => setUrl(initial), [initial]);
  return (
    <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3 py-2.5 flex items-center gap-3">
      {initial ? (
        <img src={initial} className="w-12 h-9 object-cover rounded-[5px] border border-[#373a40]" draggable={false} />
      ) : (
        <span className="grid place-items-center w-12 h-9 rounded-[5px] bg-[#141517] border border-[#373a40] text-[#5c5f66]">
          <Icon name="image" className="w-4 h-4" />
        </span>
      )}
      <span className="text-[13px] text-[#c1c2c5] w-[120px] truncate shrink-0">{label}</span>
      <TextField value={url} onChange={setUrl} placeholder="https://…png" className="flex-1" />
      <PrimaryButton small disabled={url === initial} onClick={() => act({ type: 'setPaintingUrl', payload: { id, url } })}>
        Set
      </PrimaryButton>
      <OutlineButton small muted onClick={() => act({ type: 'resetPainting', payload: { id } })}>
        Reset
      </OutlineButton>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live queue (read-only view; employees act via the world zones / dispatch).
// ---------------------------------------------------------------------------

function QueueTab({ orders }: { orders: DispatchOrder[] }) {
  if (orders.length === 0) {
    return (
      <div className="h-full grid place-items-center text-center">
        <div>
          <Icon name="clipboard" className="w-8 h-8 text-[#373a40] mx-auto mb-3" />
          <div className="text-[13px] text-[#909296]">No open orders right now.</div>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {orders.map((o) => (
        <div key={o.id} className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[13px] font-semibold text-white tabular-nums">#{o.id}</span>
            <span className="text-[13px] text-[#c1c2c5] truncate">{o.customerName ?? 'Customer'}</span>
            <Badge tone={o.status === 'ready' ? 'success' : 'warning'}>{o.status}</Badge>
            <span className="ml-auto text-[13.5px] font-semibold text-white tabular-nums">${o.total}</span>
          </div>
          <div className="mt-1.5 text-[12px] text-[#909296]">
            {(o.items ?? []).map((it) => `${it.amount}× ${it.label ?? it.name ?? '?'}`).join(' · ')}
          </div>
        </div>
      ))}
    </div>
  );
}
