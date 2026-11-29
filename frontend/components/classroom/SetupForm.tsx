'use client';

/**
 * 开场表单 — 输入主题/学科/年级/时长/模式 → 生成课堂
 * + 历史课堂会话列表载入
 */

import { useState } from 'react';
import type { ClassroomSession } from '@/lib/classroom-api';

export interface GenerateParams {
  topic: string;
  subject: string;
  grade: string;
  duration_minutes: number;
  mode: 'standard' | 'deep_interactive';
}

interface Props {
  onGenerate: (params: GenerateParams) => void;
  onLoad: (id: number) => void;
  generating: boolean;
  history: Array<Omit<ClassroomSession, 'scenes'>>;
  loadingHistory: boolean;
  error?: string;
}

const SUBJECTS = ['数学', '物理', '化学', '生物', '语文', '英语', '历史', '地理', '信息技术', '综合'];

export default function SetupForm({ onGenerate, onLoad, generating, history, loadingHistory, error }: Props) {
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('数学');
  const [grade, setGrade] = useState('高一');
  const [duration, setDuration] = useState(45);
  const [mode, setMode] = useState<'standard' | 'deep_interactive'>(() => {
    if (typeof localStorage === 'undefined') return 'standard';
    return localStorage.getItem('pref_classroom_mode') === 'deep_interactive' ? 'deep_interactive' : 'standard';
  });

  const submit = () => {
    const t = topic.trim();
    if (!t || generating) return;
    onGenerate({ topic: t, subject, grade, duration_minutes: duration, mode });
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Hero */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-400/25 text-amber-300 text-xs">
          ✨ 沉浸式互动课堂
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight">
          AI 教师 · AI 同学 · 互动白板 <span className="text-gradient">一堂课全都有</span>
        </h1>
        <p className="text-white/50 text-sm sm:text-base max-w-2xl mx-auto">
          输入一个主题，AI 现场编排讲解、讨论、随堂测验、白板推演、互动模拟与圆桌辩论
        </p>
      </div>

      {/* 生成卡片 */}
      <div className="glass rounded-2xl p-5 sm:p-7 space-y-5">
        <div>
          <label className="block text-xs text-white/50 mb-2">课堂主题 *</label>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="例如：牛顿第二定律 / 一元二次方程 / 光合作用"
            className="w-full px-4 py-3 rounded-xl bg-white/[0.05] border border-white/10 text-white placeholder-white/25 focus:outline-none focus:border-amber-400/40 text-base"
            disabled={generating}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-white/50 mb-2">学科</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white/85 focus:outline-none focus:border-amber-400/40 text-sm"
              disabled={generating}
            >
              {SUBJECTS.map((s) => <option key={s} value={s} className="bg-[var(--panel)]">{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-white/50 mb-2">年级</label>
            <input
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white/85 focus:outline-none focus:border-amber-400/40 text-sm"
              disabled={generating}
            />
          </div>
          <div>
            <label className="block text-xs text-white/50 mb-2">时长（分钟）</label>
            <input
              type="number"
              min={10}
              max={180}
              value={duration}
              onChange={(e) => setDuration(parseInt(e.target.value || '45', 10))}
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white/85 focus:outline-none focus:border-amber-400/40 text-sm"
              disabled={generating}
            />
          </div>
          <div>
            <label className="block text-xs text-white/50 mb-2">模式</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'standard' | 'deep_interactive')}
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white/85 focus:outline-none focus:border-amber-400/40 text-sm"
              disabled={generating}
            >
              <option value="standard" className="bg-[var(--panel)]">标准互动</option>
              <option value="deep_interactive" className="bg-[var(--panel)]">深度互动</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-400/25 text-red-200 text-sm">{error}</div>
        )}

        <button
          onClick={submit}
          disabled={generating || !topic.trim()}
          className={`w-full py-3.5 rounded-xl font-semibold text-base transition-all ${
            generating || !topic.trim()
              ? 'bg-white/[0.06] text-white/30 cursor-not-allowed'
              : 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#2a1600] hover:brightness-110 shadow-lg'
          }`}
        >
          {generating ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-[#2a1600]/30 border-t-[#2a1600] rounded-full animate-spin" />
              AI 正在编排课堂脚本…
            </span>
          ) : (
            '🚀 生成互动课堂'
          )}
        </button>
      </div>

      {/* 历史会话 */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white/90">📚 我的课堂</h2>
          {loadingHistory && <span className="text-xs text-white/35">加载中…</span>}
        </div>
        {history.length === 0 && !loadingHistory && (
          <div className="glass rounded-2xl p-8 text-center text-white/30 text-sm">
            还没有历史课堂，先生成一堂试试吧
          </div>
        )}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {history.map((h) => (
            <button
              key={h.id}
              onClick={() => onLoad(h.id)}
              className="glass-card glass-card-hover text-left p-4 rounded-2xl space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-300 text-[10px] border border-amber-400/20">
                  {h.mode === 'deep_interactive' ? '深度互动' : '标准互动'}
                </span>
                <span className="text-[10px] text-white/30">{(h.created_at || '').slice(0, 16)}</span>
              </div>
              <div className="text-sm font-medium text-white/90 line-clamp-2">{h.title}</div>
              <div className="text-xs text-white/45">
                {h.subject} · {h.topic}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
