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
import WorkbenchSidebar from '@/components/layout/WorkbenchSidebar';

import MarkdownRenderer from '@/components/shared/MarkdownRenderer';
import api from '@/lib/api';
import UserSession from '@/lib/user-session';
import { getCurrentUiVersion } from '@/lib/ota-update';
import { appNavigate } from '@/lib/app-nav';

interface WorkSpaceSectionProps {
  onNavigateModule: (moduleId: ModuleType, ctx?: NavigationContext) => void;
  activeModule?: ModuleType | null;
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
    <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
      <div className="flex items-baseline justify-between mb-4">
        <div className="flex items-center gap-3">
          <h3 className="block-title">学习能力画像</h3>
          {aiScores && <span className="block-more">AI 评定</span>}
        </div>
        <button
          onClick={handleEvaluate}
          disabled={evaluating}
          className="btn-ghost px-4 py-1.5 text-[11px]"
        >
          {evaluating ? '评定中...' : 'AI 评定'}
        </button>
      </div>
      {/* 自绘 SVG 雷达图 —— 墨色单色（样图质感） */}
      <div className="w-full" style={{ height: 172 }}>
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
                  <polygon key={k} points={ring(R * k)} fill="none" stroke="rgba(26,24,20,0.18)" strokeWidth="1" />
                ))}
                {Array.from({ length: n }, (_, i) => {
                  const [x, y] = pt(i, R);
                  return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(26,24,20,0.14)" strokeWidth="1" />;
                })}
                <polygon points={poly} fill="rgba(26,24,20,0.12)" stroke="#1a1814" strokeWidth="1.5" />
                {data.map((d, i) => {
                  const [x, y] = pt(i, (Math.max(0, Math.min(5, (d.value ?? 0))) / 5) * R);
                  const [lx, ly] = pt(i, R + 18);
                  return (
                    <g key={d.dimension}>
                      <circle cx={x} cy={y} r="2.5" fill="#1a1814" />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="8"
                        fill="rgba(26,24,20,0.55)"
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
      {/* 维度 —— 紧凑三列 */}
      <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-1.5">
        {data.map(d => (
          <div key={d.dimension} className="flex items-baseline justify-between gap-2" style={{ borderTop: '1.4px dashed rgba(26,24,20,0.35)', paddingTop: 6 }}>
            <span className="text-[11px] text-[var(--ink-3)] truncate">{d.dimension}</span>
            <span className="text-[12px] font-bold text-[var(--ink)]">{d.value ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
});


/* ═══════════════════════════════════════════
   资源类型映射
   ═══════════════════════════════════════════ */

function Header({ profile, stats, onMenu }: { profile: ProfileData | null; stats: DashboardStats | null; onMenu?: () => void }) {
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
    <header className="mb-8">
      {/* 顶栏：字标 + 工具区 */}
      <div className="flex items-center justify-between gap-4 pb-5 mb-8" style={{ borderBottom: '1.5px solid var(--ink)' }}>
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onMenu}
            aria-label="打开菜单"
            className="lg:hidden flex flex-col items-center justify-center gap-[5px] w-10 h-10 rounded-full border-2 flex-shrink-0"
            style={{ borderColor: '#1a1814' }}
          >
            <span className="block w-[18px] h-[2.2px] rounded-full" style={{ background: '#1a1814' }} />
            <span className="block w-[18px] h-[2.2px] rounded-full" style={{ background: '#1a1814' }} />
            <span className="block w-[18px] h-[2.2px] rounded-full" style={{ background: '#1a1814' }} />
          </button>
          <div className="wordmark whitespace-nowrap flex-shrink-0">
            启智
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0 flex-wrap justify-end">

          <a
            onClick={() => appNavigate('/settings/models')}
            role="button"
            title="设置"
            className="flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs tracking-[0.12em] transition-colors duration-200"
            style={{ borderColor: 'rgba(26,24,20,0.32)', color: 'var(--ink-2)', cursor: 'pointer' }}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">设置</span>
          </a>
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-full border"
            style={{ borderColor: 'rgba(26,24,20,0.32)' }}
          >
            <User className="w-3.5 h-3.5" />
            <span className="text-xs tracking-[0.06em] text-[var(--ink-2)] max-w-[72px] sm:max-w-[96px] truncate">{username}</span>
          </div>
          <button
            onClick={() => {
              UserSession.clearSession();
              appNavigate('/');
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs tracking-[0.12em] transition-colors duration-200"
            style={{
              borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
              color: 'var(--danger)',
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">退出</span>
          </button>
        </div>
      </div>

      {/* 页头：kicker + 衬线大标题 */}
      <div className="min-w-0 flex-1">
        <div className="page-kicker">
          {`// ${new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', weekday: 'short' })} · WORKSPACE · UI ${getCurrentUiVersion()}`}
        </div>
        <h1 className="page-title mb-3">{greeting}，{username}</h1>
        <p className="text-sm text-[var(--ink-2)] mb-6">{weak ? `上次你在「${weak}」这里停下的，继续吧？` : '准备好开始今天的学习了吗？'}</p>
        {/* 学习数据状态条 */}
        <div className="inline-flex items-stretch border overflow-hidden" style={{ borderColor: 'rgba(26,24,20,0.32)', borderRadius: 10 }}>
          {[
            { label: 'DAYS', value: String(loginDays), unit: '天' },
            { label: 'TODAY', value: fmt(sessionMinutes), unit: '' },
            { label: 'TOTAL', value: fmt(totalMinutes + sessionMinutes), unit: '' },
          ].map(({ label, value, unit }) => (
            <div key={label} className="px-4 py-2.5 border-l first:border-l-0" style={{ borderColor: 'rgba(26,24,20,0.22)' }}>
              <div className="stat-label" style={{ marginBottom: 6 }}>{label}</div>
              <div className="text-lg font-bold tracking-tight text-[var(--ink)] leading-none">
                {value}<span className="text-[11px] font-normal opacity-45 ml-0.5">{unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </header>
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
      <div>
        <h2 className="block-title mb-5">学习评估</h2>
        <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--ink-3)]" />
        </div>
      </div>
    );
  }

  if (!data?.has_data) {
    return (
      <div>
        <h2 className="block-title mb-5">学习评估</h2>
        <div className="p-8 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
          <div className="stat-label">STATUS</div>
          <div className="stat-value mb-2">暂无数据</div>
          <p className="text-sm text-[var(--ink-3)] mb-6">添加课程表、成绩或进行问答后自动生成评估</p>
          <button onClick={() => onNavigateModule('profile')} className="btn-ghost px-6 py-2.5 text-[13px]">
            去添加数据
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between mb-5">
        <h2 className="block-title">学习评估</h2>
        <span className="block-more">实时更新</span>
      </div>

      <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
        {/* 等级 + 分数 —— 样图数字排版 */}
        <div className="flex items-end gap-8 mb-6">
          <div>
            <div className="stat-label">GRADE</div>
            <div className="stat-value">{grade || '—'}</div>
          </div>
          <div>
            <div className="stat-label">SCORE</div>
            <div className="stat-value">{data.avg_score}<span>/5.0</span></div>
          </div>
        </div>
        <div className="stat-delta mb-6">
          {data.stats.qa_count} 次问答 · {data.stats.course_count} 门课程 · {data.stats.grade_count} 条成绩 · {data.stats.error_count} 道错题
        </div>

        {/* 维度 —— 虚线表格行 */}
        <div className="mb-5">
          {Object.entries(data.dimensions).map(([key, val]) => (
            <div key={key} className="flex items-center py-2.5" style={{ borderTop: '1.4px dashed rgba(26,24,20,0.35)' }}>
              <span className="text-[13px] text-[var(--ink-2)] flex-1">{dimLabels[key] || key}</span>
              <div className="w-28 h-[5px] mx-4 overflow-hidden rounded-full" style={{ background: 'rgba(26,24,20,0.1)' }}>
                <div className="h-full rounded-full" style={{ width: `${(Number(val) / 5) * 100}%`, background: '#1a1814' }} />
              </div>
              <span className="text-[13px] font-bold text-[var(--ink)] w-6 text-right">{val}</span>
            </div>
          ))}
        </div>

        {/* 薄弱 —— 描边胶囊 */}
        {data.weak_points.length > 0 && (
          <div className="flex items-center gap-2 mb-4">
            <span className="stat-label" style={{ marginBottom: 0 }}>WEAK</span>
            {data.weak_points.map((wp, i) => (
              <span key={i} className="inline-block px-3 py-1 rounded-full text-[11px]" style={{ border: '1.3px solid rgba(26,24,20,0.45)', color: 'var(--ink)' }}>{wp}</span>
            ))}
          </div>
        )}

        <p className="text-[13px] text-[var(--ink-3)] leading-relaxed">{data.summary}</p>
      </div>
    </div>
  );
}

export default memo(function WorkSpaceSection({ onNavigateModule, activeModule }: WorkSpaceSectionProps) {
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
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
      <WorkbenchSidebar activeModule={activeModule} onNavigateModule={onNavigateModule} open={navOpen} onClose={() => setNavOpen(false)} />
      <main className="flex-1 overflow-y-auto h-screen relative z-10" data-workspace-scroll>
        <div className="px-4 sm:px-8 pt-5 sm:pt-7 pb-8 w-full">
          <Header profile={profile} stats={stats} onMenu={() => setNavOpen((v) => !v)} />

          {/* 学习仪表盘 —— 只放学习评估 */}
          <div className="flex flex-col lg:flex-row gap-5 lg:gap-6 mt-5" style={{ minHeight: 'auto' }}>
            <div className="flex-1 min-w-0 flex flex-col gap-5">
              <LatestAssessmentCard onNavigateModule={onNavigateModule} />
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-5">
              <DashboardRadarChart profile={profile} />
            </div>
          </div>
        </div>
      </main>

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

