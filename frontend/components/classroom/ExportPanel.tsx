'use client';

/**
 * 课堂页可复用导出按钮组
 * props: { slides?: any[]; sessionId?: number; title: string }
 * - 传 slides：直接按 slides JSON 导出
 * - 传 sessionId：由后端按 classroom 会话 scenes 导出（session_id 透传）
 */

import { useState } from 'react';
import { Download, FileCode, FileText, Film, Loader2 } from 'lucide-react';
import { exportCourseware, getCoursewareDownloadUrl, type ExportResult } from '@/lib/export-api';

export interface ExportPanelProps {
  slides?: any[];
  sessionId?: number;
  title: string;
}

const FORMATS = [
  { key: 'pptx' as const, label: 'PPTX', icon: FileText },
  { key: 'html' as const, label: '离线HTML', icon: FileCode },
  { key: 'mp4' as const, label: 'MP4', icon: Film },
];

export default function ExportPanel({ slides, sessionId, title }: ExportPanelProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState('');

  const runExport = async (format: 'pptx' | 'html' | 'mp4') => {
    setBusy(format);
    setError('');
    setResult(null);
    try {
      const payload: any = {
        title: title || '课堂课件',
        format,
        with_narration: true,
      };
      if (Array.isArray(slides) && slides.length > 0) {
        payload.slides = slides;
      } else if (sessionId != null) {
        payload.session_id = sessionId;
      } else {
        setError('缺少 slides 或 sessionId');
        return;
      }
      const res = await exportCourseware(payload);
      setResult(res);
      if (!res.success && !res.file_path) setError(res.message || '导出失败');
      // 成功/降级均自动触发下载
      const href = res.download_url || (res.export_id ? getCoursewareDownloadUrl(res.export_id, format) : '');
      if (href && typeof document !== 'undefined') {
        const a = document.createElement('a');
        a.href = href;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (e: any) {
      setError(e?.message || '导出请求失败');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
      <div className="flex items-center gap-2 flex-wrap">
        {FORMATS.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.key}
              onClick={() => runExport(f.key)}
              disabled={busy !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-amber-400/25 bg-amber-500/12 text-amber-300 hover:bg-amber-500/22 disabled:opacity-50 transition-colors"
            >
              {busy === f.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />}
              {f.label}
            </button>
          );
        })}
        {result?.download_url && (
          <a
            href={result.download_url}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-white/[0.1] text-white/70 hover:text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            重新下载
          </a>
        )}
      </div>
      {error && <div className="mt-2 text-xs text-red-300">{error}</div>}
      {result && !error && (
        <div className={`mt-2 text-xs ${result.success ? 'text-emerald-300' : 'text-amber-200'}`}>
          {result.message}
          {result.degraded ? '（已提供帧包 ZIP）' : ''}
        </div>
      )}
    </div>
  );
}
