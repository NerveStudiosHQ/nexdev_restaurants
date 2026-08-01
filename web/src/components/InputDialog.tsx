// ox_lib inputDialog replacement. Lua yields on a promise until React fires
// inputSubmit { values } (array ordered like the fields, 1-based on the Lua
// side) or inputCancel. Supported field types: input, number, checkbox,
// select, multi-select — the set the script actually uses.

import { useEffect, useState } from 'react';
import { fetchNui } from '../bridge';
import { Icon, NumberField, PrimaryButton, OutlineButton, SelectField, TextField, Toggle } from '../controls';
import type { InputField, InputPayload } from '../types';

function initialValue(f: InputField): any {
  switch (f.type) {
    case 'checkbox':
      return f.checked ?? f.default ?? false;
    case 'number':
      return f.default ?? f.min ?? 0;
    case 'select':
      return f.default ?? '';
    case 'multi-select':
      return Array.isArray(f.default) ? f.default : [];
    default:
      return f.default ?? '';
  }
}

export default function InputDialog({
  payload,
  visible,
  onClose,
}: {
  payload: InputPayload;
  visible: boolean;
  onClose: () => void;
}) {
  const [values, setValues] = useState<any[]>(() => payload.fields.map(initialValue));

  useEffect(() => {
    setValues(payload.fields.map(initialValue));
  }, [payload]);

  useEffect(() => {
    function onEscape() {
      onClose();
      fetchNui('inputCancel', {});
    }
    window.addEventListener('nexdev-input-cancel', onEscape);
    return () => window.removeEventListener('nexdev-input-cancel', onEscape);
  }, [onClose]);

  const missingRequired = payload.fields.some((f, i) => {
    if (!f.required) return false;
    const v = values[i];
    if (f.type === 'checkbox') return false;
    if (f.type === 'multi-select') return !Array.isArray(v) || v.length === 0;
    return v === '' || v === null || v === undefined;
  });

  function set(i: number, v: any) {
    setValues((prev) => {
      const next = prev.slice();
      next[i] = v;
      return next;
    });
  }

  function submit() {
    if (missingRequired) return;
    onClose();
    fetchNui('inputSubmit', { values });
  }

  function cancel() {
    onClose();
    fetchNui('inputCancel', {});
  }

  return (
    <div
      className="absolute inset-0 grid place-items-center pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease-out' }}
    >
      <div className={`${visible ? 'nexdev-panel-in' : ''} pointer-events-auto w-[440px] max-w-[92vw] max-h-[84vh] bg-[#1a1b1e] border border-[#373a40] rounded-[12px] shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col`}>
        <div className="h-[50px] px-4 bg-[#141517] border-b border-[#2c2e33] flex items-center shrink-0">
          <span className="flex-1 text-[14px] font-semibold text-white truncate">{payload.title}</span>
          <div
            onClick={cancel}
            className="grid place-items-center w-8 h-8 rounded-[8px] text-[#909296] hover:text-white hover:bg-[#2c2e33] cursor-pointer"
          >
            <Icon name="close" />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
          {payload.fields.map((f, i) => (
            <label key={i} className="block">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13px] font-medium text-[#c1c2c5]">
                  {f.label}
                  {f.required ? <span className="text-red-400"> *</span> : null}
                </span>
                {f.type === 'checkbox' && (
                  <Toggle checked={!!values[i]} onChange={(v) => set(i, v)} />
                )}
              </div>
              {f.description ? (
                <div className="text-[11.5px] text-[#909296] -mt-1 mb-1.5">{f.description}</div>
              ) : null}

              {f.type === 'input' && (
                <TextField value={values[i]} onChange={(v) => set(i, v)} placeholder={f.placeholder} className="w-full" />
              )}
              {f.type === 'number' && (
                <NumberField value={values[i]} onChange={(v) => set(i, v)} min={f.min} max={f.max} className="w-full" />
              )}
              {f.type === 'select' && (
                <SelectField value={values[i]} onChange={(v) => set(i, v)} className="w-full">
                  <option value="" disabled>
                    {f.placeholder ?? 'Select…'}
                  </option>
                  {(f.options ?? []).map((o) => (
                    <option key={String(o.value)} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </SelectField>
              )}
              {f.type === 'multi-select' && (
                <div className="rounded-[8px] border border-[#373a40] bg-[#25262b] max-h-[180px] overflow-y-auto divide-y divide-[#2c2e33]">
                  {(f.options ?? []).map((o) => {
                    const arr: any[] = Array.isArray(values[i]) ? values[i] : [];
                    const checked = arr.includes(o.value);
                    return (
                      <div
                        key={String(o.value)}
                        onClick={() =>
                          set(i, checked ? arr.filter((v) => v !== o.value) : [...arr, o.value])
                        }
                        className="px-3 py-2 flex items-center gap-2.5 cursor-pointer hover:bg-[#2c2e33]"
                      >
                        <span
                          className={`grid place-items-center w-[18px] h-[18px] rounded-[4px] border transition-colors ${
                            checked ? 'bg-white border-white' : 'border-[#5c5f66]'
                          }`}
                        >
                          {checked && <Icon name="check" className="w-3 h-3 text-black" strokeWidth={3} />}
                        </span>
                        <span className="text-[13px] text-[#c1c2c5]">{o.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </label>
          ))}
        </div>

        <div className="px-4 py-3 bg-[#141517] border-t border-[#2c2e33] flex items-center justify-end gap-2 shrink-0">
          <OutlineButton muted small onClick={cancel}>
            Cancel
          </OutlineButton>
          <PrimaryButton small disabled={missingRequired} onClick={submit}>
            <Icon name="check" className="w-3.5 h-3.5" /> Confirm
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
