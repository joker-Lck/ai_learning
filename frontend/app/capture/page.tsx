'use client';

import { appNavigate } from '@/lib/app-nav';

/**
 * 随身采集 — 手机拍板书/讲义/错题/笔记 → AI 识别 → 结构化 → 入知识库
 *
 * 移动端主入口：<input type="file" accept="image/*" capture="environment">
 * 直接调起后置摄像头（CSP 禁用 getUserMedia，故用文件选择器原生采集）。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import api from '@/lib/api';
import { syncOnEnter, addReviewItem } from '@/lib/sync';

type Kind = 'board' | 'handout' | 'notes' | 'wrong_question';

const KINDS: { key: Kind; label: string; desc: string }[] = [
  { key: 'board', label: '板书', desc: '课堂板书 / PPT 投影' },
  { key: 'handout', label: '讲义', desc: '讲义 / 教材页' },
  { key: 'notes', label: '笔记', desc: '纸质笔记 / 便签' },
  { key: 'wrong_question', label: '错题', desc: '错题 / 试卷片段' },
];

interface CaptureItem {
  id: number;
  kind: string;
  kind_label: string;
  title: string;
  subject?: string;
  ai_summary?: string;
  knowledge_points?: string[];
  confidence?: number;
  engine?: string;
  in_knowledge_base?: boolean;
  created_at?: string;
}

interface IngestResult extends CaptureItem {
  content_text?: string;
  review_added?: boolean;
}

export default function CapturePage() {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [kind, setKind] = useState<Kind>('board');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [pinReview, setPinReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [result, setResult] = useState<IngestResult | null>(null);
  const [items, setItems] = useState<CaptureItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => {
    syncOnEnter('/capture', '随身采集');
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res: any = await api.captureList(12, 0);
      if (res?.success) setItems(res.data?.items || []);
    } catch {
      /* 列表失败不阻断主流程 */
    } finally {
      setLoadingList(false);
    }
  }, []);

  const pickFile = (f: File | null | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setToast({ type: 'err', msg: '请选择图片文件' });
      return;
    }
    setFile(f);
    setResult(null);
    setPreview(URL.createObjectURL(f));
  };

  const doIngest = async () => {
    if (!file) return;
    setBusy(true);
    setToast(null);
    try {
      const res: any = await api.captureIngest(file, {
        kind,
        title,
        subject,
        pin_review: pinReview,
      });
      if (res?.success && res.data) {
        setResult(res.data as IngestResult);
        setToast({ type: 'ok', msg: res.message || '已识别并存入知识库' });
        loadList();
      } else {
        setToast({ type: 'err', msg: res?.message || res?.error || '识别失败' });
      }
    } catch (e: unknown) {
      setToast({ type: 'err', msg: e instanceof Error ? e.message : '上传失败，请检查网络' });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreview('');
    setResult(null);
    setTitle('');
  };

  const onPinReview = async () => {
    if (!result) return;
    try {
      await api.pinCaptureReview(result.id);
      await addReviewItem({ source: 'capture', ref_id: result.id, title: result.title, kind: result.kind });
      setToast({ type: 'ok', msg: '已加入待复习，换设备也能看到' });
    } catch {
      setToast({ type: 'err', msg: '加入待复习失败' });
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <div className="max-w-[1100px] mx-auto px-4 py-6">
        {/* 头部 */}
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => appNavigate('/dashboard')}
            className="flex items-center gap-1 px-2.5 py-2 rounded-lg border shrink-0 text-sm"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
            aria-label="返回工作台"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回</span>
          </button>
          <div className="flex-1">
            <div className="tech-kicker">{'// QUICK CAPTURE'}</div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--ink)' }}>
              随身采集
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-3)' }}>
              拍板书 / 讲义 / 错题 → AI 识别结构化 → 自动进入你的知识库
            </p>
          </div>
          <ScanLine className="w-6 h-6" style={{ color: 'var(--accent)' }} />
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
          {/* 左：拍摄与参数 */}
          <div className="tech-card p-5">
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
              1 · 拍摄 / 选图
            </h2>

            {!preview ? (
              <div
                className="rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-3 py-10"
                style={{ borderColor: 'var(--line)', background: 'var(--panel-2)' }}
              >
                <Camera className="w-10 h-10" style={{ color: 'var(--accent)' }} />
                <p className="text-xs" style={{ color: 'var(--ink-3)' }}>
                  用手机相机拍摄，或从相册选择
                </p>
                <div className="flex gap-2">
                  <button onClick={() => cameraRef.current?.click()} className="btn-solid px-4 py-2 rounded-lg text-sm flex items-center gap-1.5">
                    <Camera className="w-4 h-4" /> 立即拍摄
                  </button>
                  <button onClick={() => galleryRef.current?.click()} className="btn-ghost px-4 py-2 rounded-lg text-sm flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4" /> 相册选择
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border" style={{ borderColor: 'var(--line)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="采集预览" className="w-full max-h-[320px] object-contain bg-black/30" />
                  <button
                    onClick={reset}
                    className="absolute top-2 right-2 px-2.5 py-1 rounded-lg text-[11px] bg-black/60 text-white flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> 重拍
                  </button>
                </div>

                <div>
                  <div className="text-[11px] mb-1.5" style={{ color: 'var(--ink-3)' }}>
                    内容类型
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {KINDS.map((k) => (
                      <button
                        key={k.key}
                        onClick={() => setKind(k.key)}
                        className="px-2 py-2 rounded-lg border text-xs transition-colors"
                        style={{
                          borderColor: kind === k.key ? 'var(--accent)' : 'var(--line)',
                          background: kind === k.key ? 'var(--accent-soft)' : 'var(--panel-2)',
                          color: kind === k.key ? 'var(--accent)' : 'var(--ink-2)',
                        }}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--ink-4)' }}>
                    {KINDS.find((k) => k.key === kind)?.desc}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--ink-3)' }}>
                      标题（可选，AI 自动起）
                    </div>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="不填则自动识别"
                      className="glass-input w-full px-3 py-2 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--ink-3)' }}>
                      学科（可选）
                    </div>
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="如：高等数学"
                      className="glass-input w-full px-3 py-2 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink-2)' }}>
                  <input type="checkbox" checked={pinReview} onChange={(e) => setPinReview(e.target.checked)} className="accent-amber-400" />
                  同时加入待复习清单（多设备可见）
                </label>

                <button
                  onClick={doIngest}
                  disabled={busy}
                  className="btn-solid w-full py-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> 识别中…（OCR + AI 结构化）
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" /> 识别并存入知识库
                    </>
                  )}
                </button>
              </div>
            )}

            {/* 原生采集入口：capture=environment 调起后置摄像头 */}
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/jpeg,image/png,image/bmp,image/webp"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </div>

          {/* 右：识别结果 */}
          <div className="tech-card p-5">
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
              2 · 识别结果
            </h2>
            {!result && !busy && (
              <div className="text-center py-12 text-xs" style={{ color: 'var(--ink-4)' }}>
                拍摄后这里会显示 AI 提取的标题、摘要与知识点
              </div>
            )}
            {busy && (
              <div className="text-center py-12">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3" style={{ color: 'var(--accent)' }} />
                <p className="text-xs" style={{ color: 'var(--ink-3)' }}>
                  正在识别图片内容并整理成知识…
                </p>
              </div>
            )}
            {result && (
              <div className="space-y-3">
                <div>
                  <div className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
                    {result.title}
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--ink-4)' }}>
                    {result.kind_label} · 识别引擎 {result.engine} · 置信度 {((result.confidence || 0) * 100).toFixed(0)}% ·{' '}
                    {result.in_knowledge_base ? '已入知识库 ✓' : '知识库写入失败（本地已存）'}
                  </div>
                </div>

                {result.ai_summary && (
                  <div className="rounded-lg p-3 text-xs leading-relaxed" style={{ background: 'var(--panel-2)', color: 'var(--ink-2)' }}>
                    {result.ai_summary}
                  </div>
                )}

                {!!result.knowledge_points?.length && (
                  <div>
                    <div className="text-[11px] mb-1.5" style={{ color: 'var(--ink-3)' }}>
                      知识点
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.knowledge_points.map((kp) => (
                        <span
                          key={kp}
                          className="px-2 py-0.5 rounded-full text-[11px]"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {kp}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {result.content_text && (
                  <details className="rounded-lg border p-3" style={{ borderColor: 'var(--line)' }}>
                    <summary className="text-xs cursor-pointer" style={{ color: 'var(--ink-3)' }}>
                      查看提取正文（可复制）
                    </summary>
                    <pre className="mt-2 text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--ink-2)' }}>
                      {result.content_text}
                    </pre>
                  </details>
                )}

                <div className="flex gap-2 pt-1">
                  <button onClick={onPinReview} className="btn-ghost px-3 py-2 rounded-lg text-xs">
                    加入待复习
                  </button>
                  <button onClick={reset} className="btn-solid px-3 py-2 rounded-lg text-xs flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> 继续拍
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 最近采集 */}
        <div className="mt-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="tech-kicker">{'// RECENT'}</div>
            <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
            <span className="tech-mono text-[10px]" style={{ color: 'var(--ink-3)' }}>
              {items.length} ITEMS
            </span>
          </div>
          {loadingList ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
            </div>
          ) : items.length === 0 ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--ink-4)' }}>
              还没有采集记录，拍一张板书试试
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((it) => (
                <div key={it.id} className="tech-card p-3.5">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate" style={{ color: 'var(--ink)' }}>
                        {it.title}
                      </div>
                      <div className="text-[11px] mt-1 truncate" style={{ color: 'var(--ink-4)' }}>
                        {it.kind_label} · {it.created_at || ''}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await api.deleteCapture(it.id);
                        loadList();
                      }}
                      className="p-1.5 rounded-lg border opacity-60 hover:opacity-100"
                      style={{ borderColor: 'var(--line)', color: 'var(--ink-3)' }}
                      aria-label="删除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {it.ai_summary && (
                    <p className="text-[11px] mt-2 line-clamp-2" style={{ color: 'var(--ink-3)' }}>
                      {it.ai_summary}
                    </p>
                  )}
                  {!!it.knowledge_points?.length && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {it.knowledge_points.slice(0, 3).map((kp) => (
                        <span key={kp} className="px-1.5 py-0.5 rounded text-[10px]" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                          {kp}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
