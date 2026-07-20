// ===========================================================================
// Admin panel — /businessadmin.
//
// Two workspaces:
//   • Businesses — every business on the server. DB-created shells can be
//     edited (label / job / society) and deleted; cfg.lua ones are listed
//     read-only. A create form drives the existing addPoint('business') path.
//   • Item registry — the curated allowed-item list every picker in the
//     script draws from. Admins add ox_inventory items (validated server-
//     side) and remove entries live, no restart needed.
// ===========================================================================

import { useEffect, useMemo, useState } from 'react';
import {
  HiOutlineXMark,
  HiOutlineBuildingOffice2,
  HiOutlineCube,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePencilSquare,
  HiOutlineMagnifyingGlass,
  HiOutlineCheck,
  HiOutlineArrowPath,
  HiOutlineExclamationTriangle,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useSettings } from '../settings';
import { useFadeIn } from '../hooks';
import { ItemImage } from './ItemPicker';
import type { AdminAction, AdminBusiness, AdminPayload, RegistryItem } from '../types';

interface Props {
  payload: AdminPayload;
  visible: boolean;
  onClose: () => void;
}

function send(action: AdminAction) {
  return fetchNui('adminAction', action);
}

type Workspace = 'businesses' | 'registry';

export default function AdminPanel({ payload, visible, onClose }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();
  const [workspace, setWorkspace] = useState<Workspace>('businesses');

  function close() {
    onClose();
    fetchNui('adminClose', {});
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fadeOn = visible && (settings.animations ? mountedIn : true);

  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg z-30"
      style={{
        opacity: fadeOn ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div className="w-[1100px] max-w-[96vw] h-[720px] max-h-[94vh] rb-glass rounded-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-rb-border/70 bg-rb-panel flex items-center gap-3 shrink-0">
          <div className="relative grid place-items-center w-10 h-10 rounded-xl bg-rb-gradient text-white shadow-neon">
            <HiOutlineBuildingOffice2 size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">Administration</div>
            <div className="text-base font-bold text-rb-text">Business admin</div>
          </div>

          <div className="flex items-center gap-1 mr-2">
            {(
              [
                { key: 'businesses', label: 'Businesses', Icon: HiOutlineBuildingOffice2, count: payload.businesses.length },
                { key: 'registry', label: 'Item registry', Icon: HiOutlineCube, count: payload.registry.filter((r) => !r.hidden).length },
              ] as const
            ).map(({ key, label, Icon, count }) => (
              <button
                key={key}
                onClick={() => setWorkspace(key)}
                className={[
                  'px-3 py-2 rounded-lg text-[13px] font-semibold inline-flex items-center gap-2 border transition-colors',
                  workspace === key
                    ? 'bg-rb-primary/12 text-rb-text border-rb-primary/40'
                    : 'bg-transparent text-rb-textMuted border-transparent hover:bg-rb-surfaceAlt/60 hover:text-rb-text',
                ].join(' ')}
              >
                <Icon size={14} /> {label}
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rb-surfaceAlt border border-rb-border text-rb-textMuted tabular-nums">
                  {count}
                </span>
              </button>
            ))}
          </div>

          <button
            onClick={() => send({ type: 'refresh' })}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="Refresh"
          >
            <HiOutlineArrowPath size={15} />
          </button>
          <button
            onClick={close}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="Close"
          >
            <HiOutlineXMark size={17} />
          </button>
        </div>

        {workspace === 'businesses'
          ? <BusinessesWorkspace businesses={payload.businesses} />
          : <RegistryWorkspace registry={payload.registry} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Businesses
// ---------------------------------------------------------------------------

function BusinessesWorkspace({ businesses }: { businesses: AdminBusiness[] }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [query, setQuery] = useState('');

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
    <div className="flex-1 min-h-0 flex flex-col p-5 gap-3">
      <div className="flex items-center gap-3">
        <div className="rb-glass-input flex items-center gap-2 !py-2 flex-1">
          <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search businesses…"
            className="flex-1 bg-transparent outline-none text-[13px] text-rb-text placeholder:text-rb-textMuted/60"
          />
        </div>
        <button onClick={() => setCreating((v) => !v)} className="rb-glass-btn">
          <HiOutlinePlus size={14} /> {creating ? 'Cancel' : 'New business'}
        </button>
      </div>

      {creating && <CreateBusinessForm onDone={() => setCreating(false)} />}

      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-1.5">
        {filtered.length === 0 && (
          <div className="text-center text-[12px] text-rb-textMuted py-10">
            No businesses match.
          </div>
        )}
        {filtered.map((b) =>
          editing === b.key ? (
            <EditBusinessForm key={b.key} business={b} onDone={() => setEditing(null)} />
          ) : (
            <div key={b.key} className="rb-glass-soft rounded-xl px-3 py-2.5 flex items-center gap-3">
              <div className="grid place-items-center w-9 h-9 rounded-lg bg-rb-primary/12 border border-rb-primary/30 text-rb-primary font-extrabold text-sm shrink-0">
                {b.label.slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold text-rb-text truncate flex items-center gap-2">
                  {b.label}
                  <span className="text-[10px] font-mono text-rb-textMuted">({b.key})</span>
                  {b.isConfig && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-rb-surfaceAlt border border-rb-border text-rb-textMuted font-bold tracking-wide">
                      cfg.lua
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-rb-textMuted truncate">
                  job <span className="font-mono text-rb-text/80">{b.jobName ?? '—'}</span>
                  {' · '}society <span className="font-mono text-rb-text/80">{b.society ?? '—'}</span>
                  {' · '}{b.points} points · {b.items} items
                  {!b.hasZone && <span className="text-rb-warning"> · no zone</span>}
                  {!b.hasManager && <span className="text-rb-warning"> · no manager spot</span>}
                </div>
              </div>
              {!b.isConfig && (
                <button
                  onClick={() => setEditing(b.key)}
                  className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
                >
                  <HiOutlinePencilSquare size={12} /> Edit
                </button>
              )}
              {!b.isConfig &&
                (confirmDelete !== b.key ? (
                  <button
                    onClick={() => setConfirmDelete(b.key)}
                    className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2"
                    title="Delete business"
                  >
                    <HiOutlineTrash size={12} />
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="rb-glass-btn rb-glass-btn-ghost !py-1.5 !px-2.5 text-[12px]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        send({ type: 'deleteBusiness', payload: { key: b.key } });
                        setConfirmDelete(null);
                      }}
                      className="rb-glass-btn rb-glass-btn-danger !py-1.5 !px-2.5 text-[12px]"
                    >
                      <HiOutlineTrash size={12} /> Delete everything
                    </button>
                  </div>
                ))}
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
    <div className="rb-glass-soft rounded-xl p-3 space-y-2 border !border-rb-primary/40">
      <div className="text-[12px] font-bold text-rb-text">Create a business shell</div>
      <div className="text-[11px] text-rb-textMuted">
        The job must already exist in your framework (create it with your job
        manager first). The top grade of that job automatically becomes the boss.
      </div>
      <div className="grid grid-cols-12 gap-2">
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Key</div>
          <input value={key} onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="burgershot" className="rb-glass-input font-mono" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Display name</div>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Burger Shot" className="rb-glass-input" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Job name (exact case)</div>
          <input value={jobName} onChange={(e) => setJobName(e.target.value)} placeholder="burgershot" className="rb-glass-input font-mono" />
        </label>
        <label className="col-span-3 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Society (optional)</div>
          <input value={society} onChange={(e) => setSociety(e.target.value)} placeholder="defaults to job" className="rb-glass-input font-mono" />
        </label>
      </div>
      <div className="flex items-center gap-2 pt-1">
        <button onClick={onDone} className="rb-glass-btn rb-glass-btn-ghost">
          <HiOutlineXMark size={13} /> Cancel
        </button>
        <button
          onClick={() => {
            if (!valid) return;
            send({
              type: 'createBusiness',
              payload: { key, label, jobName, societyAccount: society || undefined },
            });
            onDone();
          }}
          disabled={!valid}
          className="rb-glass-btn ml-auto"
          style={{ opacity: valid ? 1 : 0.45 }}
        >
          <HiOutlineCheck size={13} /> Create
        </button>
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
    <div className="rb-glass-soft rounded-xl p-3 space-y-2 border !border-rb-primary/40">
      <div className="text-[12px] font-bold text-rb-text">
        Edit <span className="font-mono">{business.key}</span>
      </div>
      <div className="grid grid-cols-12 gap-2">
        <label className="col-span-4 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Display name</div>
          <input value={label} onChange={(e) => setLabel(e.target.value)} className="rb-glass-input" />
        </label>
        <label className="col-span-4 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Job name (exact case)</div>
          <input value={jobName} onChange={(e) => setJobName(e.target.value)} className="rb-glass-input font-mono" />
        </label>
        <label className="col-span-4 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Society account</div>
          <input value={society} onChange={(e) => setSociety(e.target.value)} className="rb-glass-input font-mono" />
        </label>
      </div>
      <div className="text-[11px] text-rb-textMuted inline-flex items-center gap-1.5">
        <HiOutlineExclamationTriangle size={12} className="text-rb-warning" />
        Changing the job re-binds who counts as staff/boss immediately.
      </div>
      <div className="flex items-center gap-2 pt-1">
        <button onClick={onDone} className="rb-glass-btn rb-glass-btn-ghost">
          <HiOutlineXMark size={13} /> Cancel
        </button>
        <button
          onClick={() => {
            if (!valid) return;
            send({
              type: 'updateBusiness',
              payload: {
                key: business.key,
                label,
                jobName,
                societyAccount: society || undefined,
              },
            });
            onDone();
          }}
          disabled={!valid}
          className="rb-glass-btn ml-auto"
          style={{ opacity: valid ? 1 : 0.45 }}
        >
          <HiOutlineCheck size={13} /> Save
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Item registry
// ---------------------------------------------------------------------------

function RegistryWorkspace({ registry }: { registry: RegistryItem[] }) {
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

  const activeCount = registry.filter((r) => !r.hidden).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col p-5 gap-3">
      <div className="text-[11.5px] text-rb-textMuted">
        This list feeds every item picker in the script — bosses can only build
        recipes from what's in here. Seeded from{' '}
        <span className="font-mono text-rb-text/80">install/items.lua</span>; your
        changes here persist across restarts.
      </div>

      {/* Add row */}
      <div className="rb-glass-soft rounded-xl p-3 flex items-end gap-2">
        <label className="flex-1 block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">
            ox_inventory item name
          </div>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value.toLowerCase().replace(/\s+/g, ''))}
            placeholder="e.g. bacon"
            className="rb-glass-input font-mono"
          />
        </label>
        <label className="w-[160px] block">
          <div className="text-[11px] font-medium text-rb-textMuted mb-1">Category</div>
          <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="rb-glass-input">
            <option value="ingredient">ingredient</option>
            <option value="drink">drink</option>
            <option value="food">food</option>
            <option value="tool">tool</option>
            <option value="other">other</option>
          </select>
        </label>
        <button
          onClick={() => {
            if (!newName.trim()) return;
            send({ type: 'addAllowedItem', payload: { name: newName, category: newCategory } });
            setNewName('');
          }}
          disabled={!newName.trim()}
          className="rb-glass-btn"
          style={{ opacity: newName.trim() ? 1 : 0.45 }}
        >
          <HiOutlinePlus size={13} /> Add item
        </button>
      </div>

      {/* Search */}
      <div className="rb-glass-input flex items-center gap-2 !py-2">
        <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${activeCount} allowed items…`}
          className="flex-1 bg-transparent outline-none text-[13px] text-rb-text placeholder:text-rb-textMuted/60"
        />
        {query && (
          <button onClick={() => setQuery('')} className="text-rb-textMuted hover:text-rb-text">
            <HiOutlineXMark size={13} />
          </button>
        )}
      </div>

      {/* Grid */}
      <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1">
        <div className="grid grid-cols-3 gap-2">
          {visible.map((r) => (
            <div
              key={r.name}
              className={[
                'rounded-xl border px-3 py-2 flex items-center gap-2.5',
                r.hidden
                  ? 'border-rb-border/40 bg-rb-surface/30 opacity-55'
                  : r.missing
                    ? 'border-rb-warning/40 bg-rb-warning/5'
                    : 'border-rb-border/60 bg-rb-surfaceAlt/50',
              ].join(' ')}
            >
              <ItemImage name={r.name} size={30} />
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] font-semibold text-rb-text truncate">{r.label}</div>
                <div className="text-[10px] font-mono text-rb-textMuted truncate">
                  {r.name} · {r.category}
                  {r.hidden && ' · removed'}
                  {r.missing && !r.hidden && (
                    <span className="text-rb-warning"> · not in ox_inventory</span>
                  )}
                </div>
              </div>
              {r.hidden ? (
                <button
                  onClick={() => send({ type: 'addAllowedItem', payload: { name: r.name, category: r.category } })}
                  className="rb-glass-btn rb-glass-btn-ghost !py-1 !px-2 text-[11px]"
                  title="Restore this item"
                >
                  Restore
                </button>
              ) : confirmRemove !== r.name ? (
                <button
                  onClick={() => setConfirmRemove(r.name)}
                  className="rb-glass-btn rb-glass-btn-ghost !py-1 !px-1.5"
                  title="Remove from the allowed list"
                >
                  <HiOutlineTrash size={12} />
                </button>
              ) : (
                <button
                  onClick={() => {
                    send({ type: 'removeAllowedItem', payload: { name: r.name } });
                    setConfirmRemove(null);
                  }}
                  className="rb-glass-btn rb-glass-btn-danger !py-1 !px-2 text-[11px]"
                >
                  Confirm
                </button>
              )}
            </div>
          ))}
        </div>
        {visible.length === 0 && (
          <div className="text-center text-[12px] text-rb-textMuted py-10">No items match.</div>
        )}
      </div>
    </div>
  );
}
