'use client';

import { useState } from 'react';
import {
  Plus, Sparkles, Loader2, CalendarDays, BookOpen, Target,
  ChevronRight, FolderKanban,
} from 'lucide-react';
import type { PblProjectSummary, CreateProjectPayload } from '@/lib/pbl-api';

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  planning: { label: '规划中', cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30' },
  active: { label: '进行中', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' },
  done: { label: '已完成', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
};
const FALLBACK_BADGE = { label: '规划中', cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30' };

const DIFFICULTY_OPTIONS = [
  { value: 'beginner', label: '入门' },
  { value: 'intermediate', label: '进阶' },
  { value: 'advanced', label: '挑战' },
];

interface ProjectListProps {
  projects: PblProjectSummary[];
  loading: boolean;
  creating: boolean;
  onCreate: (payload: CreateProjectPayload) => Promise<void>;
  onOpen: (id: number) => void;
}

export default function ProjectList({ projects, loading, creating, onCreate, onOpen }: ProjectListProps) {
  const [showForm, setShowForm] = useState(false);
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('');
  const [goal, setGoal] = useState('');
  const [weeks, setWeeks] = useState(2);
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || creating) return;
    await onCreate({
      topic: topic.trim(),
      subject: subject.trim() || undefined,
      goal: goal.trim() || undefined,
      weeks,
      difficulty,
    });
    setTopic('');
    setSubject('');
    setGoal('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      {/* 头部 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
              <FolderKanban className="w-5 h-5 text-[#2a1600]" />
            </span>
            PBL 项目式学习
          </h2>
          <p className="text-white/50 mt-1.5 text-sm">
            围绕真实项目按里程碑推进，AI 导师全程引导式陪伴
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="btn-solid px-5 py-2.5 rounded-xl text-sm"
          disabled={creating}
        >
          {showForm ? '收起表单' : (<><Plus className="w-4 h-4" /> 新建项目</>)}
        </button>
      </div>

      {/* 新建项目表单 */}
      {showForm && (
        <form onSubmit={submit} className="glass rounded-2xl p-6 space-y-5">
          <h3 className="text-white font-semibold text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" /> 创建新项目
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-white/60 text-sm mb-1.5">项目主题 *</label>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="例如：设计一个校园节水宣传方案"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white placeholder:text-white/30 focus:border-amber-400/60 focus:outline-none"
                maxLength={80}
              />
            </div>
            <div>
              <label className="block text-white/60 text-sm mb-1.5">学科</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="例如：科学 / 信息技术"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white placeholder:text-white/30 focus:border-amber-400/60 focus:outline-none"
                maxLength={30}
              />
            </div>
            <div>
              <label className="block text-white/60 text-sm mb-1.5">难度</label>
              <div className="flex gap-2">
                {DIFFICULTY_OPTIONS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => setDifficulty(d.value as typeof difficulty)}
                    className={`flex-1 rounded-xl px-3 py-2.5 text-sm border transition ${
                      difficulty === d.value
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                        : 'bg-white/5 border-white/10 text-white/60 hover:border-white/25'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-white/60 text-sm mb-1.5">学习目标</label>
              <textarea
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="希望通过这个项目掌握什么？（可选）"
                rows={2}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white placeholder:text-white/30 focus:border-amber-400/60 focus:outline-none resize-none"
                maxLength={300}
              />
            </div>
            <div>
              <label className="block text-white/60 text-sm mb-1.5">项目周期（周）</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={weeks}
                  onChange={(e) => setWeeks(Number(e.target.value))}
                  className="flex-1 accent-amber-400"
                />
                <span className="text-amber-300 font-mono text-sm w-12 text-right">{weeks} 周</span>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setShowForm(false)} className="btn-ghost px-5 py-2.5 rounded-xl text-sm">
              取消
            </button>
            <button
              type="submit"
              disabled={!topic.trim() || creating}
              className="btn-solid px-6 py-2.5 rounded-xl text-sm disabled:opacity-50"
            >
              {creating ? (<><Loader2 className="w-4 h-4 animate-spin" /> AI 生成计划中…</>) : (<><Sparkles className="w-4 h-4" /> 生成项目计划</>)}
            </button>
          </div>
        </form>
      )}

      {/* 项目卡片 */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-white/50">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> 加载项目中…
        </div>
      ) : projects.length === 0 ? (
        <div className="glass rounded-2xl py-16 flex flex-col items-center text-center">
          <FolderKanban className="w-12 h-12 text-white/20 mb-4" />
          <p className="text-white/50 mb-1">还没有 PBL 项目</p>
          <p className="text-white/35 text-sm mb-5">点击「新建项目」，AI 会为你规划里程碑与任务清单</p>
          <button onClick={() => setShowForm(true)} className="btn-solid px-5 py-2.5 rounded-xl text-sm">
            <Plus className="w-4 h-4" /> 新建项目
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((p) => {
            const badge = STATUS_BADGES[p.status] || STATUS_BADGES.planning || FALLBACK_BADGE;
            return (
              <button
                key={p.id}
                onClick={() => onOpen(p.id)}
                className="glass card-hover rounded-2xl p-5 text-left group"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-white font-semibold text-lg leading-snug line-clamp-2 group-hover:text-amber-300 transition">
                    {p.title}
                  </h3>
                  <span className={`shrink-0 text-xs px-2.5 py-1 rounded-full border ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <p className="text-white/45 text-sm mt-2 line-clamp-2">{p.summary || p.goal || '暂无简介'}</p>
                <div className="flex items-center gap-3 mt-3 text-xs text-white/40">
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" /> {p.subject || '综合'}
                  </span>
                  <span className="flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5" /> {String(p.updated_at || '').slice(0, 10)}
                  </span>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-white/45 flex items-center gap-1">
                      <Target className="w-3.5 h-3.5" /> 项目进度
                    </span>
                    <span className="text-amber-300 font-mono">{p.progress ?? 0}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                      style={{ width: `${Math.max(2, p.progress ?? 0)}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end mt-4 text-amber-400/70 text-xs group-hover:text-amber-300">
                  进入项目 <ChevronRight className="w-3.5 h-3.5 ml-0.5 group-hover:translate-x-0.5 transition" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
