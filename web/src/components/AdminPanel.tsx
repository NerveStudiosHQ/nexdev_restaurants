// /businessadmin — server-admin panel: manage every business and curate the
// allowed-item registry. Server re-validates everything (ACE
// nexdev_restaurants.admin or `command`).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import {
  Badge, Card, Icon, IconButton, OutlineButton, PrimaryButton, Row, SectionLabel, SelectField, TextField,
} from '../controls';
import { ItemImage } from './ItemPicker';
import type { AdminAction, AdminBusiness, AdminPayload, RegistryItem } from '../types';

function act(action: AdminAction) {
  return fetchNui('adminAction', action);
}

export default function AdminPanel({
  payload,
  visible,
  onClose,
}: {
  payload: AdminPayload;
  visible: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'businesses' | 'registry'>('businesses');

  const close = useCallback(() => {
    onClose();
    fetchNui('adminClose', {});
  }, [onClose]);

  useEffect(() => {
    function onEscape() {
      close();
    }
    window.addEventListener('nexdev-admin-escape', onEscape);
    return () => window.removeEventListener('nexdev-admin-escape', onEscape);
  }, [close]);

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[1000px] max-w-[96vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}
        style={{ height: 'min(680px, 92vh)' }}
      >
        {/* Header */}
        <div className="h-[56px] px-5 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-3 shrink-0">
          <Icon name="building" className="w-[18px] h-[18px] text-white" />
          <div className="flex-1">
            <div className="text-[14px] font-semibold text-white leading-tight">Business admin</div>
            <div className="text-[11px] text-[#909296] leading-tight">Server administration</div>
          </div>
          <IconButton icon="reset" title="Refresh" onClick={() => act({ type: 'refresh' })} />
          <IconButton icon="close" title="Close" onClick={close} />
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* Sidebar */}
          <div className="w-[196px] shrink-0 bg-[#141517] border-r border-[#2c2e33] py-3 px-2 flex flex-col gap-0.5">
            {(
              [
                { key: 'businesses', label: 'Businesses', icon: 'building', count: payload.businesses.length },
                { key: 'registry', label: 'Item registry', icon: 'box', count: payload.registry.filter((r) => !r.hidden).length },
              ] as const
            ).map((t) => (
              <div
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`h-9 px-3 rounded-[8px] flex items-center gap-2.5 cursor-pointer transition-colors ${
                  tab === t.key ? 'bg-[#25262b] text-white' : 'text-[#909296] hover:text-[#c1c2c5] hover:bg-[#1e1f23]'
                }`}
              >
                <Icon name={t.icon} className="w-4 h-4" />
                <span className="text-[13px] font-medium">{t.label}</span>
                <span className="ml-auto text-[11px] text-[#5c5f66] tabular-nums">{t.count}</span>
              </div>
            ))}
          </div>

          <div key={tab} className="nexdev-tab-in flex-1 min-w-0 min-h-0 overflow-y-auto p-5">
            {tab === 'businesses' ? (
              <BusinessesTab businesses={payload.businesses} />
            ) : (
              <RegistryTab registry={payload.registry} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Businesses
// ---------------------------------------------------------------------------

function BusinessesTab({ businesses }: { businesses: AdminBusiness[] }) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return businesses;
    return businesses.filter(
      (b) =>
        b.key.toLowerCase().includes(q) ||
        b.label.toLowerCase().includes(q) ||
        (b.jobName ?? '').toLowerCase().includes(q),
    );
  }, [businesses, query]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-9 px-3 bg-[#141517] border border-[#373a40] rounded-[8px] flex items-center gap-2">
          <Icon name="search" className="w-3.5 h-3.5 text-[#5c5f66]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search businesses…"
            className="flex-1 bg-transparent text-[13px] text-[#c1c2c5]"
          />
        </div>
        <PrimaryButton small onClick={() => setCreating((v) => !v)}>
          <Icon name="plus" className="w-3.5 h-3.5" /> {creating ? 'Cancel' : 'New business'}
        </PrimaryButton>
      </div>

      {creating && <CreateBusinessForm onDone={() => setCreating(false)} />}

      <div className="space-y-1.5">
        {filtered.length === 0 && (
          <div className="py-8 text-center text-[12px] text-[#5c5f66]">No businesses match.</div>
        )}
        {filtered.map((b) =>
          editing === b.key ? (
            <EditBusinessForm key={b.key} business={b} onDone={() => setEditing(null)} />
          ) : (
            <div key={b.key} className="rounded-[8px] border border-[#373a40] bg-[#25262b] px-3.5 py-2.5 flex items-center gap-3">
              <div className="grid place-items-center w-9 h-9 rounded-[8px] bg-white text-black font-bold text-[13px] shrink-0">
                {b.label.slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-medium text-[#c1c2c5] truncate flex items-center gap-2">
                  {b.label}
                  <span className="text-[10.5px] font-mono text-[#5c5f66]">({b.key})</span>
                  {b.isConfig && <Badge>cfg.lua</Badge>}
                </div>
                <div className="text-[11.5px] text-[#909296] truncate">
                  job <span className="font-mono text-[#c1c2c5]">{b.jobName ?? '—'}</span>
                  {' · '}society <span className="font-mono text-[#c1c2c5]">{b.society ?? '—'}</span>
                  {' · '}{b.points} points · {b.items} items
                  {!b.hasZone && <span className="text-amber-400"> · no zone</span>}
                  {!b.hasManager && <span className="text-amber-400"> · no manager spot</span>}
                </div>
              </div>
              {!b.isConfig && (
                <>
                  <OutlineButton small onClick={() => setEditing(b.key)}>
                    <Icon name="pencil" className="w-3.5 h-3.5" /> Edit
                  </OutlineButton>
                  {confirmDel !== b.key ? (
                    <IconButton icon="trash" danger title="Delete business" onClick={() => setConfirmDel(b.key)} />
                  ) : (
                    <div className="flex items-center gap-1">
                      <OutlineButton small muted onClick={() => setConfirmDel(null)}>Keep</OutlineButton>
                      <OutlineButton
                        small
                        danger
                        onClick={() => {
                          act({ type: 'deleteBusiness', payload: { key: b.key } });
                          setConfirmDel(null);
                        }}
                      >
                        <Icon name="trash" className="w-3.5 h-3.5" /> Delete everything
                      </OutlineButton>
                    </div>
                  )}
                </>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function CreateBusinessForm({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [jobName, setJobName] = useState('');
  const [society, setSociety] = useState('');
  const valid = key.trim().length >= 2 && label.trim() && jobName.trim();

  return (
    <div className="rounded-[8px] border border-white/25 bg-[#25262b] p-3.5 space-y-2.5">
      <div className="text-[13px] font-medium text-white">Create a business shell</div>
      <div className="text-[11.5px] text-[#909296]">
        The job must already exist in your framework — its top grade automatically becomes the boss.
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Key</div>
          <TextField
            value={key}
            onChange={(v) => setKey(v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            placeholder="burgershot"
            className="w-full font-mono"
          />
        </label>
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Display name</div>
          <TextField value={label} onChange={setLabel} placeholder="Burger Shot" className="w-full" />
        </label>
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Job name (exact case)</div>
          <TextField value={jobName} onChange={setJobName} placeholder="burgershot" className="w-full font-mono" />
        </label>
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Society (optional)</div>
          <TextField value={society} onChange={setSociety} placeholder="defaults to job" className="w-full font-mono" />
        </label>
      </div>
      <div className="flex items-center justify-end gap-2">
        <OutlineButton small muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          small
          disabled={!valid}
          onClick={() => {
            act({ type: 'createBusiness', payload: { key, label, jobName, societyAccount: society || undefined } });
            onDone();
          }}
        >
          <Icon name="check" className="w-3.5 h-3.5" /> Create
        </PrimaryButton>
      </div>
    </div>
  );
}

function EditBusinessForm({ business, onDone }: { business: AdminBusiness; onDone: () => void }) {
  const [label, setLabel] = useState(business.label);
  const [jobName, setJobName] = useState(business.jobName ?? '');
  const [society, setSociety] = useState(business.society ?? '');
  const valid = label.trim() && jobName.trim();

  return (
    <div className="rounded-[8px] border border-white/25 bg-[#25262b] p-3.5 space-y-2.5">
      <div className="text-[13px] font-medium text-white">
        Edit <span className="font-mono text-[#909296]">{business.key}</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Display name</div>
          <TextField value={label} onChange={setLabel} className="w-full" />
        </label>
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Job name (exact case)</div>
          <TextField value={jobName} onChange={setJobName} className="w-full font-mono" />
        </label>
        <label className="block">
          <div className="text-[11px] text-[#909296] mb-1">Society account</div>
          <TextField value={society} onChange={setSociety} className="w-full font-mono" />
        </label>
      </div>
      <div className="text-[11px] text-[#909296] flex items-center gap-1.5">
        <Icon name="warning" className="w-3.5 h-3.5 text-amber-400" />
        Changing the job re-binds who counts as staff and boss immediately.
      </div>
      <div className="flex items-center justify-end gap-2">
        <OutlineButton small muted onClick={onDone}>Cancel</OutlineButton>
        <PrimaryButton
          small
          disabled={!valid}
          onClick={() => {
            act({
              type: 'updateBusiness',
              payload: { key: business.key, label, jobName, societyAccount: society || undefined },
            });
            onDone();
          }}
        >
          <Icon name="check" className="w-3.5 h-3.5" /> Save
        </PrimaryButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Item registry
// ---------------------------------------------------------------------------

function RegistryTab({ registry }: { registry: RegistryItem[] }) {
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('ingredient');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return registry.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q),
    );
  }, [registry, query]);

  return (
    <div className="space-y-3">
      <div className="text-[12px] text-[#909296]">
        This list feeds every item picker — bosses can only build recipes from what's here.
        Seeded from <span className="font-mono text-[#c1c2c5]">install/items.lua</span>; changes made
        here persist across restarts.
      </div>

      {/* Add row */}
      <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] p-3 flex items-end gap-2.5">
        <label className="flex-1 block">
          <div className="text-[11px] text-[#909296] mb-1">ox_inventory item name</div>
          <TextField
            value={newName}
            onChange={(v) => setNewName(v.toLowerCase().replace(/\s+/g, ''))}
            placeholder="e.g. bacon"
            className="w-full font-mono"
          />
        </label>
        <label className="w-[150px] block">
          <div className="text-[11px] text-[#909296] mb-1">Category</div>
          <SelectField value={newCategory} onChange={setNewCategory} className="w-full">
            <option value="ingredient">ingredient</option>
            <option value="drink">drink</option>
            <option value="food">food</option>
            <option value="tool">tool</option>
            <option value="other">other</option>
          </SelectField>
        </label>
        <PrimaryButton
          disabled={!newName.trim()}
          onClick={() => {
            act({ type: 'addAllowedItem', payload: { name: newName, category: newCategory } });
            setNewName('');
          }}
        >
          <Icon name="plus" className="w-3.5 h-3.5" /> Add
        </PrimaryButton>
      </div>

      {/* Search */}
      <div className="h-9 px-3 bg-[#141517] border border-[#373a40] rounded-[8px] flex items-center gap-2">
        <Icon name="search" className="w-3.5 h-3.5 text-[#5c5f66]" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${registry.filter((r) => !r.hidden).length} allowed items…`}
          className="flex-1 bg-transparent text-[13px] text-[#c1c2c5]"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-3 gap-2">
        {visible.map((r) => (
          <div
            key={r.name}
            className={`rounded-[8px] border px-3 py-2 flex items-center gap-2.5 ${
              r.hidden
                ? 'border-[#2c2e33] bg-[#1e1f23] opacity-55'
                : r.missing
                  ? 'border-amber-400/30 bg-[#25262b]'
                  : 'border-[#373a40] bg-[#25262b]'
            }`}
          >
            <ItemImage name={r.name} size={30} />
            <div className="flex-1 min-w-0">
              <div className="text-[12.5px] font-medium text-[#c1c2c5] truncate">{r.label}</div>
              <div className="text-[10px] font-mono text-[#5c5f66] truncate">
                {r.name} · {r.category}
                {r.hidden && ' · removed'}
                {r.missing && !r.hidden && <span className="text-amber-400"> · not in ox_inventory</span>}
              </div>
            </div>
            {r.hidden ? (
              <OutlineButton
                small
                muted
                onClick={() => act({ type: 'addAllowedItem', payload: { name: r.name, category: r.category } })}
              >
                Restore
              </OutlineButton>
            ) : confirmRemove !== r.name ? (
              <IconButton icon="trash" danger title="Remove" onClick={() => setConfirmRemove(r.name)} />
            ) : (
              <OutlineButton
                small
                danger
                onClick={() => {
                  act({ type: 'removeAllowedItem', payload: { name: r.name } });
                  setConfirmRemove(null);
                }}
              >
                Confirm
              </OutlineButton>
            )}
          </div>
        ))}
      </div>
      {visible.length === 0 && (
        <div className="py-8 text-center text-[12px] text-[#5c5f66]">No items match.</div>
      )}
    </div>
  );
}
