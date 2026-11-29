'use client';

/**
 * 大舞台（16:9）— 按场景类型渲染 + 教师旁白打字机
 */

import { useEffect, useState } from 'react';
import type { ClassroomScene } from '@/lib/classroom-api';
import QuizCard from './QuizCard';
import SimWidget from './SimWidget';
import Whiteboard from './Whiteboard';

interface Props {
  scene: ClassroomScene | undefined;
  sceneIdx: number;
  revealCount: number;
  playing: boolean;
  narrationText: string;
  narrationDone: boolean;
  audioOn: boolean;
  onToggleAudio: () => void;
  onQuizAnswered: (correct: boolean) => void;
  onContinue: () => void;
}

/* ── 旁白打字机 ── */
function NarrationBar({ text, done, audioOn, onToggleAudio }: {
  text: string; done: boolean; audioOn: boolean; onToggleAudio: () => void;
}) {
  const [shown, setShown] = useState('');

  useEffect(() => {
    setShown('');
    if (!text) return;
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setShown(text.slice(0, i));
      if (i >= text.length) clearInterval(timer);
    }, 28);
    return () => clearInterval(timer);
  }, [text]);

  return (
    <div className="absolute left-0 right-0 bottom-0 z-20 px-4 pb-3 pt-8 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none">
      <div className="flex items-end gap-3 max-w-4xl mx-auto pointer-events-auto">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-400 flex items-center justify-center text-[#2a1600] text-lg shadow-lg shrink-0">
          🎓
        </div>
        <div className="flex-1 min-w-0 px-4 py-2.5 rounded-2xl rounded-bl-md bg-black/45 backdrop-blur-md border border-white/10">
          <div className="text-[10px] text-amber-300/80 font-medium mb-0.5">AI 教师 · 旁白</div>
          <p className="text-sm text-white/90 leading-relaxed">
            {shown || (done ? text : '…')}
            {!done && shown.length < text.length && <span className="inline-block w-[2px] h-4 bg-amber-300 ml-0.5 align-middle animate-pulse" />}
          </p>
        </div>
        <button
          onClick={onToggleAudio}
          title={audioOn ? '关闭朗读' : '开启朗读'}
          className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
            audioOn
              ? 'bg-amber-400/25 border-amber-400/50 text-amber-200'
              : 'bg-white/[0.08] border-white/15 text-white/50 hover:text-white/80'
          }`}
        >
          {audioOn ? '🔊' : '🔇'}
        </button>
      </div>
    </div>
  );
}

/* ── slide：大标题 + 要点动画入场 ── */
function SlideView({ scene, revealCount }: { scene: ClassroomScene; revealCount: number }) {
  const bullets = scene.bullets || [];
  return (
    <div className="h-full flex flex-col items-center justify-center px-8 text-center">
      <div className="text-xs tracking-[0.35em] text-amber-300/70 mb-4">CHAPTER · 讲解</div>
      <h2 className="text-2xl sm:text-4xl font-bold text-white leading-tight max-w-3xl">
        {scene.title}
      </h2>
      <div className="w-16 h-1 bg-gradient-to-r from-amber-400 to-orange-400 rounded-full my-6" />
      <ul className="space-y-3 sm:space-y-4 max-w-2xl w-full">
        {bullets.map((b, i) => (
          <li
            key={i}
            className="flex items-start gap-3 text-left text-white/75 text-sm sm:text-base leading-relaxed opacity-0 animate-[fadeUp_.55s_ease_forwards]"
            style={{ animationDelay: `${0.15 + i * 0.22}s` }}
          >
            <span className="w-6 h-6 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs flex items-center justify-center shrink-0 mt-0.5">
              {i + 1}
            </span>
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes popIn {
          from { opacity: 0; transform: scale(0.86) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

/* ── discussion：教师引导 + 同学气泡依次弹出 ── */
function DiscussionView({ scene, revealCount }: { scene: ClassroomScene; revealCount: number }) {
  const lines = scene.lines || [];
  return (
    <div className="h-full overflow-y-auto px-5 sm:px-10 py-8">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-orange-400 flex items-center justify-center text-[#2a1600] text-lg shrink-0">
            🎓
          </div>
          <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-amber-400/[0.12] border border-amber-400/20 text-white/90 text-sm sm:text-base leading-relaxed">
            <div className="text-[10px] text-amber-300/80 mb-1">AI 教师</div>
            {scene.teacher_line}
          </div>
        </div>
        {lines.slice(0, Math.max(revealCount, 0)).map((ln, i) => (
          <div
            key={`${ln.speaker}-${i}`}
            className="flex items-start gap-3 opacity-0 animate-[popIn_.45s_ease_forwards]"
            style={{ animationDelay: '0.05s' }}
          >
            <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-lg shrink-0">
              {ln.avatar || '同'}
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-white/[0.06] border border-white/[0.09] text-white/80 text-sm sm:text-base leading-relaxed max-w-[80%]">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-semibold text-white/90">{ln.speaker}</span>
                {ln.persona && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/[0.07] text-white/40">{ln.persona}</span>
                )}
              </div>
              {ln.text}
              {ln.question && (
                <div className="mt-2 text-xs text-amber-200/80 border-t border-white/10 pt-2">❓ {ln.question}</div>
              )}
            </div>
          </div>
        ))}
        {revealCount < lines.length && (
          <div className="flex items-center gap-2 text-white/30 text-xs pl-12">
            <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: '0.15s' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: '0.3s' }} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ── roundtable：头像气泡依次弹出 ── */
function RoundtableView({ scene, revealCount }: { scene: ClassroomScene; revealCount: number }) {
  const turns = scene.turns || [];
  return (
    <div className="h-full overflow-y-auto px-5 sm:px-10 py-8">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6">
          <div className="text-xs tracking-[0.3em] text-fuchsia-300/70 mb-2">ROUNDTABLE · 圆桌辩论</div>
          <h3 className="text-lg sm:text-2xl font-semibold text-white">{scene.topic}</h3>
        </div>
        <div className="space-y-3.5">
          {turns.slice(0, Math.max(revealCount, 0)).map((t, i) => {
            const isTeacher = t.speaker.includes('老师') || t.speaker.includes('教师');
            return (
              <div
                key={i}
                className={`flex items-start gap-3 opacity-0 animate-[popIn_.5s_ease_forwards] ${isTeacher ? '' : 'sm:pl-10'}`}
                style={{ animationDelay: '0.05s' }}
              >
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center text-xl shrink-0 border ${
                    isTeacher
                      ? 'bg-gradient-to-br from-amber-400 to-orange-400 border-transparent text-[#2a1600]'
                      : 'bg-white/[0.07] border-white/15'
                  }`}
                >
                  {isTeacher ? '🎓' : i % 2 ? '💬' : '🗣️'}
                </div>
                <div
                  className={`px-4 py-3 rounded-2xl text-sm sm:text-base leading-relaxed max-w-[82%] ${
                    isTeacher
                      ? 'bg-amber-400/[0.12] border border-amber-400/20 text-white/90 rounded-tl-md'
                      : 'bg-white/[0.055] border border-white/[0.08] text-white/75 rounded-tl-md'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-white/85 mb-1">{t.speaker}</div>
                  {t.text}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function Stage({
  scene, sceneIdx, revealCount, playing,
  narrationText, narrationDone, audioOn, onToggleAudio,
  onQuizAnswered, onContinue,
}: Props) {
  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden glass">
      {/* 舞台主体 16:9 内容区 */}
      <div className="absolute inset-0">
        {!scene && (
          <div className="h-full flex items-center justify-center text-white/30 text-sm">等待开课…</div>
        )}
        {scene?.type === 'slide' && <SlideView scene={scene} revealCount={revealCount} />}
        {scene?.type === 'discussion' && <DiscussionView scene={scene} revealCount={revealCount} />}
        {scene?.type === 'roundtable' && <RoundtableView scene={scene} revealCount={revealCount} />}
        {scene?.type === 'quiz' && (
          <div className="h-full pt-4 pb-16 overflow-y-auto">
            <QuizCard
              question={scene.question || ''}
              options={scene.options || []}
              answer={scene.answer || 'A'}
              explanation={scene.explanation}
              sceneKey={sceneIdx}
              onAnswered={onQuizAnswered}
              onContinue={onContinue}
            />
          </div>
        )}
        {scene?.type === 'whiteboard' && (
          <div className="h-full pt-3 pb-20 px-4">
            <Whiteboard actions={scene.actions || []} caption={scene.caption} playing={playing} />
          </div>
        )}
        {scene?.type === 'interactive' && (
          <div className="h-full pt-3 pb-20 px-4 overflow-y-auto">
            {scene.widget ? <SimWidget widget={scene.widget} /> : <div className="text-white/30 p-6">无模拟器配置</div>}
          </div>
        )}
      </div>

      {/* 旁白打字机 */}
      <NarrationBar
        text={narrationText || scene?.narration || ''}
        done={narrationDone}
        audioOn={audioOn}
        onToggleAudio={onToggleAudio}
      />

      {/* 场景角标 */}
      <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur border border-white/10 text-[10px] text-white/60">
        场景 {sceneIdx + 1} · {scene?.type || '—'}
      </div>
    </div>
  );
}
