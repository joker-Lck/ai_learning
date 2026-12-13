'use client';

import { appNavigate } from '@/lib/app-nav';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, Award, Loader2, RefreshCw, AlertCircle, BookOpen, CalendarDays,
} from 'lucide-react';
import {
  listProjects, getProject, createProject, updateMilestone,
  chatMilestoneStream, generateReview,
  type PblProjectSummary, type PblProjectDetail, type PblMessage,
  type PblMilestone, type PblReview, type CreateProjectPayload,
} from '@/lib/pbl-api';
import ProjectList from '@/components/pbl/ProjectList';
import MilestoneTimeline from '@/components/pbl/MilestoneTimeline';
import TaskPanel from '@/components/pbl/TaskPanel';
import MentorChat from '@/components/pbl/MentorChat';
import ReviewReport from '@/components/pbl/ReviewReport';

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  planning: { label: '规划中', cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30' },
  active: { label: '进行中', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' },
  done: { label: '已完成', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
};

/** SVG 进度环 */
function ProgressRing({ value, size = 72 }: { value: number; size?: number }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <svg width={size} height={size} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="7" />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke="url(#pblGrad)" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <defs>
        <linearGradient id="pblGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffb020" />
          <stop offset="100%" stopColor="#ff8a1c" />
        </linearGradient>
      </defs>
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle"
        className="fill-white font-mono" style={{ fontSize: size * 0.24, fontWeight: 700 }}>
        {value}%
      </text>
    </svg>
  );
}

export default function PblPage() {
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [projects, setProjects] = useState<PblProjectSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [project, setProject] = useState<PblProjectDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(1);
  const [messages, setMessages] = useState<PblMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<PblReview | null>(null);
  const [showReview, setShowReview] = useState(false);

  // ---------- 列表 ----------
  const loadProjects = useCallback(async () => {
    setListLoading(true);
    setError('');
    try {
      const res = await listProjects();
      if (res.success) {
        setProjects(res.data || []);
      } else {
        setError(res.message || '加载项目失败');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载项目失败');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => { loadProjects(); }, [loadProjects]);

  const handleCreate = async (payload: CreateProjectPayload) => {
    setCreating(true);
    setError('');
    try {
      const res = await createProject(payload);
      if (res.success && res.data) {
        setProjects((prev) => [
          {
            id: res.data!.id,
            user_id: res.data!.user_id,
            title: res.data!.title,
            subject: res.data!.subject,
            goal: res.data!.goal,
            summary: res.data!.summary,
            status: res.data!.status,
            progress: res.data!.progress,
            created_at: res.data!.created_at,
            updated_at: res.data!.updated_at,
          },
          ...prev,
        ]);
        openProject(res.data.id);
      } else {
        setError(res.message || '创建项目失败');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '创建项目失败');
    } finally {
      setCreating(false);
    }
  };

  // ---------- 详情 ----------
  const openProject = useCallback(async (id: number) => {
    setView('detail');
    setDetailLoading(true);
    setError('');
    setReview(null);
    setShowReview(false);
    try {
      const res = await getProject(id);
      if (res.success && res.data) {
        setProject(res.data);
        setMessages(res.data.messages || []);
        setReview(res.data.review || null);
        const first = (res.data.milestones || []).find((m) => m.status !== 'done')
          || (res.data.milestones || [])[0];
        setActiveIdx(first?.idx ?? 1);
      } else {
        setError(res.message || '加载项目详情失败');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载项目详情失败');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const milestones: PblMilestone[] = project?.milestones || [];
  const current = milestones.find((m) => m.idx === activeIdx) || milestones[0] || null;
  const currentMessages = messages.filter(
    (m) => m.milestone_idx === (current?.idx ?? activeIdx) || m.milestone_idx === -1,
  );

  // ---------- 里程碑保存 ----------
  const handleSaveMilestone = async (patch: {
    status?: 'pending' | 'in_progress' | 'done';
    notes?: string;
    deliverable_text?: string;
  }) => {
    if (!project || !current) return;
    setSaving(true);
    setError('');
    try {
      const res = await updateMilestone(project.id, current.idx, patch);
      if (res.success && res.data) {
        setProject((prev) => (prev ? {
          ...prev,
          milestones: res.data!.milestones,
          progress: res.data!.progress,
          status: res.data!.status as PblProjectDetail['status'],
        } : prev));
      } else {
        setError(res.message || '保存失败');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  // ---------- 导师对话 ----------
  const handleSend = async (message: string) => {
    if (!project || !current || streaming) return;
    const userMsg: PblMessage = {
      id: Date.now(),
      project_id: project.id,
      milestone_idx: current.idx,
      role: 'user',
      content: message,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setStreaming(true);
    setStreamingText('');
    setError('');
    try {
      await chatMilestoneStream(project.id, current.idx, message, (chunk) => {
        setStreamingText((prev) => prev + chunk);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '导师对话失败');
    } finally {
      setStreaming(false);
      setStreamingText('');
      // 重新拉取消息，拿到落库的 assistant 回复
      try {
        const res = await getMessagesSafe(project.id);
        if (res) setMessages(res);
      } catch { /* 忽略刷新失败 */ }
    }
  };

  const getMessagesSafe = async (projectId: number): Promise<PblMessage[] | null> => {
    const { getMessages } = await import('@/lib/pbl-api');
    const res = await getMessages(projectId);
    return res.success ? (res.data || []) : null;
  };

  // ---------- 结项报告 ----------
  const handleReview = async () => {
    if (!project || reviewing) return;
    setReviewing(true);
    setError('');
    try {
      const res = await generateReview(project.id);
      if (res.success && res.data) {
        setReview(res.data);
        setShowReview(true);
      } else {
        setError(res.message || '结项报告生成失败');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '结项报告生成失败');
    } finally {
      setReviewing(false);
    }
  };

  const badge = project ? (STATUS_BADGES[project.status] || STATUS_BADGES.planning) : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-white">
      <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 全局错误提示 */}
        {error && (
          <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-red-500/10 border border-red-400/25 px-4 py-3 text-red-200/90 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError('')} className="text-red-200/50 hover:text-red-200 text-xs">关闭</button>
          </div>
        )}

        {view === 'list' ? (
          <>
            <div className="mb-4">
              <a
                onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.04] text-white/70 text-sm hover:text-white hover:border-amber-400/40 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> 返回工作台
              </a>
            </div>
            <ProjectList
              projects={projects}
              loading={listLoading}
              creating={creating}
              onCreate={handleCreate}
              onOpen={openProject}
            />
          </>
        ) : detailLoading ? (
          <div className="flex items-center justify-center py-32 text-white/50">
            <Loader2 className="w-6 h-6 animate-spin mr-2" /> 加载项目详情…
          </div>
        ) : project ? (
          <div className="space-y-6">
            {/* 顶部栏 */}
            <div className="glass rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  onClick={() => { setView('list'); loadProjects(); }}
                  className="btn-ghost px-3 py-2 rounded-xl text-sm"
                >
                  <ArrowLeft className="w-4 h-4" /> 返回
                </button>
                <ProgressRing value={project.progress ?? 0} />
                <div className="flex-1 min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-white font-bold text-xl sm:text-2xl leading-tight">{project.title}</h1>
                    {badge && (
                      <span className={`text-xs px-2.5 py-1 rounded-full border ${badge.cls}`}>{badge.label}</span>
                    )}
                  </div>
                  <p className="text-white/45 text-sm mt-1 line-clamp-1">{project.summary}</p>
                  <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-white/40">
                    <span className="flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" /> {project.subject || '综合'}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {String(project.created_at || '').slice(0, 10)} 创建
                    </span>
                    <span>目标：{project.goal || '—'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => openProject(project.id)}
                    className="btn-ghost px-4 py-2.5 rounded-xl text-sm"
                    title="刷新"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleReview}
                    disabled={reviewing}
                    className="btn-solid px-5 py-2.5 rounded-xl text-sm disabled:opacity-50"
                  >
                    {reviewing
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> 评审生成中…</>
                      : <><Award className="w-4 h-4" /> 生成结项报告</>}
                  </button>
                </div>
              </div>
            </div>

            {/* 结项报告 */}
            {showReview && review && (
              <ReviewReport review={review} onClose={() => setShowReview(false)} />
            )}

            {/* 三栏布局 */}
            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] xl:grid-cols-[260px_1fr_380px] gap-5">
              {/* 左：里程碑时间轴 */}
              <div className="lg:sticky lg:top-6 lg:self-start">
                <MilestoneTimeline
                  milestones={milestones}
                  activeIdx={current?.idx ?? activeIdx}
                  onSelect={setActiveIdx}
                />
              </div>

              {/* 中：任务清单 + 交付物 */}
              <TaskPanel
                milestone={current}
                saving={saving}
                onSave={handleSaveMilestone}
              />

              {/* 右：AI 导师 */}
              <div className="lg:col-span-2 xl:col-span-1 lg:h-[calc(100vh-220px)] lg:min-h-[520px] lg:sticky lg:top-6 lg:self-start">
                <MentorChat
                  messages={currentMessages}
                  streaming={streaming}
                  streamingText={streamingText}
                  milestoneTitle={current?.title || ''}
                  onSend={handleSend}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-24 text-white/45">
            项目不存在或无权限查看
          </div>
        )}
      </div>
    </div>
  );
}
