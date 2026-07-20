// Tablet-style setup admin, refactored into a hub + focused single-purpose
// pages instead of a single bloated tabbed window. Each "screen" handles one
// idea — place items, set the zone, edit a point — and stacks on a route
// history so the player can drill in and back out cleanly.

import { useCallback, useEffect, useState } from 'react';
import {
  HiOutlineXMark,
  HiOutlineCog6Tooth,
  HiOutlineArrowLeft,
  HiOutlineWrenchScrewdriver,
  HiOutlineSquares2X2,
  HiOutlineMapPin,
  HiOutlineBeaker,
  HiOutlineListBullet,
  HiOutlineBuildingStorefront,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useFadeIn } from '../hooks';
import { useSettings } from '../settings';
import type { ActionSpec } from './setup/actionSpecs';
import type {
  SetupAction,
  SetupPayload,
  SetupPoint,
  PrepStation,
} from '../types';
import HubPage      from './setup/pages/Hub';
import PlacePage    from './setup/pages/Place';
import PlaceFormPage from './setup/pages/PlaceForm';
import ZonePage     from './setup/pages/Zone';
import RecipesPage  from './setup/pages/Recipes';
import RecipesStationPage from './setup/pages/RecipesStation';
import PointsPage   from './setup/pages/Points';
import PointEditPage from './setup/pages/PointEdit';
import ShopPage     from './setup/pages/Shop';
import ShopFormPage from './setup/pages/ShopForm';

interface Props {
  payload: SetupPayload;
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

// Tagged route stack. Each screen knows the props it expects through the
// payload it was pushed with.
export type SetupRoute =
  | { kind: 'hub' }
  | { kind: 'place' }
  | { kind: 'place-form'; spec: ActionSpec }
  | { kind: 'zone' }
  | { kind: 'recipes' }
  | { kind: 'recipes-station'; stationDbId: number }
  | { kind: 'points' }
  | { kind: 'point-edit'; point: SetupPoint; spec: ActionSpec }
  | { kind: 'shop' }
  | { kind: 'shop-form'; mode: 'create' | 'edit' };

export interface SetupNav {
  push: (route: SetupRoute) => void;
  pop: () => void;
  reset: () => void;
}

export function useSetupAction() {
  return useCallback((action: SetupAction) => {
    return fetchNui('setupAction', action);
  }, []);
}

export default function SetupTool({ payload, visible, onClose, onOpenSettings }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();

  // Route history (stack). Pop returns to the previous screen. Reset jumps
  // back to the hub — used after a payload refresh wipes out the in-flight
  // page (e.g., the station the user was viewing got deleted server-side).
  const [stack, setStack] = useState<SetupRoute[]>([{ kind: 'hub' }]);
  const current = stack[stack.length - 1];

  const nav: SetupNav = {
    push:  useCallback((r: SetupRoute) => setStack((s) => [...s, r]), []),
    pop:   useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []),
    reset: useCallback(() => setStack([{ kind: 'hub' }]), []),
  };

  // If we're on a station-specific page and the station vanishes after a
  // refresh, drop the stale frame so we don't try to render against nothing.
  useEffect(() => {
    if (current.kind === 'recipes-station') {
      const exists = payload.prepStations.some((s: PrepStation) => s.dbId === current.stationDbId);
      if (!exists) nav.pop();
    }
    if (current.kind === 'point-edit') {
      const exists = payload.points.some((p) => p.id === current.point.id);
      if (!exists) nav.pop();
    }
  }, [payload, current, nav]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        const ev = new CustomEvent('rb-setup-escape', { cancelable: true });
        const handled = !window.dispatchEvent(ev);
        if (!handled) {
          if (stack.length > 1) nav.pop();
          else close();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const close = useCallback(() => {
    onClose();
    fetchNui('setupClose', {});
  }, [onClose]);

  // See BusinessDashboard for the same rationale — `visible` has to gate
  // opacity directly, otherwise the animations-off path treats the panel as
  // always-visible and the "hide while UI preferences is open" behaviour
  // breaks for players who turn animations off.
  const fadeOn = visible && (settings.animations ? mountedIn : true);

  // Page header content per route — title, subtitle, optional back arrow.
  const header = headerFor(current, payload);

  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg"
      style={{
        zIndex: 35,
        opacity: fadeOn ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div
        className="rb-glass relative w-[760px] max-w-[94vw] h-[620px] max-h-[92vh] rounded-3xl overflow-hidden flex flex-col"
      >
        {/* Header — back arrow / title / settings / close */}
        <div className="relative shrink-0 px-5 pt-5 pb-3 flex items-center gap-3">
          {stack.length > 1 ? (
            <button
              onClick={() => nav.pop()}
              className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
              title="Back"
              aria-label="Back"
            >
              <HiOutlineArrowLeft size={16} />
            </button>
          ) : (
            <div className="grid place-items-center w-9 h-9 rounded-lg text-white"
                 style={{
                   backgroundColor: 'var(--rb-primary)',
                 }}
            >
              <header.Icon size={16} />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="text-[11px] text-rb-textMuted/80 leading-tight">
              {header.subtitle}
            </div>
            <div className="text-lg font-semibold text-rb-text leading-tight truncate rb-glow-text">
              {header.title}
            </div>
          </div>

          <button
            onClick={onOpenSettings}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="UI preferences"
          >
            <HiOutlineCog6Tooth size={15} />
          </button>
          <button
            onClick={close}
            className="rb-glass-btn rb-glass-btn-ghost !p-0 grid place-items-center w-9 h-9"
            title="Close"
            style={{ color: 'var(--rb-text-muted)' }}
          >
            <HiOutlineXMark size={16} />
          </button>
        </div>

        {/* Page content */}
        <div className="flex-1 min-h-0 flex flex-col px-5 pb-5">
          {/* Crossfade between pages — key is the route kind so each new page
              gets a fresh mount and the entry fade. */}
          <div
            key={routeKey(current)}
            className="flex-1 min-h-0 flex flex-col rb-page-enter"
          >
            {current.kind === 'hub'              && <HubPage payload={payload} nav={nav} />}
            {current.kind === 'place'            && <PlacePage payload={payload} nav={nav} />}
            {current.kind === 'place-form'       && <PlaceFormPage spec={current.spec} payload={payload} nav={nav} />}
            {current.kind === 'zone'             && <ZonePage payload={payload} nav={nav} />}
            {current.kind === 'recipes'          && <RecipesPage payload={payload} nav={nav} />}
            {current.kind === 'recipes-station'  && (
              <RecipesStationPage
                payload={payload}
                stationDbId={current.stationDbId}
                nav={nav}
              />
            )}
            {current.kind === 'points'           && <PointsPage payload={payload} nav={nav} />}
            {current.kind === 'point-edit'       && (
              <PointEditPage point={current.point} spec={current.spec} payload={payload} nav={nav} />
            )}
            {current.kind === 'shop'             && <ShopPage payload={payload} nav={nav} />}
            {current.kind === 'shop-form'        && (
              <ShopFormPage payload={payload} mode={current.mode} nav={nav} />
            )}
          </div>
        </div>

        {/* Footer breadcrumb */}
        <BreadcrumbBar stack={stack} />
      </div>

      <style>{`
        .rb-page-enter {
          animation: rbFade 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
      `}</style>
    </div>
  );
}

// --------------------------------------------------------------------------

function routeKey(r: SetupRoute): string {
  switch (r.kind) {
    case 'place-form':       return `place-form:${r.spec.type}`;
    case 'recipes-station':  return `recipes-station:${r.stationDbId}`;
    case 'point-edit':       return `point-edit:${r.point.id}`;
    case 'shop-form':        return `shop-form:${r.mode}`;
    default:                 return r.kind;
  }
}

function headerFor(route: SetupRoute, payload: SetupPayload) {
  switch (route.kind) {
    case 'hub':
      return {
        title: payload.businessLabel,
        subtitle: `Setup · ${payload.jobName ?? payload.business}`,
        Icon: HiOutlineWrenchScrewdriver,
      };
    case 'place':
      return {
        title: 'Place equipment',
        subtitle: 'Stand where you want it · pick a tile',
        Icon: HiOutlineSquares2X2,
      };
    case 'place-form':
      return {
        title: route.spec.title,
        subtitle: 'Configure new equipment',
        Icon: route.spec.Icon,
      };
    case 'zone':
      return {
        title: 'Zone & layout',
        subtitle: 'Define the building footprint',
        Icon: HiOutlineMapPin,
      };
    case 'recipes':
      return {
        title: 'Prep recipes',
        subtitle: 'Pick a station to edit recipes',
        Icon: HiOutlineBeaker,
      };
    case 'recipes-station': {
      const s = payload.prepStations.find((x) => x.dbId === route.stationDbId);
      return {
        title: s?.label ?? 'Prep station',
        subtitle: `${s?.items.length ?? 0} recipes`,
        Icon: HiOutlineBeaker,
      };
    }
    case 'points':
      return {
        title: 'Placed points',
        subtitle: 'Edit or delete what you placed',
        Icon: HiOutlineListBullet,
      };
    case 'point-edit':
      return {
        title: `Edit · ${route.spec.title}`,
        subtitle: `Point #${route.point.id}`,
        Icon: route.spec.Icon,
      };
    case 'shop':
      return {
        title: 'Offline shop',
        subtitle: (() => {
          switch (payload.shopStatus) {
            case 'live':     return 'Live · customers can buy';
            case 'disabled': return 'Configured · master switch is off';
            case 'broken':   return 'Configured · setup failed (check server console)';
            default:         return 'Not configured';
          }
        })(),
        Icon: HiOutlineBuildingStorefront,
      };
    case 'shop-form':
      return {
        title: route.mode === 'create' ? 'Place offline shop' : 'Edit offline shop',
        subtitle: 'Where the shopkeeper ped spawns',
        Icon: HiOutlineBuildingStorefront,
      };
  }
}

// --------------------------------------------------------------------------

function BreadcrumbBar({ stack }: { stack: SetupRoute[] }) {
  const labels = stack.map((r) => {
    switch (r.kind) {
      case 'hub':              return 'Home';
      case 'place':            return 'Place';
      case 'place-form':       return r.spec.title;
      case 'zone':             return 'Zone';
      case 'recipes':          return 'Recipes';
      case 'recipes-station':  return 'Station';
      case 'points':           return 'Points';
      case 'point-edit':       return 'Edit point';
      case 'shop':             return 'Shop';
      case 'shop-form':        return r.mode === 'create' ? 'New' : 'Edit';
    }
  });
  return (
    <div className="shrink-0 px-5 py-2 text-[11px] text-rb-textMuted/70 border-t border-white/5 flex items-center gap-1.5 flex-wrap">
      {labels.map((l, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <span className="text-rb-textMuted/40">›</span>}
          <span className={i === labels.length - 1 ? 'text-rb-text' : ''}>{l}</span>
        </span>
      ))}
      <span className="ml-auto text-rb-textMuted/50">
        Esc · {stack.length > 1 ? 'back' : 'close'}
      </span>
    </div>
  );
}
