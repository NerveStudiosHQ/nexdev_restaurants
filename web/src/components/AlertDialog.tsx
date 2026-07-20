import { useCallback, useEffect } from 'react';
import { HiOutlineExclamationTriangle, HiCheck, HiOutlineXMark } from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import { useFadeIn } from '../hooks';
import { useSettings } from '../settings';
import type { AlertPayload } from '../types';

interface Props {
  payload: AlertPayload;
  visible: boolean;
  onClose: () => void;
}

export default function AlertDialog({ payload, visible, onClose }: Props) {
  const [settings] = useSettings();
  const mountedIn = useFadeIn();
  const cancel = useCallback(() => {
    onClose();
    fetchNui('alertCancel', {});
  }, [onClose]);

  const confirm = useCallback(() => {
    onClose();
    fetchNui('alertConfirm', {});
  }, [onClose]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Enter') confirm();
    }
    function onCancelEvent() { cancel(); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('rb-alert-cancel', onCancelEvent);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('rb-alert-cancel', onCancelEvent);
    };
  }, [confirm, cancel]);

  const centered = payload.centered !== false;

  const fadeOn = settings.animations ? (mountedIn && visible) : true;
  return (
    <div
      className="absolute inset-0 grid place-items-center rb-modal-bg pointer-events-auto z-50"
      style={{
        opacity: fadeOn ? 1 : 0,
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
      }}
    >
      <div className="w-[420px] max-w-[90vw] rb-glass rounded-2xl overflow-hidden">
        <div className="relative px-6 pt-6 pb-2">
          <div className="absolute inset-x-0 -top-px h-px bg-rb-gradient" />
          <div className={`${centered ? 'text-center' : ''}`}>
            <div className="inline-grid place-items-center w-12 h-12 rounded-full bg-rb-primary/15 border border-rb-primary/40 shadow-neonSoft animate-rb-pulse mb-3">
              <HiOutlineExclamationTriangle size={22} className="text-rb-primary" />
            </div>
            <div className="text-xl font-bold text-rb-text rb-glow-text">
              {payload.header}
            </div>
            {payload.content && (
              <div className="mt-2 text-sm text-rb-textMuted leading-relaxed whitespace-pre-wrap">
                {payload.content}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 pb-5 pt-4 flex items-center gap-2 justify-end">
          {payload.cancel && (
            <button
              onClick={cancel}
              className="px-4 py-2 rounded-lg text-sm font-medium text-rb-textMuted hover:text-rb-text bg-rb-surfaceAlt hover:bg-rb-surface transition-colors inline-flex items-center gap-2"
            >
              <HiOutlineXMark size={16} />
              {payload.cancelLabel || 'Cancel'}
            </button>
          )}
          <button
            onClick={confirm}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-rb-gradient text-white shadow-neonSoft hover:shadow-neon transition-shadow inline-flex items-center gap-2"
          >
            <HiCheck size={16} />
            {payload.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
