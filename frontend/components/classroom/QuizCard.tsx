'use client';

/**
 * 随堂测验卡片 — 点选选项 → 判分 → 解析
 */

import { useEffect, useState } from 'react';
import type { QuizOption } from '@/lib/classroom-api';

interface Props {
  question: string;
  options: QuizOption[];
  answer: string;
  explanation?: string;
  onAnswered?: (correct: boolean) => void;
  onContinue?: () => void;
  sceneKey?: string | number;
}

export default function QuizCard({ question, options, answer, explanation, onAnswered, onContinue, sceneKey }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setPicked(null);
    setSubmitted(false);
  }, [sceneKey]);

  const submit = () => {
    if (!picked || submitted) return;
    setSubmitted(true);
    onAnswered?.(picked === answer);
  };

  return (
    <div className="w-full h-full overflow-y-auto px-2 py-1">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-2 mb-3">
          <span className="px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-300 text-xs font-medium border border-amber-400/25">
            📝 随堂检测
          </span>
          <span className="text-xs text-white/35">选择你认为正确的一项</span>
        </div>

        <h3 className="text-lg sm:text-xl font-semibold text-white leading-relaxed mb-5">
          {question}
        </h3>

        <div className="grid gap-2.5">
          {options.map((opt) => {
            const isPicked = picked === opt.key;
            const isAnswer = submitted && opt.key === answer;
            const isWrong = submitted && isPicked && opt.key !== answer;
            return (
              <button
                key={opt.key}
                onClick={() => {
                  if (!submitted) setPicked(opt.key);
                }}
                disabled={submitted}
                className={`w-full text-left px-4 py-3 rounded-xl border transition-all flex items-start gap-3 ${
                  isAnswer
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : isWrong
                      ? 'bg-red-500/15 border-red-400/50 text-red-200'
                      : isPicked
                        ? 'bg-amber-400/15 border-amber-400/50 text-white'
                        : 'bg-white/[0.04] border-white/10 text-white/70 hover:border-amber-400/30 hover:bg-white/[0.07]'
                } ${submitted ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                    isAnswer
                      ? 'bg-emerald-400/30 text-emerald-200'
                      : isWrong
                        ? 'bg-red-400/30 text-red-200'
                        : isPicked
                          ? 'bg-amber-400/30 text-amber-200'
                          : 'bg-white/10 text-white/60'
                  }`}
                >
                  {opt.key}
                </span>
                <span className="pt-1 leading-relaxed">{opt.text}</span>
                {isAnswer && <span className="ml-auto pt-1 text-emerald-300 text-sm">✓ 正确</span>}
                {isWrong && <span className="ml-auto pt-1 text-red-300 text-sm">✗</span>}
              </button>
            );
          })}
        </div>

        {!submitted ? (
          <button
            onClick={submit}
            disabled={!picked}
            className={`mt-5 px-6 py-2.5 rounded-xl font-medium transition-all ${
              picked
                ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#2a1600] hover:brightness-110'
                : 'bg-white/[0.05] text-white/25 cursor-not-allowed'
            }`}
          >
            提交答案
          </button>
        ) : (
          <div className="mt-5 p-4 rounded-xl bg-white/[0.04] border border-white/10 animate-[fadeIn_.4s_ease]">
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-sm font-semibold ${picked === answer ? 'text-emerald-300' : 'text-orange-300'}`}>
                {picked === answer ? '🎉 回答正确！' : '💡 再想一想'}
              </span>
              <span className="text-xs text-white/40">正确答案：{answer}</span>
            </div>
            <p className="text-sm text-white/65 leading-relaxed">{explanation || '解析：结合课堂要点理解即可。'}</p>
            <button
              onClick={() => onContinue?.()}
              className="mt-3 px-5 py-2 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-200 text-sm hover:bg-amber-400/25 transition-colors"
            >
              继续上课 →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
