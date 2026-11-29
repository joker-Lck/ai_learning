'use client';

// 交卷后 AI 批改结果查看 — 轮询直到批改完成，逐题展示得分/评语/知识点命中
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft, Loader2, CheckCircle2, AlertTriangle,
  RefreshCw, Award, Sparkles,
} from 'lucide-react';
import api from '@/lib/api';

const TYPE_LABELS: Record<string, string> = {
  multiple_choice: '选择题',
  judge: '判断题',
  fill_blank: '填空题',
  short_answer: '简答题',
};

const DONE_STATUSES = new Set(['graded', 'ai_graded', 'reviewed', 'teacher_reviewed']);

const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 120000;

interface ExamResultProps {
  submissionId: number;
  totalScore?: number;
  title?: string;
  onBack: () => void;
}

function normType(t: unknown): string {
  const s = String(t || '').trim().toLowerCase();
  const map: Record<string, string> = {
    choice: 'multiple_choice', single_choice: 'multiple_choice', multiple_choice: 'multiple_choice',
    judge: 'judge', true_false: 'judge',
    fill: 'fill_blank', fill_blank: 'fill_blank',
    short_answer: 'short_answer', subjective: 'short_answer', essay: 'short_answer',
  };
  return map[s] || 'short_answer';
}

function toStrArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x));
  if (typeof v === 'string' && v.trim()) {
    try {
      const p = JSON.parse(v);
      if (Array.isArray(p)) return p.map((x) => String(x));
    } catch {
      /* 非 JSON 字符串按单条处理 */
    }
    return [v];
  }
  return [];
}

function fmtScore(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '—';
}

/** 判断题答案可读化 */
function fmtAnswer(a: any): string {
  const t = normType(a?.question_type);
  const raw = String(a?.answer_text ?? a?.ocr_text ?? '').trim();
  if (!raw) return '（未作答）';
  if (t === 'judge') {
    const low = raw.toLowerCase();
    if (['true', 't', 'yes', 'y', '对', '正确', '√', '1'].includes(low)) return '对';
    if (['false', 'f', 'no', 'n', '错', '错误', '×', '0'].includes(low)) return '错';
  }
  return raw;
}

export default function ExamResult({ submissionId, totalScore, title, onBack }: ExamResultProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [polling, setPolling] = useState(true);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const startedRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchSub = useCallback(async (): Promise<boolean> => {
    try {
      const res: any = await api.getExamSubmission(submissionId);
      if (res.success) {
        setData(res.data || null);
        setError('');
        const st = String(res.data?.status || '');
        return DONE_STATUSES.has(st);
      }
      setError(res.message || '获取批改结果失败');
    } catch (e: any) {
      setError(e?.message || '获取批改结果失败');
    }
    return false;
  }, [submissionId]);

  // 轮询：每 5s，直到批改完成，最多 2 分钟
  useEffect(() => {
    let alive = true;
    startedRef.current = Date.now();
    setPolling(true);
    setPollTimedOut(false);

    const tick = async () => {
      if (!alive) return;
      const done = await fetchSub();
      if (!alive) return;
      if (done) {
        setLoading(false);
        setPolling(false);
        return;
      }
      if (Date.now() - startedRef.current >= POLL_MAX_MS) {
        setLoading(false);
        setPolling(false);
        setPollTimedOut(true);
        return;
      }
      timerRef.current = setTimeout(tick, POLL_INTERVAL_MS);
    };

    setLoading(true);
    tick();

    return () => {
      alive = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fetchSub]);

  const handleRefresh = async () => {
    setRefreshing(true);
    const done = await fetchSub();
    setRefreshing(false);
    if (!done && !pollTimedOut) {
      // 手动刷新后若未完成且未超时，恢复轮询由用户再次点击
    }
    if (done) setPolling(false);
  };

  const answers: any[] = Array.isArray(data?.answers) ? data.answers : [];
  const sorted = [...answers].sort(
    (a, b) => Number(a?.q_index ?? 0) - Number(b?.q_index ?? 0),
  );
  const maxScore =
    typeof totalScore === 'number' && Number.isFinite(totalScore)
      ? totalScore
      : sorted.reduce((s, a) => s + (Number(a?.max_score) || 0), 0);
  const finalScore = data?.final_score ?? data?.ai_score ?? null;
  const st = String(data?.status || '');
  const done = DONE_STATUSES.has(st);
  const teacherReviewed = st === 'reviewed' || st === 'teacher_reviewed';

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-32 text-white/50">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> 加载批改结果…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 返回 */}
      <button onClick={onBack} className="flex items-center gap-1 text-white/50 hover:text-white text-sm">
        <ChevronLeft className="w-4 h-4" /> 返回考试列表
      </button>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl bg-red-500/10 border border-red-400/25 px-4 py-3 text-red-200/90 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {/* 总览 */}
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6 text-[#2a1600]" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-white font-bold text-lg sm:text-xl">{title || '批改结果'}</h2>
              {done ? (
                <span className="px-2.5 py-1 rounded-full border text-xs bg-emerald-500/15 text-emerald-300 border-emerald-400/30">
                  已批改
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full border text-xs bg-amber-500/15 text-amber-300 border-amber-400/30 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> AI批改中
                </span>
              )}
              {teacherReviewed && (
                <span className="px-2.5 py-1 rounded-full border text-xs bg-purple-500/15 text-purple-300 border-purple-400/30">
                  教师已复核
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2 mt-3">
              <div>
                <p className="text-white/35 text-xs">总分</p>
                <p className="text-white font-mono text-3xl font-bold">
                  {fmtScore(finalScore)}
                  <span className="text-white/35 text-base font-normal"> / {fmtScore(maxScore)}</span>
                </p>
              </div>
              {data?.objective_score != null && (
                <div>
                  <p className="text-white/35 text-xs">客观题得分</p>
                  <p className="text-white/70 font-mono text-lg">{fmtScore(data.objective_score)}</p>
                </div>
              )}
              {data?.ai_score != null && (
                <div>
                  <p className="text-white/35 text-xs">AI 评分</p>
                  <p className="text-white/70 font-mono text-lg">{fmtScore(data.ai_score)}</p>
                </div>
              )}
            </div>
            <p className="text-white/30 text-xs mt-2">
              {done
                ? teacherReviewed
                  ? '教师复核完成，以下展示最终成绩'
                  : 'AI 批改完成，如需复核可等待教师复查'
                : pollTimedOut
                  ? '批改仍在进行，可稍后点击刷新查看'
                  : 'AI 批改进行中，每 5 秒自动刷新'}
            </p>
          </div>
          {!done && (
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-white/60 hover:text-white hover:border-amber-400/40 text-sm disabled:opacity-50 transition-colors"
            >
              {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              刷新
            </button>
          )}
        </div>
      </div>

      {/* 逐题结果 */}
      {sorted.length === 0 && !loading ? (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] py-12 text-center">
          <p className="text-white/35 text-sm">暂无逐题作答记录</p>
        </div>
      ) : (
        sorted.map((a: any, idx: number) => {
          const qtype = normType(a?.question_type);
          const isTeacher = a?.grade_status === 'teacher_reviewed';
          const aiScore = a?.ai_score ?? a?.score ?? null;
          const teacherScore = a?.teacher_score ?? null;
          const shownScore = isTeacher && teacherScore != null ? teacherScore : aiScore;
          const maxQ = Number(a?.max_score) || 0;
          const feedback = String(a?.teacher_feedback || a?.feedback || '');
          const hits = toStrArray((a?.knowledge_hits as any)?.hits);
          const missing = toStrArray((a?.knowledge_hits as any)?.missing);
          return (
            <div key={a?.id ?? idx} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 text-xs">
                  {TYPE_LABELS[qtype] || qtype}
                </span>
                <span className="text-white/50 text-xs font-medium">第 {Number(a?.q_index ?? idx) + 1} 题</span>
                {a?.grade_status ? (
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs border ${
                      isTeacher
                        ? 'bg-purple-500/15 text-purple-300 border-purple-400/30'
                        : a.grade_status === 'ai_graded'
                          ? 'bg-blue-500/15 text-blue-300 border-blue-400/30'
                          : 'bg-white/[0.06] text-white/45 border-white/[0.08]'
                    }`}
                  >
                    {isTeacher ? '教师已复核' : a.grade_status === 'ai_graded' ? 'AI 已批改' : '待批改'}
                  </span>
                ) : null}
                <span
                  className={`ml-auto font-mono text-sm ${
                    shownScore != null && Number(shownScore) >= maxQ && maxQ > 0
                      ? 'text-emerald-300'
                      : 'text-white/70'
                  }`}
                >
                  {fmtScore(shownScore)}
                  <span className="text-white/30"> / {fmtScore(maxQ)}</span>
                </span>
              </div>

              <p className="text-white/85 text-sm leading-relaxed whitespace-pre-wrap">
                {String(a?.question_text || '（无题干）')}
              </p>

              <div className="rounded-lg bg-white/[0.03] border border-white/[0.05] px-4 py-3">
                <p className="text-white/30 text-xs mb-1.5">我的作答</p>
                <p className="text-white/75 text-sm whitespace-pre-wrap">{fmtAnswer(a)}</p>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                <span className="text-white/40">
                  AI 评分：<span className="text-white/75 font-mono">{fmtScore(aiScore)}</span>
                </span>
                {teacherScore != null && (
                  <span className="text-white/40">
                    教师复核：<span className="text-purple-300 font-mono">{fmtScore(teacherScore)}</span>
                  </span>
                )}
                {isTeacher && teacherScore != null && (
                  <span className="text-white/40">
                    最终得分：<span className="text-emerald-300 font-mono">{fmtScore(teacherScore)}</span>
                  </span>
                )}
              </div>

              {feedback && (
                <div className="rounded-lg bg-amber-500/[0.06] border border-amber-400/15 px-4 py-3">
                  <p className="text-amber-300/70 text-xs mb-1">评语</p>
                  <p className="text-white/70 text-sm whitespace-pre-wrap">{feedback}</p>
                </div>
              )}

              {(hits.length > 0 || missing.length > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-white/30 text-xs flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> 知识点
                  </span>
                  {hits.map((h, i) => (
                    <span
                      key={`h${i}`}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-xs"
                    >
                      ✓ {h}
                    </span>
                  ))}
                  {missing.map((m, i) => (
                    <span
                      key={`m${i}`}
                      className="px-2 py-0.5 rounded-md bg-red-500/15 text-red-300 text-xs"
                    >
                      ✗ {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}

      <div className="flex flex-wrap items-center gap-3 pb-6">
        <button
          onClick={onBack}
          className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 hover:bg-amber-500/30 text-sm font-medium transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> 返回列表
        </button>
        {!done && (
          <p className="text-white/30 text-xs flex items-center gap-1">
            {polling ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> AI 批改中，结果将自动更新
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> 可点击上方刷新按钮获取最新批改进度
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
