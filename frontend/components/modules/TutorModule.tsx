'use client';

import { Send, Lightbulb, Loader2, Mic, MicOff, MessageCircle, HelpCircle, RefreshCw, Camera, Paperclip, Plus, X, FileText, Image as ImageIcon } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { TutorMessage } from './types';
import MarkdownRenderer from '@/components/shared/MarkdownRenderer';
import { useVoiceInput } from '@/lib/useVoiceInput';

const MermaidDiagram = dynamic(() => import('./MermaidDiagram'), { ssr: false });

/** 将 logic_graph 转换为 Mermaid 图表语法 */
function buildMermaidFromGraph(graph: { nodes: Array<{ id: string; label: string; type: string }>; edges: Array<{ source: string; target: string; relation: string }> }): string {
  let mermaid = 'graph LR\n';
  for (const node of graph.nodes) {
    const safeId = node.id.replace(/[^a-zA-Z0-9_]/g, '_');
    const safeLabel = node.label.replace(/"/g, "'");
    if (node.type === 'document') {
      mermaid += `  ${safeId}["📄 ${safeLabel}"]\n`;
    } else {
      mermaid += `  ${safeId}["${safeLabel}"]\n`;
    }
  }
  for (const edge of graph.edges) {
    const safeSource = edge.source.replace(/[^a-zA-Z0-9_]/g, '_');
    const safeTarget = edge.target.replace(/[^a-zA-Z0-9_]/g, '_');
    const safeRelation = edge.relation.replace(/"/g, "'");
    mermaid += `  ${safeSource} -->|"${safeRelation}"| ${safeTarget}\n`;
  }
  return mermaid;
}

interface TutorModuleProps {
  question: string;
  setQuestion: (v: string) => void;
  tutorSubject: string;
  setTutorSubject: (v: string) => void;
  tutorLoading: boolean;
  tutorMessages: TutorMessage[];
  handleAskTutor: (opts?: { attachments?: any[] }) => void;
  streamingContent?: string;
}

export default memo(function TutorModule({
  question, setQuestion, tutorSubject, setTutorSubject,
  tutorLoading, tutorMessages, handleAskTutor, streamingContent,
}: TutorModuleProps) {
  const [voiceError, setVoiceError] = useState('');
  const [attachments, setAttachments] = useState<Array<{ name: string; kind: 'image' | 'file'; text?: string; data?: string }>>([]);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const readAsDataURL = (file: File) =>
    new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => resolve('');
      r.readAsDataURL(file);
    });

  const readAsText = (file: File) =>
    new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || '').slice(0, 8000));
      r.onerror = () => resolve('');
      r.readAsText(file);
    });

  const pickFiles = async (files: FileList | null, kind: 'image' | 'file') => {
    if (!files?.length) return;
    const next: typeof attachments = [];
    for (const f of Array.from(files).slice(0, 4)) {
      const isImg = f.type.startsWith('image/');
      const data = isImg ? await readAsDataURL(f) : '';
      const text = !isImg && (f.type.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(f.name)) ? await readAsText(f) : '';
      next.push({ name: f.name, kind: isImg ? 'image' : 'file', text, data });
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 6));
  };

  const removeAtt = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const sendWithAttachments = () => {
    handleAskTutor({ attachments });
    setAttachments([]);
  };
  const {
    isListening,
    transcript,
    toggleListening,
    isSupported: voiceSupported,
  } = useVoiceInput({
    lang: 'zh-CN',
    onResult: (text) => {
      setVoiceError('');
      setQuestion(text);
    },
    onError: (err) => {
      console.error('Voice error:', err);
      setVoiceError(err);
      setTimeout(() => setVoiceError(''), 5000);
    },
  });

  // 实时更新输入框（中间识别结果）
  useEffect(() => {
    if (isListening && transcript) {
      setQuestion(transcript);
    }
  }, [transcript, isListening]);
  return (
    <div className="flex flex-col gap-2 sm:gap-4 overflow-x-hidden w-full max-w-full">
      <h3 className="text-base sm:text-lg font-bold text-white">智能辅导</h3>

      {/* 聊天区：手机上占满可视高度，输入紧贴其下 */}
      <div className="flex-1 min-h-[52vh] max-h-[58vh] sm:min-h-[56vh] sm:max-h-[64vh] overflow-y-auto overflow-x-hidden px-1 sm:px-3 py-2 space-y-2.5 sm:space-y-4">
        {tutorMessages.map((msg, idx) => (
            <div key={idx} className={`mb-4 flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`w-full max-w-full sm:max-w-[92%] px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-xl ${
                msg.role === 'user'
                  ? 'bg-purple-500 text-white'
                  : 'glass text-white/80'
              }`}>
              <div className="flex items-start gap-2 sm:gap-3">
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Lightbulb className="w-4 h-4 text-white" />
                  </div>
                )}
                <div className="flex-1 min-w-0 max-w-full overflow-x-hidden">
                  <div className="text-[10px] sm:text-xs opacity-50 mb-1">{msg.timestamp.toLocaleTimeString()}</div>
                  {/* Markdown 渲染 */}
                  <MarkdownRenderer content={msg.content} className={msg.role === 'user' ? '[&_*]:!text-white/90' : ''} />
                  {/* Mermaid 图表 */}
                  {msg.diagram && typeof msg.diagram === 'object' && 'mermaid' in msg.diagram && (
                    <MermaidDiagram chart={(msg.diagram as any).mermaid} />
                  )}
                  {/* 旧格式 diagram 兼容 */}
                  {msg.diagram && typeof msg.diagram === 'string' && (
                    <div className="mt-2 p-3 glass rounded-lg text-sm">
                      <div className="text-purple-400 font-medium mb-1">📊 图解说明</div>
                      <MarkdownRenderer content={msg.diagram} />
                    </div>
                  )}
                  {/* Multi-Hop 推理链路可视化 */}
                  {msg.evidence_chain && msg.evidence_chain.length > 0 && (
                    <div className="mt-3 p-3 glass rounded-lg text-sm">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="text-cyan-400 font-medium">🔗 推理链路</div>
                        {msg.confidence !== undefined && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300">
                            置信度: {(msg.confidence * 100).toFixed(0)}%
                          </span>
                        )}
                        {msg.hops_used !== undefined && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                            {msg.hops_used} 跳
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        {msg.evidence_chain.map((evidence, eIdx) => (
                          <div key={eIdx} className="flex items-start gap-2">
                            <div className="flex flex-col items-center">
                              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                evidence.hop === 0
                                  ? 'bg-green-500/30 text-green-300'
                                  : evidence.hop === 1
                                  ? 'bg-blue-500/30 text-blue-300'
                                  : 'bg-purple-500/30 text-purple-300'
                              }`}>
                                {evidence.hop}
                              </div>
                              {eIdx < (msg.evidence_chain?.length ?? 0) - 1 && (
                                <div className="w-0.5 h-4 bg-white/10" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0 max-w-full overflow-x-hidden">
                              <div className="flex items-center gap-2">
                                <span className="text-white/90 font-medium truncate">{evidence.title}</span>
                                <span className="text-xs px-1.5 py-0.5 rounded bg-white/10 text-white/50">
                                  {evidence.relation}
                                </span>
                                <span className="text-xs text-white/40">
                                  {(evidence.score * 100).toFixed(0)}%
                                </span>
                              </div>
                              <p className="text-white/50 text-xs mt-0.5 line-clamp-2">{evidence.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* 知识关联图谱 (Mermaid) */}
                  {msg.logic_graph && msg.logic_graph.nodes.length > 0 && (
                    <div className="mt-3">
                      <div className="text-amber-400 font-medium text-sm mb-1">🕸️ 知识关联图</div>
                      <MermaidDiagram chart={buildMermaidFromGraph(msg.logic_graph)} />
                    </div>
                  )}
                  {msg.example && (
                    <div className="mt-2 p-3 glass rounded-lg text-sm">
                      <div className="text-amber-400 font-medium mb-1">💡 示例</div>
                      {typeof msg.example === 'string' ? (
                        <MarkdownRenderer content={msg.example} />
                      ) : (
                        <MarkdownRenderer content={'```json\n' + JSON.stringify(msg.example, null, 2) + '\n```'} />
                      )}
                    </div>
                  )}
                  {/* AI 追问按钮 */}
                  {msg.role === 'assistant' && idx === tutorMessages.length - 1 && !tutorLoading && (
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-white/[0.06]">
                      {[
                        { label: '能再解释一下吗', icon: HelpCircle },
                        { label: '举个例子说明', icon: MessageCircle },
                        { label: '换个角度讲解', icon: RefreshCw },
                      ].map((btn) => {
                        const Icon = btn.icon;
                        return (
                          <button
                            key={btn.label}
                            onClick={() => setQuestion(btn.label)}
                            className="px-3 py-1.5 rounded-lg text-xs bg-white/[0.04] border border-white/[0.08] text-white/40 hover:text-white/70 hover:border-purple-400/30 hover:bg-purple-500/10 flex items-center gap-1.5 transition-all"
                          >
                            <Icon className="w-3 h-3" />
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
        {/* 流式输出中 */}
        {tutorLoading && streamingContent && (
          <div className="mb-4 flex justify-start">
            <div className="max-w-[85%] px-5 py-4 rounded-xl glass text-white/80">
              <div className="flex items-start gap-2 sm:gap-3">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Lightbulb className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1 min-w-0 max-w-full overflow-x-hidden">
                  <MarkdownRenderer content={streamingContent} />
                  <span className="animate-pulse text-purple-400">▌</span>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* 等待 AI 响应 */}
        {tutorLoading && !streamingContent && (
          <div className="flex items-center gap-2 text-white/40">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>AI思考中...</span>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-10 space-y-2 sm:space-y-3 pt-2.5 sm:pt-3 border-t border-glass bg-[var(--bg)]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        {/* 语音状态提示 */}
        {isListening && (
          <div className="flex items-center gap-2 text-red-400 text-sm animate-pulse">
            <div className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            正在聆听，请说话...
          </div>
        )}
        {voiceError && (
          <div className="flex items-center gap-2 text-amber-400 text-sm">
            <span>⚠️ {voiceError}</span>
          </div>
        )}
        {/* 附件预览 */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {attachments.map((a, i) => (
              <div key={i} className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/[0.06] border border-white/10 text-[11px] max-w-full">
                {a.kind === 'image' ? <ImageIcon className="w-3 h-3 shrink-0 text-amber-300" /> : <FileText className="w-3 h-3 shrink-0 text-cyan-300" />}
                <span className="truncate max-w-[120px]">{a.name}</span>
                <button type="button" onClick={() => removeAtt(i)} aria-label="移除附件" className="text-white/40 hover:text-red-400">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <label className="block text-[11px] text-white/50 shrink-0">学科（可选）</label>
          <input type="text" value={tutorSubject} onChange={(e) => setTutorSubject(e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 glass-input text-white placeholder:text-white/20 rounded-lg text-sm focus:outline-none" />
        </div>

        {/* 隐藏的文件选择 */}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => { pickFiles(e.target.files, 'image'); e.target.value = ''; }} />
        <input ref={fileRef} type="file" accept="image/*,.pdf,.txt,.md,.csv,.json,.doc,.docx" multiple className="hidden"
          onChange={(e) => { pickFiles(e.target.files, 'file'); e.target.value = ''; }} />

        <div className="flex flex-wrap items-center gap-1.5">
          {voiceSupported && (
            <button
              type="button"
              onClick={toggleListening}
              disabled={tutorLoading}
              className={`px-2.5 py-2 rounded-lg flex items-center gap-1 text-xs transition-all shrink-0 ${
                isListening ? 'bg-red-500 text-white animate-pulse' : 'glass text-white/60 hover:text-white'
              } disabled:opacity-50`}
              title={isListening ? '停止录音' : '语音'}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline sm:inline">{isListening ? '停止' : '语音'}</span>
            </button>
          )}
          {/* 上传入口：常见 App 的「+」 */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowAttachMenu((v) => !v)}
              disabled={tutorLoading}
              aria-label="添加附件"
              className="attach-plus-btn shrink-0 rounded-full flex items-center justify-center border transition-colors"
              style={{
                width: 36,
                height: 36,
                minWidth: 36,
                minHeight: 36,
                flexShrink: 0,
                borderColor: showAttachMenu ? 'var(--accent)' : 'var(--line)',
                color: showAttachMenu ? 'var(--accent)' : 'var(--ink-2)',
                background: showAttachMenu ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <Plus className="w-4 h-4 shrink-0" style={{ flexShrink: 0 }} />
            </button>
            {showAttachMenu && (
              <div
                className="absolute bottom-11 left-0 min-w-[140px] rounded-lg border shadow-xl overflow-hidden z-20"
                style={{ background: 'var(--panel)', borderColor: 'var(--line)' }}
              >
                {[
                  { label: '拍照', icon: Camera, act: () => cameraRef.current?.click() },
                  { label: '相册', icon: ImageIcon, act: () => albumRef.current?.click() },
                  { label: '文件', icon: Paperclip, act: () => fileRef.current?.click() },
                ].map((it) => (
                  <button
                    key={it.label}
                    type="button"
                    onClick={() => { it.act(); setShowAttachMenu(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-left hover:bg-white/[0.06]"
                    style={{ color: 'var(--ink-2)' }}
                  >
                    <it.icon className="w-4 h-4 text-[var(--accent)]" />
                    {it.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && sendWithAttachments()}
            placeholder={isListening ? '正在聆听...' : '输入问题，可拍照/传文件…'}
            className="flex-1 min-w-[120px] px-3 py-2 glass-input text-white placeholder:text-white/20 rounded-lg text-sm focus:outline-none"
            disabled={tutorLoading}
          />
          <button
            type="button"
            onClick={sendWithAttachments}
            disabled={tutorLoading || (!question.trim() && !attachments.length)}
            className="px-3 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-400 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 text-xs shrink-0 transition-colors"
          >
            {tutorLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            提问
          </button>
        </div>
      </div>
    </div>
  );
});
