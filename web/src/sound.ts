// Tiny Web Audio beep — no external asset required. We lazy-create the
// AudioContext on first use because FiveM CEF (and modern browsers) reject
// creation before any user gesture / first event. Subsequent beeps reuse it.

let ctx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor: any = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

export function beep(opts: { freq?: number; durationMs?: number; volume?: number } = {}) {
  const ac = ensureCtx();
  if (!ac) return;
  // Resume on demand — FiveM contexts can be suspended.
  if (ac.state === 'suspended' && typeof ac.resume === 'function') {
    ac.resume().catch(() => {});
  }

  const { freq = 880, durationMs = 140, volume = 0.18 } = opts;
  const now = ac.currentTime;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;

  // Quick attack, short decay — no clicks at the boundaries.
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.linearRampToValueAtTime(0, now + durationMs / 1000);

  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

// "New order" cue — two-note rising chirp. More distinct than a single beep.
export function newOrderCue() {
  beep({ freq: 720, durationMs: 90, volume: 0.16 });
  setTimeout(() => beep({ freq: 1040, durationMs: 130, volume: 0.18 }), 100);
}
