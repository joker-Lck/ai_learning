'use client';

import { useState, useEffect, useCallback, memo, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Brain, Router, Lightbulb, TrendingUp,
  UserCheck, Database, User, LogOut,
  FileText, Video, BarChart3,
  ArrowRight, Clock, Zap, Users, ChevronRight,
  Sparkles, Target, X, GitBranch, FileCode, Code, BookOpen,
  Maximize2, Loader2, Upload, GraduationCap,
  CheckSquare, PieChart, PlayCircle, FlaskConical, Download, Cpu,
  ClipboardList, Settings2, Camera, PenLine,
} from 'lucide-react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import type { ModuleType, NavigationContext } from './modules/types';
import { computeRadarData } from '@/lib/radar';
import { DashboardBackground } from './shared/BackgroundEffects';
import ThemeToggle from './shared/ThemeToggle';
import MarkdownRenderer from '@/components/shared/MarkdownRenderer';
import api from '@/lib/api';
import UserSession from '@/lib/user-session';
import { getCurrentUiVersion } from '@/lib/ota-update';
import { appNavigate } from '@/lib/app-nav';

interface WorkSpaceSectionProps {
  onNavigateModule: (moduleId: ModuleType, ctx?: NavigationContext) => void;
}

/* ═══════════════════════════════════════════
   类型
   ═══════════════════════════════════════════ */

interface ApiResource {
  id: number;
  title: string;
  resource_type: string;
  subject: string;
  topic: string;
  difficulty_level: string;
  content_data: any;
  created_at: string;
  duration_minutes?: number;
}

interface ProfileData {
  major?: string;
  grade_level?: string;
  knowledge_base?: any;
  cognitive_style?: string;
  learning_goals?: any;
  weak_points?: string[];
  interest_areas?: string[];
  learning_history?: any[];
  preferred_resources?: string[];
  [key: string]: any;
}

interface Recommendation {
  topic: string;
  reason: string;
  resource_type?: string;
  priority?: number;
  type?: string;
  category?: string;
  action?: string;
  detail?: string;
}

interface ActivityLog {
  id: string;
  type: string;
  action: string;
  detail?: string;
  time: string;
}

interface DashboardStats {
  resource_count: number;
  activity_count: number;
  login_days: number;
  total_study_seconds: number;
}

/* ═══════════════════════════════════════════
   雷达图组件（支持 AI 评定 + 规则降级）
   ═══════════════════════════════════════════ */

const DashboardRadarChart = memo(function DashboardRadarChart({ profile }: { profile: ProfileData | null }) {
  const [aiScores, setAiScores] = useState<Record<string, number> | null>(null);
  const [aiReasoning, setAiReasoning] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [currentUsername, setCurrentUsername] = useState('');

  const getRadarCacheKey = () => {
    return UserSession.userScopedKey('radar_ai_scores');
  };

  // 用户切换时清除旧缓存
  useEffect(() => {
    const username = UserSession.getUsername();
    if (username && username !== currentUsername) {
      setCurrentUsername(username);
      setAiScores(null);
      setAiReasoning('');
    }
  });

  // 尝试从缓存读取 AI 评分
  useEffect(() => {
    try {
      const cached = localStorage.getItem(getRadarCacheKey());
      if (cached) {
        const parsed = JSON.parse(cached);
        // 缓存 24 小时有效
        if (Date.now() - parsed.ts < 86400000) {
          setAiScores(parsed.scores);
          setAiReasoning(parsed.reasoning || '');
        }
      }
    } catch {}
  }, []);

  // AI 评定
  // 进入工作台即展示规则评分雷达；若无 AI 缓存则后台自动评定，无需手动点击
  const autoEvaluatedRef = useRef(false);
  useEffect(() => {
    if (autoEvaluatedRef.current || aiScores) return;
    autoEvaluatedRef.current = true;
    const t = window.setTimeout(() => {
      handleEvaluateSilent();
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEvaluateSilent = async () => {
    try {
      const res: any = await api.evaluateProfile();
      if (res.success && res.data?.scores) {
        const s = res.data.scores;
        const clamp = (v: any) => Math.max(1, Math.min(5, Number(v) || 3));
        const scores = {
          knowledge_base: clamp(s.knowledge_base),
          cognitive_style: clamp(s.cognitive_style),
          learning_goals: clamp(s.learning_goals),
          interest_areas: clamp(s.interest_areas),
          preferred_resources: clamp(s.preferred_resources),
          learning_history: clamp(s.learning_history),
          weak_points: clamp(s.weak_points),
          learning_breadth: clamp(s.learning_breadth),
          learning_stage: clamp(s.learning_stage),
        };
        setAiScores(scores);
        setAiReasoning(s.reasoning || '');
        localStorage.setItem(getRadarCacheKey(), JSON.stringify({ scores, reasoning: s.reasoning, ts: Date.now() }));
      }
    } catch {
      /* 静默失败，保留规则评分 */
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    try {
      const res: any = await api.evaluateProfile();
      if (res.success && res.data?.scores) {
        const s = res.data.scores;
        const clamp = (v: any) => Math.max(1, Math.min(5, Number(v) || 3));
        const scores = {
          knowledge_base: clamp(s.knowledge_base),
          cognitive_style: clamp(s.cognitive_style),
          learning_goals: clamp(s.learning_goals),
          interest_areas: clamp(s.interest_areas),
          preferred_resources: clamp(s.preferred_resources),
          learning_history: clamp(s.learning_history),
          weak_points: clamp(s.weak_points),
          learning_breadth: clamp(s.learning_breadth),
          learning_stage: clamp(s.learning_stage),
        };
        setAiScores(scores);
        setAiReasoning(s.reasoning || '');
        localStorage.setItem(getRadarCacheKey(), JSON.stringify({ scores, reasoning: s.reasoning, ts: Date.now() }));
      }
    } catch (e) {
      console.error('AI 评定失败:', e);
    } finally {
      setEvaluating(false);
    }
  };

  // 优先用 AI 评分，降级到规则评分
  const data = useMemo(() => {
    if (aiScores) {
      return [
        { dimension: '知识基础', value: aiScores.knowledge_base, fullMark: 5 },
        { dimension: '认知风格', value: aiScores.cognitive_style, fullMark: 5 },
        { dimension: '学习目标', value: aiScores.learning_goals, fullMark: 5 },
        { dimension: '兴趣领域', value: aiScores.interest_areas, fullMark: 5 },
        { dimension: '资源偏好', value: aiScores.preferred_resources, fullMark: 5 },
        { dimension: '学习历史', value: aiScores.learning_history, fullMark: 5 },
        { dimension: '薄弱环节', value: aiScores.weak_points, fullMark: 5 },
        { dimension: '学习广度', value: aiScores.learning_breadth, fullMark: 5 },
        { dimension: '学习阶段', value: aiScores.learning_stage, fullMark: 5 },
      ];
    }
    return computeRadarData(profile);
  }, [aiScores, profile]);

  return (
    <div className="p-5 rounded-xl bg-[var(--panel)] border border-white/[0.05] mb-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-purple-400" />
          <h3 className="text-sm font-semibold text-white">学习能力画像</h3>
          {aiScores && <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300">AI 评定</span>}
        </div>
        <button
          onClick={handleEvaluate}
          disabled={evaluating}
          className="text-[10px] px-2 py-1 rounded-lg bg-purple-500/15 text-purple-400 hover:bg-purple-500/25 transition-colors disabled:opacity-50"
        >
          {evaluating ? '评定中...' : 'AI 评定'}
        </button>
      </div>
      {/* 自绘 SVG 雷达图：不依赖图表库，手机端稳定显示 */}
      <div className="w-full" style={{ height: 210 }}>
        <svg viewBox="0 0 220 210" width="100%" height="100%" role="img" aria-label="学习能力雷达图">
          {(() => {
            const cx = 110, cy = 105, R = 72, n = Math.max(data.length, 3);
            const pt = (i: number, r: number) => {
              const a = (Math.PI * 2 * i) / n - Math.PI / 2;
              return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
            };
            const ring = (r: number) =>
              Array.from({ length: n }, (_, i) => pt(i, r).join(',')).join(' ');
            const poly = data.map((d, i) => pt(i, (Math.max(0, Math.min(5, (d.value ?? 0))) / 5) * R).join(',')).join(' ');
            return (
              <>
                {[0.25, 0.5, 0.75, 1].map((k) => (
                  <polygon key={k} points={ring(R * k)} fill="none" stroke="rgb(var(--white-rgb) / 0.12)" strokeWidth="1" />
                ))}
                {Array.from({ length: n }, (_, i) => {
                  const [x, y] = pt(i, R);
                  return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgb(var(--white-rgb) / 0.1)" strokeWidth="1" />;
                })}
                <polygon points={poly} fill="var(--accent-2)" fillOpacity="0.22" stroke="var(--accent-2)" strokeWidth="1.5" />
                {data.map((d, i) => {
                  const [x, y] = pt(i, (Math.max(0, Math.min(5, (d.value ?? 0))) / 5) * R);
                  const [lx, ly] = pt(i, R + 18);
                  return (
                    <g key={d.dimension}>
                      <circle cx={x} cy={y} r="2.5" fill="var(--accent-2)" />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="8"
                        fill="rgb(var(--white-rgb) / 0.55)"
                      >
                        {d.dimension}
                      </text>
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      </div>
      <div className="grid grid-cols-3 gap-1.5 mt-2">
        {data.map(d => (
          <div key={d.dimension} className="flex items-center gap-1.5 px-1.5 py-1 rounded bg-white/[0.03]">
            <div className="w-1 h-1 rounded-full bg-purple-400" />
            <span className="text-[10px] text-white/35 flex-1 truncate">{d.dimension}</span>
            <span className="text-[10px] font-medium text-purple-400">{(d.value ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
});

/* ═══════════════════════════════════════════
   资源类型映射
   ═══════════════════════════════════════════ */

const TYPE_MAP: Record<string, { icon: typeof FileText; color: string; label: string }> = {
  document:  { icon: FileText,   color: 'text-purple-400',  label: '讲解文档' },
  mindmap:   { icon: GitBranch,  color: 'text-emerald-400', label: '思维导图' },
  quiz:      { icon: FileCode,   color: 'text-amber-400',   label: '练习题' },
  video:     { icon: Video,      color: 'text-purple-400',  label: '教学视频' },
  animation: { icon: Sparkles,   color: 'text-pink-400',    label: '动画' },
  code:      { icon: Code,       color: 'text-blue-400',    label: '代码' },
  reading:   { icon: BookOpen,   color: 'text-orange-400',  label: '阅读材料' },
};

/* ═══════════════════════════════════════════
   工具函数
   ═══════════════════════════════════════════ */

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}天前` : new Date(dateStr).toLocaleDateString('zh-CN');
}

function contentToMarkdown(data: any, type: string): string {
  if (!data) return '暂无内容';
  if (typeof data === 'string') return data;
  const parts: string[] = [];
  if (data.title) parts.push(`## ${data.title}`);
  if (data.summary) parts.push(data.summary);
  if (data.description) parts.push(data.description);
  if (data.content) parts.push(data.content);
  if (data.introduction) parts.push(data.introduction);

  if (data.sections && Array.isArray(data.sections)) {
    for (const sec of data.sections) {
      if (sec.title) parts.push(`### ${sec.title}`);
      if (sec.content) parts.push(sec.content);
      if (sec.items) parts.push(sec.items.map((i: string) => `- ${i}`).join('\n'));
    }
  }
  if (data.root) {
    parts.push(`### 中心主题: ${data.root}`);
    if (data.branches) {
      for (const b of data.branches) {
        parts.push(`#### ${b.topic || b.name || ''}`);
        if (b.subtopics) parts.push(b.subtopics.map((s: any) => `- ${typeof s === 'string' ? s : s.name || s.topic || JSON.stringify(s)}`).join('\n'));
      }
    }
  }
  if (data.questions) {
    data.questions.forEach((q: any, i: number) => {
      parts.push(`**${i + 1}. ${q.question || q.title || ''}**`);
      if (q.options) q.options.forEach((o: string, j: number) => parts.push(`${String.fromCharCode(65 + j)}. ${o}`));
      if (q.answer) parts.push(`> 答案: ${q.answer}`);
      if (q.explanation) parts.push(`> 解析: ${q.explanation}`);
    });
  }
  if (data.code) parts.push(`\`\`\`${data.language || 'python'}\n${data.code}\n\`\`\``);
  if (data.scenes) {
    if (data.duration_minutes) parts.push(`> 🎬 时长: ${data.duration_minutes} 分钟`);
    for (const s of data.scenes) {
      parts.push(`**${s.scene_id ? `场景 ${s.scene_id}` : s.title || ''}${s.duration_seconds ? ` (${s.duration_seconds}s)` : ''}**`);
      if (s.visual_description || s.description) parts.push(s.visual_description || s.description);
      if (s.narration) parts.push(`> 🎙️ ${s.narration}`);
    }
  }
  if (data.frames) {
    for (const f of data.frames) {
      parts.push(`**${f.frame_id || ''}${f.timestamp ? ` [${f.timestamp}]` : ''}**`);
      if (f.description) parts.push(f.description);
      if (f.action) parts.push(`> 🎬 ${f.action}`);
    }
  }
  if (data.script && !data.scenes && !data.frames) parts.push(data.script);
  if (data.materials) data.materials.forEach((m: any) => { parts.push(`### ${m.title || ''}`); if (m.content) parts.push(m.content); });
  if (parts.length === 0) return '```json\n' + JSON.stringify(data, null, 2) + '\n```';
  return parts.join('\n\n');
}

/* ═══════════════════════════════════════════
   资源预览弹窗
   ═══════════════════════════════════════════ */

function ResourcePreview({ resource, onClose }: { resource: ApiResource | null; onClose: () => void }) {
  if (!resource) return null;
  const typeInfo = TYPE_MAP[resource.resource_type] || { icon: FileText, color: 'text-white/60', label: '资源' };
  const Icon = typeInfo.icon;
  const markdown = contentToMarkdown(resource.content_data, resource.resource_type);
  const mediaUrl = resource.content_data?.media_url as string | undefined;
  const genType = resource.content_data?.generation_type as string | undefined;
  const hasMedia = !!mediaUrl;
  const isVideo = genType === 'video' || genType === 'video_with_images' || mediaUrl?.endsWith('.mp4');
  const isSvg = genType === 'svg_animation' || mediaUrl?.endsWith('.html');

  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <div className="absolute inset-0" style={{ background: 'var(--overlay)', backdropFilter: 'blur(6px)' }} onClick={onClose} />
      <motion.div
        className="relative w-full max-w-3xl max-h-[85vh] rounded-sm overflow-hidden flex flex-col border"
        style={{ background: 'var(--panel)', borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-card)' }}
        initial={{ scale: 0.95, opacity: 0, y: 16 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }} transition={{ duration: 0.22, ease: [0.25, 0.46, 0.45, 0.94] }}
      >
        {/* 窗口标题栏 */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--line)]" style={{ background: 'var(--panel-2)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-sm border border-[var(--line)] flex items-center justify-center text-[var(--accent)]" style={{ background: 'var(--accent-soft)' }}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--ink)] truncate">{resource.title}</h3>
              <span className="text-[11px] font-mono tracking-[0.08em] text-[var(--ink-3)]">{typeInfo.label}{resource.subject && ` · ${resource.subject}`}{resource.topic && ` - ${resource.topic}`}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasMedia && (
              <button
                onClick={() => window.open(mediaUrl, '_blank')}
                className="p-2 rounded-sm border border-[var(--line)] text-[var(--ink-3)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-sm border border-[var(--line)] text-[var(--ink-3)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {hasMedia && isVideo && <video controls autoPlay src={mediaUrl} className="w-full rounded-sm border border-[var(--line)] mb-4" style={{ maxHeight: 400 }} />}
          {hasMedia && isSvg && <iframe src={mediaUrl} className="w-full rounded-sm border border-[var(--line)] mb-4" style={{ height: 400, background: 'var(--panel)' }} title={resource.title} />}
          <MarkdownRenderer content={markdown} />
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════
   子组件 — 全部动态
   ═══════════════════════════════════════════ */

function Header({ profile, stats }: { profile: ProfileData | null; stats: DashboardStats | null }) {
  const hour = new Date().getHours();
  const greeting = hour < 6 ? '凌晨好' : hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好';
  const [username, setUsername] = useState('同学');

  useEffect(() => {
    setUsername(UserSession.getDisplayName('同学'));
  }, []);

  const weak = profile?.weak_points?.[0];

  const loginDays = stats?.login_days || 0;
  const totalMinutes = Math.floor((stats?.total_study_seconds || 0) / 60);

  const [sessionMinutes, setSessionMinutes] = useState(0);

  useEffect(() => {
    const stored = localStorage.getItem('session_start');
    const today = new Date().toDateString();
    let start: number;

    if (stored) {
      const storedDate = new Date(Number(stored)).toDateString();
      if (storedDate !== today) {
        start = Date.now();
        localStorage.setItem('session_start', String(start));
      } else {
        start = Number(stored);
      }
    } else {
      start = Date.now();
      localStorage.setItem('session_start', String(start));
    }

    const tick = () => {
      setSessionMinutes(Math.floor((Date.now() - start) / 60000));
    };
    tick();
    const interval = setInterval(tick, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const report = () => {
      const sessionStart = Number(localStorage.getItem('session_start') || Date.now());
      const seconds = Math.floor((Date.now() - sessionStart) / 1000);
      if (seconds > 10) {
        const base = process.env.NEXT_PUBLIC_API_URL || '/api';
        const blob = new Blob([JSON.stringify({ seconds })], { type: 'application/json' });
        navigator.sendBeacon?.(`${base}/agent/activity-logs`, blob);
      }
      localStorage.removeItem('session_start');
    };
    window.addEventListener('beforeunload', report);
    return () => window.removeEventListener('beforeunload', report);
  }, []);

  const fmt = (m: number) => {
    if (m < 1) return '<1min';
    if (m < 60) return `${m}min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h${rem}m` : `${h}h`;
  };

  return (
    <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-8 mb-6">
      <div className="min-w-0">
        <div className="tech-kicker mb-2 flex items-center gap-2 flex-wrap">
          <span>{`// ${new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', weekday: 'short' })} · WORKSPACE`}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded border border-[var(--line)] text-[var(--accent)] font-mono" id="ui-ver-badge">UI {getCurrentUiVersion()}</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink)] mb-1.5 tracking-wide">{greeting}，{username}</h1>
        <p className="text-sm text-[var(--ink-2)] mb-4">{weak ? `上次你在「${weak}」这里停下的，继续吧？` : '准备好开始今天的学习了吗？'}</p>
        {/* 学习数据状态条 */}
        <div className="inline-flex items-stretch border border-[var(--line)] rounded-sm overflow-hidden">
          {[
            { label: 'DAYS', value: String(loginDays), unit: '天' },
            { label: 'TODAY', value: fmt(sessionMinutes), unit: '' },
            { label: 'TOTAL', value: fmt(totalMinutes + sessionMinutes), unit: '' },
          ].map(({ label, value, unit }) => (
            <div key={label} className="px-3 sm:px-3.5 py-1.5 border-l first:border-l-0 border-[var(--line)]">
              <div className="text-[9px] font-mono tracking-[0.18em] text-[var(--ink-3)] leading-none mb-1">{label}</div>
              <div className="text-sm font-mono font-semibold text-[var(--accent)] leading-none">
                {value}<span className="text-[10px] text-[var(--ink-3)] ml-0.5">{unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 右上角工具区 — 主题切换 + 设置 + 用户（小屏精简） */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0 flex-wrap">
        <ThemeToggle />
        <a
          onClick={() => appNavigate('/settings/models')}
          role="button"
          title="设置"
          className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-sm border border-[var(--line)] text-xs font-mono tracking-[0.12em] uppercase transition-colors duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)]"
          style={{ background: 'var(--glass-bg)', color: 'var(--ink-2)', cursor: 'pointer' }}
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span className="mobile-hide-sm">设置</span>
        </a>
        <div
          className="flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-sm border border-[var(--line)]"
          style={{ background: 'var(--glass-bg)' }}
        >
          <User className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span className="text-xs font-mono tracking-[0.06em] text-[var(--ink-2)] max-w-[72px] sm:max-w-[96px] truncate">{username}</span>
        </div>
        <button
          onClick={() => {
            // 统一清理会话
            UserSession.clearSession();
            appNavigate('/');
          }}
          className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-sm border text-xs font-mono tracking-[0.12em] uppercase transition-colors duration-200"
          style={{
            background: 'var(--glass-bg)',
            borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
            color: 'var(--danger)',
          }}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="mobile-hide-sm">退出</span>
        </button>
      </div>
    </header>
  );
}

function StatCards({ profile, resourceCount, onNavigateModule }: { profile: ProfileData | null; resourceCount: number; onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void }) {
  const historyCount = profile?.learning_history?.length || 0;
  const weakCount = profile?.weak_points?.length || 0;
  const interestCount = profile?.interest_areas?.length || 0;

  const stats = [
    { label: '学习记录', value: String(historyCount), icon: Clock, color: 'text-purple-400', hoverBorder: 'hover:border-purple-500/20', moduleId: 'profile' as ModuleType },
    { label: '兴趣领域', value: String(interestCount), icon: Target, color: 'text-cyan-400', hoverBorder: 'hover:border-cyan-500/20', moduleId: 'profile' as ModuleType },
    { label: '生成资源', value: String(resourceCount), icon: Sparkles, color: 'text-amber-400', hoverBorder: 'hover:border-amber-500/20', moduleId: 'resources' as ModuleType },
    { label: '薄弱待补', value: String(weakCount), icon: Zap, color: 'text-emerald-400', hoverBorder: 'hover:border-emerald-500/20', moduleId: 'profile' as ModuleType },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
      {stats.map((stat, i) => {
        const Icon = stat.icon;
        return (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.35 }}
            onClick={stat.moduleId ? () => onNavigateModule(stat.moduleId!) : undefined}
            className={`p-5 rounded-xl bg-[var(--panel)] border border-white/[0.05] hover:border-white/[0.08] transition-colors ${stat.moduleId ? `cursor-pointer ${stat.hoverBorder}` : ''}`}
          >
            <Icon className={`w-5 h-5 ${stat.color} mb-3`} />
            <div className="text-2xl font-bold text-white">{stat.value}</div>
            <div className="text-xs text-white/30 mt-1">{stat.label}</div>
          </motion.div>
        );
      })}
    </div>
  );
}

interface AssessmentData {
  has_data: boolean;
  grade: string;
  avg_score: number;
  dimensions: Record<string, number>;
  stats: { qa_count: number; course_count: number; grade_count: number; error_count: number; mastered_count: number };
  weak_points: string[];
  recent_qa: Array<{ question: string; subject: string; time: string }>;
  summary: string;
}

function LatestAssessmentCard({ onNavigateModule }: { onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void }) {
  const [data, setData] = useState<AssessmentData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAssessment = useCallback(async () => {
    try {
      const token = localStorage.getItem('auth_token');
      if (!token) return;
      const res = await fetch('/api/agent/latest-assessment', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success && json.data) setData(json.data);
    } catch {} finally { setLoading(false); }
  }, []);

  // 初始加载 + 窗口聚焦刷新 + 30秒轮询
  useEffect(() => {
    fetchAssessment();
    const onFocus = () => fetchAssessment();
    window.addEventListener('focus', onFocus);
    const timer = setInterval(fetchAssessment, 30000);
    return () => { window.removeEventListener('focus', onFocus); clearInterval(timer); };
  }, [fetchAssessment]);

  const gradeColors: Record<string, { bg: string; text: string; border: string }> = {
    'A+': { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30' },
    'A':  { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30' },
    'B+': { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30' },
    'B':  { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30' },
    'C+': { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30' },
    'C':  { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30' },
    'D':  { bg: 'bg-red-500/15', text: 'text-red-400', border: 'border-red-500/30' },
  };

  const grade = data?.grade || '';
  const colors = gradeColors[grade] || { bg: 'bg-white/5', text: 'text-white/40', border: 'border-white/10' };

  const dimLabels: Record<string, string> = {
    knowledge_base: '知识基础',
    cognitive_style: '认知风格',
    learning_goals: '学习目标',
    interest_areas: '兴趣领域',
    preferred_resources: '资源偏好',
    learning_history: '学习历史',
    weak_points: '薄弱环节',
    learning_breadth: '学习广度',
    learning_stage: '学习阶段',
    // 兼容旧版
    memory_ability: '记忆能力',
    self_control: '自控力',
    focus: '专注度',
    learning_depth: '学习深度',
  };

  if (loading) {
    return (
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-white mb-4">学习评估</h2>
        <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
        </div>
      </div>
    );
  }

  if (!data?.has_data) {
    return (
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-white mb-4">学习评估</h2>
        <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05] text-center">
          <TrendingUp className="w-8 h-8 text-white/15 mx-auto mb-3" />
          <p className="text-sm text-white/25 mb-1">暂无学习数据</p>
          <p className="text-xs text-white/15 mb-3">添加课程表、成绩或进行问答后自动生成评估</p>
          <button onClick={() => onNavigateModule('profile')}
            className="px-4 py-2 bg-emerald-500/15 text-emerald-400 rounded-lg text-xs hover:bg-emerald-500/25 transition-colors">
            去添加数据
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-white">学习评估</h2>
        <span className="text-[10px] text-white/20">实时更新</span>
      </div>

      <div className={`p-5 rounded-xl bg-[var(--panel)] border ${colors.border}`}>
        {/* 顶部：等级 + 统计 */}
        <div className="flex items-center gap-5 mb-4">
          <div className={`w-16 h-16 rounded-xl ${colors.bg} flex items-center justify-center flex-shrink-0`}>
            <span className={`text-2xl font-bold ${colors.text}`}>{grade}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-white mb-1">综合评估 · {data.avg_score}/5.0</div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/35">
              <span>{data.stats.qa_count} 次问答</span>
              <span>{data.stats.course_count} 门课程</span>
              <span>{data.stats.grade_count} 条成绩</span>
              <span>{data.stats.error_count} 道错题</span>
            </div>
          </div>
        </div>

        {/* 9 维度进度条 */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 mb-3">
          {Object.entries(data.dimensions).map(([key, val]) => (
            <div key={key} className="flex items-center gap-2">
              <span className="text-[11px] text-white/40 w-14 shrink-0">{dimLabels[key] || key}</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                <div className="h-full rounded-full bg-purple-500/60 transition-all duration-500"
                  style={{ width: `${(val / 5) * 100}%` }} />
              </div>
              <span className="text-[11px] text-white/30 w-6 text-right">{val}</span>
            </div>
          ))}
        </div>

        {/* 薄弱科目 */}
        {data.weak_points.length > 0 && (
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[11px] text-white/30">薄弱：</span>
            {data.weak_points.map((wp, i) => (
              <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400/70">{wp}</span>
            ))}
          </div>
        )}

        {/* 摘要 */}
        <p className="text-xs text-white/25 leading-relaxed">{data.summary}</p>
      </div>
    </div>
  );
}

function extractPreview(data: any, type: string): string {
  if (!data) return '';
  if (typeof data === 'string') return data.slice(0, 120);
  const parts: string[] = [];
  if (data.summary) parts.push(data.summary);
  else if (data.description) parts.push(data.description);
  else if (data.introduction) parts.push(data.introduction);
  if (parts.length === 0 && data.content) parts.push(data.content);
  if (parts.length === 0 && data.sections?.[0]?.content) parts.push(data.sections[0].content);
  if (parts.length === 0 && data.questions?.[0]) {
    parts.push(data.questions[0].question || data.questions[0].title || '');
  }
  if (parts.length === 0 && data.branches?.[0]) {
    parts.push(data.branches[0].topic || data.branches[0].name || '');
  }
  const text = parts.join(' ').replace(/[#*`>\-\[\]]/g, '').replace(/\n+/g, ' ').trim();
  return text.length > 100 ? text.slice(0, 100) + '...' : text;
}

function ResourceCard({ item, compact, onPreview }: { item: ApiResource; compact?: boolean; onPreview: (r: ApiResource) => void }) {
  const typeInfo = TYPE_MAP[item.resource_type] || { icon: FileText, color: 'text-white/40', label: '资源' };
  const Icon = typeInfo.icon;
  const preview = compact ? extractPreview(item.content_data, item.resource_type) : '';
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} onClick={() => onPreview(item)} className={`group rounded-xl bg-[var(--panel)] border border-white/[0.05] hover:border-purple-500/20 cursor-pointer transition-all ${compact ? 'p-5' : 'p-4'}`}>
      <div className="flex items-center gap-2.5 mb-3">
        <div className={`rounded-lg bg-white/[0.04] flex items-center justify-center ${compact ? 'w-10 h-10' : 'w-9 h-9'}`}><Icon className={`${compact ? 'w-5 h-5' : 'w-4 h-4'} ${typeInfo.color}`} /></div>
        <div className="flex-1 min-w-0">
          <span className="text-[11px] text-white/20">{typeInfo.label}</span>
          {compact && <span className="text-[11px] text-white/15 ml-2">{formatTimeAgo(item.created_at)}</span>}
        </div>
      </div>
      <div className={`text-white font-medium mb-1.5 ${compact ? 'text-sm truncate' : 'text-sm truncate'}`}>{item.title}</div>
      {compact && preview && (
        <p className="text-xs text-white/30 leading-relaxed line-clamp-2 mb-2">{preview}</p>
      )}
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-white/20 truncate max-w-[60%]">{item.subject}{item.topic ? ` · ${item.topic}` : ''}</span>
        {!compact && <span className="text-[11px] text-white/15">{formatTimeAgo(item.created_at)}</span>}
      </div>
    </motion.div>
  );
}

function RecentGeneratedList({ resources, onPreview, compact }: { resources: ApiResource[]; onPreview: (r: ApiResource) => void; compact?: boolean }) {
  if (resources.length === 0) {
    return (
      <div>
        <h2 className="text-lg font-semibold text-white mb-4">最近生成</h2>
        <div className="p-8 rounded-xl bg-[var(--panel)] border border-white/[0.05] text-center">
          <Sparkles className="w-8 h-8 text-white/15 mx-auto mb-3" />
          <p className="text-sm text-white/25">还没有生成过资源</p>
        </div>
      </div>
    );
  }

  const enableAutoScroll = resources.length >= 6;
  const duration = Math.max(15, resources.length * 3);

  const renderGrid = (items: ApiResource[], keyPrefix: string) => (
    <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-3'} gap-3`}>
      {items.map((item, i) => (
        <ResourceCard key={`${keyPrefix}-${item.id}`} item={item} compact={compact} onPreview={onPreview} />
      ))}
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-white">最近生成</h2>
        <span className="text-xs text-white/20">{resources.length} 个资源</span>
      </div>
      {enableAutoScroll ? (
        <div className="auto-scroll-container" style={{ maxHeight: 'calc(100vh - 500px)' }}>
          <div className="auto-scroll-content" style={{ '--scroll-duration': `${duration}s` } as React.CSSProperties}>
            {renderGrid(resources, 'a')}
            {renderGrid(resources, 'b')}
          </div>
        </div>
      ) : (
        renderGrid(resources, 'c')
      )}
    </div>
  );
}

function SuggestionAutoScroll({ items, dueDisplay, compact, categoryConfig, actionModuleMap, subjectColors, defaultColor, onNavigateModule, onStartReview }: {
  items: Recommendation[];
  dueDisplay: any[];
  compact?: boolean;
  categoryConfig: Record<string, any>;
  actionModuleMap: Record<string, ModuleType>;
  subjectColors: Record<string, any>;
  defaultColor: any;
  onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void;
  onStartReview?: () => void;
}) {
  const totalItems = items.length + dueDisplay.length;
  const enableAutoScroll = totalItems >= 4;
  const duration = Math.max(12, totalItems * 4);

  const renderContent = (keyPrefix: string) => (
    <>
      {items.length > 0 && (
        <div className={`${compact ? 'space-y-2.5' : 'grid grid-cols-4 gap-3'} ${dueDisplay.length > 0 ? 'mb-4' : ''}`}>
          {items.map((item, i) => {
            const cat = categoryConfig[item.category || ''] || { icon: Lightbulb, color: 'text-white/50', bgColor: 'bg-white/[0.04]', borderColor: 'border-white/[0.08]', label: '建议' };
            const Icon = cat.icon;
            const targetModule = actionModuleMap[item.action || ''] || 'tutor';
            const isPathStep = item.category === 'path_step';
            const isPathInfo = isPathStep && item.type === 'path_info';
            return (
              <motion.div
                key={`${keyPrefix}-rec-${i}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.25 }}
                onClick={() => onNavigateModule(targetModule, { topic: item.topic, autoPlan: false })}
                className={`group p-3 rounded-xl border cursor-pointer hover:scale-[1.01] transition-all ${cat.borderColor} ${cat.bgColor}`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <div className={`w-6 h-6 rounded-lg ${cat.bgColor} flex items-center justify-center`}>
                    {isPathInfo ? (
                      <Router className={`w-3 h-3 ${cat.color}`} />
                    ) : isPathStep ? (
                      <span className={`text-[10px] font-bold ${cat.color}`}>{item.resource_type || '·'}</span>
                    ) : (
                      <Icon className={`w-3 h-3 ${cat.color}`} />
                    )}
                  </div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${cat.bgColor} ${cat.color} font-medium`}>{isPathInfo ? '学习路径' : cat.label}</span>
                  {isPathStep && !isPathInfo && item.detail && <span className="text-[10px] text-white/20 ml-auto">{item.detail}</span>}
                </div>
                <div className="text-[13px] text-white/80 group-hover:text-white transition-colors font-medium mb-1 truncate">{item.topic}</div>
                <div className="text-[11px] text-white/30 leading-relaxed line-clamp-2">{item.reason}</div>
                {!isPathStep && item.detail && <div className="text-[10px] text-white/15 mt-1 line-clamp-1">{item.detail}</div>}
              </motion.div>
            );
          })}
        </div>
      )}
      {dueDisplay.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {dueDisplay.map((note, i) => {
            const colors = subjectColors[note.subject] || defaultColor;
            return (
              <motion.div
                key={`${keyPrefix}-due-${note.id || i}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.25 }}
                onClick={onStartReview}
                className={`group p-3 rounded-xl border cursor-pointer hover:scale-[1.01] transition-all ${colors.border} ${colors.bg}`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${colors.bg} ${colors.text} font-medium`}>{note.subject || '未知'}</span>
                  {note.chapter && <span className="text-[10px] text-white/20 truncate">{note.chapter}</span>}
                  <span className="text-[10px] text-white/15 ml-auto">复习 {note.review_count || 0} 次</span>
                </div>
                <div className="text-[13px] text-white/80 group-hover:text-white transition-colors font-medium mb-1 line-clamp-2">{note.question || '未知题目'}</div>
                {note.error_reason && (
                  <div className="text-[10px] text-white/25 line-clamp-1">错因：{note.error_reason}</div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </>
  );

  if (enableAutoScroll) {
    return (
      <div className="auto-scroll-container" style={{ maxHeight: '280px' }}>
        <div className="auto-scroll-content" style={{ '--scroll-duration': `${duration}s` } as React.CSSProperties}>
          {renderContent('a')}
          {renderContent('b')}
        </div>
      </div>
    );
  }

  return <>{renderContent('c')}</>;
}

function SuggestionCard({ recommendations, onNavigateModule, compact, dueNotes, onStartReview }: { recommendations: Recommendation[]; onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void; compact?: boolean; dueNotes?: any[]; onStartReview?: () => void }) {
  const categoryConfig: Record<string, { icon: typeof Lightbulb; color: string; bgColor: string; borderColor: string; label: string }> = {
    weakness:   { icon: Zap, color: 'text-red-400', bgColor: 'bg-red-500/10', borderColor: 'border-red-500/20', label: '薄弱' },
    review:     { icon: Clock, color: 'text-amber-400', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/20', label: '复习' },
    planning:   { icon: Target, color: 'text-blue-400', bgColor: 'bg-blue-500/10', borderColor: 'border-blue-500/20', label: '规划' },
    strategy:   { icon: Brain, color: 'text-purple-400', bgColor: 'bg-purple-500/10', borderColor: 'border-purple-500/20', label: '策略' },
    path_step:  { icon: Router, color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/20', label: '路径' },
  };

  const actionModuleMap: Record<string, ModuleType> = {
    tutor: 'tutor', review: 'tutor', resources: 'resources', plan: 'path', assessment: 'assessment', path_step: 'path',
  };

  const items = recommendations
    .sort((a, b) => (b.priority || 0) - (a.priority || 0))
    .slice(0, 8);

  const dueDisplay = (dueNotes && dueNotes.length > 0) ? dueNotes.slice(0, 4) : [];

  const subjectColors: Record<string, { bg: string; text: string; border: string }> = {
    '数学': { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
    '英语': { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20' },
    '物理': { bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/20' },
    '化学': { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20' },
    '生物': { bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20' },
  };
  const defaultColor = { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20' };

  return (
    <div className="p-5 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-4 h-4 text-amber-400" />
        <h3 className="text-sm font-semibold text-white">今日建议</h3>
        {dueDisplay.length > 0 && (
          <button onClick={onStartReview} className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors ml-auto">
            错题复习 {dueNotes!.length} 道
          </button>
        )}
        {!dueDisplay.length && <span className="text-[10px] text-white/20 ml-auto">AI 学习规划师</span>}
      </div>
      {items.length === 0 && dueDisplay.length === 0 ? (
        <p className="text-xs text-white/25 text-center py-6">暂无建议，多使用系统后会自动生成</p>
      ) : (
        <SuggestionAutoScroll items={items} dueDisplay={dueDisplay} compact={compact} categoryConfig={categoryConfig} actionModuleMap={actionModuleMap} subjectColors={subjectColors} defaultColor={defaultColor} onNavigateModule={onNavigateModule} onStartReview={onStartReview} />
      )}
    </div>
  );
}

function QuickStartCard({ onNavigateModule }: { onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void }) {
  const router = useRouter();
  const quickItems = [
    { label: 'AI 问答', desc: '多轮对话 · 知识库增强答疑', icon: Lightbulb, moduleId: 'tutor' as ModuleType },
    { label: '学习资源', desc: '7 种资源类型一键生成', icon: Brain, moduleId: 'resources' as ModuleType },
    { label: '学习路径', desc: '自动规划最优学习计划', icon: Router, moduleId: 'path' as ModuleType },
    { label: '学习画像', desc: '9 维度动态能力画像', icon: BarChart3, moduleId: 'profile' as ModuleType },
    { label: '在线做题', desc: '自适应出题 · 错题重练', icon: CheckSquare, moduleId: 'quiz' as ModuleType },
    { label: '学情分析', desc: '数据统计与趋势图表', icon: PieChart, moduleId: 'analytics' as ModuleType },
    { label: '学习小组', desc: '智能体协同动态', icon: Users, moduleId: 'collaboration' as ModuleType },
    { label: '知识库', desc: '文档上传 · 混合检索', icon: Database, moduleId: 'rag' as ModuleType },
    { label: '沉浸式课堂', desc: 'AI 师生 · 白板 · 互动模拟', icon: PlayCircle, href: '/classroom' },
    { label: 'PBL 项目学习', desc: '里程碑推进 · AI 导师陪跑', icon: FlaskConical, href: '/pbl' },
    { label: '班级考试', desc: '加入班级 · 在线作答 · 定时交卷', icon: ClipboardList, href: '/exam' },
    { label: '随身采集', desc: '拍板书/讲义/错题 · AI 入知识库', icon: Camera, href: '/capture' },
  ];
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-3">
        <div className="tech-kicker">{'// MODULES'}</div>
        <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
        <div className="tech-mono text-[10px] tracking-[0.18em] text-[var(--ink-3)]">12 ONLINE</div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {quickItems.map((item, i) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.3 }}
              onClick={() => ('href' in item && item.href ? appNavigate(item.href) : onNavigateModule((item as { moduleId: ModuleType }).moduleId))}
              className="group text-left tech-card tech-card-hover overflow-hidden"
            >
              {/* 窗口标题栏 */}
              <div
                className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 border-b border-[var(--line)]"
                style={{ background: 'var(--panel-2)' }}
              >
                <span className="tech-mono text-[10px] tracking-[0.14em] text-[var(--accent)]">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="text-xs font-semibold text-[var(--ink)] tracking-wide flex-1 truncate">{item.label}</span>
                <span
                  className="w-1.5 h-1.5 rounded-full opacity-60 group-hover:opacity-100 transition-opacity"
                  style={{ background: 'var(--accent)', boxShadow: 'var(--glow)' }}
                />
              </div>
              {/* 内容 */}
              <div className="flex items-center gap-2.5 sm:gap-3 px-2.5 sm:px-3.5 py-2.5 sm:py-3">
                <div
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-sm border border-[var(--line)] flex items-center justify-center flex-shrink-0 text-[var(--accent)] group-hover:border-[var(--accent)] transition-colors"
                  style={{ background: 'var(--accent-soft)' }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[10px] sm:text-[11px] leading-snug text-[var(--ink-3)] group-hover:text-[var(--ink-2)] transition-colors">
                  {item.desc}
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function CollaborationFeed({ logs, onNavigateModule }: { logs: ActivityLog[]; onNavigateModule: (m: ModuleType, ctx?: NavigationContext) => void }) {
  const typeConfig: Record<string, { icon: typeof UserCheck; color: string; label: string; moduleId: ModuleType }> = {
    resource:          { icon: Brain, color: 'bg-cyan-500/15 text-cyan-400', label: '学习资源', moduleId: 'resources' },
    resource_generate: { icon: Brain, color: 'bg-cyan-500/15 text-cyan-400', label: '学习资源', moduleId: 'resources' },
    video_view:        { icon: Brain, color: 'bg-purple-500/15 text-purple-400', label: '视频学习', moduleId: 'resources' },
    book_view:         { icon: Brain, color: 'bg-blue-500/15 text-blue-400', label: '图书查阅', moduleId: 'resources' },
    path:              { icon: Router, color: 'bg-emerald-500/15 text-emerald-400', label: '学习路径', moduleId: 'path' },
    assess:            { icon: TrendingUp, color: 'bg-amber-500/15 text-amber-400', label: '学习画像', moduleId: 'profile' },
    assessment:        { icon: TrendingUp, color: 'bg-amber-500/15 text-amber-400', label: '学习画像', moduleId: 'profile' },
    tutor:             { icon: Lightbulb, color: 'bg-pink-500/15 text-pink-400', label: '智能辅导', moduleId: 'tutor' },
    tutor_query:       { icon: Lightbulb, color: 'bg-pink-500/15 text-pink-400', label: '智能辅导', moduleId: 'tutor' },
    quiz:              { icon: CheckSquare, color: 'bg-amber-500/15 text-amber-400', label: '在线做题', moduleId: 'quiz' },
    profile:           { icon: UserCheck, color: 'bg-purple-500/15 text-purple-400', label: '学习画像', moduleId: 'profile' },
    session:           { icon: Clock, color: 'bg-white/10 text-white/40', label: '页面浏览', moduleId: 'profile' },
  };

  if (logs.length === 0) {
    return (
      <div className="mb-5">
        <div className="flex items-center gap-2 mb-3">
          <Users className="w-4 h-4 text-purple-400" />
          <h3 className="text-sm font-semibold text-white">协同动态</h3>
        </div>
        <div className="p-4 rounded-xl bg-[var(--panel)] border border-white/[0.05] text-center">
          <Users className="w-6 h-6 text-white/15 mx-auto mb-2" />
          <p className="text-xs text-white/25">暂无活动记录</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-3">
        <Users className="w-4 h-4 text-purple-400" />
        <h3 className="text-sm font-semibold text-white">协同动态</h3>
      </div>
      <div className="space-y-2 max-h-[200px] overflow-y-auto">
        {logs.slice(0, 5).map((log, i) => {
          const config = typeConfig[log.type] || typeConfig.profile!;
          const Icon = config.icon;
          return (
            <motion.div key={log.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.2 }} onClick={() => onNavigateModule(config.moduleId)} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--panel)] border border-white/[0.04] hover:border-white/[0.08] cursor-pointer transition-colors">
              <div className={`w-7 h-7 rounded-md ${config.color} flex items-center justify-center flex-shrink-0`}><Icon className="w-3.5 h-3.5" /></div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-white/50 truncate">{log.action}</p>
                <p className="text-[10px] text-white/20">{formatTimeAgo(log.time)}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   错题复习卡片
   ═══════════════════════════════════════════ */

function DueReviewSection({ notes, onStartReview }: { notes: any[]; onStartReview: () => void }) {
  if (notes.length === 0) return null;

  const subjectColors: Record<string, { bg: string; text: string; border: string }> = {
    '数学': { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
    '英语': { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20' },
    '物理': { bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/20' },
    '化学': { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20' },
    '生物': { bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20' },
  };

  const defaultColor = { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20' };
  const displayNotes = notes.slice(0, 4);

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-white">错题复习</h3>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">{notes.length} 道</span>
        </div>
        <button onClick={onStartReview} className="text-[11px] px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors">
          全部复习
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {displayNotes.map((note, i) => {
          const colors = subjectColors[note.subject] || defaultColor;
          return (
            <motion.div
              key={note.id || i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.25 }}
              onClick={onStartReview}
              className={`group p-4 rounded-xl border cursor-pointer hover:scale-[1.01] transition-all ${colors.border} ${colors.bg}`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${colors.bg} ${colors.text} font-medium`}>{note.subject || '未知'}</span>
                {note.chapter && <span className="text-[10px] text-white/20 truncate">{note.chapter}</span>}
                <span className="text-[10px] text-white/15 ml-auto">复习 {note.review_count || 0} 次</span>
              </div>
              <div className="text-sm text-white/80 group-hover:text-white transition-colors font-medium mb-1.5 line-clamp-2">{note.question || '未知题目'}</div>
              {note.error_reason && (
                <div className="text-[11px] text-white/25 line-clamp-1">错因：{note.error_reason}</div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   主组件
   ═══════════════════════════════════════════ */

export default memo(function WorkSpaceSection({ onNavigateModule }: WorkSpaceSectionProps) {
  const router = useRouter();
  const [previewResource, setPreviewResource] = useState<ApiResource | null>(null);
  const [resources, setResources] = useState<ApiResource[]>([]);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [dueNotes, setDueNotes] = useState<any[]>([]);
  const [hasProfile, setHasProfile] = useState(true); // 默认true，加载后更新

  // 新用户引导检测（仅未完成引导时弹一次；跳过/完成后不再打扰）
  useEffect(() => {
    if (UserSession.isGuest()) return;
    const key = UserSession.userScopedKey('onboarding_done');
    // 注册后不打扰：默认跳过引导问卷
    if (false && !localStorage.getItem(key)) {
      setShowOnboarding(true);
    }
  }, []);

  const loadActivityLogs = useCallback(() => {
    if (localStorage.getItem('is_guest') === 'true') return;
    api.getActivityLogs(8).then((r: any) => {
      if (r?.success) {
        const actionMap: Record<string, string> = {
          login: '用户登录系统',
          resource_generate: '生成了学习资源',
          tutor_query: '解答了学习问题',
          assessment: '完成了学习评估',
          session: '页面浏览',
        };
        const logs = (r.data.logs || []).map((l: any) => {
          const meta = l.metadata || {};
          let action = meta.question || meta.topic || meta.grade || meta.title || actionMap[l.activity_type] || l.activity_type;
          if (meta.subject && meta.topic) action = `生成了「${meta.topic}」相关资源`;
          return {
            id: String(l.id),
            type: l.activity_type,
            action,
            detail: meta.subject || '',
            time: l.created_at,
          };
        }).filter((l: any) => l.type !== 'session');
        setActivityLogs(logs);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (localStorage.getItem('is_guest') === 'true') {
      setLoading(false);
      return;
    }
    // 快速接口决定首屏；AI 接口走大模型可能要几十秒到几分钟，放后台追加，
    // 否则 Promise.allSettled 会一直卡在「加载工作台数据...」进不去
    const loadAll = async () => {
      setLoading(true);
      try {
        const [resRes, profileRes, statsRes, dueRes] = await Promise.allSettled([
          api.getResources({ limit: 12 }),
          api.getProfile(),
          api.getDashboardStats(),
          api.getReviewDue(undefined, 50),
        ]);

        if (resRes.status === 'fulfilled' && (resRes.value as any)?.success) {
          setResources((resRes.value as any).data.resources || []);
        }
        if (profileRes.status === 'fulfilled' && (profileRes.value as any)?.success) {
          const pData = (profileRes.value as any).data;
          setProfile(pData?.profile || pData || null);
          setHasProfile(!!pData?.has_profile);
        }
        if (statsRes.status === 'fulfilled' && (statsRes.value as any)?.success) {
          setStats((statsRes.value as any).data || null);
        }
        if (dueRes.status === 'fulfilled' && (dueRes.value as any)?.success) {
          const dueData = (dueRes.value as any).data;
          setDueCount(dueData?.total_due || 0);
          setDueNotes(dueData?.due_notes || []);
        }
      } catch {}

      loadActivityLogs();
      setLoading(false);

      loadAiSuggestions();
    };

    // 学习建议 + 学习路径（会调 LLM）：逐个到达即合并展示，互不等待
    const loadAiSuggestions = () => {
      let recRaw: any[] | null = null;
      let pathRaw: any = null;

      const flush = () => {
        if (recRaw === null && pathRaw === null) return;
        const mapped: any[] = [];
        for (const r of recRaw || []) {
          mapped.push({
            topic: r.topic || r.name || '',
            reason: r.reason || '',
            resource_type: r.resource_type || r.type || '',
            priority: r.priority,
            type: r.type || '',
            category: r.category || '',
            action: r.action || '',
            detail: r.detail || '',
          });
        }
        const path = pathRaw;
        if (path?.steps?.length) {
          const goalName = path.goal || '学习路径';
          const pathSteps = path.steps.slice(0, 3).map((s: any, i: number) => ({
            topic: s.title || `步骤 ${s.step_number || i + 1}`,
            reason: s.description || '',
            resource_type: String(s.step_number || i + 1),
            priority: 0.55,
            type: 'path_step',
            category: 'path_step',
            action: 'path_step',
            detail: s.estimated_time || '',
          }));
          const pathHeader = {
            topic: goalName,
            reason: `共 ${path.total_steps || path.steps.length} 步 · ${path.estimated_duration || ''}`,
            resource_type: '',
            priority: 0.6,
            type: 'path_info',
            category: 'path_step',
            action: 'path_step',
            detail: '',
          };
          mapped.push(pathHeader, ...pathSteps);
        }
        setRecommendations(mapped);
      };

      api.getLearningRecommendations().then((r: any) => {
        recRaw = (r?.success && r.data?.recommendations) || [];
        flush();
      }).catch(() => { recRaw = []; flush(); });

      api.getAutoLearningPath().then((r: any) => {
        pathRaw = r?.data?.path || null;
        flush();
      }).catch(() => { pathRaw = null; flush(); });
    };

    loadAll();

    const onResUpdate = () => {
      if (localStorage.getItem('is_guest') === 'true') return;
      api.getResources({ limit: 12 }).then((r: any) => {
        if (r?.success) setResources(r.data.resources || []);
      }).catch(() => {});
      api.getDashboardStats().then((r: any) => {
        if (r?.success) setStats(r.data || null);
      }).catch(() => {});
    };
    window.addEventListener('resources-updated', onResUpdate);
    return () => window.removeEventListener('resources-updated', onResUpdate);
  }, [loadActivityLogs]);

  if (loading) {
    return (
      <div className="flex min-h-screen bg-[var(--bg)] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
          <span className="text-sm text-white/30">加载工作台数据...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden relative" style={{ background: 'var(--bg)' }}>
      <DashboardBackground />
      <main className="flex-1 overflow-y-auto h-screen relative z-10" data-workspace-scroll>
        <div className="px-4 sm:px-8 pt-5 sm:pt-7 pb-8 max-w-[1200px] mx-auto">
          <Header profile={profile} stats={stats} />
          <QuickStartCard onNavigateModule={onNavigateModule} />

          <div className="flex flex-col lg:flex-row gap-5 lg:gap-6 mt-5" style={{ minHeight: 'auto' }}>
            <div className="flex-1 lg:flex-[7] min-w-0 flex flex-col gap-5">
              <SuggestionCard recommendations={recommendations} onNavigateModule={onNavigateModule} dueNotes={dueNotes} onStartReview={() => router.push('/dashboard?module=quiz&mode=review', { scroll: false })} />
              <div className="flex-1 min-h-0">
                <RecentGeneratedList resources={resources} onPreview={setPreviewResource} />
              </div>
            </div>
            <div className="w-full lg:flex-[3] min-w-0 flex flex-col gap-5">
              <LatestAssessmentCard onNavigateModule={onNavigateModule} />
              <DashboardRadarChart profile={profile} />
            </div>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {previewResource && <ResourcePreview resource={previewResource} onClose={() => setPreviewResource(null)} />}
      </AnimatePresence>

      {/* 新用户引导 + 画像评估强制拦截 */}
      <AnimatePresence>
        {showOnboarding && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md"
            style={{ pointerEvents: 'all' }}>
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[var(--panel)] border border-white/[0.08] rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center mx-auto mb-4">
                  <GraduationCap className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-xl font-bold text-white mb-2">欢迎使用 AI 学习助手</h2>
                <p className="text-sm text-white/40">请先完成学习能力评估，AI 将为你生成个性化学习方案</p>
              </div>
              <div className="space-y-4 mb-6">
                {[
                  { step: '1', title: '学习能力评估', desc: '回答 15 道题，了解你的知识基础和学习风格', icon: Target },
                  { step: '2', title: '生成学习画像', desc: 'AI 根据评估结果生成 9 维度学习画像', icon: Brain },
                  { step: '3', title: '个性化学习', desc: '基于画像推荐学习路径、资源和练习题', icon: Sparkles },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.step}
                      className="flex items-center gap-4 p-3 rounded-xl bg-white/[0.03] border border-white/[0.05]">
                      <div className="w-10 h-10 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center flex-shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-white">{item.title}</div>
                        <div className="text-xs text-white/30">{item.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button onClick={() => {
                localStorage.setItem(UserSession.userScopedKey('onboarding_done'), '1');
                appNavigate('/assessment-quiz');
              }} className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-500 text-white font-semibold text-sm hover:from-purple-600 hover:to-violet-600 transition-all">
                开始评估
              </button>
              <button onClick={() => {
                localStorage.setItem(UserSession.userScopedKey('onboarding_done'), '1');
                setShowOnboarding(false);
              }} className="w-full py-2.5 rounded-xl border border-white/10 text-white/50 text-sm hover:text-white/80 hover:border-white/20 transition-all mt-2">
                暂不评估，稍后再说
              </button>
              <p className="text-center text-[11px] text-white/20 mt-3">完成后即可使用全部功能；此提示只出现一次</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});


