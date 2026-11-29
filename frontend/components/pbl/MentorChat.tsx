'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Lightbulb, Bot, User, MessageCircle } from 'lucide-react';
import type { PblMessage } from '@/lib/pbl-api';

const QUICK_PROMPTS = [
  '这一步我该先做什么？',
  '帮我检查交付物',
  '解释这个概念',
];

interface MentorChatProps {
  messages: PblMessage[];
  streaming: boolean;
  streamingText: string;
  milestoneTitle: string;
  onSend: (message: string) => Promise<void>;
}

export default function MentorChat({
  messages, streaming, streamingText, milestoneTitle, onSend,
}: MentorChatProps) {
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingText]);

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || streaming) return;
    setInput('');
    await onSend(msg);
  };

  return (
    <div className="glass rounded-2xl flex flex-col h-full min-h-[520px]">
      {/* 头 */}
      <div className="flex items-center gap-2.5 px-5 py-4 border-b border-white/10">
        <div className="w-8 h-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 flex items-center justify-center">
          <Lightbulb className="w-4 h-5 text-[#2a1600]" />
        </div>
        <div className="min-w-0">
          <h3 className="text-white font-semibold text-sm leading-tight">AI 项目导师</h3>
          <p className="text-white/40 text-xs truncate">引导式陪伴 · {milestoneTitle || '当前里程碑'}</p>
        </div>
        <span className="ml-auto text-[10px] px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
          PBL 导师
        </span>
      </div>

      {/* 消息 */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 min-h-[240px]">
        {messages.length === 0 && !streamingText && (
          <div className="text-center py-10">
            <MessageCircle className="w-10 h-10 text-white/15 mx-auto mb-3" />
            <p className="text-white/40 text-sm">向导师提问，获得引导式点拨</p>
            <p className="text-white/25 text-xs mt-1">导师不会直接替你完成，但会带你理清思路</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] flex items-start gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  m.role === 'user'
                    ? 'bg-purple-500/80'
                    : 'bg-gradient-to-r from-amber-400 to-orange-500'
                }`}
              >
                {m.role === 'user'
                  ? <User className="w-3.5 h-3.5 text-white" />
                  : <Bot className="w-3.5 h-3.5 text-[#2a1600]" />}
              </div>
              <div
                className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  m.role === 'user'
                    ? 'bg-purple-500/85 text-white rounded-tr-md'
                    : 'bg-white/[0.06] border border-white/10 text-white/85 rounded-tl-md'
                }`}
              >
                {m.content}
              </div>
            </div>
          </div>
        ))}
        {(streaming || streamingText) && (
          <div className="flex justify-start">
            <div className="max-w-[88%] flex items-start gap-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5 text-[#2a1600]" />
              </div>
              <div className="rounded-2xl rounded-tl-md px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words bg-white/[0.06] border border-white/10 text-white/85">
                {streamingText || <span className="inline-flex items-center gap-1 text-white/40"><Loader2 className="w-3.5 h-3.5 animate-spin" /> 思考中…</span>}
                {streamingText && streaming && (
                  <span className="inline-block w-1.5 h-4 ml-0.5 bg-amber-400/80 animate-pulse align-text-bottom" />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 快捷提问 */}
      <div className="px-4 pb-2 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            onClick={() => send(q)}
            disabled={streaming}
            className="text-xs px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-400/25 text-amber-300/90 hover:bg-amber-500/20 hover:border-amber-400/45 transition disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* 输入 */}
      <div className="px-4 pb-4 pt-1">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder="向导师提问…（Enter 发送，Shift+Enter 换行）"
            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-white/85 text-sm placeholder:text-white/25 focus:border-amber-400/60 focus:outline-none resize-none"
            disabled={streaming}
          />
          <button
            onClick={() => send()}
            disabled={streaming || !input.trim()}
            className="btn-solid px-4 py-3 rounded-xl disabled:opacity-40"
            aria-label="发送"
          >
            {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
