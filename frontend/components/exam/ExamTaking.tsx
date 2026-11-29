'use client';

// 学生在线答题 — 进入即建作答记录开始计时，倒计时归零自动交卷，支持分题型作答与手写图上传
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft, Clock, Loader2, CheckCircle2, AlertTriangle,
  Upload, Sparkles, Send,
} from 'lucide-react';
import api from '@/lib/api';

const TYPE_LABELS: Record<string, string> = {
  multiple_choice: '选择题',
  judge: '判断题',
  fill_blank: '填空题',
  short_answer: '简答题',
};

const DONE_STATUSES = new Set(['submitted', 'graded', 'ai_graded', 'teacher_reviewed', 'reviewed']);

export interface ExamSubmitInfo {
  totalScore?: number;
  title?: string;
}

interface ExamTakingProps {
  assignmentId: number;
  onSubmitted: (submissionId: number, info: ExamSubmitInfo) => void;
  onExit: () => void;
}

/** 解析选项（可能是 JSON 字符串或数组） */
function parseOptions(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x));
  if (typeof v === 'string' && v.trim()) {
    try {
      const p = JSON.parse(v);
      if (Array.isArray(p)) return p.map((x) => String(x));
    } catch {
      /* 非 JSON 时按单条处理 */
    }
    return [v];
  }
  return [];
}

/** 归一化题型（与后端映射一致） */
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

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}

function formatDue(v: unknown): string {
  if (!v) return '不限时';
  return String(v).replace('T', ' ').slice(0, 16);
}

export default function ExamTaking({ assignmentId, onSubmitted, onExit }: ExamTakingProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submissionId, setSubmissionId] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [blocked, setBlocked] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);

  const deadlineRef = useRef<number>(0);
  const submittingRef = useRef(false);
  const autoSubmitRef = useRef(false);
  const qRefs = useRef<(HTMLDivElement | null)[]>([]);

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const setAnswer = (qid: number, val: string) => {
    setAnswers((prev) => ({ ...prev, [qid]: val }));
  };

  /* ── 交卷（手动 / 自动） ── */
  const doSubmit = useCallback(
    async (auto = false) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        const payload = {
          answers: questions.map((q: any) => ({
            question_id: q.id,
            answer_text: answers[q.id] ?? '',
          })),
        };
        const res: any = await api.submitExamAssignment(assignmentId, payload);
        if (res.success) {
          showToast('ok', auto ? '时间到，已自动交卷，AI 批改进行中…' : (res.message || '已交卷，AI 批改进行中…'));
          const sid = res.data?.submission_id ?? submissionId;
          const info: ExamSubmitInfo = {
            totalScore: data?.paper?.total_score ?? data?.total_score,
            title: data?.title,
          };
          if (sid) {
            onSubmitted(Number(sid), info);
          } else {
            onExit();
          }
        } else {
          showToast('err', res.message || '交卷失败');
          if (auto) {
            // 自动交卷被拒（如已截止），提示后停留原地
            setSecondsLeft(null);
          }
        }
      } catch (e: any) {
        showToast('err', e?.message || '交卷失败');
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        setConfirmOpen(false);
      }
    },
    [questions, answers, assignmentId, submissionId, data, onSubmitted, onExit],
  );

  /* ── 进入：拉试卷 + 建作答记录（开始计时） ── */
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [paperRes, subRes]: any[] = await Promise.all([
          api.getExamAssignmentPaper(assignmentId),
          api.createExamSubmission({ assignment_id: assignmentId }),
        ]);
        if (!alive) return;
        if (!paperRes?.success) {
          setError(paperRes?.message || '获取试卷失败');
          return;
        }
        const d = paperRes.data || {};
        setData(d);
        setQuestions((d.paper?.questions) || []);

        const sub = subRes?.success ? subRes.data || null : null;
        const sid: number | null = sub?.id ? Number(sub.id) : null;
        if (sid) setSubmissionId(sid);

        // 已交卷/已批改 → 直接进入结果视图
        const st = String(sub?.status ?? d.my_status ?? '');
        if (st && DONE_STATUSES.has(st)) {
          if (sid) {
            onSubmitted(sid, {
              totalScore: d.paper?.total_score ?? d.total_score,
              title: d.title,
            });
            return;
          }
          setBlocked('你已交卷，请从列表进入查看批改结果');
          return;
        }

        // 续答恢复：已保存的作答文本
        if (sid && st === 'in_progress') {
          try {
            const det: any = await api.getExamSubmission(sid);
            if (alive && det?.success && Array.isArray(det.data?.answers)) {
              const map: Record<number, string> = {};
              for (const ans of det.data.answers) {
                const qid = Number(ans?.question_id);
                const txt = String(ans?.answer_text ?? ans?.ocr_text ?? '');
                if (Number.isFinite(qid) && txt.trim()) map[qid] = txt;
              }
              if (Object.keys(map).length > 0) setAnswers(map);
            }
          } catch {
            /* 预填失败可忽略 */
          }
        }

        // 倒计时 = min(remaining_seconds, duration_minutes*60)
        const durSec = (Number(d.duration_minutes) || 0) * 60;
        const rem = typeof d.remaining_seconds === 'number' ? d.remaining_seconds : null;
        let init: number | null = null;
        if (durSec > 0) init = durSec;
        if (rem !== null) init = init === null ? rem : Math.min(init, rem);

        if (init === null) {
          deadlineRef.current = 0;
          setSecondsLeft(null); // 不限时
          return;
        }
        if (init <= 0) {
          if (st === 'in_progress') {
            // 计时已用尽且已在作答 → 自动交卷
            deadlineRef.current = Date.now();
            setSecondsLeft(0);
            setTimeout(() => { if (alive) doSubmit(true); }, 600);
          } else if (d.allow_late === 1 || d.allow_late === true) {
            setSecondsLeft(null); // 允许补交，不再计时
            showToast('ok', '已超过考试时长，仍可继续作答并交卷');
          } else {
            setBlocked('考试已截止，无法开始作答');
          }
          return;
        }
        deadlineRef.current = Date.now() + init * 1000;
        setSecondsLeft(init);
      } catch (e: any) {
        if (alive) setError(e?.message || '获取试卷失败');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId]);

  /* ── 倒计时：归零自动交卷 ── */
  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0 || blocked) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0 && !autoSubmitRef.current) {
        autoSubmitRef.current = true;
        doSubmit(true);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [secondsLeft === null, blocked, doSubmit]); // eslint-disable-line react-hooks/exhaustive-deps

  const answeredCount = questions.filter((q: any) => (answers[q.id] ?? '').trim() !== '').length;
  const unanswered = questions.length - answeredCount;

  /* ── 加载中 ── */
  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-white/50">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> 试卷加载中…
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <button onClick={onExit} className="flex items-center gap-1 text-white/50 hover:text-white text-sm">
          <ChevronLeft className="w-4 h-4" /> 返回考试列表
        </button>
        <div className="rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-red-200/90 text-sm">
          {error}
        </div>
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="space-y-4">
        <button onClick={onExit} className="flex items-center gap-1 text-white/50 hover:text-white text-sm">
          <ChevronLeft className="w-4 h-4" /> 返回考试列表
        </button>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] py-16 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-400/60 mx-auto mb-3" />
          <p className="text-white/60 text-sm">{blocked}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`px-4 py-2 rounded-lg text-sm ${
            toast.type === 'ok' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* 顶部：标题 + 倒计时 + 交卷 */}
      <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 flex flex-wrap items-center gap-3">
          <button
            onClick={onExit}
            className="flex items-center gap-1 text-white/50 hover:text-white text-sm shrink-0"
          >
            <ChevronLeft className="w-4 h-4" /> 退出
          </button>
          <div className="flex-1 min-w-[180px]">
            <p className="text-white font-medium truncate">{data?.title || '未命名考试'}</p>
            <p className="text-white/35 text-xs">
              {data?.subject || '综合'} · 共 {questions.length} 题 · 满分 {data?.paper?.total_score ?? data?.total_score ?? '-'}
              {data?.duration_minutes ? ` · 限时 ${data.duration_minutes} 分钟` : ''}
              {data?.due_at ? ` · 截止 ${formatDue(data.due_at)}` : ''}
            </p>
          </div>

          {secondsLeft !== null ? (
            <div
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border font-mono text-lg font-semibold ${
                secondsLeft < 60
                  ? 'border-red-400/40 bg-red-500/15 text-red-300 animate-pulse'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Clock className="w-4 h-4" />
              {fmtClock(secondsLeft)}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/[0.08] bg-white/[0.04] text-white/50 text-sm">
              <Clock className="w-4 h-4" /> 不限时
            </div>
          )}

          <button
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 hover:bg-amber-500/30 text-sm font-medium disabled:opacity-50 transition-colors"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            立即交卷
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4">
        {/* 题号导航 */}
        <aside className="lg:w-56 shrink-0">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between mb-2">
              <p className="text-white/60 text-sm font-medium">答题进度</p>
              <p className="text-white/40 text-xs font-mono">
                {answeredCount}/{questions.length}
              </p>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden mb-3">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                style={{ width: questions.length ? `${Math.round((answeredCount / questions.length) * 100)}%` : '0%' }}
              />
            </div>
            <div className="grid grid-cols-5 lg:grid-cols-4 gap-2">
              {questions.map((q: any, i: number) => {
                const answered = (answers[q.id] ?? '').trim() !== '';
                const active = i === currentIdx;
                return (
                  <button
                    key={q.id ?? i}
                    onClick={() => {
                      setCurrentIdx(i);
                      qRefs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`h-9 rounded-lg text-sm font-medium border transition-colors ${
                      active
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                        : answered
                          ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/[0.08] bg-white/[0.04] text-white/45 hover:text-white/70'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-white/25 text-xs mt-3">绿色为已作答，点击题号可跳转</p>
          </div>
        </aside>

        {/* 题目区 */}
        <div className="flex-1 space-y-4 min-w-0">
          {questions.map((q: any, idx: number) => {
            const qtype = normType(q.question_type);
            const opts = parseOptions(q.options);
            const val = answers[q.id] ?? '';
            return (
              <div
                key={q.id ?? idx}
                ref={(el) => {
                  qRefs.current[idx] = el;
                }}
                className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5 space-y-3"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 text-xs">
                    {TYPE_LABELS[qtype] || qtype}
                  </span>
                  <span className="text-white/50 text-xs font-medium">第 {idx + 1} 题</span>
                  {q.score ? <span className="text-white/30 text-xs">{q.score} 分</span> : null}
                  {q.knowledge_point ? (
                    <span className="text-white/25 text-xs">知识点：{q.knowledge_point}</span>
                  ) : null}
                  <span
                    className={`ml-auto text-xs ${
                      val.trim() ? 'text-emerald-400/80' : 'text-white/25'
                    }`}
                  >
                    {val.trim() ? '已作答' : '未作答'}
                  </span>
                </div>
                <p className="text-white/85 text-sm leading-relaxed whitespace-pre-wrap">{q.question_text}</p>

                {qtype === 'multiple_choice' && (
                  <div className="space-y-2">
                    {opts.map((opt, oi) => {
                      const selected = val === opt;
                      return (
                        <button
                          key={oi}
                          onClick={() => setAnswer(q.id, opt)}
                          className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors ${
                            selected
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                              : 'border-white/[0.08] bg-white/[0.03] text-white/70 hover:border-white/20 hover:bg-white/[0.06]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                    {opts.length === 0 && (
                      <p className="text-white/30 text-xs">（该题未提供选项，请在下方作答）</p>
                    )}
                    {opts.length === 0 && (
                      <textarea
                        value={val}
                        onChange={(e) => setAnswer(q.id, e.target.value)}
                        placeholder="在此作答"
                        rows={2}
                        className="w-full rounded-lg bg-white/[0.04] border border-white/[0.06] text-white text-sm px-3 py-2 focus:outline-none focus:border-amber-400/50"
                      />
                    )}
                  </div>
                )}

                {qtype === 'judge' && (
                  <div className="flex gap-3">
                    {[
                      { label: '对 √', value: 'true' },
                      { label: '错 ×', value: 'false' },
                    ].map((b) => {
                      const selected = val === b.value;
                      return (
                        <button
                          key={b.value}
                          onClick={() => setAnswer(q.id, b.value)}
                          className={`flex-1 px-4 py-4 rounded-xl border text-base font-medium transition-colors ${
                            selected
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                              : 'border-white/[0.08] bg-white/[0.03] text-white/65 hover:border-white/20 hover:bg-white/[0.06]'
                          }`}
                        >
                          {b.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {qtype === 'fill_blank' && (
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder="在此填写答案"
                    className="w-full rounded-lg bg-white/[0.04] border border-white/[0.06] text-white text-sm px-3 py-2.5 focus:outline-none focus:border-amber-400/50"
                  />
                )}

                {qtype === 'short_answer' && (
                  <div className="space-y-3">
                    <textarea
                      value={val}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      placeholder="在此作答（也可拍照上传手写答案，自动识别为文字）"
                      rows={5}
                      className="w-full rounded-lg bg-white/[0.04] border border-white/[0.06] text-white text-sm px-3 py-2 focus:outline-none focus:border-amber-400/50"
                    />
                    <ImageUpload questionId={q.id} submissionId={submissionId} onUploaded={setAnswer} />
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-3 pb-4">
            <button
              onClick={() => setConfirmOpen(true)}
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#2a1600] text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              交卷
            </button>
            <p className="text-white/30 text-xs">
              交卷后自动进入 AI 批改，倒计时归零将自动交卷
            </p>
          </div>
        </div>
      </div>

      {/* 交卷确认弹窗 */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[var(--panel)] rounded-xl border border-white/[0.08] p-6 max-w-sm w-full shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-white font-medium">确认交卷</h3>
                <p className="text-white/40 text-xs">交卷后不可再修改答案</p>
              </div>
            </div>
            <p className="text-white/60 text-sm mb-5">
              共 {questions.length} 题，已作答 {answeredCount} 题
              {unanswered > 0 ? (
                <>
                  ，还有 <span className="text-amber-300 font-medium">{unanswered}</span> 题未作答
                </>
              ) : (
                '，已全部作答'
              )}
              。确定交卷吗？
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-lg text-white/40 text-sm hover:text-white/60 hover:bg-white/[0.05] transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => doSubmit(false)}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-sm font-medium disabled:opacity-50 transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : null}
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── 手写图上传 + OCR 回填 ── */
function ImageUpload({
  questionId,
  submissionId,
  onUploaded,
}: {
  questionId: number;
  submissionId: number | null;
  onUploaded: (questionId: number, text: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!submissionId) {
      alert('作答记录尚未就绪，请稍后重试');
      return;
    }
    setUploading(true);
    try {
      const res: any = await api.uploadExamAnswerImage(submissionId, questionId, file, true);
      if (res.success) {
        const ocrText: string = res.data?.ocr?.ocr_text || res.data?.ocr?.text || '';
        if (ocrText) onUploaded(questionId, ocrText);
        const url = URL.createObjectURL(file);
        setPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        if (res.data?.ocr?.low_confidence) {
          // 低置信度提示（交由父级可见的 toast 无法直接复用，这里用浏览器提示）
          console.warn('OCR 低置信度，请校对识别文本');
        }
      } else {
        alert(res.message || '上传失败');
      }
    } catch (e: any) {
      alert(e?.message || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/bmp,image/webp"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <button
        onClick={() => ref.current?.click()}
        disabled={uploading}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-white/60 hover:text-white hover:border-amber-400/40 text-xs disabled:opacity-50 transition-colors"
      >
        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
        拍照上传手写答案
      </button>
      {preview && (
        <img src={preview} alt="手写答案" className="w-14 h-14 object-cover rounded-lg border border-white/10" />
      )}
      <span className="text-white/25 text-xs flex items-center gap-1">
        <Sparkles className="w-3 h-3" /> 自动手写识别，识别结果将填入上方文本框
      </span>
    </div>
  );
}
