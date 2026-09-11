// /managebusiness — the boss dashboard. This is the business editor: menu
// items, prep recipes, equipment placement, the offline shop, wall art and the
// live order queue, all on one console screen (see shell.tsx for the chrome).
//
// Every mutation goes through the single dashboardAction NUI callback and the
// Lua side pushes a fresh payload via updateManagerDashboard.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import {
  Badge, Card, ActionButton, NumberField, OutlineButton, PrimaryButton,
  Row, SectionLabel, SelectField, sentence, Stepper, TextField, Toggle,
} from '../controls';
import { KeyHint, Shell, TextButton } from '../shell';
import ItemPicker, { ItemImage, ItemSelectField, ItemMultiField, pointCoords, useLineTargets } from './ItemPicker';
import type {
  BusinessItem, DashboardAction, DashboardPayload, DispatchOrder,
  HourlyBucket, PrepRecipe, PrepStation, SetupPoint,
} from '../types';

function act(action: DashboardAction) {
  return fetchNui('dashboardAction', action);
}

type TabKey = 'overview' | 'items' | 'prep' | 'equipment' | 'shop' | 'art' | 'queue';

const TABS: { key: TabKey; label: string; show: (p: DashboardPayload) => boolean }[] = [
  { key: 'overview', label: 'Overview', show: () => true },
  { key: 'items', label: 'Menu items', show: () => true },
  { key: 'prep', label: 'Prep recipes', show: (p) => p.capabilities.canManagePrep },
  { key: 'equipment', label: 'Equipment', show: (p) => p.capabilities.isManager && (p.points?.length ?? 0) > 0 },
  { key: 'shop', label: 'Offline shop', show: (p) => p.capabilities.canManageShop && !!p.shop },
  { key: 'art', label: 'Wall art', show: (p) => p.capabilities.canManagePaintings && p.paintings.length > 0 },
  { key: 'queue', label: 'Live queue', show: () => true },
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

  const nav = useMemo(
    () =>
      tabs.map((t) => ({
        key: t.key,
        label: t.label,
        badge: t.key === 'queue' ? bizOrders.length : t.key === 'items' ? payload.items.length : undefined,
      })),
    [tabs, bizOrders.length, payload.items.length],
  );

  return (
    <Shell
      visible={visible}
      kicker="Business console"
      title={payload.businessLabel}
      subtitle={payload.jobName ?? payload.business}
      status={
        <>
          <Badge tone={payload.capabilities.isManager ? 'white' : 'default'}>
            {payload.capabilities.isManager ? 'Owner' : 'Staff'}
          </Badge>
          {payload.shop && (
            <Badge
              tone={
                payload.shopStatus === 'live' ? 'success' : payload.shopStatus === 'broken' ? 'danger' : 'default'
              }
            >
              Shop {payload.shopStatus}
            </Badge>
          )}
        </>
      }
      actions={<TextButton label="Refresh" title="Reload from server" onClick={() => act({ type: 'refresh' })} />}
      nav={nav}
      activeNav={tab}
      onNav={(k) => setTab(k as TabKey)}
      navFooter={
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-ink-faint">Today</span>
            <span className="text-[14px] font-bold text-acc tabular-nums">
              ${payload.stats.todayRevenue}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-ink-faint">Live tickets</span>
            <span className="text-[14px] font-bold text-ink tabular-nums">{bizOrders.length}</span>
          </div>
        </div>
      }
      onSettings={() => {
        onOpenSettings();
        fetchNui('settingsOpen', {});
      }}
      onClose={close}
      footerHint={
        <span className="flex items-center flex-wrap">
          <KeyHint keys="Esc">Close console</KeyHint>
          <span className="text-[13px] text-ink-faint">
            Changes save to the database the moment you confirm them.
          </span>
        </span>
      }
    >
      <div key={tab} className="nexdev-tab-in">
        {tab === 'overview' && <OverviewTab payload={payload} liveCount={bizOrders.length} />}
        {tab === 'items' && <ItemsTab payload={payload} />}
        {tab === 'prep' && <PrepTab payload={payload} />}
        {tab === 'equipment' && <EquipmentTab payload={payload} />}
        {tab === 'shop' && <ShopTab payload={payload} />}
        {tab === 'art' && <ArtTab payload={payload} />}
        {tab === 'queue' && <QueueTab orders={bizOrders} />}
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[10px] border border-nx-300 bg-nx-500 px-4 py-3.5">
      <div className="text-[14px] text-ink-dim font-semibold leading-none">{label}</div>
      <div className="text-[28px] font-bold text-white tabular-nums leading-none mt-2.5">{value}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Revenue by hour.
//
// Lua has always shipped `history.hourly` (one bucket per hour from midnight to
// now) and the UI never drew it. Hourly takings are discrete buckets over time,
// so the form is a column chart: one measure on one axis, order counts moved
// into the tooltip rather than onto a second y-scale. Only the peak column is
// direct-labeled — a number over every bar is noise.
// ---------------------------------------------------------------------------
function RevenueByHour({ buckets, peakHour }: { buckets: HourlyBucket[]; peakHour?: number }) {
  const [hover, setHover] = useState<number | null>(null);

  const max = Math.max(1, ...buckets.map((b) => b.revenue));
  const total = buckets.reduce((n, b) => n + b.revenue, 0);
  // Lua sends peakHour as an hour-of-day, not an array index. They coincide
  // today (buckets run 0..now with no gaps) but resolve it properly anyway.
  const byHour = buckets.findIndex((b) => b.hour === peakHour);
  const peak =
    byHour >= 0
      ? byHour
      : buckets.reduce((best, b, i) => (b.revenue > (buckets[best]?.revenue ?? -1) ? i : best), 0);

  if (buckets.length === 0) {
    return (
      <div className="h-[196px] grid place-items-center text-[13.5px] text-ink-faint">
        No trading recorded yet today.
      </div>
    );
  }

  const pct = (i: number) => ((i + 0.5) / buckets.length) * 100;

  return (
    <div className="flex gap-2.5">
      {/* Value axis. Labels wear ink tokens, never the series color. */}
      <div className="relative w-9 h-[176px] shrink-0">
        {[1, 0.5, 0].map((f) => (
          <span
            key={f}
            className="absolute right-0 -translate-y-1/2 text-[12.5px] text-ink-faint tabular-nums leading-none"
            style={{ top: `${(1 - f) * 100}%` }}
          >
            ${Math.round(max * f)}
          </span>
        ))}
      </div>

      <div className="flex-1 min-w-0">
        <div className="relative h-[176px]">
          {/* Recessive gridlines behind the marks. */}
          {[1, 0.5, 0].map((f) => (
            <div
              key={f}
              className="absolute inset-x-0 border-t border-nx-300/45"
              style={{ top: `${(1 - f) * 100}%` }}
            />
          ))}

          <div className="absolute inset-0 flex items-end gap-[2px]">
            {buckets.map((b, i) => {
              const h = (b.revenue / max) * 100;
              const on = hover === i;
              return (
                <div
                  key={b.hour}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  className="relative flex-1 h-full flex items-end cursor-default"
                >
                  {/* Full-height hit target, so a $2 hour is still hoverable. */}
                  <div className={`absolute inset-0 rounded-[3px] ${on ? 'bg-acc/[0.08]' : ''}`} />
                  <div
                    className={`relative w-full rounded-t-[4px] transition-colors ${
                      b.revenue === 0 ? 'bg-nx-400' : on ? 'bg-acc-soft' : 'bg-acc'
                    }`}
                    style={{ height: b.revenue === 0 ? '2px' : `max(3px, ${h}%)` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Peak column only — a number over every bar is noise. */}
          {buckets[peak] && buckets[peak].revenue > 0 && hover === null && (
            <div
              className="absolute -translate-x-1/2 text-[12.5px] font-bold text-ink tabular-nums pointer-events-none whitespace-nowrap"
              style={{
                left: `${pct(peak)}%`,
                bottom: `calc(${(buckets[peak].revenue / max) * 100}% + 5px)`,
              }}
            >
              ${buckets[peak].revenue}
            </div>
          )}

          {hover !== null && buckets[hover] && (
            <div
              className="absolute -translate-x-1/2 bottom-full mb-1 px-2.5 py-1.5 rounded-[8px] bg-nx-900 border border-nx-300 shadow-tile pointer-events-none z-10 whitespace-nowrap"
              style={{ left: `${pct(hover)}%` }}
            >
              <div className="text-[13px] font-bold text-white tabular-nums">
                {String(buckets[hover].hour).padStart(2, '0')}:00
              </div>
              <div className="text-[13px] text-ink-dim tabular-nums">
                ${buckets[hover].revenue} · {buckets[hover].orders} order
                {buckets[hover].orders === 1 ? '' : 's'}
              </div>
            </div>
          )}
        </div>

        {/* Hour axis, thinned so labels never collide. */}
        <div className="mt-1.5 flex gap-[2px]">
          {buckets.map((b, i) => (
            <div key={b.hour} className="flex-1 min-w-0 text-center text-[12px] text-ink-faint tabular-nums">
              {i % 3 === 0 || i === buckets.length - 1 ? String(b.hour).padStart(2, '0') : ''}
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-5 text-[13px] text-ink-faint">
          <span>
            Peak{' '}
            <span className="text-ink-dim font-semibold tabular-nums">
              {String(buckets[peak]?.hour ?? 0).padStart(2, '0')}:00
            </span>
          </span>
          <span>
            Taken so far <span className="text-ink-dim font-semibold tabular-nums">${total}</span>
          </span>
        </div>
      </div>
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

      <div>
        <SectionLabel>Revenue by hour — today</SectionLabel>
        <div className="rounded-[10px] border border-nx-300 bg-nx-500 px-4 pt-4 pb-3">
          <RevenueByHour buckets={payload.history.hourly} peakHour={payload.history.peakHour} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <SectionLabel>Top sellers</SectionLabel>
          <Card>
            {payload.history.topSellers.length === 0 && (
              <div className="py-4 text-[13.5px] text-ink-faint">No sales recorded this session.</div>
            )}
            {payload.history.topSellers.map((t, i) => (
              <div key={i} className="py-2.5 flex items-center gap-4">
                <span className="w-5 shrink-0 text-[13.5px] text-ink-faint tabular-nums">{i + 1}.</span>
                <span className="flex-1 min-w-0 text-[15px] font-semibold text-white truncate">{t.label}</span>
                <span className="w-[76px] shrink-0 text-right text-[14px] text-ink-dim tabular-nums">
                  {t.count} sold
                </span>
                <span className="w-[68px] shrink-0 text-right text-[15px] text-white font-bold tabular-nums">
                  ${t.revenue}
                </span>
              </div>
            ))}
          </Card>
        </div>
        <div>
          <SectionLabel>Recent activity</SectionLabel>
          <Card className="max-h-[320px] overflow-y-auto">
            {payload.history.activity.length === 0 && (
              <div className="py-4 text-[13.5px] text-ink-faint">Nothing yet this session.</div>
            )}
            {payload.history.activity.map((a, i) => (
              <div key={i} className="py-2.5 flex items-center gap-4">
                <span className="flex-1 min-w-0 text-[15px] font-semibold text-white truncate">
                  {activityLabel[a.type] ?? a.type}
                  {a.customer ? <span className="font-medium text-ink-dim"> — {a.customer}</span> : null}
                  {a.itemLabel ? <span className="font-medium text-ink-dim"> — {a.itemLabel}</span> : null}
                </span>
                <span className="w-[56px] shrink-0 text-right text-[14px] text-white font-semibold tabular-nums">
                  {a.total != null ? `$${a.total}` : ''}
                </span>
                <span className="w-[76px] shrink-0 text-right text-[14px] text-ink-dim tabular-nums">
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
          <PrimaryButton small onClick={() => { setCreating(true); setSelectedId(null); }}>New item
          </PrimaryButton>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
          {payload.items.map((item) => (
            <div
              key={item.id}
              onClick={() => { setSelectedId(item.id); setCreating(false); }}
              className={`rounded-[8px] border px-3 py-2.5 cursor-pointer transition-colors ${
                selectedId === item.id
                  ? 'border-acc/70 bg-nx-400'
                  : 'border-nx-300 bg-nx-500 hover:bg-nx-400'
              }`}
            >
              <div className="flex items-center gap-3">
                {item.url ? (
                  <img src={item.url} className="w-9 h-9 object-contain rounded-[6px]" draggable={false} />
                ) : (
                  <span className="grid place-items-center w-9 h-9 rounded-[6px] bg-nx-800 border border-nx-300 text-ink-faint"></span>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] font-semibold text-ink truncate">{item.label}</div>
                  <div className="text-[13px] text-ink-dim">
                    ${item.price} · {item.type}
                  </div>
                </div>
                <Badge tone={item.inuse === 1 ? 'success' : 'default'}>
                  {item.inuse === 1 ? 'Live' : 'Hidden'}
                </Badge>
              </div>
            </div>
          ))}
          {payload.items.length === 0 && (
            <div className="py-8 text-center text-[13.5px] text-ink-faint">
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
            <div><div className="text-[14.5px] text-ink-dim">Select a menu item to edit it,</div>
              <div className="text-[14.5px] text-ink-dim">or create a new one.</div>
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
        >Create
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
            <span className="text-[13.5px] text-ink-dim">Available</span>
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
            >Save details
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
                <span className="text-[13.5px] text-ink-faint">No stations placed yet.</span>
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
                    className={`h-8 px-3 inline-flex items-center rounded-[8px] text-[14px] font-semibold cursor-pointer transition-colors ${
                      on ? 'bg-acc text-acc-ink' : 'bg-nx-500 border border-nx-300 text-ink-dim hover:text-ink'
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
          <div className="text-[13.5px] text-ink-dim">
            No recipe slots configured for the <b className="text-ink">{item.type}</b> category — set
            MenuTypes via /setupbusiness.
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              {slots.map((slot, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="grid place-items-center w-7 h-7 rounded-[6px] bg-nx-500 border border-nx-300 text-ink-dim text-[13px] font-bold tabular-nums shrink-0">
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
                    <ActionButton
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
              >Save recipe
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
          <OutlineButton danger small onClick={() => setConfirmDelete(true)}>Delete item
          </OutlineButton>
        ) : (
          <>
            <span className="text-[13.5px] text-ink-dim">Delete “{item.label}” permanently?</span>
            <OutlineButton small muted onClick={() => setConfirmDelete(false)}>Keep it</OutlineButton>
            <OutlineButton
              danger
              small
              onClick={() => {
                act({ type: 'deleteItem', payload: { id: item.id } });
                onDeleted();
              }}
            >Yes, delete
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
        className="h-9 w-[90px] px-3 bg-nx-500 border border-nx-300 rounded-[8px] text-ink text-[15.5px] focus:border-acc/60 transition-colors"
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
        <div><div className="text-[14.5px] text-ink-dim">No prep stations placed yet.</div>
          <div className="text-[13.5px] text-ink-faint">Add one via /setupbusiness → Place.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-[13.5px] text-ink-dim flex items-center gap-1.5">Hover a station to draw a line to it in the world.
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
      className="rounded-[8px] border border-nx-300 bg-nx-500 overflow-hidden hover:border-acc/35 transition-colors"
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <div className="px-4 py-3 bg-nx-800/60 border-b border-nx-400 flex items-center gap-3"><span className="flex-1 text-[15.5px] font-bold text-white truncate">{station.label}</span>
        <Badge>{station.items.length} recipe{station.items.length === 1 ? '' : 's'}</Badge>
        <PrimaryButton small onClick={() => setAdding((v) => !v)}>Add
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
          <div className="px-1 py-2 text-[13.5px] text-ink-faint">No recipes yet.</div>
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
            <div key={i} className="rounded-[8px] border border-nx-300 bg-nx-700 px-3 py-2 flex items-center gap-3">
              <ItemImage name={r.name} size={30} />
              <div className="flex-1 min-w-0">
                <div className="text-[14.5px] font-semibold text-ink">
                  {r.name} <span className="text-ink-dim font-medium">× {r.count}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  {Object.entries(r.ingredients ?? {}).map(([n, q]) => (
                    <span key={n} className="inline-flex items-center gap-1 pl-0.5 pr-1.5 rounded-[5px] bg-nx-500 border border-nx-300 text-[12.5px] text-ink-dim">
                      <ItemImage name={n} size={14} /> {n} × {q}
                    </span>
                  ))}
                </div>
              </div>
              <span className="text-[13px] text-ink-faint tabular-nums inline-flex items-center gap-1">{r.duration}ms
              </span>
              <ActionButton icon="pencil" title="Edit" onClick={() => setEditing(idx)} />
              {confirmDel !== idx ? (
                <ActionButton icon="trash" title="Delete" danger onClick={() => setConfirmDel(idx)} />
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
    <div className="rounded-[8px] border border-acc/35 bg-nx-700 p-3 space-y-2.5">
      <div className="grid grid-cols-12 gap-2.5">
        <label className="col-span-6 block">
          <div className="text-[13px] font-semibold text-ink-dim mb-1">Output item</div>
          <ItemSelectField items={payload.ingredients} value={name} title="Pick the output item" onChange={setName} />
        </label>
        <label className="col-span-3 block">
          <div className="text-[13px] font-semibold text-ink-dim mb-1">Count</div>
          <NumberField value={count} onChange={setCount} min={1} max={100} className="w-full" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[13px] font-semibold text-ink-dim mb-1">Duration (ms)</div>
          <NumberField value={duration} onChange={setDuration} min={100} max={60000} className="w-full" />
        </label>
        <label className="col-span-12 block">
          <div className="text-[13px] font-semibold text-ink-dim mb-1">Ingredients</div>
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
        >{mode === 'add' ? 'Add recipe' : 'Save'}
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
      <div className="text-[13.5px] text-ink-dim flex items-center gap-1.5">Hover a row to draw a line to it. “Move here” re-anchors it to where you're standing — no re-adding.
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
                className="rounded-[8px] border border-nx-300 bg-nx-500 px-3 py-2 flex items-center gap-2.5"
                onMouseEnter={() => setHovered(p.id)}
                onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
              >
                <span className="grid place-items-center min-w-[42px] h-6 px-1.5 rounded-[6px] bg-nx-800 border border-nx-300 text-[12px] font-bold text-ink-dim tabular-nums shrink-0">
                  #{p.id}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] font-semibold text-ink truncate">
                    {p.data?.label ?? TYPE_LABEL[p.point_type] ?? p.point_type}
                  </div>
                  <div className="text-[13px] text-ink-dim truncate">{pointSummary(p)}</div>
                </div>
                {MOVABLE.has(p.point_type) && (
                  <OutlineButton
                    small
                    onClick={() =>
                      act({ type: 'movePoint', payload: { type: p.point_type, id: p.id, data: p.data, moveHere: true } })
                    }
                  >Move here
                  </OutlineButton>
                )}
                {MOVABLE.has(p.point_type) && payload.gizmoAvailable && (
                  <OutlineButton
                    small
                    onClick={() =>
                      act({ type: 'movePoint', payload: { type: p.point_type, id: p.id, data: p.data, useGizmo: true } })
                    }
                  >Gizmo
                  </OutlineButton>
                )}
                {confirmDel !== p.id ? (
                  <ActionButton icon="trash" danger title="Delete" onClick={() => setConfirmDel(p.id)} />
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
            <Badge tone={shop.open ? 'success' : 'default'}>{shop.open ? 'Open' : 'Closed'}</Badge>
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
            {stockable === null && <div className="text-[13.5px] text-ink-faint">Loading…</div>}
            {stockable?.length === 0 && (
              <div className="text-[13.5px] text-ink-faint">
                Nothing stockable — craft menu items first; finished products in your inventory appear here.
              </div>
            )}
            {stockable?.map((row) => (
              <div key={row.bId} className="rounded-[8px] border border-nx-300 bg-nx-500 px-3 py-2 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] text-ink truncate">{row.label ?? row.name ?? `#${row.bId}`}</div>
                  {row.count != null && <div className="text-[13px] text-ink-dim">{row.count} in your inventory</div>}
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
            {shelves === null && <div className="text-[13.5px] text-ink-faint">Loading…</div>}
            {shelves?.length === 0 && <div className="text-[13.5px] text-ink-faint">Shelves are empty.</div>}
            {shelves?.map((row) => (
              <div key={row.bId} className="rounded-[8px] border border-nx-300 bg-nx-500 px-3 py-2 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] text-ink truncate">{row.label ?? `#${row.bId}`}</div>
                  <div className="text-[13px] text-ink-dim">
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
    <div className="rounded-[8px] border border-nx-300 bg-nx-500 px-3 py-2.5 flex items-center gap-3">
      {initial ? (
        <img src={initial} className="w-12 h-9 object-cover rounded-[5px] border border-nx-300" draggable={false} />
      ) : (
        <span className="grid place-items-center w-12 h-9 rounded-[5px] bg-nx-800 border border-nx-300 text-ink-faint"></span>
      )}
      <span className="text-[14.5px] text-ink w-[120px] truncate shrink-0">{label}</span>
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
        <div><div className="text-[14.5px] text-ink-dim">No open orders right now.</div>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {orders.map((o) => (
        <div key={o.id} className="rounded-[8px] border border-nx-300 bg-nx-500 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[14.5px] font-bold text-white tabular-nums">#{o.id}</span>
            <span className="text-[14.5px] text-ink truncate">{o.customerName ?? 'Customer'}</span>
            <Badge tone={o.status === 'ready' ? 'success' : 'warning'}>{sentence(o.status)}</Badge>
            <span className="ml-auto text-[15px] font-bold text-white tabular-nums">${o.total}</span>
          </div>
          <div className="mt-1.5 text-[13.5px] text-ink-dim">
            {(o.items ?? []).map((it) => `${it.amount}× ${it.label ?? it.name ?? '?'}`).join(' · ')}
          </div>
        </div>
      ))}
    </div>
  );
}
