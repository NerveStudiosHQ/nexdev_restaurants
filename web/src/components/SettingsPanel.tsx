// UI preferences (F7). The look is the fixed NEXDEV house style, so the only
// knobs are behavioral. Persisted per client in localStorage.

import { useEffect, useState } from 'react';
import { fetchNui } from '../bridge';
import { Card, Icon, Row, Toggle } from '../controls';

export interface UiPrefs {
  dispatchSound: boolean;
  animations: boolean;
}

const KEY = 'nexdev_restaurants:prefs:v2';

export function loadPrefs(): UiPrefs {
  try {
    return { dispatchSound: true, animations: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { dispatchSound: true, animations: true };
  }
}

function savePrefs(p: UiPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable — session-only */
  }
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
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none z-40"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[460px] max-w-[92vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden`}>
        <div className="h-[50px] px-4 bg-[#141517] border-b border-[#2c2e33] flex items-center">
          <Icon name="sliders" className="w-4 h-4 text-[#909296] mr-2.5" />
          <span className="flex-1 text-[14px] font-semibold text-white">Interface preferences</span>
          <div
            onClick={close}
            className="grid place-items-center w-8 h-8 rounded-[8px] text-[#909296] hover:text-white hover:bg-[#2c2e33] cursor-pointer"
          >
            <Icon name="close" />
          </div>
        </div>

        <div className="p-4 space-y-3">
          <Card>
            <Row label="New-order sound" hint="Play a short cue when an order ticket arrives.">
              <Toggle
                checked={prefs.dispatchSound}
                onChange={(v) => setPrefs((p) => ({ ...p, dispatchSound: v }))}
              />
            </Row>
            <Row label="Animations" hint="Panel and ticket entrance animations.">
              <Toggle
                checked={prefs.animations}
                onChange={(v) => setPrefs((p) => ({ ...p, animations: v }))}
              />
            </Row>
          </Card>
          <div className="text-[11.5px] text-[#5c5f66] px-1">
            Panel styling follows the NEXDEV house theme and isn't configurable here.
          </div>
        </div>
      </div>
    </div>
  );
}
