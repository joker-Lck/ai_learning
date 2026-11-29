'use client';

/**
 * 课堂聊天栏 — 教师 + 同学对话流 + 底部提问输入框
 */

import { useEffect, useRef, useState } from 'react';
import type { ChatMsg } from '@/lib/classroom-api';

interface Props {
  messages: ChatMsg[];
  onAsk: (question: string) => void;
  asking?: boolean;
  className?: string;
  onToggle?: () => void;
  collapsed?: boolean;
}

export default function ChatPanel({ messages, onAsk, asking, className = '', onToggle, collapsed }: Props) {
  const [input, setInput] = useState('');
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, asking]);

  const send = () => {
    const q = input.trim();
    if (!q || asking) return;
    onAsk(q);
    setInput('');
  };

  if (collapsed) {
    return (
      <button
        onClick={onToggle}
        className={`fixed lg:static right-3 bottom-24 z-30 lg:z-auto px-3 py-2 rounded-xl glass text-white/80 text-sm shadow-lg ${className}`}
      >
        💬 打开课堂讨论
      </button>
    );
  }

  return (
    <div className={`flex flex-col h-full min-h-0 glass rounded-2xl overflow-hidden ${className}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-sm font-medium text-white/85">课堂讨论区</span>
          <span className="text-[10px] text-white/35 px-1.5 py-0.5 rounded bg-white/[0.06]">{messages.length} 条</span>
        </div>
        {onToggle && (
          <button
            onClick={onToggle}
            className="text-white/40 hover:text-white/80 text-xs px-2 py-1 rounded hover:bg-white/[0.06]"
            title="收起"
          >
            收起 »
          </button>
        )}
      </div>

      <div ref={feedRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-white/25 text-sm py-10">
            课堂对话将在这里实时呈现<br />也可以随时向老师提问
          </div>
        )}
        {messages.map((m) => {
          const isUser = m.role === 'user';
          const isTeacher = m.role === 'teacher';
          return (
            <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex items-start gap-2 max-w-[88%] ${isUser ? 'flex-row-reverse' : ''}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0 ${
                    isTeacher
                      ? 'bg-gradient-to-br from-amber-400 to-orange-400 text-[#2a1600]'
                      : isUser
                        ? 'bg-purple-500/80 text-white'
                        : 'bg-white/10 text-white/80'
                  }`}
                  title={m.speaker}
                >
                  {m.avatar || (isUser ? '我' : '同')}
                </div>
                <div>
                  <div className={`flex items-baseline gap-2 mb-1 ${isUser ? 'justify-end' : ''}`}>
                    <span className={`text-[11px] font-medium ${isTeacher ? 'text-amber-300' : isUser ? 'text-purple-300' : 'text-white/60'}`}>
                      {m.speaker}
                    </span>
                    {m.persona && !isUser && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/[0.06] text-white/35">{m.persona}</span>
                    )}
                  </div>
                  <div
                    className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? 'bg-purple-500/85 text-white rounded-tr-md'
                        : isTeacher
                          ? 'bg-amber-400/[0.12] border border-amber-400/20 text-white/85 rounded-tl-md'
                          : 'bg-white/[0.05] border border-white/[0.07] text-white/70 rounded-tl-md'
                    }`}
                  >
                    {m.text}
                    {m.question && (
                      <div className="mt-1.5 text-[11px] text-white/45 border-t border-white/10 pt-1.5">
                        💬 追问：{m.question}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {asking && (
          <div className="flex items-center gap-2 text-white/40 text-xs pl-1">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" />
            AI 教师正在思考…
          </div>
        )}
      </div>

      <div className="p-3 border-t border-white/[0.07]">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="向老师提问…（Enter 发送）"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-white/25 focus:outline-none focus:border-amber-400/40"
            disabled={asking}
          />
          <button
            onClick={send}
            disabled={asking || !input.trim()}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              asking || !input.trim()
                ? 'bg-white/[0.05] text-white/25 cursor-not-allowed'
                : 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#2a1600] hover:brightness-110'
            }`}
          >
            提问
          </button>
        </div>
      </div>
    </div>
  );
}
