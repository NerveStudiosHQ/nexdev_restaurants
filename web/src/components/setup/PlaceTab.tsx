// Grid of action cards. Click any card to open the inline form drawer; submit
// fires the corresponding SetupAction. No modal-on-modal stacking.

import { useMemo, useState } from 'react';
import { HiOutlineMapPin, HiArrowDownTray } from 'react-icons/hi2';
import { useSetupAction } from '../SetupTool';
import { CATEGORY_LABEL, PLACE_ACTIONS, type ActionSpec } from './actionSpecs';
import FormDrawer from './FormDrawer';
import type { SetupPayload } from '../../types';

export default function PlaceTab({ payload }: { payload: SetupPayload }) {
  const action = useSetupAction();
  const [activeSpec, setActiveSpec] = useState<ActionSpec | null>(null);

  // Group cards by category so the user sees them clustered (foundation /
  // production / service / staff). Stable ordering inside each group.
  const grouped = useMemo(() => {
    const map = new Map<ActionSpec['category'], ActionSpec[]>();
    for (const spec of PLACE_ACTIONS) {
      const list = map.get(spec.category) ?? [];
      list.push(spec);
      map.set(spec.category, list);
    }
    return map;
  }, []);

  return (
    <div className="flex-1 min-h-0 flex">
      {/* Cards grid */}
      <div className="flex-1 min-w-0 min-h-0 rb-scroll overflow-y-auto p-5">
        <div className="mb-4 px-1 flex items-center gap-2 text-rb-textMuted">
          <HiOutlineMapPin size={14} className="text-rb-primary" />
          <span className="text-xs">
            Stand where you want the gear, then pick a card. <span className="text-rb-text/80">Your current position becomes the anchor.</span>
          </span>
        </div>

        {Array.from(grouped.entries()).map(([cat, specs]) => (
          <section key={cat} className="mb-6 last:mb-0">
            <div className="px-1 mb-2 text-[10px] tracking-widest font-bold text-rb-textMuted/70">
              {CATEGORY_LABEL[cat]}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {specs.map((spec) => {
                const Icon = spec.Icon;
                const active = activeSpec?.type === spec.type;
                return (
                  <button
                    key={spec.type}
                    onClick={() => setActiveSpec(spec)}
                    className={[
                      'group relative text-left rounded-xl border bg-rb-surface/60 p-3 transition-all',
                      'hover:-translate-y-0.5 hover:border-rb-primary/40',
                      active ? 'border-rb-primary/70 shadow-neonSoft' : 'border-rb-border',
                    ].join(' ')}
                  >
                    {/* Tiny status pip on the corner — flat, no gradient. */}
                    <span
                      className="absolute top-2 right-2 w-2 h-2 rounded-full pointer-events-none"
                      style={{ backgroundColor: 'var(--rb-primary)', opacity: 0.6 }}
                    />
                    <div className="flex items-start gap-3 relative">
                      <div className={[
                        'shrink-0 grid place-items-center w-10 h-10 rounded-lg border transition-colors',
                        active
                          ? 'bg-rb-primary/20 border-rb-primary/50 text-rb-primary'
                          : 'bg-rb-surfaceAlt border-rb-border text-rb-textMuted group-hover:text-rb-text',
                      ].join(' ')}>
                        <Icon size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className={[
                          'text-sm font-bold',
                          active ? 'text-rb-text' : 'text-rb-text/95',
                        ].join(' ')}>
                          {spec.title}
                        </div>
                        <div className="text-[11px] text-rb-textMuted leading-snug mt-0.5">
                          {spec.description}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-rb-border/40 flex items-center justify-between text-[10px] text-rb-textMuted/80">
                      <span className="inline-flex items-center gap-1">
                        <HiArrowDownTray size={11} /> Drop at my position
                      </span>
                      <span className="text-rb-primary/80 font-bold tracking-widest">Configure ›</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Drawer */}
      {activeSpec && (
        <FormDrawer
          title={activeSpec.title}
          description={activeSpec.description}
          fields={activeSpec.fields}
          submitLabel={activeSpec.submitLabel ?? 'Place here'}
          onCancel={() => setActiveSpec(null)}
          onSubmit={(values) => {
            action({ type: activeSpec.type, payload: values });
            setActiveSpec(null);
          }}
        />
      )}
    </div>
  );
}
