import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HiOutlineArrowLeft,
  HiOutlineXMark,
  HiChevronRight,
  HiOutlineMagnifyingGlass,
  HiOutlineCog6Tooth,
} from 'react-icons/hi2';
import { fetchNui } from '../bridge';
import OptionIcon from './OptionIcon';
import { useSettings, type PanelPosition } from '../settings';
import { useFadeIn } from '../hooks';
import type { ContextOption, ContextPayload } from '../types';

interface Props {
  payload: ContextPayload;
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

// Each entry returns inline `style` values + a class. Inline styles guarantee
// the position math is exactly what we asked for — no chance of Tailwind not
// emitting an arbitrary value class. The class is only used for the centered
// translate (which inline style can do too, but the class reads cleanly).
const POSITION_STYLES: Record<PanelPosition, { style: React.CSSProperties; cls: string }> = {
  // ox_lib default — panel hugs the top of the screen.
  'top-right': { style: { top: '5vh', right: '3vh' }, cls: '' },
  // Vertically-centered against the right edge. translate-y-1/2 puts the
  // panel's vertical midpoint on the viewport's vertical midpoint.
  right:       { style: { top: '50vh', right: '3vh' }, cls: '-translate-y-1/2' },
  center:      { style: { top: '50vh', left: '50vw' }, cls: '-translate-x-1/2 -translate-y-1/2' },
  left:        { style: { top: '50vh', left: '3vh' }, cls: '-translate-y-1/2' },
};

// Filter helper — case-insensitive on title + description + metadata.
function matchesQuery(opt: ContextOption, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  if (opt.title?.toLowerCase().includes(q)) return true;
  if (opt.description?.toLowerCase().includes(q)) return true;
  if (opt.metadata) {
    for (const m of opt.metadata) {
      const text = typeof m === 'string' ? m : `${m.label} ${m.value}`;
      if (text.toLowerCase().includes(q)) return true;
    }
  }
  return false;
}

export default function ContextMenu({ payload, visible: isOpen, onClose, onOpenSettings }: Props) {
  const [settings] = useSettings();
  const [hoverIdx, setHoverIdx] = useState<number>(-1);
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const mountedIn = useFadeIn();

  // Reset selection + query when the payload changes (sub-menu navigation).
  useEffect(() => {
    setHoverIdx(-1);
    setQuery('');
    listRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [payload.id]);

  // Filtered view of the options. We keep the original indexes around since
  // the Lua side expects 1-based ORIGINAL indexes back through contextSelect.
  const visible = useMemo(() => {
    const items: { opt: ContextOption; originalIdx: number }[] = [];
    for (let i = 0; i < payload.options.length; i++) {
      const opt = payload.options[i];
      if (matchesQuery(opt, query)) {
        items.push({ opt, originalIdx: i });
      }
    }
    return items;
  }, [payload.options, query]);

  // When the visible set shrinks past the hovered row, clamp.
  useEffect(() => {
    if (hoverIdx >= visible.length) {
      setHoverIdx(visible.length > 0 ? 0 : -1);
    }
  }, [visible.length, hoverIdx]);

  const selectVisible = useCallback((visibleIdx: number) => {
    const row = visible[visibleIdx];
    if (!row || row.opt.disabled) return;
    fetchNui('contextSelect', { index: row.originalIdx + 1 });
  }, [visible]);

  const back = useCallback(() => fetchNui('contextBack', {}), []);
  const close = useCallback(() => {
    onClose();
    fetchNui('contextClose', {});
  }, [onClose]);

  // Keyboard: ↑/↓ navigate visible, Enter selects, 1-9 quickfire, type to
  // search, Backspace for back, Esc to close.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const len = visible.length;

      // 1-9 quickfire on visible rows.
      if (settings.showShortcuts && /^[1-9]$/.test(e.key) && !inSearch(e)) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < len) {
          e.preventDefault();
          selectVisible(idx);
          return;
        }
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHoverIdx((i) => {
          if (len === 0) return -1;
          for (let step = 1; step <= len; step++) {
            const next = ((i + step) % len + len) % len;
            if (!visible[next].opt.disabled) return next;
          }
          return i;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHoverIdx((i) => {
          if (len === 0) return -1;
          for (let step = 1; step <= len; step++) {
            const start = i === -1 ? 0 : i;
            const next = ((start - step) % len + len) % len;
            if (!visible[next].opt.disabled) return next;
          }
          return i;
        });
      } else if (e.key === 'Enter') {
        if (hoverIdx >= 0) selectVisible(hoverIdx);
      } else if (e.key === 'Backspace' && !inSearch(e) && payload.hasBack) {
        e.preventDefault();
        back();
      } else if (settings.searchAutofocus && !inSearch(e) && isTypable(e)) {
        // Focus the search box so the keypress lands in it. We don't preventDefault
        // — let the keystroke flow into the input naturally.
        searchRef.current?.focus();
      }
    }
    function onEscape() { close(); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('rb-context-escape', onEscape);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('rb-context-escape', onEscape);
    };
  }, [visible, hoverIdx, selectVisible, back, close, payload.hasBack, settings.searchAutofocus, settings.showShortcuts]);

  const posEntry = POSITION_STYLES[settings.contextPosition] ?? POSITION_STYLES['top-right'];
  // Pure-opacity fade. No transform in the animation = no conflict with
  // the centered `-translate-y-1/2` positioning class.
  const fadeOn = settings.animations ? (mountedIn && isOpen) : true;

  return (
    <div
      className={`absolute pointer-events-auto z-30 ${posEntry.cls}`}
      style={{
        width: 440,
        maxHeight: '90vh',
        opacity: fadeOn ? 1 : 0,
        transition: settings.animations ? 'opacity 200ms ease-out' : 'none',
        ...posEntry.style,
      }}
    >
      <div className="rb-glass rounded-2xl overflow-hidden flex flex-col max-h-[inherit]">
        {/* Header */}
        <div className="relative shrink-0 px-5 py-4 border-b border-rb-border/70 bg-rb-panel">
          <div className="absolute inset-x-0 -top-px h-px bg-rb-gradient" />
          <div className="flex items-center gap-3">
            {payload.hasBack && (
              <button
                onClick={back}
                className="grid place-items-center w-8 h-8 rounded-lg bg-rb-surfaceAlt hover:bg-rb-primary/20 text-rb-textMuted hover:text-rb-text transition-colors"
                aria-label="Back"
              >
                <HiOutlineArrowLeft size={16} />
              </button>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[10px] tracking-[0.2em] text-rb-textMuted/80 font-semibold">
                Menu
              </div>
              <div className="text-lg font-semibold text-rb-text rb-glow-text truncate">
                {payload.title}
              </div>
            </div>
            <button
              onClick={onOpenSettings}
              className="grid place-items-center w-8 h-8 rounded-lg bg-rb-surfaceAlt hover:bg-rb-primary/20 text-rb-textMuted hover:text-rb-text transition-colors"
              aria-label="Settings"
              title="UI preferences"
            >
              <HiOutlineCog6Tooth size={16} />
            </button>
            <button
              onClick={close}
              className="grid place-items-center w-8 h-8 rounded-lg bg-rb-surfaceAlt hover:bg-rb-danger/20 text-rb-textMuted hover:text-rb-danger transition-colors"
              aria-label="Close"
            >
              <HiOutlineXMark size={18} />
            </button>
          </div>

          {/* Search row — only shown when there's something to search through. */}
          {payload.options.length > 4 && (
            <div className="mt-3 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rb-surfaceAlt border border-rb-border focus-within:border-rb-primary/60 focus-within:shadow-neonSoft transition-shadow">
              <HiOutlineMagnifyingGlass size={14} className="text-rb-textMuted shrink-0" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={payload.options.length > 12
                  ? `Search ${payload.options.length} options…`
                  : 'Search…'}
                className="flex-1 bg-transparent outline-none text-sm text-rb-text placeholder:text-rb-textMuted/60"
              />
              {query && (
                <>
                  <span className="text-[10px] text-rb-textMuted tabular-nums">
                    {visible.length}/{payload.options.length}
                  </span>
                  <button
                    onClick={() => setQuery('')}
                    className="grid place-items-center w-5 h-5 rounded text-rb-textMuted hover:text-rb-danger transition-colors"
                    aria-label="Clear search"
                  >
                    <HiOutlineXMark size={12} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Options — flex-1 takes the remaining panel height between the
            sticky header and footer; min-h-0 lets it shrink past content
            height (otherwise flex children refuse to shrink and the panel
            overflows the viewport again). */}
        <div ref={listRef} className="rb-scroll flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
          {visible.length === 0 && (
            <div className="px-4 py-8 text-center">
              <div className="text-rb-textMuted text-sm">
                {payload.options.length === 0 ? 'No options' : 'No results'}
              </div>
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="mt-2 text-xs text-rb-primary hover:underline"
                >
                  Clear search
                </button>
              )}
            </div>
          )}
          {visible.map(({ opt, originalIdx }, vIdx) => {
            const active = hoverIdx === vIdx;
            const disabled = !!opt.disabled;
            const shortcutNum = vIdx < 9 && settings.showShortcuts ? vIdx + 1 : null;
            return (
              <button
                key={originalIdx}
                disabled={disabled}
                onClick={() => selectVisible(vIdx)}
                onMouseEnter={() => !disabled && setHoverIdx(vIdx)}
                className={[
                  'rb-compactable w-full text-left rounded-xl px-3 py-2.5 transition-all duration-150 border',
                  disabled
                    ? 'opacity-40 cursor-not-allowed border-transparent'
                    : active
                      ? 'bg-rb-surfaceAlt border-rb-primary/60 shadow-neonSoft'
                      : 'bg-rb-surface/60 border-transparent hover:border-rb-border',
                ].join(' ')}
              >
                <div className="flex items-start gap-3">
                  <div className="shrink-0 mt-0.5 grid place-items-center w-9 h-9 rounded-lg bg-rb-surfaceAlt border border-rb-border/60 relative">
                    <OptionIcon icon={opt.icon} size={18} />
                    {shortcutNum && !disabled && (
                      <span
                        className={[
                          'absolute -top-1.5 -left-1.5 grid place-items-center w-4 h-4 rounded-full text-[9px] font-bold tabular-nums',
                          active
                            ? 'bg-rb-primary text-white shadow-neonSoft'
                            : 'bg-rb-bg text-rb-textMuted border border-rb-border',
                        ].join(' ')}
                      >
                        {shortcutNum}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-semibold text-rb-text truncate">
                        {highlightMatch(opt.title, query)}
                      </div>
                    </div>
                    {opt.description && (
                      <div className="text-xs text-rb-textMuted mt-0.5 leading-snug">
                        {highlightMatch(opt.description, query)}
                      </div>
                    )}
                    {opt.metadata && opt.metadata.length > 0 && (
                      <div className="mt-2 grid grid-cols-1 gap-0.5 text-[11px] text-rb-textMuted/90">
                        {opt.metadata.map((m, i) => {
                          if (typeof m === 'string') {
                            return (
                              <div key={i} className="truncate">
                                <span className="opacity-70">›</span> {highlightMatch(m, query)}
                              </div>
                            );
                          }
                          return (
                            <div key={i} className="flex justify-between gap-2 truncate">
                              <span className="opacity-70">{m.label}</span>
                              <span className="text-rb-text/90">{m.value}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {opt.image && (
                      <img
                        src={opt.image}
                        alt=""
                        className="mt-2 rounded-lg max-h-40 object-cover ring-1 ring-rb-border"
                      />
                    )}
                  </div>
                  {opt.arrow && !disabled && (
                    <HiChevronRight
                      size={18}
                      className={`shrink-0 mt-2 transition-transform ${active ? 'translate-x-0.5 text-rb-primary' : 'text-rb-textMuted/70'}`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer hint */}
        <div className="shrink-0 px-4 py-2 border-t border-rb-border/70 bg-rb-surface/80 flex items-center justify-between text-[10px] tracking-wider text-rb-textMuted/70">
          <span>↑/↓ · Enter · {settings.showShortcuts ? '1–9 quickfire · ' : ''}Type to search</span>
          <span>{payload.hasBack ? 'Backspace · Back' : 'Esc · Close'}</span>
        </div>
      </div>
    </div>
  );
}

// Don't intercept keys when the focus is already in an editable surface.
function inSearch(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable;
}

// Single printable character that should kick off auto-search.
function isTypable(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  return e.key.length === 1;
}

// Wraps every occurrence of `query` inside the source text with a styled
// span. Returns the original text when there's no query.
function highlightMatch(text: string | undefined, query: string): React.ReactNode {
  if (!text) return null;
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let idx = lower.indexOf(q, from);
  let i = 0;
  while (idx !== -1) {
    if (idx > from) parts.push(text.slice(from, idx));
    parts.push(
      <mark
        key={i++}
        className="bg-rb-primary/30 text-rb-text rounded px-0.5"
      >
        {text.slice(idx, idx + query.length)}
      </mark>
    );
    from = idx + query.length;
    idx = lower.indexOf(q, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}
