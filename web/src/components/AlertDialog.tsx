// ox_lib alertDialog replacement — Lua yields until alertConfirm/alertCancel.
//
// Destructive confirmations (delete a station, wipe a recipe) are the common
// case here, so the sheet leads with a warning glyph and gives the cancel the
// resting focus. Enter confirms, Escape cancels.

import { useEffect } from 'react';
import { fetchNui } from '../bridge';
import { OutlineButton, PrimaryButton } from '../controls';
import { Sheet } from '../shell';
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
  function cancel() {
    onClose();
    fetchNui('alertCancel', {});
  }

  function confirm() {
    onClose();
    fetchNui('alertConfirm', {});
  }

  useEffect(() => {
    window.addEventListener('nexdev-alert-cancel', cancel);
    return () => window.removeEventListener('nexdev-alert-cancel', cancel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Enter" || !visible) return;
      e.preventDefault();
      confirm();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, visible]);

  return (
    <Sheet
      visible={visible}
      kicker="Confirm"
      title={payload.header}
      width={520}
      onClose={payload.cancel !== false ? cancel : undefined}
      z="z-40"
      footer={
        <>
          <span className="text-[13px] text-ink-faint">Enter to confirm</span>
          <div className="ml-auto flex items-center gap-2">
            {payload.cancel !== false && (
              <OutlineButton muted small onClick={cancel}>
                {payload.cancelLabel ?? 'Cancel'}
              </OutlineButton>
            )}
            <PrimaryButton small onClick={confirm}>{payload.confirmLabel ?? 'Confirm'}
            </PrimaryButton>
          </div>
        </>
      }
    >
      {payload.content ? (
        <div
          className={`text-[15px] text-ink leading-relaxed whitespace-pre-line ${
            payload.centered ? 'text-center' : ''
          }`}
        >
          {payload.content}
        </div>
      ) : (
        <div className="text-[15px] text-ink-dim">This action cannot be undone.</div>
      )}
    </Sheet>
  );
}
