'use client';

/**
 * 交互模拟器组件 — 纯 canvas 数学实现（无 three.js）
 * pendulum 单摆物理积分 / wave 正弦叠加 / sorting 排序动画 / graph3d 线框曲面
 * deep_interactive 额外支持 html 自包含小交互（iframe sandbox srcdoc）
 */

import { useEffect, useRef, useState } from 'react';
import type { InteractiveWidget } from '@/lib/classroom-api';

interface Props {
  widget: InteractiveWidget;
}

const ACCENT = '#ffb020';
const EDGE = '#59b7ff';
const BG = '#141416';

function Slider({ label, value, min, max, step, onChange, unit }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; unit?: string;
}) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-white/55">
      <span className="w-16 shrink-0 truncate">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="flex-1 h-1 accent-amber-400 cursor-pointer"
      />
      <span className="w-12 text-right font-mono text-white/70">{value.toFixed(step < 1 ? 2 : 0)}{unit || ''}</span>
    </label>
  );
}

function useCanvasSize(canvasRef: React.RefObject<HTMLCanvasElement | null>, height = 300) {
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth || 600;
      const h = height;
      cv.width = w * dpr;
      cv.height = h * dpr;
      const ctx = cv.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [canvasRef, height]);
}

/* ── 单摆：物理积分动画 ── */
function PendulumSim({ params }: { params: Record<string, number> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [length, setLength] = useState(params.length ?? params.L ?? 1.2);
  const [gravity, setGravity] = useState(params.gravity ?? params.g ?? 9.8);
  const [damping, setDamping] = useState(params.damping ?? 0.015);
  const [angle, setAngle] = useState(params.angle ?? 0.5);
  const stateRef = useRef({ theta: params.angle ?? 0.5, omega: 0 });
  useCanvasSize(canvasRef);

  useEffect(() => { stateRef.current.theta = angle; stateRef.current.omega = 0; }, [angle]);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const trail: Array<[number, number]> = [];

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      // θ'' = -(g/L)·sinθ − c·ω  （半隐式欧拉）
      const acc = -(gravity / Math.max(0.2, length)) * Math.sin(s.theta) - damping * s.omega;
      s.omega += acc * dt * 2.2;
      s.theta += s.omega * dt * 2.2;

      const w = cv.clientWidth || 600;
      const h = 300;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);

      const px = w / 2;
      const py = 54;
      const L = Math.min(190, length * 110);
      const bx = px + L * Math.sin(s.theta);
      const by = py + L * Math.cos(s.theta);

      trail.push([bx, by]);
      if (trail.length > 26) trail.shift();
      trail.forEach((p, i) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,176,32,${(i / trail.length) * 0.35})`;
        ctx.fill();
      });

      // 支点与摆线
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      // 摆球
      ctx.beginPath();
      ctx.arc(bx, by, 15, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT;
      ctx.shadowColor = 'rgba(255,176,32,0.55)';
      ctx.shadowBlur = 22;
      ctx.fill();
      ctx.shadowBlur = 0;

      // 能量/角度读数
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '12px JetBrains Mono, monospace';
      ctx.fillText(`θ = ${((s.theta * 180) / Math.PI).toFixed(1)}°   ω = ${s.omega.toFixed(2)} rad/s`, 14, h - 16);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [length, gravity, damping]);

  return (
    <div>
      <canvas ref={canvasRef} className="w-full rounded-xl border border-white/10" style={{ height: 300 }} />
      <div className="mt-3 space-y-2">
        <Slider label="摆长" value={length} min={0.4} max={2.4} step={0.1} unit="m" onChange={setLength} />
        <Slider label="重力" value={gravity} min={1} max={22} step={0.2} unit="m/s²" onChange={setGravity} />
        <Slider label="阻尼" value={damping} min={0} max={0.12} step={0.005} onChange={setDamping} />
        <Slider label="初角" value={angle} min={-1.2} max={1.2} step={0.05} unit="rad" onChange={setAngle} />
      </div>
    </div>
  );
}

/* ── 波：正弦叠加，可调频率/振幅/相位 ── */
function WaveSim({ params }: { params: Record<string, number> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [freq, setFreq] = useState(params.frequency ?? 1.2);
  const [amp, setAmp] = useState(params.amplitude ?? 1.0);
  const [phase, setPhase] = useState(params.phase ?? 0);
  const liveRef = useRef({ freq, amp, phase });
  useCanvasSize(canvasRef);

  useEffect(() => { liveRef.current = { freq, amp, phase }; }, [freq, amp, phase]);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let t = 0;
    const loop = () => {
      t += 0.03;
      const { freq: f, amp: a, phase: ph } = liveRef.current;
      const w = cv.clientWidth || 600;
      const h = 300;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);

      // 中轴
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const drawWave = (color: string, amp: number, k: number, speed: number, lw: number) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          const y = h / 2 - amp * Math.sin(2 * Math.PI * k * u + ph + t * speed) * (h * 0.22);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;
      };
      // 分量波
      drawWave('rgba(89,183,255,0.5)', a * 0.55, f * 1.6, 1.5, 1.6);
      // 合成波
      drawWave(ACCENT, a, f, 1.0, 2.4);

      // 叠加虚线
      ctx.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w;
        const y = h / 2
          - (a * Math.sin(2 * Math.PI * f * u + ph + t) + 0.55 * a * Math.sin(2 * Math.PI * f * 1.6 * u + ph + t * 1.5)) * (h * 0.18);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(125,216,125,0.65)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText('— 合成波   --- 叠加   -· 分量', 12, h - 12);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={canvasRef} className="w-full rounded-xl border border-white/10" style={{ height: 300 }} />
      <div className="mt-3 space-y-2">
        <Slider label="频率" value={freq} min={0.3} max={5} step={0.1} onChange={setFreq} />
        <Slider label="振幅" value={amp} min={0.1} max={1.8} step={0.05} onChange={setAmp} />
        <Slider label="相位" value={phase} min={0} max={6.3} step={0.05} unit="rad" onChange={setPhase} />
      </div>
    </div>
  );
}

/* ── 排序：柱状排序动画，可调速度 ── */
function SortingSim({ params }: { params: Record<string, number> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [speed, setSpeed] = useState(params.speed ?? 1.5);
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 18 }, () => 0.15 + Math.random() * 0.8));
  const [running, setRunning] = useState(true);
  const speedRef = useRef(speed);
  const barsRef = useRef(bars);
  useCanvasSize(canvasRef);

  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { barsRef.current = bars; }, [bars]);

  const reset = () => {
    setBars(Array.from({ length: 18 }, () => 0.15 + Math.random() * 0.8));
    setRunning(true);
  };

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    const step = () => {
      setBars((prev) => {
        const arr = [...prev];
        for (let i = 0; i < arr.length - 1; i++) {
          const a = arr[i] ?? 0;
          const b = arr[i + 1] ?? 0;
          if (a > b) {
            arr[i] = b;
            arr[i + 1] = a;
            return arr;
          }
        }
        setRunning(false);
        return prev;
      });
    };

    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const w = cv.clientWidth || 600;
      const h = 300;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);

      const arr = barsRef.current;
      const bw = (w - 40) / arr.length;
      const sorted = arr.every((v, i) => i === 0 || (arr[i - 1] ?? Infinity) <= v);
      arr.forEach((v, i) => {
        const bh = v * (h - 70);
        const x = 20 + i * bw;
        const y = h - 34 - bh;
        const grad = ctx.createLinearGradient(0, y, 0, y + bh);
        if (sorted) {
          grad.addColorStop(0, '#7dd87d');
          grad.addColorStop(1, 'rgba(125,216,125,0.35)');
        } else {
          grad.addColorStop(0, ACCENT);
          grad.addColorStop(1, 'rgba(255,176,32,0.3)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x + 2, y, bw - 4, bh);
      });

      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText(sorted ? '✓ 排序完成（升序）' : '冒泡排序进行中…', 16, h - 12);

      if (running && !sorted) {
        acc += dt * speedRef.current;
        if (acc > 0.08) {
          acc = 0;
          step();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return (
    <div>
      <canvas ref={canvasRef} className="w-full rounded-xl border border-white/10" style={{ height: 300 }} />
      <div className="mt-3 space-y-2">
        <Slider label="速度" value={speed} min={0.3} max={4} step={0.1} unit="x" onChange={setSpeed} />
        <button
          onClick={reset}
          className="px-4 py-1.5 rounded-lg text-xs bg-amber-400/15 border border-amber-400/30 text-amber-200 hover:bg-amber-400/25 transition-colors"
        >
          ↺ 重新打乱
        </button>
      </div>
    </div>
  );
}

/* ── 线框 3D：曲面 + 立方体旋转投影（纯 canvas 数学） ── */
function Graph3DSim({ params }: { params: Record<string, number> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [speed, setSpeed] = useState(params.speed ?? 0.6);
  const [height, setHeight] = useState(params.height ?? 1.0);
  const liveRef = useRef({ speed, height });
  useCanvasSize(canvasRef);

  useEffect(() => { liveRef.current = { speed, height }; }, [speed, height]);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let ry = 0.6;
    const N = 14;

    const project = (x: number, y: number, z: number, w: number, h: number, rotY: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const cosX = Math.cos(0.55);
      const sinX = Math.sin(0.55);
      const y1 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const fov = 4.2;
      const s = (fov / (fov + z2)) * Math.min(w, h) * 0.42;
      return [w / 2 + x1 * s, h / 2 - y1 * s, z2] as const;
    };

    const loop = () => {
      const { speed: sp, height: hh } = liveRef.current;
      ry += 0.008 * sp;
      const w = cv.clientWidth || 600;
      const h = 300;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);

      const pt = (i: number, j: number) => {
        const x = (i / (N - 1) - 0.5) * 3.2;
        const y = (j / (N - 1) - 0.5) * 3.2;
        const z = Math.sin(x * 1.6) * Math.cos(y * 1.6) * hh;
        return project(x, z * 0.55, y, w, h, ry);
      };
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const p = pt(i, j);
          const depth = Math.max(0, Math.min(1, (2.4 - p[2]) / 4.2));
          if (j < N - 1) {
            const q = pt(i, j + 1);
            ctx.beginPath();
            ctx.moveTo(p[0], p[1]);
            ctx.lineTo(q[0], q[1]);
            ctx.strokeStyle = `rgba(255,176,32,${0.22 + depth * 0.65})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
          if (i < N - 1) {
            const q = pt(i + 1, j);
            ctx.beginPath();
            ctx.moveTo(p[0], p[1]);
            ctx.lineTo(q[0], q[1]);
            ctx.strokeStyle = `rgba(89,183,255,${0.18 + depth * 0.55})`;
            ctx.lineWidth = 1.0;
            ctx.stroke();
          }
        }
      }

      const cube: Array<readonly [number, number, number]> = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        cube.push(project(sx * 0.72, sy * 0.72 + 0.15, sz * 0.72, w, h, ry * 0.7));
      }
      const edges: Array<[number, number]> = [
        [0, 1], [0, 2], [0, 4], [3, 1], [3, 2], [3, 7],
        [5, 1], [5, 4], [5, 7], [6, 2], [6, 4], [6, 7],
      ];
      edges.forEach(([a, b]) => {
        const pa = cube[a];
        const pb = cube[b];
        if (!pa || !pb) return;
        ctx.beginPath();
        ctx.moveTo(pa[0], pa[1]);
        ctx.lineTo(pb[0], pb[1]);
        ctx.strokeStyle = 'rgba(125,216,125,0.5)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      });

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={canvasRef} className="w-full rounded-xl border border-white/10" style={{ height: 300 }} />
      <div className="mt-3 space-y-2">
        <Slider label="转速" value={speed} min={0} max={2.5} step={0.05} onChange={setSpeed} />
        <Slider label="起伏" value={height} min={0.1} max={2.2} step={0.05} onChange={setHeight} />
      </div>
    </div>
  );
}

/* ── html 自包含小交互（iframe sandbox 隔离） ── */
function HtmlWidget({ srcdoc }: { srcdoc: string }) {
  return (
    <div className="w-full h-full min-h-[300px] rounded-xl overflow-hidden border border-white/10 bg-white/[0.03]">
      <iframe
        title="interactive-widget"
        srcDoc={srcdoc}
        sandbox="allow-scripts"
        className="w-full h-full min-h-[300px] border-0"
      />
    </div>
  );
}

export default function SimWidget({ widget }: Props) {
  const kind = widget.kind;
  const params = widget.params || {};
  return (
    <div className="w-full h-full overflow-y-auto px-1 py-1">
      <div className="flex items-center gap-2 mb-3">
        <span className="px-2.5 py-1 rounded-full bg-cyan-400/10 text-cyan-300 text-xs font-medium border border-cyan-400/25">
          ⚙️ 互动模拟器 · {kind === 'html' ? 'HTML 小交互' : kind}
        </span>
        <span className="text-xs text-white/45 truncate">{widget.caption || '拖动参数，观察规律'}</span>
      </div>
      {kind === 'pendulum' && <PendulumSim params={params} />}
      {kind === 'wave' && <WaveSim params={params} />}
      {kind === 'sorting' && <SortingSim params={params} />}
      {kind === 'graph3d' && <Graph3DSim params={params} />}
      {kind === 'html' && <HtmlWidget srcdoc={widget.srcdoc || '<html><body style="color:#ccc">无内容</body></html>'} />}
    </div>
  );
}
