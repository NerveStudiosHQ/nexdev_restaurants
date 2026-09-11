// ox_lib inputDialog replacement, drawn as a console sheet.
//
// Lua yields on a promise until React fires inputSubmit { values } (array
// ordered like the fields, 1-based on the Lua side) or inputCancel. Supported
// field types: input, number, checkbox, select, multi-select — the set the
// script actually uses.
//
// Short fields (numbers, checkboxes, selects with few options) pair up two per
// row so a six-field dish editor is one glance instead of a scroll.

import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchNui } from '../bridge';
import { Checkbox, NumberField, PrimaryButton, OutlineButton, SelectField, TextField, Toggle } from '../controls';
import { Sheet } from '../shell';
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

/** Fields that read fine at half width, so two can share a row. */
function isNarrow(f: InputField) {
  return f.type === 'number' || f.type === 'checkbox' || f.type === 'select';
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
  const firstRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setValues(payload.fields.map(initialValue));
  }, [payload]);

  // Focus the first text field so the player can just start typing.
  useEffect(() => {
    const el = firstRef.current?.querySelector<HTMLInputElement>('input:not([type="checkbox"])');
    el?.focus();
    el?.select();
  }, [payload]);

  useEffect(() => {
    function onEscape() {
      onClose();
      fetchNui('inputCancel', {});
    }
    window.addEventListener('nexdev-input-cancel', onEscape);
    return () => window.removeEventListener('nexdev-input-cancel', onEscape);
  }, [onClose]);

  const missing = useMemo(
    () =>
      payload.fields.reduce<number[]>((acc, f, i) => {
        if (!f.required) return acc;
        const v = values[i];
        if (f.type === 'checkbox') return acc;
        if (f.type === 'multi-select') {
          if (!Array.isArray(v) || v.length === 0) acc.push(i);
          return acc;
        }
        if (v === '' || v === null || v === undefined) acc.push(i);
        return acc;
      }, []),
    [payload.fields, values],
  );

  function set(i: number, v: any) {
    setValues((prev) => {
      const next = prev.slice();
      next[i] = v;
      return next;
    });
  }

  function submit() {
    if (missing.length > 0) return;
    onClose();
    fetchNui('inputSubmit', { values });
  }

  function cancel() {
    onClose();
    fetchNui('inputCancel', {});
  }

  // Enter submits from anywhere except a multi-select list.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Enter" || !visible) return;
      e.preventDefault();
      submit();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing.length, values, visible]);

  // Pack consecutive narrow fields into shared rows.
  const rows: number[][] = [];
  for (let i = 0; i < payload.fields.length; i++) {
    const prev = rows[rows.length - 1];
    if (prev && prev.length === 1 && isNarrow(payload.fields[prev[0]]) && isNarrow(payload.fields[i])) {
      prev.push(i);
    } else {
      rows.push([i]);
    }
  }

  return (
    <Sheet
      visible={visible}
      kicker="Input required"
      title={payload.title}
      width={660}
      onClose={cancel}
      footer={
        <>
          <span className="text-[13px] text-ink-faint">
            {missing.length > 0
              ? `${missing.length} required field${missing.length === 1 ? '' : 's'} left`
              : 'Enter to confirm · Esc to cancel'}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <OutlineButton muted small onClick={cancel}>
              Cancel
            </OutlineButton>
            <PrimaryButton small disabled={missing.length > 0} onClick={submit}>Confirm
            </PrimaryButton>
          </div>
        </>
      }
    >
      <div ref={firstRef} className="space-y-3.5">
        {rows.map((row, ri) => (
          <div key={ri} className={row.length === 2 ? 'grid grid-cols-2 gap-3.5' : ''}>
            {row.map((i) => {
              const f = payload.fields[i];
              const bad = missing.includes(i);
              return (
                <div
                  key={i}
                  className={`rounded-[10px] border bg-nx-500/60 px-3.5 py-3 transition-colors ${
                    bad ? 'border-bad/45' : 'border-nx-300/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <span className="text-[14px] font-bold text-ink">
                      {f.label}
                      {f.required ? <span className="text-acc"> *</span> : null}
                    </span>
                    {f.type === 'checkbox' && <Toggle checked={!!values[i]} onChange={(v) => set(i, v)} />}
                  </div>
                  {f.description ? (
                    <div className="text-[13px] text-ink-dim -mt-1 mb-2 leading-snug">{f.description}</div>
                  ) : null}

                  {f.type === 'input' && (
                    <TextField
                      value={values[i]}
                      onChange={(v) => set(i, v)}
                      placeholder={f.placeholder}
                      className="w-full"
                    />
                  )}
                  {f.type === 'number' && (
                    <NumberField
                      value={values[i]}
                      onChange={(v) => set(i, v)}
                      min={f.min}
                      max={f.max}
                      className="w-full"
                    />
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
                    <div className="rounded-[8px] border border-nx-300 bg-nx-700 max-h-[200px] overflow-y-auto divide-y divide-nx-400">
                      {(f.options ?? []).map((o) => {
                        const arr: any[] = Array.isArray(values[i]) ? values[i] : [];
                        const checked = arr.includes(o.value);
                        return (
                          <div
                            key={String(o.value)}
                            className={`px-3 py-2 transition-colors ${checked ? 'bg-acc/10' : 'hover:bg-nx-500'}`}
                          >
                            <Checkbox
                              checked={checked}
                              label={o.label}
                              onChange={() =>
                                set(i, checked ? arr.filter((v) => v !== o.value) : [...arr, o.value])
                              }
                            />
                          </div>
                        );
                      })}
                      {(f.options ?? []).length === 0 && (
                        <div className="px-3 py-4 text-center text-[13.5px] text-ink-faint">Nothing to pick from.</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
