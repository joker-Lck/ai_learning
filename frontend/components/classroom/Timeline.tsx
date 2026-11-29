'use client';

/**
 * 底部场景时间轴 + 播放控制（播放/暂停/上一场景/下一场景/重新播放/倍速）
 */

import type { ClassroomScene, SceneType } from '@/lib/classroom-api';

interface Props {
  scenes: ClassroomScene[];
  cursor: number;
  playing: boolean;
  speed: number;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReplay: () => void;
  onSeek: (idx: number) => void;
  onSpeed: (s: number) => void;
}

const TYPE_META: Record<SceneType, { icon: string; label: string; color: string }> = {
  slide: { icon: '📖', label: '讲解', color: 'text-sky-300 border-sky-400/30 bg-sky-400/10' },
  discussion: { icon: '💬', label: '讨论', color: 'text-amber-300 border-amber-400/30 bg-amber-400/10' },
  quiz: { icon: '📝', label: '测验', color: 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10' },
  whiteboard: { icon: '🖊️', label: '白板', color: 'text-orange-300 border-orange-400/30 bg-orange-400/10' },
  interactive: { icon: '⚙️', label: '模拟', color: 'text-cyan-300 border-cyan-400/30 bg-cyan-400/10' },
  roundtable: { icon: '🎤', label: '圆桌', color: 'text-fuchsia-300 border-fuchsia-400/30 bg-fuchsia-400/10' },
};

function sceneTitle(s: ClassroomScene, idx: number): string {
  if (s.type === 'slide') return s.title || `第${idx + 1}讲`;
  if (s.type === 'discussion') return '同学讨论';
  if (s.type === 'quiz') return '随堂测验';
  if (s.type === 'whiteboard') return s.caption || '白板推演';
  if (s.type === 'interactive') return s.widget?.caption || '互动模拟';
  return s.topic || '圆桌辩论';
}

export default function Timeline({
  scenes, cursor, playing, speed,
  onPlay, onPause, onPrev, onNext, onReplay, onSeek, onSpeed,
}: Props) {
  return (
    <div className="glass rounded-2xl px-3 sm:px-4 py-3">
      <div className="flex items-center gap-2 sm:gap-3">
        {/* 传输控制 */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onReplay}
            title="重新播放"
            className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-white/60 hover:text-white hover:border-amber-400/40 flex items-center justify-center transition-colors"
          >
            ⟲
          </button>
          <button
            onClick={onPrev}
            title="上一场景"
            className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-white/60 hover:text-white hover:border-amber-400/40 flex items-center justify-center transition-colors"
          >
            ⏮
          </button>
          <button
            onClick={playing ? onPause : onPlay}
            title={playing ? '暂停' : '播放'}
            className="w-11 h-11 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-[#2a1600] flex items-center justify-center shadow-lg hover:brightness-110 transition-all text-lg"
          >
            {playing ? '⏸' : '▶'}
          </button>
          <button
            onClick={onNext}
            title="下一场景"
            className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-white/60 hover:text-white hover:border-amber-400/40 flex items-center justify-center transition-colors"
          >
            ⏭
          </button>
        </div>

        {/* 进度 */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-white/45 font-mono shrink-0">
          <span className="text-white/70">{cursor + 1}</span>
          <span>/</span>
          <span>{scenes.length}</span>
        </div>

        {/* 场景时间轴 */}
        <div className="flex-1 min-w-0 overflow-x-auto">
          <div className="flex items-center gap-1.5 pb-1">
            {scenes.map((s, i) => {
              const meta = TYPE_META[s.type] || TYPE_META.slide;
              const active = i === cursor;
              const done = i < cursor;
              return (
                <button
                  key={i}
                  onClick={() => onSeek(i)}
                  title={`${i + 1}. ${sceneTitle(s, i)}`}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 transition-all ${
                    active
                      ? `${meta.color} ring-1 ring-amber-400/50 scale-[1.04]`
                      : done
                        ? 'border-white/[0.06] bg-white/[0.02] text-white/30'
                        : 'border-white/[0.08] bg-white/[0.03] text-white/50 hover:border-white/20 hover:text-white/75'
                  }`}
                >
                  <span>{meta.icon}</span>
                  <span className="max-w-[84px] truncate">{sceneTitle(s, i)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 倍速 */}
        <div className="flex items-center gap-1 shrink-0">
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              onClick={() => onSpeed(s)}
              className={`px-2 py-1 rounded-md text-[10px] border transition-colors ${
                speed === s
                  ? 'bg-amber-400/20 border-amber-400/40 text-amber-200'
                  : 'bg-white/[0.04] border-white/10 text-white/40 hover:text-white/70'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
