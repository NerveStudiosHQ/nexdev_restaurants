// Interface preferences (F7).
//
// The accent colour is the server owner's call (Config.Accent in config.lua),
// so what lives here is per-player comfort: how big the console draws on their
// monitor, and whether it animates / makes noise. Persisted in localStorage so
// it survives a relog.

import { useEffect, useState } from 'react';
import { fetchNui } from '../bridge';
import { Card, OutlineButton, Row, Slider, Toggle } from '../controls';
import { Sheet } from '../shell';

export interface UiPrefs {
  dispatchSound: boolean;
  animations: boolean;
  /** Console scale multiplier. 1 = the design size (1480×900 capped to view). */
  scale: number;
}

const DEFAULTS: UiPrefs = { dispatchSound: true, animations: true, scale: 1 };

const KEY = 'nexdev_restaurants:prefs:v3';

export function loadPrefs(): UiPrefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

/** The scale knob is a CSS variable the shell's transform reads. */
export function applyPrefs(p: UiPrefs) {
  document.documentElement.style.setProperty('--nx-scale', String(p.scale ?? 1));
  document.documentElement.classList.toggle('nx-no-anim', !p.animations);
}

function savePrefs(p: UiPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable — session-only */
  }
  applyPrefs(p);
  window.dispatchEvent(new CustomEvent('nexdev-prefs-changed', { detail: p }));
}

export default function SettingsPanel({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  function close() {
    onClose();
    fetchNui('settingsClose', {});
  }

  return (
    <Sheet
      visible={visible}
      kicker="This client only"
      title="Interface preferences"
      width={560}
      onClose={close}
      z="z-40"
      footer={
        <>
          <span className="text-[13px] text-ink-faint">Saved on this machine.</span>
          <div className="ml-auto flex items-center gap-2">
            <OutlineButton muted small onClick={() => setPrefs({ ...DEFAULTS })}>
              Reset
            </OutlineButton>
            <OutlineButton small onClick={close}>
              Done
            </OutlineButton>
          </div>
        </>
      }
    >
      <Card>
        <Row label="Console size" hint="Scale every panel up or down to suit your resolution.">
          <Slider
            value={prefs.scale}
            min={0.7}
            max={1.15}
            step={0.05}
            width="w-[180px]"
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setPrefs((p) => ({ ...p, scale: v }))}
          />
        </Row>
        <Row label="New-order sound" hint="Play a short cue when an order ticket arrives.">
          <Toggle
            checked={prefs.dispatchSound}
            onChange={(v) => setPrefs((p) => ({ ...p, dispatchSound: v }))}
          />
        </Row>
        <Row label="Animations" hint="Panel and ticket entrance animations.">
          <Toggle checked={prefs.animations} onChange={(v) => setPrefs((p) => ({ ...p, animations: v }))} />
        </Row>
      </Card>

      <div className="text-[13px] text-ink-faint px-1 mt-3 leading-relaxed">
        The accent colour is set server-side in{' '}
        <span className="text-ink-dim font-mono">config.lua</span> under{' '}
        <span className="text-ink-dim font-mono">Config.Accent</span>.
      </div>
    </Sheet>
  );
}
