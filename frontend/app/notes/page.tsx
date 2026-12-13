'use client';

import { appNavigate } from '@/lib/app-nav';

/**
 * 手写笔记 — 触控手写 → 笔迹存档 → 可选 OCR 文本 → 关联讲解内容 → 入知识库
 *
 * 正面回应赛题「触控手写」：Pointer Events 手写笔迹（归一化坐标可回放），
 * 保存时同时落笔迹 JSON 与渲染图，OCR 得到的文本一并进入 RAG 知识库。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Link2,
  Loader2,
  Plus,
  Save,
  StickyNote,
  Trash2,
} from 'lucide-react';
import api from '@/lib/api';
import HandwritingPad, { Stroke } from '@/components/notes/HandwritingPad';
import { syncOnEnter, addReviewItem } from '@/lib/sync';

interface NoteItem {
  id: number;
  title: string;
  note_text?: string;
  strokes?: Stroke[];
  linked_resource_id?: number | null;
  linked_resource_title?: string;
  knowledge_points?: string[];
  in_knowledge_base?: boolean;
  created_at?: string;
}

interface LinkedResource {
  id: number;
  title: string;
  resource_type?: string;
}

export default function NotesPage() {
  const router = useRouter();
  const padWrapRef = useRef<HTMLDivElement>(null);

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [title, setTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [kps, setKps] = useState('');
  const [linked, setLinked] = useState<LinkedResource | null>(null);
  const [resources, setResources] = useState<LinkedResource[]>([]);
  const [showResPicker, setShowResPicker] = useState(false);
  const [pinReview, setPinReview] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [items, setItems] = useState<NoteItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    syncOnEnter('/notes', '手写笔记');
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res: any = await api.listNotes(12, 0);
      if (res?.success) setItems(res.data?.items || []);
    } catch {
      /* ignore */
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openResPicker = async () => {
    setShowResPicker(true);
    try {
      const res: any = await api.getResources({ limit: 24 });
      const list = res?.data?.resources || [];
      setResources(
        list.map((r: { id: number; title: string; resource_type?: string }) => ({
          id: r.id,
          title: r.title,
          resource_type: r.resource_type,
        })),
      );
    } catch {
      setResources([]);
    }
  };

  /** 渲染画板为 PNG Blob 用于上传 */
  const renderPadPng = useCallback(async (): Promise<Blob | null> => {
    const svg = padWrapRef.current?.querySelector('svg');
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1200');
    clone.setAttribute('height', '800');
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', '100');
    bg.setAttribute('height', '100');
    bg.setAttribute('fill', '#1a1a1d');
    clone.insertBefore(bg, clone.firstChild);
    const xml = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(xml)))}`;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 800;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 1200, 800);
        canvas.toBlob((b) => resolve(b), 'image/png');
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }, []);

  const doSave = async () => {
    if (!strokes.length && !noteText.trim()) {
      setToast({ type: 'err', msg: '请先手写内容或填写文字' });
      return;
    }
    setBusy(true);
    setToast(null);
    try {
      const blob = strokes.length ? await renderPadPng() : null;
      const file = blob ? new File([blob], `note-${Date.now()}.png`, { type: 'image/png' }) : undefined;
      const kpList = kps
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res: any = await api.createNote({
        file,
        title,
        note_text: noteText,
        strokes,
        linked_resource_id: linked?.id ?? null,
        linked_resource_title: linked?.title || '',
        knowledge_points: kpList,
        pin_review: pinReview,
      });

      if (res?.success && res.data) {
        if (blob) setPreviewUrl(URL.createObjectURL(blob));
        setToast({ type: 'ok', msg: res.message || '笔记已保存' });
        if (pinReview) {
          await addReviewItem({ source: 'note', ref_id: res.data.id, title: res.data.title });
        }
        // 清空画板，保留关联便于连续记录
        setStrokes([]);
        setTitle('');
        setNoteText('');
        setKps('');
        loadList();
      } else {
        setToast({ type: 'err', msg: res?.message || res?.error || '保存失败' });
      }
    } catch (e: unknown) {
      setToast({ type: 'err', msg: e instanceof Error ? e.message : '保存失败' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <div className="max-w-[1100px] mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => appNavigate('/dashboard')}
            className="w-9 h-9 rounded-lg border flex items-center justify-center"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
            aria-label="返回工作台"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex-1">
            <div className="tech-kicker">{'// HANDWRITING NOTES'}</div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--ink)' }}>
              手写笔记
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-3)' }}>
              触控手写 → 笔迹存档 + 识别文本 → 关联讲解内容 → 进知识库
            </p>
          </div>
          <StickyNote className="w-6 h-6" style={{ color: 'var(--accent)' }} />
        </div>

        {toast && (
          <div
            className={`mb-4 px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 ${
              toast.type === 'ok'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                : 'bg-red-500/10 text-red-300 border border-red-400/25'
            }`}
          >
            {toast.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : null}
            <span className="flex-1">{toast.msg}</span>
            <button onClick={() => setToast(null)} className="text-xs opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 左：画板 */}
          <div className="tech-card p-5">
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
              手写区域
            </h2>
            <div ref={padWrapRef}>
              <HandwritingPad strokes={strokes} onChange={setStrokes} heightClass="h-[340px]" />
            </div>

            <div className="mt-3 space-y-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="笔记标题（可选，自动起名）"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm"
              />
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="补充文字说明（可选；不填则对手写图做识别）"
                rows={2}
                className="glass-input w-full px-3 py-2 rounded-lg text-sm resize-none"
              />
              <input
                value={kps}
                onChange={(e) => setKps(e.target.value)}
                placeholder="知识点，逗号分隔（可选）"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm"
              />

              {/* 关联讲解内容 */}
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={openResPicker} className="btn-ghost px-3 py-1.5 rounded-lg text-xs flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5" /> 关联讲解内容
                </button>
                {linked && (
                  <span
                    className="px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {linked.title}
                    <button onClick={() => setLinked(null)} className="opacity-70 hover:opacity-100">
                      ✕
                    </button>
                  </span>
                )}
                <label className="flex items-center gap-1.5 text-[11px] ml-auto cursor-pointer" style={{ color: 'var(--ink-3)' }}>
                  <input type="checkbox" checked={pinReview} onChange={(e) => setPinReview(e.target.checked)} className="accent-amber-400" />
                  加入待复习
                </label>
              </div>

              <button
                onClick={doSave}
                disabled={busy}
                className="btn-solid w-full py-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> 保存中…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" /> 保存笔记（笔迹 + 识别 + 入库）
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 右：预览与笔记列表 */}
          <div className="space-y-5">
            {previewUrl && (
              <div className="tech-card p-4">
                <h3 className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-2)' }}>
                  最近保存的手写图
                </h3>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="笔记预览" className="w-full rounded-lg border" style={{ borderColor: 'var(--line)' }} />
              </div>
            )}

            <div className="tech-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  我的笔记
                </h2>
                <span className="tech-mono text-[10px] ml-auto" style={{ color: 'var(--ink-3)' }}>
                  {items.length} NOTES
                </span>
              </div>
              {loadingList ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
                </div>
              ) : items.length === 0 ? (
                <div className="text-center py-10 text-xs" style={{ color: 'var(--ink-4)' }}>
                  在左侧手写第一篇笔记
                </div>
              ) : (
                <div className="space-y-2.5">
                  {items.map((it) => (
                    <div key={it.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--line)', background: 'var(--panel-2)' }}>
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate" style={{ color: 'var(--ink)' }}>
                            {it.title}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-4)' }}>
                            {it.created_at || ''} · {it.strokes?.length || 0} 笔
                            {it.in_knowledge_base ? ' · 已入知识库' : ''}
                          </div>
                        </div>
                        <button
                          onClick={async () => {
                            await api.deleteNote(it.id);
                            loadList();
                          }}
                          className="p-1.5 rounded-lg border opacity-60 hover:opacity-100"
                          style={{ borderColor: 'var(--line)', color: 'var(--ink-3)' }}
                          aria-label="删除笔记"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {it.linked_resource_title && (
                        <div className="mt-1.5 text-[11px] flex items-center gap-1" style={{ color: 'var(--accent)' }}>
                          <Link2 className="w-3 h-3" /> {it.linked_resource_title}
                        </div>
                      )}
                      {it.note_text && (
                        <p className="text-[11px] mt-1.5 line-clamp-2" style={{ color: 'var(--ink-3)' }}>
                          {it.note_text}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 资源选择器 */}
        {showResPicker && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'var(--overlay)' }}>
            <div className="tech-card p-5 w-full max-w-md max-h-[70vh] overflow-auto">
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  选择要关联的讲解内容
                </h3>
                <button onClick={() => setShowResPicker(false)} className="ml-auto text-xs" style={{ color: 'var(--ink-3)' }}>
                  ✕
                </button>
              </div>
              {resources.length === 0 ? (
                <div className="text-xs text-center py-8" style={{ color: 'var(--ink-4)' }}>
                  暂无资源，先在「学习资源」生成一些内容
                </div>
              ) : (
                <div className="space-y-1.5">
                  {resources.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        setLinked(r);
                        setShowResPicker(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg border text-xs hover:border-[var(--accent)] transition-colors"
                      style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
                    >
                      <span className="font-medium">{r.title}</span>
                      {r.resource_type && (
                        <span className="ml-2 text-[10px]" style={{ color: 'var(--ink-4)' }}>
                          {r.resource_type}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
