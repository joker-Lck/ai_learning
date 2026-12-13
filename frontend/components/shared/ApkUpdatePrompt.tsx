'use client';

import { useEffect, useState } from 'react';
import {
  checkApkUpdate,
  downloadAndInstall,
  getSkippedVersion,
  skipThisVersion,
  type ApkRelease,
} from '@/lib/apk-update';
import { Copy, Download, ExternalLink, X } from 'lucide-react';

/**
 * App 更新提示
 *  - 小更新：可「稍后」继续使用
 *  - 大版本 / 落后过多 / force 标记：必须更新
 *  - 旧壳无法内嵌下载时，提供「复制链接到浏览器」兜底
 */
export default function ApkUpdatePrompt() {
  const [release, setRelease] = useState<ApkRelease | null>(null);
  const [installed, setInstalled] = useState('');
  const [required, setRequired] = useState(false);
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [showManual, setShowManual] = useState(false);

  useEffect(() => {
    const run = async () => {
      try {
        const r = await checkApkUpdate();
        if (r.hasUpdate && r.release) {
          setRelease(r.release);
          setInstalled(r.installed);
          setRequired(r.required);
          setReason(r.reason);
          // 计算完整下载地址（供手动安装兜底）
          try {
            const origin = (localStorage.getItem('api_base_url') || '')
              .trim()
              .replace(/\/+$/, '')
              .replace(/\/api$/, '');
            const base = origin || (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/api\/?$/, '');
            let url = r.release.apk_url || '';
            if (url.startsWith('/')) url = base + url;
            else if (url && !/^https?:\/\//i.test(url)) url = base + '/' + url.replace(/^\/+/, '');
            setDownloadUrl(url);
          } catch {}
          if (r.required) {
            setOpen(true);
          } else if (getSkippedVersion() !== r.release.version) {
            setOpen(true);
          }
        }
      } catch {
        /* ignore */
      }
    };
    // 打开 App 第一界面就检查
    const t = window.setTimeout(run, 900);
    return () => clearTimeout(t);
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 兜底：选中提示手动复制
      setShowManual(true);
    }
  };

  if (!open || !release || dismissed) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-3"
      style={{ background: required ? 'rgba(0,0,0,0.72)' : 'var(--overlay)' }}
    >
      <div
        className="w-full max-w-sm rounded-lg border p-4"
        style={{ background: 'var(--panel)', borderColor: required ? 'var(--danger)' : 'var(--accent)' }}
        role="dialog"
        aria-label="版本更新"
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <div className="text-sm font-semibold text-[var(--ink)]">
              {required ? '需要更新' : '发现新版本'}
            </div>
            <div className="text-[11px] text-[var(--ink-3)] mt-0.5">
              v{installed} → <span className="text-[var(--accent)]">v{release.version}</span>
            </div>
          </div>
          {!required && (
            <button
              onClick={() => {
                skipThisVersion(release.version);
                setDismissed(true);
              }}
              aria-label="关闭"
              className="p-1 text-[var(--ink-4)] hover:text-[var(--ink)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {reason && (
          <p className="text-xs text-[var(--danger)] mb-2">{reason}</p>
        )}
        {release.notes && (
          <p className="text-xs text-[var(--ink-3)] leading-relaxed mb-3">{release.notes}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              downloadAndInstall(release);
              // 旧壳无法内嵌下载，2 秒后展开手动安装兜底
              setTimeout(() => setShowManual(true), 2000);
            }}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded text-xs font-mono uppercase tracking-wide"
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            <Download className="w-3.5 h-3.5" />
            {required ? '立即更新' : '下载安装'}
          </button>
          {!required && (
            <button
              onClick={() => {
                skipThisVersion(release.version);
                setDismissed(true);
              }}
              className="px-3 py-2.5 rounded border text-xs text-[var(--ink-3)]"
              style={{ borderColor: 'var(--line)' }}
            >
              稍后
            </button>
          )}
        </div>

        {/* 手动安装兜底：旧壳无法内嵌下载时使用 */}
        {(showManual || required) && downloadUrl && (
          <div
            className="mt-3 rounded border p-2.5"
            style={{ borderColor: 'var(--line)', background: 'var(--glass-bg)' }}
          >
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-2)] mb-1.5">
              <ExternalLink className="w-3 h-3 shrink-0" />
              若上方按钮无反应，请复制链接到手机浏览器打开：
            </div>
            <div
              className="text-[10px] font-mono break-all p-1.5 rounded mb-2 select-all"
              style={{ background: 'var(--glass-bg-hover)', color: 'var(--accent)' }}
            >
              {downloadUrl}
            </div>
            <div className="flex gap-2">
              <button
                onClick={copyLink}
                className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px]"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Copy className="w-3 h-3" />
                {copied ? '已复制' : '复制下载链接'}
              </button>
              <button
                onClick={() => {
                  try {
                    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
                  } catch {}
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded border text-[11px]"
                style={{ borderColor: 'var(--line-strong)', color: 'var(--ink-2)' }}
              >
                <ExternalLink className="w-3 h-3" />
                浏览器打开
              </button>
            </div>
            <p className="text-[10px] text-[var(--ink-4)] mt-1.5 leading-relaxed">
              在浏览器下载安装后，以后版本更新就能在 App 内直接完成。
            </p>
          </div>
        )}

        <p className="text-[10px] text-[var(--ink-4)] mt-2 leading-relaxed">
          {required ? '更新后才能继续使用。' : '可稍后更新，继续使用当前版本。'}
          {release.size ? ` 安装包 ${release.size}` : ''}
        </p>
      </div>
    </div>
  );
}
