// Setup hub — a focused vertical list of section cards. Each opens its own
// dedicated screen, so no single page is asked to do everything.

import {
  HiOutlineSquares2X2,
  HiOutlineMapPin,
  HiOutlineBeaker,
  HiOutlineListBullet,
  HiOutlineBuildingStorefront,
  HiChevronRight,
} from 'react-icons/hi2';
import type { SetupNav } from '../../SetupTool';
import type { SetupPayload } from '../../../types';

interface Props {
  payload: SetupPayload;
  nav: SetupNav;
}

interface Section {
  Icon: any;
  title: string;
  description: string;
  badge?: { tone: 'ok' | 'warn' | 'count'; label: string };
  route: () => void;
}

export default function Hub({ payload, nav }: Props) {
  const recipeCount = payload.prepStations.reduce((a, s) => a + s.items.length, 0);
  const pointCount = payload.points.length;

  const sections: Section[] = [
    {
      Icon: HiOutlineSquares2X2,
      title: 'Place equipment',
      description: 'Stations, registers, trays, manager target and more.',
      badge: { tone: 'count', label: `${pointCount} placed` },
      route: () => nav.push({ kind: 'place' }),
    },
    {
      Icon: HiOutlineMapPin,
      title: 'Zone & layout',
      description: 'Walk the polygon that defines the building.',
      badge: payload.zoneConfigured
        ? { tone: 'ok', label: 'Configured' }
        : { tone: 'warn', label: 'Not set' },
      route: () => nav.push({ kind: 'zone' }),
    },
    {
      Icon: HiOutlineBeaker,
      title: 'Prep recipes',
      description: 'What each prep station can produce, and how long it takes.',
      badge: { tone: 'count', label: `${recipeCount} recipes` },
      route: () => nav.push({ kind: 'recipes' }),
    },
    {
      Icon: HiOutlineListBullet,
      title: 'Placed points',
      description: 'Review, edit or remove anything you placed.',
      badge: { tone: 'count', label: `${pointCount} items` },
      route: () => nav.push({ kind: 'points' }),
    },
    {
      Icon: HiOutlineBuildingStorefront,
      title: 'Offline shop',
      description: 'Shopkeeper ped that sells while no employee is on shift.',
      badge: (() => {
        switch (payload.shopStatus) {
          case 'live':     return { tone: 'ok' as const,   label: 'Live' };
          case 'disabled': return { tone: 'warn' as const, label: 'Disabled' };
          case 'broken':   return { tone: 'warn' as const, label: 'Setup failed' };
          default:         return { tone: 'warn' as const, label: 'Not set' };
        }
      })(),
      route: () => nav.push({ kind: 'shop' }),
    },
  ];

  return (
    <div className="flex-1 min-h-0 rb-scroll overflow-y-auto pr-1 -mr-1 space-y-2">
      <div className="px-1 pb-2 text-[13px] text-rb-textMuted leading-relaxed">
        Pick a section. Every screen is focused on one thing — you'll never
        get a wall of options at once.
      </div>
      {sections.map((s, i) => {
        const Icon = s.Icon;
        return (
          <button
            key={i}
            onClick={s.route}
            className="rb-glass-card w-full text-left rounded-2xl px-4 py-3.5 flex items-center gap-3 group"
          >
            <div
              className="grid place-items-center w-11 h-11 rounded-xl shrink-0 transition-colors"
              style={{
                background: 'rgba(var(--rb-primary-rgb), 0.18)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'var(--rb-primary)',
              }}
            >
              <Icon size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold text-rb-text leading-tight">
                {s.title}
              </div>
              <div className="text-[12px] text-rb-textMuted leading-snug mt-0.5">
                {s.description}
              </div>
            </div>
            {s.badge && <Badge {...s.badge} />}
            <HiChevronRight
              size={16}
              className="text-rb-textMuted/60 group-hover:text-rb-primary transition-colors"
            />
          </button>
        );
      })}
    </div>
  );
}

function Badge({ tone, label }: { tone: 'ok' | 'warn' | 'count'; label: string }) {
  // Each tone keeps both the solid color (for text) and the rgb triplet name
  // (for tinted bg / border via rgba) so we don't depend on color-mix.
  const map = {
    ok:    { color: 'var(--rb-success)',     rgb: 'var(--rb-success-rgb)' },
    warn:  { color: 'var(--rb-warning)',     rgb: 'var(--rb-warning-rgb)' },
    count: { color: 'var(--rb-text-muted)',  rgb: 'var(--rb-text-muted-rgb)' },
  }[tone];
  return (
    <span
      className="text-[11px] font-medium px-2.5 py-1 rounded-full border whitespace-nowrap"
      style={{
        color: map.color,
        background: `rgba(${map.rgb}, 0.16)`,
        borderColor: `rgba(${map.rgb}, 0.35)`,
      }}
    >
      {label}
    </span>
  );
}
