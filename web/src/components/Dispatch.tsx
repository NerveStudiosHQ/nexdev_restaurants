// Order-ticket widget (left edge). Keyboard-driven from Lua: U/I toggles
// visibility (dispatchSetVisible), ←/→ cycles tickets (dispatchNudge).

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../controls';
import { loadPrefs } from './SettingsPanel';
import type { DispatchOrder } from '../types';

function ageColor(ageMs: number): string {
  if (ageMs > 5 * 60 * 1000) return '#f87171'; // stale
  if (ageMs > 2 * 60 * 1000) return '#fbbf24'; // getting old
  return '#34d399'; // fresh
}

function fmtAge(ageMs: number): string {
  const s = Math.max(0, Math.floor(ageMs / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}

// Tiny WebAudio cue — no bundled sound files.
function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    osc.onended = () => ctx.close();
  } catch {
    /* audio unavailable */
  }
}

export default function Dispatch({
  orders,
  visible,
}: {
  orders: DispatchOrder[];
  visible: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [, forceTick] = useState(0);
  const prevCount = useRef(orders.length);

  // Re-render every second so the age timers move.
  useEffect(() => {
    if (!visible) return;
    const t = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [visible]);

  // New order → sound cue (if enabled).
  useEffect(() => {
    if (orders.length > prevCount.current && loadPrefs().dispatchSound) beep();
    prevCount.current = orders.length;
  }, [orders.length]);

  // ←/→ cycling pushed from Lua.
  useEffect(() => {
    function onNudge(e: Event) {
      const delta = (e as CustomEvent).detail ?? 1;
      setSelected((s) => {
        if (orders.length === 0) return 0;
        return (s + delta + orders.length) % orders.length;
      });
    }
    window.addEventListener('nexdev-dispatch-nudge', onNudge);
    return () => window.removeEventListener('nexdev-dispatch-nudge', onNudge);
  }, [orders.length]);

  useEffect(() => {
    setSelected((s) => Math.min(s, Math.max(0, orders.length - 1)));
  }, [orders.length]);

  const sorted = useMemo(
    () => orders.slice().sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
    [orders],
  );

  if (!visible || sorted.length === 0) return null;

  return (
    <div className="absolute left-5 top-1/2 -translate-y-1/2 w-[330px] pointer-events-none space-y-2">
      <div className="nexdev-slide-in bg-[#141517] border border-[#373a40] rounded-[10px] px-3.5 py-2 flex items-center gap-2 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        <Icon name="clipboard" className="w-3.5 h-3.5 text-[#909296]" />
        <span className="text-[12.5px] font-semibold text-white">
          Order tickets
        </span>
        <span className="text-[11px] text-[#909296] tabular-nums">{sorted.length} open</span>
        <span className="ml-auto text-[10px] text-[#5c5f66]">←/→ cycle · U hide</span>
      </div>

      {sorted.map((o, i) => {
        const age = Date.now() - (o.createdAt ?? Date.now());
        const active = i === selected;
        return (
          <div
            key={`${o.business}:${o.id}`}
            className={`nexdev-slide-in bg-[#1a1b1e] border rounded-[10px] overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.5)] transition-colors ${
              active ? 'border-white/60' : 'border-[#373a40]'
            }`}
          >
            <div className="px-3.5 py-2 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: ageColor(age), boxShadow: `0 0 6px ${ageColor(age)}` }}
              />
              <span className="text-[12.5px] font-semibold text-white tabular-nums">#{o.id}</span>
              <span className="text-[12px] text-[#909296] truncate">{o.customerName ?? 'Customer'}</span>
              <span className="ml-auto text-[11px] tabular-nums" style={{ color: ageColor(age) }}>
                {fmtAge(age)}
              </span>
            </div>
            <div className="px-3.5 py-2 space-y-0.5">
              {(o.items ?? []).map((it, ii) => (
                <div key={ii} className="flex items-center justify-between text-[12px]">
                  <span className="text-[#c1c2c5] truncate">
                    {it.amount}× {it.label ?? it.name ?? it.dish ?? '?'}
                  </span>
                  <span className="text-[#5c5f66] tabular-nums">${(it.price ?? 0) * (it.amount ?? 1)}</span>
                </div>
              ))}
              <div className="pt-1 mt-1 border-t border-[#2c2e33] flex items-center justify-between">
                <span className={`text-[11px] font-semibold ${o.status === 'ready' ? 'text-emerald-400' : 'text-[#909296]'}`}>
                  {o.status === 'ready' ? 'READY FOR PICKUP' : 'PENDING'}
                </span>
                <span className="text-[12.5px] font-semibold text-white tabular-nums">${o.total}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
