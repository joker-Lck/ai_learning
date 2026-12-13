'use client';

import { appNavigate } from '@/lib/app-nav';

/**
 * 沉浸式互动课堂 — /classroom 独立路由
 * 左侧大舞台（16:9）+ 右侧聊天栏 + 底部场景时间轴与播放控制
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChatPanel from '@/components/classroom/ChatPanel';
import SetupForm, { type GenerateParams } from '@/components/classroom/SetupForm';
import ExportPanel from '@/components/classroom/ExportPanel';
import Stage from '@/components/classroom/Stage';
import Timeline from '@/components/classroom/Timeline';
import classroomApi, {
  type ChatMsg,
  type ClassroomScene,
  type ClassroomSession,
} from '@/lib/classroom-api';

type Phase = 'setup' | 'generating' | 'classroom';

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/** 当前场景需要依次露出的对话（discussion/roundtable） */
function buildSceneLines(scene: ClassroomScene | undefined, sceneIdx: number): ChatMsg[] {
  if (!scene) return [];
  const out: ChatMsg[] = [];
  const mk = (i: number, speaker: string, avatar: string, text: string, role: ChatMsg['role'], persona?: string, question?: string): ChatMsg => ({
    id: `s${sceneIdx}-l${i}`,
    speaker, avatar, text, role, persona, question, ts: Date.now(),
  });
  if (scene.type === 'discussion') {
    out.push(mk(0, 'AI教师', '🎓', scene.teacher_line || '我们来讨论一下。', 'teacher'));
    (scene.lines || []).forEach((ln, i) => {
      out.push(mk(i + 1, ln.speaker, ln.avatar || '同', ln.text, 'student', ln.persona, ln.question));
    });
  } else if (scene.type === 'roundtable') {
    (scene.turns || []).forEach((t, i) => {
      const isTeacher = t.speaker.includes('老师') || t.speaker.includes('教师');
      out.push(mk(i, t.speaker, isTeacher ? '🎓' : '💬', t.text, isTeacher ? 'teacher' : 'student'));
    });
  }
  return out;
}

export default function ClassroomPage() {
  // ── 会话状态 ──
  const [phase, setPhase] = useState<Phase>('setup');
  const [session, setSession] = useState<ClassroomSession | null>(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<Array<Omit<ClassroomSession, 'scenes'>>>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // ── 播放状态 ──
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [revealCount, setRevealCount] = useState(0);
  const [chatFeed, setChatFeed] = useState<ChatMsg[]>([]);
  const [asking, setAsking] = useState(false);
  const [audioOn, setAudioOn] = useState(() => {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem('pref_classroom_audio') !== '0';
  });
  const [chatCollapsed, setChatCollapsed] = useState(false);

  const cursorRef = useRef(0);
  const playingRef = useRef(false);
  const revealRef = useRef(0);
  const linesRef = useRef<ChatMsg[]>([]);
  const chatCountRef = useRef<Record<number, number>>({});
  const streamRef = useRef<AbortController | null>(null);
  const streamFailedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const narrationKeyRef = useRef('');

  useEffect(() => { cursorRef.current = cursor; }, [cursor]);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setChatCollapsed(true);
  }, []);

  // ── 历史会话 ──
  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    const resp = await classroomApi.listSessions();
    if (resp.success && resp.data) setHistory(resp.data.sessions || []);
    setLoadingHistory(false);
  }, []);
  useEffect(() => {
    if (phase === 'setup') loadHistory();
  }, [phase, loadHistory]);

  // ── 对话露出（幂等：只按序补齐到 n）──
  const revealTo = useCallback((n: number) => {
    const lines = linesRef.current;
    const from = revealRef.current;
    if (n <= from) return;
    const add = lines.slice(from, n);
    if (!add.length) return;
    revealRef.current = n;
    setRevealCount(n);
    setChatFeed((f) => [...f, ...add]);
  }, []);

  // ── SSE 播放流 ──
  const startStream = useCallback((from: number) => {
    streamRef.current?.abort();
    streamFailedRef.current = false;
    if (!session) return;
    streamRef.current = classroomApi.playSession(session.id, from, {
      onEvent: (event, data) => {
        const idx = Number(data.scene_idx ?? -1);
        if (event === 'chat' && idx === cursorRef.current && playingRef.current) {
          const n = (chatCountRef.current[idx] || 0) + 1;
          chatCountRef.current[idx] = n;
          revealTo(n);
        }
      },
      onError: () => {
        streamFailedRef.current = true;
      },
    });
  }, [session, revealTo]);

  useEffect(() => () => {
    streamRef.current?.abort();
    audioRef.current?.pause();
  }, []);

  // ── 场景切换：重置露出、投递旁白 ──
  useEffect(() => {
    const scene = session?.scenes[cursor];
    const lines = buildSceneLines(scene, cursor);
    linesRef.current = lines;
    revealRef.current = 0;
    setRevealCount(0);
    const key = `${session?.id ?? 0}-${cursor}`;
    if (scene?.narration && narrationKeyRef.current !== key) {
      narrationKeyRef.current = key;
      setChatFeed((f) => [...f, {
        id: `s${cursor}-narration`,
        speaker: 'AI教师', avatar: '🎓', role: 'teacher',
        text: scene.narration, ts: Date.now(),
      }]);
    }
  }, [cursor, session]);

  // ── 本地逐步露出（SSE 未加速时的兜底/常规节奏）──
  useEffect(() => {
    if (!playing || !session) return;
    const lines = linesRef.current;
    if (revealRef.current >= lines.length) return;
    const t = setTimeout(() => revealTo(revealRef.current + 1), revealRef.current === 0 ? 800 : 1500);
    return () => clearTimeout(t);
  }, [playing, revealCount, cursor, session, revealTo]);

  // ── 自动推进（quiz/interactive 等待用户）──
  const goNext = useCallback(() => {
    if (!session) return;
    const total = session.scenes.length;
    if (cursorRef.current + 1 >= total) {
      setPlaying(false);
      return;
    }
    setCursor(cursorRef.current + 1);
    startStream(cursorRef.current + 1);
  }, [session, startStream]);

  useEffect(() => {
    if (!playing || !session) return;
    const scene = session.scenes[cursor];
    if (!scene) {
      setPlaying(false);
      return;
    }
    if (scene.type === 'quiz' || scene.type === 'interactive') return;
    const isChatScene = scene.type === 'discussion' || scene.type === 'roundtable';
    if (isChatScene && revealRef.current < linesRef.current.length) return;
    const holdMs = isChatScene ? 2200 : clamp(((scene.duration_sec || 60) * 1000) / speed, 6000, 30000);
    const t = setTimeout(() => goNext(), holdMs);
    return () => clearTimeout(t);
  }, [playing, cursor, session, revealCount, speed, goNext]);

  // ── 教师旁白音频（TTS 缓存端点；失败静音降级）──
  useEffect(() => {
    let cancelled = false;
    if (!audioOn || !session || phase !== 'classroom') return;
    const scene = session.scenes[cursor];
    if (!scene?.narration) return;
    classroomApi.fetchAudio(session.id, cursor).then((blob) => {
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current?.pause();
      audioRef.current = audio;
      audio.play().catch(() => { /* 自动播放被拦截则静默 */ });
    });
    return () => {
      cancelled = true;
      audioRef.current?.pause();
    };
  }, [cursor, audioOn, session, phase]);

  // ── 生成课堂 ──
  const handleGenerate = async (params: GenerateParams) => {
    setPhase('generating');
    setError('');
    const resp = await classroomApi.generate(params);
    if (!resp.success || !resp.data) {
      setError(resp.message || '生成失败，请重试');
      setPhase('setup');
      return;
    }
    const d = resp.data as {
      id: number; title?: string; scenes?: ClassroomScene[];
      script?: { title?: string; subject?: string; topic?: string; mode?: string; scenes?: ClassroomScene[] };
    };
    const script = d.script || {};
    setSession({
      id: d.id,
      user_id: 0,
      title: d.title || script.title || params.topic,
      subject: script.subject || params.subject,
      topic: script.topic || params.topic,
      mode: script.mode || params.mode,
      status: 'ready',
      scenes: d.scenes || script.scenes || [],
    });
    setCursor(0);
    setChatFeed([]);
    chatCountRef.current = {};
    narrationKeyRef.current = '';
    setPlaying(true);
    setPhase('classroom');
  };

  // ── 载入历史课堂 ──
  const handleLoad = async (id: number) => {
    setError('');
    const resp = await classroomApi.getSession(id);
    if (!resp.success || !resp.data) {
      setError(resp.message || '载入失败');
      return;
    }
    setSession(resp.data);
    setCursor(0);
    setChatFeed([]);
    chatCountRef.current = {};
    narrationKeyRef.current = '';
    setPlaying(true);
    setPhase('classroom');
  };

  // 进入课堂后连接播放流
  useEffect(() => {
    if (phase === 'classroom' && session) {
      startStream(0);
      return () => streamRef.current?.abort();
    }
  }, [phase, session, startStream]);

  // ── 控制 ──
  const handlePlay = () => {
    setPlaying(true);
    if (streamFailedRef.current) startStream(cursorRef.current);
  };
  const handlePause = () => setPlaying(false);
  const handlePrev = () => {
    const t = Math.max(0, cursorRef.current - 1);
    setCursor(t);
    startStream(t);
  };
  const handleSeek = (i: number) => {
    setCursor(i);
    startStream(i);
  };
  const handleReplay = () => {
    setChatFeed([]);
    chatCountRef.current = {};
    narrationKeyRef.current = '';
    setCursor(0);
    setPlaying(true);
    startStream(0);
  };
  const handleContinue = () => goNext();

  // ── 课堂提问 ──
  const handleAsk = async (question: string) => {
    if (!session || asking) return;
    setChatFeed((f) => [...f, {
      id: `u-${Date.now()}`, speaker: '我', avatar: '🙋', role: 'user',
      text: question, ts: Date.now(),
    }]);
    setAsking(true);
    const resp = await classroomApi.ask(session.id, question, cursorRef.current);
    setAsking(false);
    const answer = resp.success && resp.data
      ? resp.data.answer
      : (resp.message || '抱歉，我暂时没有回答上来，我们课后再讨论。');
    setChatFeed((f) => [...f, {
      id: `a-${Date.now()}`, speaker: 'AI教师', avatar: '🎓', role: 'teacher',
      text: answer, ts: Date.now(),
    }]);
  };

  const scene: ClassroomScene | undefined = session?.scenes[cursor];

  const narrationText = useMemo(() => scene?.narration || '', [scene]);

  // ═══════════ 渲染 ═══════════
  if (phase === 'setup' || phase === 'generating') {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <div className="px-4 sm:px-6 pt-4">
          <a
            onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.04] text-white/70 text-sm hover:text-white hover:border-amber-400/40 transition-colors"
          >
            ← 返回工作台
          </a>
        </div>
        <SetupForm
          onGenerate={handleGenerate}
          onLoad={handleLoad}
          generating={phase === 'generating'}
          history={history}
          loadingHistory={loadingHistory}
          error={error}
        />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[var(--bg)] overflow-hidden">
      {/* 顶栏 */}
      <header className="shrink-0 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              streamRef.current?.abort();
              setPlaying(false);
              setPhase('setup');
            }}
            className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-white/60 text-sm hover:text-white hover:border-amber-400/30 transition-colors shrink-0"
          >
            ← 返回
          </button>
          <a
            onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
            className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-white/60 text-sm hover:text-white hover:border-amber-400/30 transition-colors shrink-0"
          >
            工作台
          </a>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-white truncate">{session?.title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-white/40">
              <span className="px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300/80">{session?.subject}</span>
              <span className="truncate">{session?.topic}</span>
              <span className="px-1.5 py-0.5 rounded bg-white/[0.06]">
                {session?.mode === 'deep_interactive' ? '深度互动' : '标准互动'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {session?.id ? (
            <ExportPanel sessionId={session.id} title={session.title || '课堂课件'} />
          ) : null}
          <button
            onClick={() => setAudioOn((a) => !a)}
            className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
              audioOn
                ? 'bg-amber-400/15 border-amber-400/30 text-amber-200'
                : 'bg-white/[0.05] border-white/10 text-white/50'
            }`}
          >
            {audioOn ? '🔊 旁白朗读' : '🔇 静音'}
          </button>
          <button
            onClick={() => setChatCollapsed((c) => !c)}
            className="lg:hidden px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-white/60 text-xs"
          >
            💬
          </button>
        </div>
      </header>

      {/* 主体 */}
      <main className="flex-1 min-h-0 flex gap-3 p-3 sm:p-4">
        {/* 舞台 + 时间轴 */}
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <div className="relative w-full flex-1 min-h-0 flex items-center justify-center">
            <div className="relative w-full aspect-video max-h-full">
              <Stage
                scene={scene}
                sceneIdx={cursor}
                revealCount={revealCount}
                playing={playing}
                narrationText={narrationText}
                narrationDone={false}
                audioOn={audioOn}
                onToggleAudio={() => setAudioOn((a) => !a)}
                onQuizAnswered={() => { /* 答题反馈由 QuizCard 内部呈现 */ }}
                onContinue={handleContinue}
              />
            </div>
          </div>
          <Timeline
            scenes={session?.scenes || []}
            cursor={cursor}
            playing={playing}
            speed={speed}
            onPlay={handlePlay}
            onPause={handlePause}
            onPrev={handlePrev}
            onNext={goNext}
            onReplay={handleReplay}
            onSeek={handleSeek}
            onSpeed={setSpeed}
          />
        </div>

        {/* 聊天栏 */}
        <div className={`${chatCollapsed ? 'hidden' : 'flex'} lg:flex flex-col w-full lg:w-[330px] xl:w-[370px] shrink-0 min-h-0`}>
          <ChatPanel
            messages={chatFeed}
            onAsk={handleAsk}
            asking={asking}
            collapsed={chatCollapsed}
            onToggle={() => setChatCollapsed((c) => !c)}
            className="h-full"
          />
        </div>
      </main>
    </div>
  );
}
