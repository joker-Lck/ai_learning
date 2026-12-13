'use client';

import { appNavigate } from '@/lib/app-nav';

// 学生「班级考试」独立页 — /exam：我的班级 + 考试作业 两个页签，进入答题与批改结果
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, ClipboardList, Users, Clock, Loader2, AlertCircle,
  ChevronLeft, FileText, RefreshCw,
} from 'lucide-react';
import api from '@/lib/api';
import MyClassView from '@/components/teacher/MyClassView';
import ExamTaking from '@/components/exam/ExamTaking';
import ExamResult from '@/components/exam/ExamResult';

type Tab = 'classes' | 'assignments';

interface ResultInfo {
  submissionId: number;
  totalScore?: number;
  title?: string;
}

/** 剩余时间格式化 */
function fmtRemaining(sec: number): string {
  if (sec <= 0) return '已截止';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分`;
  return `${m} 分 ${s} 秒`;
}

function formatDue(v: unknown): string {
  if (!v) return '不限时';
  return String(v).replace('T', ' ').slice(0, 16);
}

/** 状态徽章：未作答 / 作答中 / 已交卷 / 已批改 / 已截止 */
function assignmentBadge(a: any): { label: string; cls: string } {
  const ms = String(a?.my_status || '');
  if (ms === 'graded' || ms === 'ai_graded' || ms === 'reviewed' || ms === 'teacher_reviewed') {
    return { label: '已批改', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' };
  }
  if (ms === 'submitted') {
    return { label: '已交卷', cls: 'bg-blue-500/15 text-blue-300 border-blue-400/30' };
  }
  if (ms === 'in_progress') {
    return { label: '作答中', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' };
  }
  if (a?.status === 'closed' || a?.assignment_status === 'closed' || a?.is_expired) {
    return { label: '已截止', cls: 'bg-white/[0.06] text-white/40 border-white/[0.08]' };
  }
  return { label: '未作答', cls: 'bg-white/[0.06] text-white/50 border-white/[0.08]' };
}

export default function ExamPage() {
  const [tab, setTab] = useState<Tab>('classes');
  const [view, setView] = useState<'list' | 'taking' | 'result'>('list');
  const [activeId, setActiveId] = useState<number | null>(null);
  const [resultInfo, setResultInfo] = useState<ResultInfo | null>(null);

  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState<number>(Date.now());
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  /* 逐秒刷新倒计时 */
  useEffect(() => {
    if (view !== 'list' || tab !== 'assignments') return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [view, tab]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res: any = await api.myExamAssignments();
      if (res.success) {
        setList(res.data || []);
        setLoadedAt(Date.now());
      } else {
        setError(res.message || '加载考试列表失败');
      }
    } catch (e: any) {
      setError(e?.message || '加载考试列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'assignments' && view === 'list') loadList();
  }, [tab, view, loadList]);

  const openTaking = (a: any) => {
    setActiveId(Number(a.id));
    setView('taking');
  };

  /* ── 答题视图 ── */
  if (view === 'taking' && activeId != null) {
    return (
      <ExamShell tab={tab} setTab={setTab}>
        <ExamTaking
          assignmentId={activeId}
          onSubmitted={(sid, info) => {
            setResultInfo({ submissionId: sid, totalScore: info.totalScore, title: info.title });
            setView('result');
          }}
          onExit={() => {
            setView('list');
            setActiveId(null);
            loadList();
          }}
        />
      </ExamShell>
    );
  }

  /* ── 结果视图 ── */
  if (view === 'result' && resultInfo) {
    return (
      <ExamShell tab={tab} setTab={setTab}>
        <ExamResult
          submissionId={resultInfo.submissionId}
          totalScore={resultInfo.totalScore}
          title={resultInfo.title}
          onBack={() => {
            setView('list');
            setResultInfo(null);
            setActiveId(null);
            loadList();
          }}
        />
      </ExamShell>
    );
  }

  /* ── 列表视图 ── */
  return (
    <ExamShell tab={tab} setTab={setTab}>
      {tab === 'classes' ? (
        <MyClassView />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-amber-400" />
            <h3 className="text-white font-medium">考试作业</h3>
            {loading && <Loader2 className="w-4 h-4 text-white/40 animate-spin" />}
            <button
              onClick={loadList}
              disabled={loading}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-white/55 hover:text-white hover:border-amber-400/40 text-xs disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-2.5 rounded-xl bg-red-500/10 border border-red-400/25 px-4 py-3 text-red-200/90 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="flex-1">{error}</span>
            </div>
          )}

          {!loading && list.length === 0 && !error && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-10 text-center">
              <FileText className="w-10 h-10 text-white/20 mx-auto mb-3" />
              <p className="text-white/40 text-sm">暂无考试作业</p>
              <p className="text-white/25 text-xs mt-1">老师发布考试或练习后会显示在这里</p>
              <button
                onClick={() => setTab('classes')}
                className="mt-4 px-4 py-2 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 text-sm hover:bg-amber-500/25 transition-colors"
              >
                去加入班级
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {list.map((a: any) => {
              const badge = assignmentBadge(a);
              const elapsedSec = Math.max(0, nowSec - Math.floor(loadedAt / 1000));
              const rem =
                typeof a.remaining_seconds === 'number' ? a.remaining_seconds - elapsedSec : null;
              const gradedish = ['graded', 'ai_graded', 'reviewed', 'teacher_reviewed'].includes(
                String(a.my_status || ''),
              );
              return (
                <button
                  key={a.id}
                  onClick={() => openTaking(a)}
                  disabled={loading}
                  className="text-left rounded-xl border border-white/[0.06] bg-white/[0.02] p-5 hover:bg-white/[0.05] hover:border-amber-400/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-white font-medium truncate">{a.title || '未命名考试'}</p>
                      <p className="text-white/40 text-xs mt-1">
                        {a.subject || '综合'} · 满分 {a.total_score ?? '-'} ·{' '}
                        {a.duration_minutes ? `时长 ${a.duration_minutes} 分钟` : '不限时'}
                      </p>
                      <p className="text-white/30 text-xs mt-1">
                        截止：{formatDue(a.due_at)}
                        {rem !== null && rem > 0 && !gradedish ? (
                          <span className={`ml-2 font-mono ${rem < 3600 ? 'text-amber-300/80' : 'text-white/35'}`}>
                            <Clock className="w-3 h-3 inline -mt-0.5 mr-0.5" />
                            剩 {fmtRemaining(rem)}
                          </span>
                        ) : null}
                      </p>
                      {gradedish && a.my_score != null ? (
                        <p className="text-emerald-300/80 text-xs mt-1.5 font-mono">
                          得分 {Math.round(Number(a.my_score) * 100) / 100}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </ExamShell>
  );
}

/* 页面外壳：标题 + 两个页签 */
function ExamShell({
  tab,
  setTab,
  children,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-white">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 头部 */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <a
            onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.04] text-white/70 text-sm hover:text-white hover:border-amber-400/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> 返回工作台
          </a>
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
            <ClipboardList className="w-6 h-6 text-[#2a1600]" />
          </div>
          <div>
            <h1 className="text-white font-bold text-xl sm:text-2xl leading-tight">班级考试</h1>
            <p className="text-white/35 text-xs mt-0.5">加入班级 · 在线作答 · 定时交卷</p>
          </div>
        </div>

        {/* 页签 */}
        <div className="flex items-center gap-1 rounded-xl bg-white/[0.03] border border-white/[0.06] p-1 mb-6 w-full sm:w-auto sm:inline-flex">
          {(
            [
              { key: 'classes' as Tab, label: '我的班级', icon: Users },
              { key: 'assignments' as Tab, label: '考试作业', icon: ClipboardList },
            ]
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    : 'text-white/45 hover:text-white/70 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {children}
      </div>
    </div>
  );
}
