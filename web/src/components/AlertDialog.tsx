// ox_lib alertDialog replacement — Lua yields until alertConfirm/alertCancel.

import { useEffect } from 'react';
import { fetchNui } from '../bridge';
import { Icon, OutlineButton, PrimaryButton } from '../controls';
import type { AlertPayload } from '../types';

export default function AlertDialog({
  payload,
  visible,
  onClose,
}: {
  payload: AlertPayload;
  visible: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    function onEscape() {
      onClose();
      fetchNui('alertCancel', {});
    }
    window.addEventListener('nexdev-alert-cancel', onEscape);
    return () => window.removeEventListener('nexdev-alert-cancel', onEscape);
  }, [onClose]);

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[400px] max-w-[90vw] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden`}>
        <div className="px-5 pt-4 pb-3">
          <div className="text-[15px] font-semibold text-white">{payload.header}</div>
          {payload.content ? (
            <div className={`mt-2 text-[13px] text-[#909296] leading-relaxed whitespace-pre-line ${payload.centered ? 'text-center' : ''}`}>
              {payload.content}
            </div>
          ) : null}
        </div>
        <div className="px-4 py-3 bg-[#141517] border-t border-[#2c2e33] flex items-center justify-end gap-2">
          {payload.cancel !== false && (
            <OutlineButton
              muted
              small
              onClick={() => {
                onClose();
                fetchNui('alertCancel', {});
              }}
            >
              {payload.cancelLabel ?? 'Cancel'}
            </OutlineButton>
          )}
          <PrimaryButton
            small
            onClick={() => {
              onClose();
              fetchNui('alertConfirm', {});
            }}
          >
            <Icon name="check" className="w-3.5 h-3.5" /> {payload.confirmLabel ?? 'Confirm'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
