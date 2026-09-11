// ===========================================================================
// The console shell.
//
// Every panel in this resource — the manager dashboard, the setup tool, the
// admin panel, the shop, the craft bench and the generic action console that
// replaced ox_lib's context menu — is drawn inside ONE piece of chrome defined
// here, so they all read as one interface rather than a pile of unrelated
// menus.
//
// The look is flat black: a bordered panel, a status bar with the business
// identity and a live clock, a labelled navigation rail down the left, a
// content canvas and an optional footer. There is no iconography anywhere —
// controls are named in words — and no uppercase or letter-spaced type.
// It is deliberately large (1480x900 capped to the viewport) because the thing
// it replaces was a 400px strip glued to the right edge of the screen.
// ===========================================================================

import { useEffect, useState, type ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Status-bar clock, in the player's local time.
// ---------------------------------------------------------------------------
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return (
    <span className="text-[15px] font-semibold text-white tabular-nums">
      {hh}:{mm}
    </span>
  );
}

/**
 * Named control. Everything that used to be an icon button — close, back,
 * refresh, delete, preferences — is one of these, so the interface never asks
 * anyone to guess what a glyph means.
 */
export function TextButton({
  label,
  onClick,
  danger,
  title,
  disabled,
}: {
  label: string;
  onClick?: () => void;
  danger?: boolean;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      title={title}
      className={`h-9 px-3.5 inline-flex items-center justify-center rounded-[8px] border text-[14.5px] font-semibold whitespace-nowrap transition-colors ${
        disabled
          ? 'border-nx-300 text-ink-faint opacity-50 cursor-not-allowed'
          : danger
            ? 'border-nx-300 text-white hover:border-bad hover:text-bad hover:bg-nx-500 cursor-pointer'
            : 'border-nx-300 text-white hover:border-acc hover:text-acc hover:bg-nx-500 cursor-pointer'
      }`}
    >
      {label}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Backdrop. Grabs pointer events so a click that misses the panel does not
// fall through to the game world behind it.
// ---------------------------------------------------------------------------
export function Backdrop({
  visible,
  children,
  onDismiss,
  z = 'z-10',
}: {
  visible: boolean;
  children: ReactNode;
  onDismiss?: () => void;
  z?: string;
}) {
  return (
    <div
      className={`nx-backdrop absolute inset-0 grid place-items-center ${z}`}
      style={{
        opacity: visible ? 1 : 0,
        transition: 'opacity 140ms ease-out',
        // A panel stays mounted for its fade-out, and a fading backdrop must
        // not keep swallowing clicks meant for whatever is underneath it.
        pointerEvents: visible ? 'auto' : 'none',
      }}
      onMouseDown={(e) => {
        if (onDismiss && e.target === e.currentTarget) onDismiss();
      }}
    >
      {children}
    </div>
  );
}

export interface NavItem {
  key: string;
  label: string;
  /** Right-aligned count (live tickets, item totals, …). */
  badge?: number | string;
  disabled?: boolean;
}

export interface ShellProps {
  visible: boolean;
  /** Small line above the title naming what this screen is. Sentence case. */
  kicker?: string;
  title: string;
  subtitle?: string;
  /** Chips rendered on the right of the status bar (shop live, role, …). */
  status?: ReactNode;
  /** Extra controls, left of the preferences/close pair. */
  actions?: ReactNode;
  nav?: NavItem[];
  activeNav?: string;
  onNav?: (key: string) => void;
  /** Rendered at the bottom of the rail — legends, counts, totals. */
  navFooter?: ReactNode;
  onBack?: () => void;
  onSettings?: () => void;
  onClose?: () => void;
  /** Bottom action bar. Falls back to a hint strip when omitted. */
  footer?: ReactNode;
  footerHint?: ReactNode;
  /** Width/height caps in px. Defaults are the full panel. */
  width?: number;
  height?: number;
  /**
   * Let the panel hug its content instead of always drawing at full height,
   * with `height` acting as the cap. Right for screens whose content varies a
   * lot between openings (a console with three actions vs forty). Panels with a
   * nav rail should stay fixed — resizing on every tab switch reads as a
   * glitch.
   */
  fit?: boolean;
  /** Turns off the internal padding so a panel can bleed to the edges. */
  flush?: boolean;
  children: ReactNode;
}

export function Shell({
  visible,
  kicker,
  title,
  subtitle,
  status,
  actions,
  nav,
  activeNav,
  onNav,
  navFooter,
  onBack,
  onSettings,
  onClose,
  footer,
  footerHint,
  width = 1480,
  height = 900,
  fit,
  flush,
  children,
}: ShellProps) {
  const hasNav = !!nav && nav.length > 0;
  // Kicker and subtitle were two stacked lines of different sizes under the
  // title. They say the same kind of thing, so they share one line now.
  const meta = [kicker, subtitle].filter(Boolean).join('  ·  ');

  return (
    <Backdrop visible={visible}>
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} nx-device pointer-events-auto rounded-[14px] overflow-hidden flex flex-col`}
        style={{
          width: `min(${width}px, 95vw)`,
          height: fit ? undefined : `min(${height}px, 92vh)`,
          maxHeight: fit ? `min(${height}px, 92vh)` : undefined,
          transform: 'scale(var(--nx-scale, 1))',
        }}
      >
        {/* ---------------- status bar ---------------- */}
        <div className="h-[78px] shrink-0 bg-nx-800 border-b border-nx-300 flex items-center gap-5 px-6">
          {onBack && <TextButton label="Back" onClick={onBack} />}

          <div className="min-w-0 flex-1">
            <div className="text-[23px] font-bold text-white leading-[1.15] truncate">{title}</div>
            {meta && (
              <div className="text-[14.5px] font-medium text-ink-dim leading-tight truncate mt-[3px]">
                {meta}
              </div>
            )}
          </div>

          {status && <div className="flex items-center gap-2 shrink-0">{status}</div>}
          <Clock />
          <div className="w-px h-8 bg-nx-300 shrink-0" />
          <div className="flex items-center gap-2 shrink-0">
            {actions}
            {onSettings && <TextButton label="Preferences" onClick={onSettings} />}
            {onClose && <TextButton label="Close" onClick={onClose} danger title="Esc" />}
          </div>
        </div>

        {/* ---------------- body ---------------- */}
        <div className="flex-1 min-h-0 flex">
          {hasNav && (
            <div className="w-[216px] shrink-0 bg-nx-800 border-r border-nx-300 flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto py-3 px-2.5 space-y-1">
                {nav!.map((item) => {
                  const active = item.key === activeNav;
                  return (
                    <div
                      key={item.key}
                      onClick={() => !item.disabled && onNav?.(item.key)}
                      className={`h-[44px] pl-4 pr-3 rounded-[8px] flex items-center gap-3 transition-colors ${
                        item.disabled
                          ? 'opacity-35 cursor-not-allowed'
                          : active
                            ? 'nx-nav-active text-white cursor-pointer'
                            : 'text-white hover:bg-nx-600 cursor-pointer'
                      }`}
                    >
                      <span className="text-[15px] font-semibold truncate">{item.label}</span>
                      {item.badge !== undefined && item.badge !== 0 && (
                        <span
                          className={`ml-auto text-[13.5px] tabular-nums ${active ? 'text-acc' : 'text-ink-faint'}`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {navFooter && <div className="shrink-0 border-t border-nx-300 px-3.5 py-3">{navFooter}</div>}
            </div>
          )}

          <div className={`flex-1 min-w-0 min-h-0 overflow-y-auto ${flush ? '' : 'p-6'}`}>{children}</div>
        </div>

        {/* ---------------- footer ---------------- */}
        {(footer || footerHint) && (
          <div className="shrink-0 border-t border-nx-300 bg-nx-800 px-6 h-[60px] flex items-center gap-3">
            {footerHint && <div className="text-[13.5px] text-ink-faint">{footerHint}</div>}
            {footer && <div className="ml-auto flex items-center gap-2">{footer}</div>}
          </div>
        )}
      </div>
    </Backdrop>
  );
}

// ---------------------------------------------------------------------------
// Sheet — the modal used for inputs and confirmations. Same materials as the
// panels, so a dialog opened on top of one looks like part of the same
// interface rather than a browser alert.
// ---------------------------------------------------------------------------
export function Sheet({
  visible,
  title,
  kicker,
  width = 620,
  onClose,
  children,
  footer,
  z = 'z-30',
}: {
  visible: boolean;
  title: string;
  kicker?: string;
  width?: number;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  z?: string;
}) {
  return (
    <Backdrop visible={visible} z={z}>
      <div
        className={`${visible ? 'nexdev-panel-in' : ''} nx-device pointer-events-auto rounded-[12px] overflow-hidden flex flex-col`}
        style={{ width: `min(${width}px, 92vw)`, maxHeight: '88vh', transform: 'scale(var(--nx-scale, 1))' }}
      >
        <div className="h-[70px] shrink-0 bg-nx-800 border-b border-nx-300 flex items-center gap-4 px-5">
          <div className="min-w-0 flex-1">
            <div className="text-[20px] font-bold text-white leading-[1.15] truncate">{title}</div>
            {kicker && (
              <div className="text-[14px] font-medium text-ink-dim leading-tight truncate mt-[3px]">{kicker}</div>
            )}
          </div>
          {onClose && <TextButton label="Cancel" onClick={onClose} danger title="Esc" />}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="shrink-0 border-t border-nx-300 bg-nx-800 px-5 h-[58px] flex items-center gap-2">
            {footer}
          </div>
        )}
      </div>
    </Backdrop>
  );
}

// ---------------------------------------------------------------------------
// Small shared pieces used by more than one panel.
// ---------------------------------------------------------------------------

/** Section header with an optional right-hand slot for actions. */
export function PanelHeader({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4 mb-3.5">
      <div className="min-w-0">
        <div className="text-[16.5px] font-bold text-white leading-tight">{title}</div>
        {hint && <div className="text-[14px] text-ink-dim leading-snug mt-1">{hint}</div>}
      </div>
      {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
    </div>
  );
}

/** Full-height "nothing here yet" state. */
export function EmptyState({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="h-full min-h-[220px] grid place-items-center text-center px-8">
      <div>
        <div className="text-[16.5px] font-bold text-ink">{title}</div>
        {hint && (
          <div className="text-[14.5px] text-ink-dim mt-2 max-w-[440px] mx-auto leading-relaxed">{hint}</div>
        )}
        {children && <div className="mt-4 flex items-center justify-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

/** Keyboard-hint chip for footers. */
export function KeyHint({ keys, children }: { keys: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 mr-4 last:mr-0">
      <kbd className="h-[19px] min-w-[19px] px-1.5 grid place-items-center rounded-[4px] bg-nx-500 border border-nx-300 text-[13px] font-semibold text-ink-dim">
        {keys}
      </kbd>
      <span className="text-[13.5px] text-ink-faint">{children}</span>
    </span>
  );
}
