'use client';

import { Award, TrendingUp, Lightbulb, Rocket, Target, X } from 'lucide-react';
import type { PblReview } from '@/lib/pbl-api';

interface ReviewReportProps {
  review: PblReview;
  onClose?: () => void;
}

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-300';
  if (score >= 60) return 'text-amber-300';
  return 'text-orange-300';
}

function barColor(score: number): string {
  if (score >= 80) return 'from-emerald-400 to-teal-400';
  if (score >= 60) return 'from-amber-400 to-orange-400';
  return 'from-orange-400 to-red-400';
}

export default function ReviewReport({ review, onClose }: ReviewReportProps) {
  const perMilestone = review.per_milestone || [];

  return (
    <div className="glass rounded-2xl p-6 space-y-6">
      {/* 标题 + 总分 */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-white font-bold text-xl flex items-center gap-2.5">
            <Award className="w-6 h-6 text-amber-400" /> 结项评审报告
          </h3>
          <p className="text-white/45 text-sm mt-1">基于项目过程记录与完成情况的 AI 评审</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className={`text-4xl font-bold font-mono ${scoreColor(review.overall_score)}`}>
              {review.overall_score}
              <span className="text-white/30 text-lg">/100</span>
            </div>
            <div className="text-white/40 text-xs mt-0.5">综合评分</div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/50 hover:text-white hover:border-white/30 transition"
              aria-label="关闭报告"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 里程碑评分条形图 */}
      {perMilestone.length > 0 && (
        <div>
          <h4 className="text-white/70 text-sm font-medium flex items-center gap-2 mb-3">
            <Target className="w-4 h-4 text-amber-400" /> 里程碑评分
          </h4>
          <div className="space-y-3">
            {perMilestone.map((m) => (
              <div key={m.idx}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-white/60">里程碑 {m.idx}</span>
                  <span className={`font-mono ${scoreColor(m.score)}`}>{m.score} 分</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${barColor(m.score)}`}
                    style={{ width: `${Math.max(3, m.score)}%` }}
                  />
                </div>
                {(m.strengths?.length > 0 || m.gaps?.length > 0) && (
                  <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {m.strengths?.length > 0 && (
                      <div className="text-xs text-emerald-300/80 leading-relaxed">
                        ✓ {m.strengths.join('；')}
                      </div>
                    )}
                    {m.gaps?.length > 0 && (
                      <div className="text-xs text-orange-300/80 leading-relaxed">
                        △ {m.gaps.join('；')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 掌握技能 */}
      {review.skills_gained?.length > 0 && (
        <div>
          <h4 className="text-white/70 text-sm font-medium flex items-center gap-2 mb-2.5">
            <TrendingUp className="w-4 h-4 text-amber-400" /> 掌握技能
          </h4>
          <div className="flex flex-wrap gap-2">
            {review.skills_gained.map((s, i) => (
              <span
                key={i}
                className="text-xs px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-400/25 text-emerald-200/90"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 改进建议 + 下一步 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {review.suggestions?.length > 0 && (
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4">
            <h4 className="text-white/70 text-sm font-medium flex items-center gap-2 mb-2.5">
              <Lightbulb className="w-4 h-4 text-amber-400" /> 改进建议
            </h4>
            <ul className="space-y-1.5">
              {review.suggestions.map((s, i) => (
                <li key={i} className="text-white/60 text-sm flex items-start gap-2 leading-relaxed">
                  <span className="text-amber-400/70 mt-0.5">›</span> {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        {review.next_steps?.length > 0 && (
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4">
            <h4 className="text-white/70 text-sm font-medium flex items-center gap-2 mb-2.5">
              <Rocket className="w-4 h-4 text-amber-400" /> 下一步
            </h4>
            <ul className="space-y-1.5">
              {review.next_steps.map((s, i) => (
                <li key={i} className="text-white/60 text-sm flex items-start gap-2 leading-relaxed">
                  <span className="text-amber-400/70 mt-0.5">›</span> {s}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
