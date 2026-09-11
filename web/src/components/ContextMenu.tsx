// ===========================================================================
// The action console.
//
// This is what the Lua side still calls a "context menu" (lib.registerContext /
// lib.showContext are shimmed in client/ui.lua), but nothing about it is a
// context menu any more. Instead of a 400px strip of thin rows pinned to the
// right edge, every menu the script raises — the register bill builder, the
// order counter, the offline shop manager, the fallback manager menu — renders
// as a full console screen: identity in the status bar, actions as tiles on a
// grid, read-only summaries as pinned info cards, search once the list gets
// long, and full keyboard control.
//
// Contract with client/ui.lua is unchanged apart from `hasAction`:
//   in  : { id, title, hasBack, options[] }
//   out : contextSelect { index }  (1-based) | contextBack | contextClose
// ===========================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchNui } from '../bridge';
import { OutlineButton } from '../controls';
import { EmptyState, KeyHint, Shell } from '../shell';
import type { ContextOption, ContextPayload } from '../types';

/** An option the player can act on, paired with its 1-based Lua index. */
interface Entry {
  opt: ContextOption;
  index: number;
}

/** Read-only rows (no onSelect) are summaries, not actions. */
function isInfo(o: ContextOption) {
  return o.hasAction === false;
}

function metaRows(o: ContextOption) {
  if (!Array.isArray(o.metadata)) return [];
  return o.metadata.map((m) =>
    typeof m === 'string' ? { label: m, value: undefined as string | undefined } : { label: m.label, value: m.value },
  );
}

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
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // A new menu id means a new screen: reset search and selection.
  useEffect(() => {
    setQuery('');
    setCursor(0);
  }, [payload.id]);

  const info = useMemo(
    () => payload.options.map((opt, i) => ({ opt, index: i + 1 })).filter((e) => isInfo(e.opt)),
    [payload.options],
  );

  const actions = useMemo(
    () => payload.options.map((opt, i) => ({ opt, index: i + 1 })).filter((e) => !isInfo(e.opt)),
    [payload.options],
  );

  // Search only makes sense once the grid stops fitting on one screen — the
  // register's "view all items" menu can run to dozens of dishes.
  const searchable = actions.length > 9;

  const shown: Entry[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((e) => {
      const hay = [e.opt.title, e.opt.description, ...metaRows(e.opt).flatMap((m) => [m.label, m.value])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [actions, query]);

  useEffect(() => {
    if (cursor >= shown.length) setCursor(Math.max(0, shown.length - 1));
  }, [shown.length, cursor]);

  function close() {
    onClose();
    fetchNui('contextClose', {});
  }

  function back() {
    fetchNui('contextBack', {});
  }

  function select(entry?: Entry) {
    if (!entry || entry.opt.disabled) return;
    fetchNui('contextSelect', { index: entry.index });
  }

  // Escape is routed here from App so the dialog cascade stays in one place.
  useEffect(() => {
    window.addEventListener('nexdev-context-escape', close);
    return () => window.removeEventListener('nexdev-context-escape', close);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  // Full keyboard control. The grid is 3 wide at the shell's default size, so
  // Up/Down move by a row and Left/Right by one tile.
  useEffect(() => {
    const COLS = 3;
    function onKey(e: KeyboardEvent) {
      // A sheet (settings, input, alert) can sit on top of the console. While it
      // does, App drops our `visible` and the keys belong to the sheet.
      if (!visible) return;
      const typing = document.activeElement === searchRef.current;

      if (e.key === 'Enter') {
        e.preventDefault();
        select(shown[cursor]);
        return;
      }
      if (e.key === 'Backspace' && !typing && payload.hasBack) {
        e.preventDefault();
        back();
        return;
      }
      // 1-9 jump straight to a tile, the way a POS keypad would.
      if (!typing && /^[1-9]$/.test(e.key)) {
        const i = Number(e.key) - 1;
        if (i < shown.length) {
          e.preventDefault();
          setCursor(i);
          select(shown[i]);
        }
        return;
      }
      const step: Record<string, number> = {
        ArrowRight: 1,
        ArrowLeft: -1,
        ArrowDown: COLS,
        ArrowUp: -COLS,
      };
      const d = step[e.key];
      if (d === undefined) {
        // Any other printable key starts a search when one is available.
        if (searchable && !typing && e.key.length === 1 && !e.ctrlKey && !e.altKey) {
          searchRef.current?.focus();
        }
        return;
      }
      e.preventDefault();
      setCursor((c) => Math.max(0, Math.min(shown.length - 1, c + d)));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, cursor, payload.hasBack, searchable, visible]);

  // Keep the cursor tile in view when the grid scrolls.
  useEffect(() => {
    const el = gridRef.current?.querySelector<HTMLElement>('[data-cursor="1"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <Shell
      visible={visible}
      kicker="Console"
      title={payload.title}
      subtitle={
        actions.length > 0
          ? `${actions.length} action${actions.length === 1 ? '' : 's'} available`
          : 'No actions available'
      }
      width={1180}
      height={800}
      fit
      onBack={payload.hasBack ? back : undefined}
      onSettings={() => {
        onOpenSettings();
        fetchNui('settingsOpen', {});
      }}
      onClose={close}
      footerHint={
        <span className="flex items-center flex-wrap">
          <KeyHint keys="↑↓←→">Move</KeyHint>
          <KeyHint keys="1-9">Quick pick</KeyHint>
          <KeyHint keys="Enter">Select</KeyHint>
          {payload.hasBack && <KeyHint keys="Bksp">Back</KeyHint>}
          <KeyHint keys="Esc">Close</KeyHint>
        </span>
      }
      footer={
        <>
          {payload.hasBack && (
            <OutlineButton small onClick={back}>Back
            </OutlineButton>
          )}
          <OutlineButton small muted onClick={close}>
            Close
          </OutlineButton>
        </>
      }
    >
      {/* Pinned summaries — the "info" rows the Lua menus put at the top. */}
      {info.length > 0 && (
        <div className="mb-5 space-y-2.5">
          {info.map((e) => (
            <InfoCard key={e.index} opt={e.opt} />
          ))}
        </div>
      )}

      {searchable && (
        <div className="mb-4 flex items-center gap-2.5 h-10 px-3.5 rounded-[10px] bg-nx-500 border border-nx-300 focus-within:border-acc/60 transition-colors"><input
            ref={searchRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder={`Search ${actions.length} entries…`}
            className="flex-1 bg-transparent text-[15px] text-ink"
          />
          {query && (
            <div
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
              className="text-[13.5px] text-ink-faint hover:text-acc cursor-pointer"
            >
              Clear
            </div>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState title={query ? 'Nothing matches that' : 'Nothing to do here'}
          hint={
            query
              ? 'Clear the search to see every action on this screen.'
              : 'This screen has no actions available to you right now.'
          }
        >
          {query && (
            <OutlineButton small onClick={() => setQuery('')}>
              Clear search
            </OutlineButton>
          )}
        </EmptyState>
      ) : (
        <div ref={gridRef} className="grid grid-cols-3 gap-3">
          {shown.map((e, i) => (
            <ActionTile
              key={`${payload.id}:${e.index}`}
              opt={e.opt}
              hotkey={i < 9 ? i + 1 : undefined}
              cursor={i === cursor}
              delay={Math.min(i, 12) * 16}
              onHover={() => setCursor(i)}
              onClick={() => select(e)}
            />
          ))}
        </div>
      )}
    </Shell>
  );
}

// ---------------------------------------------------------------------------

function InfoCard({ opt }: { opt: ContextOption }) {
  const rows = metaRows(opt);
  return (
    <div className="rounded-[12px] bg-nx-500/70 border border-nx-300/60 border-l-[3px] border-l-acc px-4 py-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold text-white leading-snug">{opt.title}</div>
          {opt.description && (
            <div className="text-[14px] text-ink-dim leading-snug mt-0.5">{opt.description}</div>
          )}
          {rows.length > 0 && (
            <div className="mt-2.5 grid grid-cols-2 gap-x-6 gap-y-1">
              {rows.map((m, i) => (
                <div key={i} className="flex items-baseline justify-between gap-3 text-[13.5px] min-w-0">
                  <span className="text-ink-dim truncate">{m.label}</span>
                  {m.value !== undefined && (
                    <span className="text-ink font-semibold tabular-nums shrink-0">{m.value}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionTile({
  opt,
  hotkey,
  cursor,
  delay,
  onHover,
  onClick,
}: {
  opt: ContextOption;
  hotkey?: number;
  cursor: boolean;
  delay: number;
  onHover: () => void;
  onClick: () => void;
}) {
  const rows = metaRows(opt);
  return (
    <div
      data-cursor={cursor ? '1' : '0'}
      onMouseEnter={onHover}
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={`nexdev-tile-in nx-tile rounded-[12px] p-3.5 flex flex-col gap-3 ${
        opt.disabled ? 'is-disabled' : 'cursor-pointer'
      } ${cursor && !opt.disabled ? 'is-cursor' : ''}`}
    >
      <div className="flex items-start gap-3">
        {opt.image ? (
          <img
            src={opt.image}
            draggable={false}
            className="w-11 h-11 object-contain rounded-[8px] bg-nx-700 border border-nx-300 shrink-0"
          />
        ) : null}

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <span className="flex-1 text-[15px] font-bold text-white leading-snug break-words">
              {opt.title}
            </span>
            {!opt.disabled && hotkey ? (
              <kbd
                className={`h-[18px] min-w-[18px] px-1 grid place-items-center rounded-[5px] text-[12px] font-bold tabular-nums shrink-0 transition-colors ${
                  cursor ? 'bg-acc text-acc-ink' : 'bg-nx-700 border border-nx-300 text-ink-faint'
                }`}
              >
                {hotkey}
              </kbd>
            ) : null}
          </div>
          {opt.description && (
            <div className="text-[13.5px] text-ink-dim leading-snug mt-1 line-clamp-2">{opt.description}</div>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="mt-auto pt-2.5 border-t border-nx-300/50 space-y-1">
          {rows.slice(0, 4).map((m, i) => (
            <div key={i} className="flex items-baseline justify-between gap-3 text-[13px] min-w-0">
              <span className="text-ink-faint truncate">{m.label}</span>
              {m.value !== undefined && (
                <span className="text-ink-dim font-semibold tabular-nums shrink-0">{m.value}</span>
              )}
            </div>
          ))}
          {rows.length > 4 && (
            <div className="text-[13px] text-ink-faint pt-0.5">+{rows.length - 4} more</div>
          )}
        </div>
      )}
    </div>
  );
}
