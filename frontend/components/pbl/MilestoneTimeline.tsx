'use client';

import { Check, Circle, Loader2, MapPin } from 'lucide-react';
import type { PblMilestone } from '@/lib/pbl-api';

interface MilestoneTimelineProps {
  milestones: PblMilestone[];
  activeIdx: number;
  onSelect: (idx: number) => void;
}

const STATUS_META: Record<string, { label: string; dot: string; text: string }> = {
  pending: { label: '待开始', dot: 'bg-white/20 border-white/30', text: 'text-white/40' },
  in_progress: { label: '进行中', dot: 'bg-amber-400 border-amber-300', text: 'text-amber-300' },
  done: { label: '已完成', dot: 'bg-emerald-400 border-emerald-300', text: 'text-emerald-300' },
};
const FALLBACK_META = { label: '待开始', dot: 'bg-white/20 border-white/30', text: 'text-white/40' };

export default function MilestoneTimeline({ milestones, activeIdx, onSelect }: MilestoneTimelineProps) {
  return (
    <div className="glass rounded-2xl p-5">
      <h3 className="text-white/80 font-semibold text-sm flex items-center gap-2 mb-4">
        <MapPin className="w-4 h-4 text-amber-400" /> 里程碑路线
      </h3>
      <div className="relative">
        {milestones.map((ms, i) => {
          const meta = STATUS_META[ms.status] || STATUS_META.pending || FALLBACK_META;
          const isActive = ms.idx === activeIdx;
          const done = ms.status === 'done';
          const isLast = i === milestones.length - 1;
          return (
            <div key={ms.idx} className="relative flex gap-3 pb-5 last:pb-0">
              {/* 连接线 */}
              {!isLast && (
                <div
                  className={`absolute left-[13px] top-8 bottom-0 w-0.5 ${
                    done ? 'bg-emerald-400/50' : 'bg-white/10'
                  }`}
                />
              )}
              {/* 节点 */}
              <button
                onClick={() => onSelect(ms.idx)}
                className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2 transition ${
                  done
                    ? 'bg-emerald-400 border-emerald-300'
                    : isActive
                    ? 'bg-amber-400 border-amber-300 shadow-[0_0_14px_rgba(255,176,32,0.5)]'
                    : 'bg-[var(--panel)] border-white/20 hover:border-white/40'
                }`}
                aria-label={`里程碑 ${ms.idx}：${ms.title}`}
              >
                {done ? (
                  <Check className="w-4 h-4 text-[#0b2b12]" strokeWidth={3} />
                ) : isActive ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#2a1600]" />
                ) : (
                  <span className="text-[10px] font-mono text-white/50">{ms.idx}</span>
                )}
              </button>
              {/* 内容 */}
              <button
                onClick={() => onSelect(ms.idx)}
                className={`flex-1 min-w-0 text-left rounded-xl px-3 py-2 transition ${
                  isActive
                    ? 'bg-amber-500/10 border border-amber-400/30'
                    : 'hover:bg-white/5 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-medium truncate ${
                      isActive ? 'text-amber-300' : done ? 'text-white/80' : 'text-white/60'
                    }`}
                  >
                    {ms.title}
                  </span>
                  <span className={`shrink-0 text-[10px] ${meta.text}`}>{meta.label}</span>
                </div>
                <p className="text-white/35 text-xs mt-0.5 line-clamp-2">{ms.objective}</p>
              </button>
            </div>
          );
        })}
        {milestones.length === 0 && (
          <div className="flex items-center gap-2 text-white/40 text-sm py-6 justify-center">
            <Circle className="w-4 h-4" /> 暂无里程碑
          </div>
        )}
      </div>
    </div>
  );
}
