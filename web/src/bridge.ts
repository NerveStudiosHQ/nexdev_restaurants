// Thin NUI bridge. All Lua → NUI traffic flows through `useNuiMessage` below.
// NUI → Lua traffic flows through `fetchNui`, which is just `fetch` to the
// magic `https://<resource>/<callback>` URL FiveM intercepts.
//
// During Vite dev / preview there is no FiveM host — `fetchNui` resolves to
// a no-op so the UI is still navigable in the browser.

import { useEffect } from 'react';

export const RESOURCE_NAME =
  // GetParentResourceName is injected by FiveM at runtime.
  // @ts-expect-error - FiveM globals
  (typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'nexdev_restaurants');

export const isFiveM = window.location.hostname === `cfx-nui-${RESOURCE_NAME}`.toLowerCase()
  || window.location.protocol === 'nui:'
  || !!(window as any).invokeNative;

// Dev preview only: src/dev registers a responder so callbacks whose return
// value the UI actually reads (craftCounts, customerShopRefresh, …) hand back
// plausible data instead of an empty object. Stripped from production builds.
type DevResponder = (name: string, data: unknown) => unknown;
let devResponder: DevResponder | null = null;

export function setDevResponder(fn: DevResponder | null) {
  devResponder = fn;
}

export function fetchNui<T = any>(name: string, data: unknown = {}): Promise<T> {
  if (!isFiveM) {
    // Browser preview — just resolve so dialogs can close.
    if (import.meta.env.DEV && devResponder) {
      return Promise.resolve((devResponder(name, data) ?? {}) as T);
    }
    return Promise.resolve({} as T);
  }
  return fetch(`https://${RESOURCE_NAME}/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(data),
  }).then((r) => r.json() as Promise<T>).catch(() => ({} as T));
}

type Handler = (data: any) => void;

const handlers = new Map<string, Set<Handler>>();

window.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;
  const { action, data } = payload as { action?: string; data?: any };
  if (!action) return;
  const set = handlers.get(action);
  if (!set) return;
  set.forEach((fn) => fn(data));
});

export function useNuiMessage(action: string, handler: Handler) {
  useEffect(() => {
    let set = handlers.get(action);
    if (!set) {
      set = new Set();
      handlers.set(action, set);
    }
    set.add(handler);
    return () => {
      set!.delete(handler);
      if (set!.size === 0) handlers.delete(action);
    };
  }, [action, handler]);
}

// Helper: emit a CustomEvent on `window` for cross-component fan-out.
// We use this when the bridge wants to broadcast something internal (e.g.
// dispatch hotkeys updating React state from a keydown listener).
export function emit(name: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}
