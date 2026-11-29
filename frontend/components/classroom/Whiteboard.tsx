'use client';

/**
 * 白板 — SVG 画布，按 actions 逐笔绘制（delay_ms 节奏 + 描边动画）
 * 支持用户手绘（铅笔）、清除、重绘
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { WhiteboardAction } from '@/lib/classroom-api';

interface Props {
  actions: WhiteboardAction[];
  caption?: string;
  playing?: boolean;
}

interface Stroke {
  points: number[][];
}

export default function Whiteboard({ actions, caption, playing = true }: Props) {
  const [visible, setVisible] = useState(0);
  const [cleared, setCleared] = useState(false);
  const [pencil, setPencil] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [preview, setPreview] = useState<number[][]>([]);
  const drawingRef = useRef<number[][] | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // 逐笔绘制：累计 delay_ms 调度
  useEffect(() => {
    setVisible(0);
    setCleared(false);
    if (!actions.length) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let acc = 0;
    actions.forEach((a, i) => {
      acc += Math.max(0, a.delay_ms ?? 300);
      timers.push(setTimeout(() => setVisible(i + 1), playing ? Math.min(acc, 20000) : 0));
    });
    return () => timers.forEach(clearTimeout);
  }, [actions, playing]);

  const toNorm = useCallback((e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return [Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y))];
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!pencil || cleared) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const pt = toNorm(e);
    drawingRef.current = [pt];
    setPreview([pt]);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pencil || !drawingRef.current) return;
    drawingRef.current.push(toNorm(e));
    setPreview([...drawingRef.current]);
  };
  const onPointerUp = () => {
    if (drawingRef.current && drawingRef.current.length > 1) {
      const pts = [...drawingRef.current];
      setStrokes((prev) => [...prev, { points: pts }]);
    }
    drawingRef.current = null;
    setPreview([]);
  };

  const renderAction = (a: WhiteboardAction, i: number) => {
    const shown = i < visible && !cleared;
    const stroke = a.color || '#ffb020';
    const sw = (a.size || 0.6) * (a.op === 'text' || a.op === 'formula' ? 1 : 1.2);
    const common = {
      opacity: shown ? 1 : 0,
    } as const;

    switch (a.op) {
      case 'clear':
        return null;
      case 'rect': {
        const x = Math.min(a.x, a.x2 ?? a.x);
        const y = Math.min(a.y, a.y2 ?? a.y);
        const w = Math.abs((a.x2 ?? a.x + 10) - a.x);
        const h = Math.abs((a.y2 ?? a.y + 6) - a.y);
        return (
          <rect
            key={i}
            x={x} y={y} width={w} height={h} rx={1.8}
            fill="rgba(255,176,32,0.08)" stroke={stroke} strokeWidth={sw}
            pathLength={1} strokeDasharray={1} strokeDashoffset={shown ? 0 : 1}
            style={{ transition: 'stroke-dashoffset .55s ease, opacity .35s ease', opacity: common.opacity }}
          />
        );
      }
      case 'circle':
        return (
          <circle
            key={i}
            cx={a.x} cy={a.y} r={a.r || 3}
            fill="none" stroke={stroke} strokeWidth={sw}
            pathLength={1} strokeDasharray={1} strokeDashoffset={shown ? 0 : 1}
            style={{ transition: 'stroke-dashoffset .5s ease, opacity .35s ease', opacity: common.opacity }}
          />
        );
      case 'line':
      case 'arrow': {
        const x2 = a.x2 ?? a.x;
        const y2 = a.y2 ?? a.y;
        const ang = Math.atan2(y2 - a.y, x2 - a.x);
        const head = 2.6;
        const h1x = x2 - head * Math.cos(ang - 0.45);
        const h1y = y2 - head * Math.sin(ang - 0.45);
        const h2x = x2 - head * Math.cos(ang + 0.45);
        const h2y = y2 - head * Math.sin(ang + 0.45);
        return (
          <g key={i} style={common}>
            <line
              x1={a.x} y1={a.y} x2={x2} y2={y2}
              stroke={stroke} strokeWidth={sw} strokeLinecap="round"
              pathLength={1} strokeDasharray={1} strokeDashoffset={shown ? 0 : 1}
              style={{ transition: 'stroke-dashoffset .5s ease' }}
            />
            {a.op === 'arrow' && (
              <polyline
                points={`${h1x},${h1y} ${x2},${y2} ${h2x},${h2y}`}
                fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round"
                opacity={shown ? 1 : 0}
                style={{ transition: 'opacity .3s ease .35s' }}
              />
            )}
          </g>
        );
      }
      case 'path': {
        const pts = (a.points || []).map((p) => `${p[0]},${p[1]}`).join(' ');
        if (!pts) return null;
        return (
          <polyline
            key={i}
            points={pts}
            fill="none" stroke={stroke} strokeWidth={sw * 1.4} strokeLinecap="round" strokeLinejoin="round"
            pathLength={1} strokeDasharray={1} strokeDashoffset={shown ? 0 : 1}
            style={{ transition: 'stroke-dashoffset 1s ease, opacity .35s ease', opacity: common.opacity }}
          />
        );
      }
      case 'formula':
        return (
          <text
            key={i}
            x={a.x} y={a.y}
            fill={a.color || '#ffd27d'}
            fontSize={a.size || 3.4}
            textAnchor="middle" dominantBaseline="middle"
            fontFamily="'JetBrains Mono', 'Times New Roman', serif"
            fontStyle="italic"
            style={common}
          >
            {a.text}
          </text>
        );
      case 'text':
      default:
        return (
          <text
            key={i}
            x={a.x} y={a.y}
            fill={a.color || '#f5f5f5'}
            fontSize={a.size || 2.6}
            textAnchor="middle" dominantBaseline="middle"
            fontFamily="'Noto Sans SC', sans-serif"
            fontWeight={600}
            style={common}
          >
            {a.text}
          </text>
        );
    }
  };

  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="flex items-center justify-between px-1 pb-2 gap-2 flex-wrap">
        <div className="text-xs text-white/50 truncate">
          {caption || '互动白板'}
          <span className="ml-2 text-white/25">可手绘标注</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setPencil((p) => !p)}
            className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
              pencil
                ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                : 'bg-white/[0.04] border-white/10 text-white/50 hover:text-white/80'
            }`}
          >
            ✏️ 铅笔
          </button>
          <button
            onClick={() => setCleared(true)}
            className="px-2.5 py-1 rounded text-[11px] bg-white/[0.04] border border-white/10 text-white/50 hover:text-white/80"
          >
            清除
          </button>
          <button
            onClick={() => {
              setCleared(false);
              setStrokes([]);
              setVisible(0);
              let acc = 0;
              const timers: ReturnType<typeof setTimeout>[] = [];
              actions.forEach((a, i) => {
                acc += Math.max(0, a.delay_ms ?? 300);
                timers.push(setTimeout(() => setVisible(i + 1), Math.min(acc, 20000)));
              });
            }}
            className="px-2.5 py-1 rounded text-[11px] bg-white/[0.04] border border-white/10 text-white/50 hover:text-white/80"
          >
            重绘
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 rounded-xl overflow-hidden border border-white/10 bg-[var(--panel-2)]">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full touch-none"
          style={{ cursor: pencil ? 'crosshair' : 'default' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          <rect x={0} y={0} width={100} height={100} fill="#141416" />
          {/* 淡网格 */}
          {Array.from({ length: 9 }).map((_, i) => (
            <line key={`g${i}`} x1={(i + 1) * 10} y1={0} x2={(i + 1) * 10} y2={100}
              stroke="rgba(255,176,32,0.05)" strokeWidth={0.15} />
          ))}
          {Array.from({ length: 9 }).map((_, i) => (
            <line key={`h${i}`} x1={0} y1={(i + 1) * 10} x2={100} y2={(i + 1) * 10}
              stroke="rgba(255,176,32,0.05)" strokeWidth={0.15} />
          ))}
          {actions.map(renderAction)}
          {strokes.map((s, i) => (
            <polyline
              key={`u${i}`}
              points={s.points.map((p) => `${p[0]},${p[1]}`).join(' ')}
              fill="none" stroke="#ff5c5c" strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round"
              opacity={cleared ? 0 : 0.9}
            />
          ))}
          {preview.length > 1 && !cleared && (
            <polyline
              points={preview.map((p) => `${p[0]},${p[1]}`).join(' ')}
              fill="none" stroke="#ff5c5c" strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round"
              opacity={0.9}
            />
          )}
        </svg>
      </div>
    </div>
  );
}
