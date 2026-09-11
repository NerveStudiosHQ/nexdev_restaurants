// /businessadmin — server-admin panel: manage every business and curate the
// allowed-item registry. Server re-validates everything (ACE
// nexdev_restaurants.admin or `command`).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNui } from '../bridge';
import {
  Badge, Card, ActionButton, OutlineButton, PrimaryButton, Row, SectionLabel, SelectField, TextField,
} from '../controls';
import { KeyHint, Shell, TextButton } from '../shell';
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
    <Shell
      visible={visible}
      kicker="Server administration"
      title="Business admin"
      subtitle={`${payload.businesses.length} businesses · ${payload.registry.filter((r) => !r.hidden).length} registry items`}
      width={1360}
      height={860}
      status={<Badge tone="white">Admin</Badge>}
      actions={<TextButton label="Refresh" title="Reload from server" onClick={() => act({ type: 'refresh' })} />}
      nav={[
        { key: 'businesses', label: 'Businesses', badge: payload.businesses.length },
        {
          key: 'registry',
          label: 'Item registry',
          badge: payload.registry.filter((r) => !r.hidden).length,
        },
      ]}
      activeNav={tab}
      onNav={(k) => setTab(k as 'businesses' | 'registry')}
      onClose={close}
      footerHint={
        <span className="flex items-center flex-wrap">
          <KeyHint keys="Esc">Close</KeyHint>
          <span className="text-[13px] text-ink-faint">
            Every action here is re-checked server-side against the admin ACE.
          </span>
        </span>
      }
    >
      <div key={tab} className="nexdev-tab-in">
        {tab === 'businesses' ? (
          <BusinessesTab businesses={payload.businesses} />
        ) : (
          <RegistryTab registry={payload.registry} />
        )}
      </div>
    </Shell>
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
        <div className="flex-1 h-9 px-3 bg-nx-800 border border-nx-300 rounded-[8px] flex items-center gap-2"><input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search businesses…"
            className="flex-1 bg-transparent text-[14.5px] text-ink"
          />
        </div>
        <PrimaryButton small onClick={() => setCreating((v) => !v)}>{creating ? 'Cancel' : 'New business'}
        </PrimaryButton>
      </div>

      {creating && <CreateBusinessForm onDone={() => setCreating(false)} />}

      <div className="space-y-1.5">
        {filtered.length === 0 && (
          <div className="py-8 text-center text-[13.5px] text-ink-faint">No businesses match.</div>
        )}
        {filtered.map((b) =>
          editing === b.key ? (
            <EditBusinessForm key={b.key} business={b} onDone={() => setEditing(null)} />
          ) : (
            <div key={b.key} className="rounded-[8px] border border-nx-300 bg-nx-500 px-3.5 py-2.5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold text-ink truncate flex items-center gap-2">
                  {b.label}
                  <span className="text-[12.5px] font-mono text-ink-faint">({b.key})</span>
                  {b.isConfig && <Badge>config.lua</Badge>}
                </div>
                <div className="text-[13px] text-ink-dim truncate">
                  Job <span className="font-mono text-ink">{b.jobName ?? '—'}</span>
                  {' · '}society <span className="font-mono text-ink">{b.society ?? '—'}</span>
                  {' · '}{b.points} points · {b.items} items
                  {!b.hasZone && <span className="text-warn"> · no zone</span>}
                  {!b.hasManager && <span className="text-warn"> · no manager spot</span>}
                </div>
              </div>
              {!b.isConfig && (
                <>
                  <OutlineButton small onClick={() => setEditing(b.key)}>Edit
                  </OutlineButton>
                  {confirmDel !== b.key ? (
                    <ActionButton icon="trash" danger title="Delete business" onClick={() => setConfirmDel(b.key)} />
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
                      >Delete everything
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
    <div className="rounded-[8px] border border-acc/35 bg-nx-500 p-3.5 space-y-2.5">
      <div className="text-[14.5px] font-semibold text-white">Create a business shell</div>
      <div className="text-[13px] text-ink-dim">
        The job must already exist in your framework — its top grade automatically becomes the boss.
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Key</div>
          <TextField
            value={key}
            onChange={(v) => setKey(v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            placeholder="burgershot"
            className="w-full font-mono"
          />
        </label>
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Display name</div>
          <TextField value={label} onChange={setLabel} placeholder="Burger Shot" className="w-full" />
        </label>
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Job name (exact case)</div>
          <TextField value={jobName} onChange={setJobName} placeholder="burgershot" className="w-full font-mono" />
        </label>
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Society (optional)</div>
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
        >Create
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
    <div className="rounded-[8px] border border-acc/35 bg-nx-500 p-3.5 space-y-2.5">
      <div className="text-[14.5px] font-semibold text-white">
        Edit <span className="font-mono text-ink-dim">{business.key}</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Display name</div>
          <TextField value={label} onChange={setLabel} className="w-full" />
        </label>
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Job name (exact case)</div>
          <TextField value={jobName} onChange={setJobName} className="w-full font-mono" />
        </label>
        <label className="block">
          <div className="text-[13px] text-ink-dim mb-1">Society account</div>
          <TextField value={society} onChange={setSociety} className="w-full font-mono" />
        </label>
      </div>
      <div className="text-[13px] text-ink-dim flex items-center gap-1.5">Changing the job re-binds who counts as staff and boss immediately.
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
        >Save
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
      <div className="text-[13.5px] text-ink-dim">
        This list feeds every item picker — bosses can only build recipes from what's here.
        Seeded from <span className="font-mono text-ink">install/items.lua</span>; changes made
        here persist across restarts.
      </div>

      {/* Add row */}
      <div className="rounded-[8px] border border-nx-300 bg-nx-500 p-3 flex items-end gap-2.5">
        <label className="flex-1 block">
          <div className="text-[13px] text-ink-dim mb-1">ox_inventory item name</div>
          <TextField
            value={newName}
            onChange={(v) => setNewName(v.toLowerCase().replace(/\s+/g, ''))}
            placeholder="e.g. bacon"
            className="w-full font-mono"
          />
        </label>
        <label className="w-[150px] block">
          <div className="text-[13px] text-ink-dim mb-1">Category</div>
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
        >Add
        </PrimaryButton>
      </div>

      {/* Search */}
      <div className="h-9 px-3 bg-nx-800 border border-nx-300 rounded-[8px] flex items-center gap-2"><input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${registry.filter((r) => !r.hidden).length} allowed items…`}
          className="flex-1 bg-transparent text-[14.5px] text-ink"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-3 gap-2">
        {visible.map((r) => (
          <div
            key={r.name}
            className={`rounded-[8px] border px-3 py-2 flex items-center gap-2.5 ${
              r.hidden
                ? 'border-nx-400 bg-nx-600 opacity-55'
                : r.missing
                  ? 'border-warn/35 bg-nx-500'
                  : 'border-nx-300 bg-nx-500'
            }`}
          >
            <ItemImage name={r.name} size={30} />
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">{r.label}</div>
              <div className="text-[12px] font-mono text-ink-faint truncate">
                {r.name} · {r.category}
                {r.hidden && ' · removed'}
                {r.missing && !r.hidden && <span className="text-warn"> · not in ox_inventory</span>}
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
              <ActionButton icon="trash" danger title="Remove" onClick={() => setConfirmRemove(r.name)} />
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
        <div className="py-8 text-center text-[13.5px] text-ink-faint">No items match.</div>
      )}
    </div>
  );
}
