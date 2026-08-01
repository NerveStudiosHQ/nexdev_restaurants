// ox_lib context-menu replacement, drawn in the drugcreator design language.
// Lua's nui.lua shim sends { id, title, hasBack, options[] } and expects
// contextSelect { index } (1-based), contextBack, or contextClose.

import { useEffect } from 'react';
import { fetchNui } from '../bridge';
import { Icon, IconButton } from '../controls';
import type { ContextPayload, ContextOption } from '../types';

export default function ContextMenu({
  payload,
  visible,
  onClose,
  onOpenSettings,
}: {
  payload: ContextPayload;
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  // Lua fires closeContext; Escape is routed here from App via a custom event.
  useEffect(() => {
    function onEscape() {
      onClose();
      fetchNui('contextClose', {});
    }
    window.addEventListener('nexdev-context-escape', onEscape);
    return () => window.removeEventListener('nexdev-context-escape', onEscape);
  }, [onClose]);

  function select(index: number, opt: ContextOption) {
    if (opt.disabled) return;
    fetchNui('contextSelect', { index });
  }

  return (
    <div
      className="absolute inset-y-0 right-0 flex items-center pr-8 pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[400px] max-h-[76vh] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}
      >
        {/* Header */}
        <div className="h-[50px] px-3 bg-[#141517] border-b border-[#2c2e33] flex items-center gap-1 shrink-0">
          {payload.hasBack && (
            <IconButton icon="chevronLeft" title="Back" onClick={() => fetchNui('contextBack', {})} />
          )}
          <span className="flex-1 px-1 text-[14px] font-semibold text-white truncate">{payload.title}</span>
          <IconButton
            icon="gear"
            title="UI preferences"
            onClick={() => {
              onOpenSettings();
              fetchNui('settingsOpen', {});
            }}
          />
          <IconButton
            icon="close"
            title="Close"
            onClick={() => {
              onClose();
              fetchNui('contextClose', {});
            }}
          />
        </div>

        {/* Options */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {payload.options.map((opt, i) => (
            <div
              key={i}
              onClick={() => select(i + 1, opt)}
              className={`rounded-[8px] px-3 py-2.5 border transition-colors ${
                opt.disabled
                  ? 'opacity-40 cursor-not-allowed border-transparent'
                  : 'cursor-pointer border-transparent hover:bg-[#25262b] hover:border-[#373a40]'
              }`}
            >
              <div className="flex items-center gap-3">
                {opt.image ? (
                  <img src={opt.image} className="w-9 h-9 object-contain rounded-[6px]" draggable={false} />
                ) : null}
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-medium text-[#c1c2c5] leading-snug truncate">
                    {opt.title}
                  </div>
                  {opt.description ? (
                    <div className="text-[12px] text-[#909296] leading-snug mt-0.5">{opt.description}</div>
                  ) : null}
                  {Array.isArray(opt.metadata) && opt.metadata.length > 0 && (
                    <div className="mt-1.5 space-y-0.5">
                      {opt.metadata.map((m, mi) =>
                        typeof m === 'string' ? (
                          <div key={mi} className="text-[11px] text-[#5c5f66]">{m}</div>
                        ) : (
                          <div key={mi} className="text-[11px] text-[#5c5f66] flex justify-between gap-4">
                            <span>{m.label}</span>
                            <span className="text-[#909296]">{m.value}</span>
                          </div>
                        ),
                      )}
                    </div>
                  )}
                </div>
                {opt.arrow && !opt.disabled && (
                  <Icon name="chevronRight" className="w-3.5 h-3.5 text-[#5c5f66] shrink-0" />
                )}
              </div>
            </div>
          ))}
          {payload.options.length === 0 && (
            <div className="py-8 text-center text-[12px] text-[#5c5f66]">Nothing here.</div>
          )}
        </div>
      </div>
    </div>
  );
}
