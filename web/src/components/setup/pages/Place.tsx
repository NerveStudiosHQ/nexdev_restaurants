// List of placeable equipment, grouped by category. Clicking a tile navigates
// to a dedicated form page — no drawer, no modal-on-modal.

import { useMemo } from 'react';
import { HiChevronRight, HiOutlineMapPin } from 'react-icons/hi2';
import type { SetupNav } from '../../SetupTool';
import type { SetupPayload } from '../../../types';
import { CATEGORY_LABEL, PLACE_ACTIONS, type ActionSpec } from '../actionSpecs';
import { useSetupAction } from '../../SetupTool';

interface Props {
  payload: SetupPayload;
  nav: SetupNav;
}

export default function Place({ nav }: Props) {
  const action = useSetupAction();

  const grouped = useMemo(() => {
    const m = new Map<ActionSpec['category'], ActionSpec[]>();
    for (const spec of PLACE_ACTIONS) {
      const list = m.get(spec.category) ?? [];
      list.push(spec);
      m.set(spec.category, list);
    }
    return m;
  }, []);

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-4">
      <div className="flex items-center gap-2 text-[12px] text-rb-textMuted px-1">
        <HiOutlineMapPin size={13} className="text-rb-primary" />
        Stand exactly where you want it placed, then pick a tile below.
      </div>

      {Array.from(grouped.entries()).map(([cat, specs]) => (
        <section key={cat}>
          <div className="px-1 mb-2 text-[11px] tracking-wide text-rb-textMuted/80">
            {CATEGORY_LABEL[cat]}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {specs.map((spec) => {
              const Icon = spec.Icon;
              return (
                <button
                  key={spec.type}
                  onClick={() => {
                    // Fields-less actions (Add chair, Pick chair) fire immediately.
                    if (spec.fields.length === 0 && !spec.inWorld) {
                      action({ type: spec.type, payload: {} });
                      return;
                    }
                    if (spec.inWorld) {
                      action({ type: spec.type, payload: {} });
                      return;
                    }
                    nav.push({ kind: 'place-form', spec });
                  }}
                  className="rb-glass-card text-left rounded-xl p-3 flex items-start gap-3 group"
                >
                  <div
                    className="grid place-items-center w-9 h-9 rounded-lg shrink-0"
                    style={{
                      background: 'rgba(var(--rb-primary-rgb), 0.18)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      color: 'var(--rb-primary)',
                    }}
                  >
                    <Icon size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-semibold text-rb-text leading-tight">
                      {spec.title}
                    </div>
                    <div className="text-[11px] text-rb-textMuted leading-snug mt-1 line-clamp-2">
                      {spec.description}
                    </div>
                  </div>
                  <HiChevronRight
                    size={14}
                    className="text-rb-textMuted/60 group-hover:text-rb-primary transition-colors shrink-0 mt-1"
                  />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
