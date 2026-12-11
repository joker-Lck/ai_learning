'use client';

/**
 * HandwritingPad — 学生手写笔记画板（触控笔/手指）
 *
 * 从课堂 Whiteboard 抽出的自持画板：归一化 SVG 笔迹（0-100 坐标，
 * 与分辨率无关，可回放/再编辑），支持撤销、清屏、导出 PNG、笔迹变更回调。
 * 响应 Pointer Events，兼容触屏与手写笔。
 */

import { useCallback, useRef, useState } from 'react';

export interface Stroke {
  points: number[][]; // [[x, y], ...] 归一化 0-100
  color?: string;
  size?: number;
}

interface Props {
  strokes?: Stroke[];
  onChange?: (strokes: Stroke[]) => void;
  readOnly?: boolean;
  heightClass?: string; // 容器高度类名
  accent?: string;
}

const COLORS = ['#ffffff', '#ffb020', '#59b7ff', '#ff5c5c', '#7ddb6e'];

export default function HandwritingPad({
  strokes: controlled,
  onChange,
  readOnly = false,
  heightClass = 'h-[360px]',
  accent = '#ffb020',
}: Props) {
  const [internal, setInternal] = useState<Stroke[]>([]);
  const strokes = controlled ?? internal;
  const [color, setColor] = useState(COLORS[1]);
  const [size, setSize] = useState(0.8);
  const drawingRef = useRef<Stroke | null>(null);
  const [live, setLive] = useState<Stroke | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const historyRef = useRef<Stroke[][]>([]);

  const commit = useCallback(
    (next: Stroke[]) => {
      historyRef.current.push(strokes);
      if (historyRef.current.length > 50) historyRef.current.shift();
      if (controlled === undefined) setInternal(next);
      onChange?.(next);
    },
    [controlled, onChange, strokes],
  );

  const toNorm = useCallback((e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * 100, ((e.clientY - rect.top) / rect.height) * 100];
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const pt = toNorm(e);
    drawingRef.current = { points: [pt], color, size };
    setLive(drawingRef.current);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (readOnly || !drawingRef.current) return;
    e.preventDefault();
    drawingRef.current.points.push(toNorm(e));
    setLive({ ...drawingRef.current, points: [...drawingRef.current.points] });
  };

  const onPointerUp = () => {
    const s = drawingRef.current;
    drawingRef.current = null;
    setLive(null);
    if (s && s.points.length > 1) commit([...strokes, s]);
    else if (s && s.points.length === 1) {
      // 单点 → 画一个短横，保证“点一下”也有笔迹
      const pt = s.points[0];
      const x = pt?.[0] ?? 0;
      const y = pt?.[1] ?? 0;
      commit([...strokes, { points: [[x, y], [x + 0.6, y + 0.6]], color: s.color, size: s.size }]);
    }
  };

  const undo = () => {
    const prev = historyRef.current.pop();
    if (prev) {
      if (controlled === undefined) setInternal(prev);
      onChange?.(prev);
    } else if (strokes.length) {
      commit(strokes.slice(0, -1));
    }
  };

  const clear = () => {
    commit([]);
    historyRef.current = [];
  };

  /** 导出为 PNG（SVG 序列化 → canvas） */
  const exportPng = useCallback((): string | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1200');
    clone.setAttribute('height', '800');
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', '100');
    bg.setAttribute('height', '100');
    bg.setAttribute('fill', '#1a1a1d');
    clone.insertBefore(bg, clone.firstChild);
    const xml = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(xml)))}`;
    const img = new Image();
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    try {
      img.src = url;
      ctx.drawImage(img, 0, 0, 1200, 800);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }, []);

  const all: Stroke[] = live ? [...strokes, live] : strokes;

  return (
    <div className="flex flex-col gap-2">
      <div
        className={`relative ${heightClass} rounded-xl overflow-hidden border`}
        style={{ borderColor: 'var(--line)', background: 'var(--panel-2)' }}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="w-full h-full touch-none select-none"
          style={{ cursor: readOnly ? 'default' : 'crosshair' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
        >
          {/* 轻网格，帮助对齐书写 */}
          <defs>
            <pattern id="hwp-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.2" />
            </pattern>
          </defs>
          <rect width="100" height="100" fill="url(#hwp-grid)" />
          {all.map((s, i) => {
            const pts = s.points.map((p) => `${p[0]},${p[1]}`).join(' ');
            return (
              <polyline
                key={i}
                points={pts}
                fill="none"
                stroke={s.color || accent}
                strokeWidth={(s.size || 0.8) * 1.1}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
        {strokes.length === 0 && !live && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-xs text-white/25">在这里手写 · 支持触控笔 / 手指</span>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="w-5 h-5 rounded-full border transition-transform"
                style={{
                  background: c,
                  borderColor: color === c ? 'var(--accent)' : 'var(--line)',
                  transform: color === c ? 'scale(1.15)' : 'scale(1)',
                }}
                aria-label={`画笔颜色 ${c}`}
              />
            ))}
          </div>
          <input
            type="range"
            min={0.3}
            max={2.2}
            step={0.1}
            value={size}
            onChange={(e) => setSize(parseFloat(e.target.value))}
            className="w-20 accent-amber-400"
            aria-label="笔画粗细"
          />
          <div className="flex-1" />
          <button
            type="button"
            onClick={undo}
            disabled={!strokes.length}
            className="px-2.5 py-1 rounded-lg text-[11px] border disabled:opacity-30"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
          >
            撤销
          </button>
          <button
            type="button"
            onClick={clear}
            disabled={!strokes.length}
            className="px-2.5 py-1 rounded-lg text-[11px] border disabled:opacity-30"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
          >
            清屏
          </button>
          <button
            type="button"
            onClick={() => {
              const url = exportPng();
              if (url) {
                const a = document.createElement('a');
                a.href = url;
                a.download = `handwriting-${Date.now()}.png`;
                a.click();
              }
            }}
            disabled={!strokes.length}
            className="px-2.5 py-1 rounded-lg text-[11px] border disabled:opacity-30"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
          >
            导出 PNG
          </button>
        </div>
      )}
    </div>
  );
}

/** 把画板 SVG 转成 PNG Blob（供上传） */
export async function padToPngBlob(svgEl: SVGSVGElement | null): Promise<Blob | null> {
  if (!svgEl) return null;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '1200');
  clone.setAttribute('height', '800');
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100');
  bg.setAttribute('height', '100');
  bg.setAttribute('fill', '#1a1a1d');
  clone.insertBefore(bg, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(xml)))}`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 800;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, 1200, 800);
      canvas.toBlob((b) => resolve(b), 'image/png');
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
