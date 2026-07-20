import { useEffect, useState } from 'react';
import {
  HiOutlinePhoto,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlineTrash,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import { useDashboardAction } from '../BusinessDashboard';
import type { DashboardPayload, PaintingRecord } from '../../types';

export default function PaintingsTab({ payload }: { payload: DashboardPayload }) {
  if (payload.paintings.length === 0) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center text-center px-6">
        <div>
          <div className="inline-grid place-items-center w-16 h-16 rounded-full bg-rb-primary/10 border border-rb-primary/30 mb-4">
            <HiOutlinePhoto size={28} className="text-rb-primary" />
          </div>
          <div className="text-lg font-bold text-rb-text mb-1">No paintings configured</div>
          <div className="text-sm text-rb-textMuted max-w-md">
            The DUI / painting slots come from <span className="font-mono text-rb-text">Config.Businesses[…].DUI</span>.
            Once any are defined, you can swap their image URLs here.
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto p-5">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
        {payload.paintings.map((p) => (
          <PaintingCard key={p.id} painting={p} />
        ))}
      </div>
    </div>
  );
}

function PaintingCard({ painting }: { painting: PaintingRecord }) {
  const action = useDashboardAction();
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState(painting.url ?? '');

  useEffect(() => { setUrl(painting.url ?? ''); }, [painting.id, painting.url]);

  function save() {
    if (!url.trim()) return;
    action({ type: 'setPaintingUrl', payload: { id: painting.id, url: url.trim() } });
    setEditing(false);
  }
  function reset() {
    action({ type: 'resetPainting', payload: { id: painting.id } });
    setUrl('');
  }

  return (
    <div className="rounded-xl border border-rb-border bg-rb-surface/70 overflow-hidden flex flex-col">
      <div
        className="relative bg-rb-surfaceAlt border-b border-rb-border/60 grid place-items-center overflow-hidden"
        style={{ aspectRatio: `${painting.width} / ${painting.height}` }}
      >
        {painting.url ? (
          <img src={painting.url} alt="" className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="text-rb-textMuted text-xs">No image set</div>
        )}
        <span className="absolute top-2 right-2 text-[10px] tracking-wide font-bold px-2 py-0.5 rounded-full border border-rb-border bg-rb-bg/80 text-rb-textMuted">
          {painting.width}×{painting.height}
        </span>
      </div>

      <div className="p-3">
        <div className="text-sm font-semibold text-rb-text mb-2">{painting.label}</div>

        {editing ? (
          <div className="space-y-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
              className="w-full px-2.5 py-2 rounded-md bg-rb-surfaceAlt border border-rb-border focus:border-rb-primary/60 focus:outline-none text-sm font-mono text-rb-text"
            />
            <div className="flex items-center gap-2">
              <button onClick={() => setEditing(false)} className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-rb-surfaceAlt text-rb-textMuted">
                <HiOutlineXMark size={12} className="inline -mt-0.5 mr-1" /> Cancel
              </button>
              <button onClick={save} className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-bold bg-rb-gradient text-white shadow-neonSoft">
                <HiOutlineCheck size={12} className="inline -mt-0.5 mr-1" /> Save
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setEditing(true)}
              className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-text border border-rb-border inline-flex items-center justify-center gap-1"
            >
              <HiOutlinePencilSquare size={12} /> Edit URL
            </button>
            {painting.url && (
              <button
                onClick={reset}
                className="px-2 py-1.5 rounded-md text-xs bg-rb-surfaceAlt text-rb-textMuted hover:text-rb-danger border border-rb-border"
                title="Reset to default"
              >
                <HiOutlineTrash size={12} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
