// Responsive area chart for the main revenue panel. Measures its own
// container so the viewBox always matches the rendered pixel size — no
// aspect-ratio stretching, no squashed labels, no squeezed gridlines.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { HourlyBucket } from '../../../types';

interface Props {
  hourly: HourlyBucket[];
  peakHour?: number;
}

const MIN_WIDTH  = 320;
const MIN_HEIGHT = 180;

export default function RevenueChart({ hourly, peakHour }: Props) {
  const [hoverHr, setHoverHr] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [{ w, h }, setSize] = useState({ w: 600, h: 240 });

  // Track the SVG holder's actual content box. We redraw the chart at that
  // exact pixel size so SVG drawing space and DOM space are 1:1 — nothing
  // gets stretched by viewBox aspect-ratio rules.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = (rect: DOMRectReadOnly) => {
      const nextW = Math.max(MIN_WIDTH, Math.floor(rect.width));
      const nextH = Math.max(MIN_HEIGHT, Math.floor(rect.height));
      setSize((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };
    apply(el.getBoundingClientRect());
    const ro = new ResizeObserver((entries) => apply(entries[0].contentRect));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pad relative to dimensions instead of with hard-coded numbers — small
  // panels get smaller gutters, big ones get more breathing room.
  const padL = 44;
  const padR = 22;
  const padT = 22;
  const padB = 32;
  const plotW = Math.max(20, w - padL - padR);
  const plotH = Math.max(20, h - padT - padB);

  const data = useMemo(() => {
    const filled: HourlyBucket[] = [];
    const map = new Map(hourly.map((b) => [b.hour, b]));
    const maxHour = Math.max(11, ...hourly.map((b) => b.hour));
    for (let i = 0; i <= maxHour; i++) {
      filled.push(map.get(i) ?? { hour: i, orders: 0, revenue: 0 });
    }
    return filled;
  }, [hourly]);

  const maxRevenue = Math.max(50, ...data.map((b) => b.revenue));

  const points = data.map((b, i) => {
    const x = padL + (i / Math.max(1, data.length - 1)) * plotW;
    const y = padT + (1 - b.revenue / maxRevenue) * plotH;
    return { x, y, b };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    `M${points[0].x.toFixed(1)},${padT + plotH} ` +
    points.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
    ` L${points[points.length - 1].x.toFixed(1)},${padT + plotH} Z`;

  // 4 grid bands gives nicer breathing room than 3 — the chart now has
  // more vertical real estate so the extra lines don't feel cramped.
  const gridLines = 4;
  const grid = Array.from({ length: gridLines + 1 }, (_, i) => {
    const y = padT + (i / gridLines) * plotH;
    const value = Math.round(maxRevenue * (1 - i / gridLines));
    return { y, value };
  });

  const totalRevenue = data.reduce((a, b) => a + b.revenue, 0);

  // Stride X-axis labels based on how much horizontal room we have so they
  // never overlap. Below ~480 px we drop to every 4 h, below ~340 px every 6.
  const tickStride = w >= 540 ? 3 : w >= 380 ? 4 : 6;

  return (
    <div className="relative h-full flex flex-col">
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="text-[10px] tracking-wider text-rb-textMuted/80 font-bold">
            Revenue · today
          </div>
          <div className="text-2xl font-bold text-rb-text rb-glow-text tabular-nums">
            ${totalRevenue.toLocaleString()}
          </div>
        </div>
        <div className="text-right text-[11px] text-rb-textMuted">
          {peakHour != null
            ? <>peak at <span className="text-rb-text font-semibold">{String(peakHour).padStart(2,'0')}:00</span></>
            : 'no peak yet'}
        </div>
      </div>

      {/* The SVG sits inside this wrapper, which is what we measure. Setting
          the SVG to width/height 100% lets it fill whatever pixel rect the
          ResizeObserver reports, and the viewBox matches 1:1. */}
      <div
        ref={wrapRef}
        className="relative flex-1 min-h-0"
        onMouseLeave={() => setHoverHr(null)}
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid meet"
          width="100%"
          height="100%"
          style={{ display: 'block', overflow: 'visible' }}
        >
          <defs>
            <linearGradient id="rb-rev-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--rb-primary)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--rb-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Grid + Y labels */}
          {grid.map((g, i) => (
            <g key={i}>
              <line
                x1={padL} x2={w - padR}
                y1={g.y} y2={g.y}
                stroke="rgba(var(--rb-border-rgb), 0.45)"
                strokeDasharray={i === gridLines ? '' : '2 5'}
              />
              <text
                x={padL - 8} y={g.y + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--rb-text-muted)"
                opacity="0.7"
                fontFamily="var(--rb-font)"
              >
                ${g.value}
              </text>
            </g>
          ))}

          <path
            d={areaPath}
            fill="url(#rb-rev-area)"
            className="animate-rb-fade"
            style={{ animationDuration: '700ms', animationDelay: '120ms' }}
          />
          <path
            d={linePath}
            stroke="var(--rb-primary)"
            strokeWidth="2.2"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
            pathLength={1}
            className="animate-rb-draw"
            style={{ strokeDasharray: 1 }}
          />

          {/* Peak vertical marker (drawn before dots so dots sit on top). */}
          {peakHour != null && points[peakHour] && (
            <line
              x1={points[peakHour].x} x2={points[peakHour].x}
              y1={padT} y2={padT + plotH}
              stroke="var(--rb-primary)"
              strokeOpacity="0.35"
              strokeDasharray="4 4"
            />
          )}

          {/* Hover hot-zones + dots */}
          {points.map((p, i) => {
            const isHover = hoverHr === p.b.hour;
            const zoneW = Math.max(18, plotW / Math.max(1, points.length));
            return (
              <g key={i}>
                <circle
                  cx={p.x} cy={p.y}
                  r={isHover ? 4.5 : 3}
                  fill="var(--rb-primary)"
                  stroke="var(--rb-bg)" strokeWidth="1.5"
                  className="animate-rb-fade"
                  style={{ animationDuration: '300ms', animationDelay: `${500 + i * 30}ms` }}
                  opacity={isHover ? 1 : 0.85}
                />
                <rect
                  x={p.x - zoneW / 2} y={padT - 4}
                  width={zoneW} height={plotH + 8}
                  fill="transparent"
                  onMouseEnter={() => setHoverHr(p.b.hour)}
                />
              </g>
            );
          })}

          {/* X labels — stride based on chart width so they don't overlap */}
          {points.map((p, i) =>
            i % tickStride === 0 ? (
              <text
                key={`x-${i}`}
                x={p.x} y={padT + plotH + 18}
                textAnchor="middle"
                fontSize="10"
                fill="var(--rb-text-muted)"
                opacity="0.7"
                fontFamily="var(--rb-font)"
              >
                {String(p.b.hour).padStart(2, '0')}:00
              </text>
            ) : null,
          )}
        </svg>

        {/* Tooltip — positioned in CSS pixels (1:1 with the SVG since the
            viewBox matches the container dimensions). */}
        {hoverHr != null && (() => {
          const p = points.find((q) => q.b.hour === hoverHr);
          if (!p) return null;
          const tooltipW = 120;
          const leftPx = Math.min(Math.max(p.x - tooltipW / 2, 4), w - tooltipW - 4);
          const topPx = Math.max(4, p.y - 56);
          return (
            <div
              className="absolute text-[11px] px-2 py-1.5 rounded-md text-rb-text pointer-events-none"
              style={{
                left: leftPx,
                top: topPx,
                width: tooltipW,
                background: 'rgba(var(--rb-bg-rgb), 0.96)',
                border: '1px solid rgba(var(--rb-primary-rgb), 0.5)',
                boxShadow: '0 6px 18px -4px rgba(var(--rb-primary-rgb), 0.5)',
              }}
            >
              <div className="font-bold tabular-nums">${p.b.revenue}</div>
              <div className="text-rb-textMuted">{p.b.orders} orders @ {String(p.b.hour).padStart(2,'0')}:00</div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
