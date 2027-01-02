'use client';

import { useEffect, useRef, useState } from 'react';
import {
  checkApkUpdate,
  getDownloadUrl,
  getSkippedVersion,
  skipThisVersion,
  type ApkRelease,
} from '@/lib/apk-update';
import { CheckCircle2, Copy, Download, ExternalLink, Loader2, X } from 'lucide-react';

/**
 * App 更新弹窗 — 标准应用更新体验
 *  点「立即更新」→ 带进度条下载 → 自动弹系统安装界面
 *  旧壳无下载桥时显示「复制链接到浏览器」兜底
 */
type Phase = 'ready' | 'downloading' | 'installing' | 'failed';

export default function ApkUpdatePrompt() {
  const [release, setRelease] = useState<ApkRelease | null>(null);
  const [installed, setInstalled] = useState('');
  const [required, setRequired] = useState(false);
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const [phase, setPhase] = useState<Phase>('ready');
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // 仅在安卓 APK 壳内触发更新（桌面 Web 不弹，避免误挡操作）
    if (typeof (window as any).__APK_VERSION__ !== 'string') return;
    const run = async () => {
      try {
        const r = await checkApkUpdate();
        if (r.hasUpdate && r.release) {
          setRelease(r.release);
          setInstalled(r.installed);
          setRequired(r.required);
          setReason(r.reason);
          setDownloadUrl(getDownloadUrl(r.release));
          if (r.required) setOpen(true);
          else if (getSkippedVersion() !== r.release.version) setOpen(true);
        }
      } catch {
        /* ignore */
      }
    };
    const t = window.setTimeout(run, 900);
    return () => {
      clearTimeout(t);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const startDownload = () => {
    const bridge = (window as any).AndroidInstall;
    if (bridge && typeof bridge.startDownload === 'function') {
      try {
        // 先检查安装权限
        if (typeof bridge.canInstall === 'function' && !bridge.canInstall()) {
          bridge.requestPermission();
          // 授权后用户可再次点击更新
          return;
        }
        setPhase('downloading');
        setProgress(0);
        const idStr = String(bridge.startDownload(downloadUrl) ?? '-1');
        const id = parseInt(idStr, 10);
        if (!id || id < 0) {
          setPhase('failed');
          setShowManual(true);
          return;
        }
        // 轮询下载进度
        pollRef.current = setInterval(() => {
          try {
            const raw = bridge.getDownloadStatus(String(id));
            const st = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (st.status === 'running' || st.status === 'paused') {
              setProgress(typeof st.progress === 'number' ? st.progress : 0);
            } else if (st.status === 'success') {
              setProgress(100);
              setPhase('installing');
              if (pollRef.current) clearInterval(pollRef.current);
            } else if (st.status === 'failed') {
              setPhase('failed');
              setShowManual(true);
              if (pollRef.current) clearInterval(pollRef.current);
            }
          } catch {
            /* ignore */
          }
        }, 600);
        return;
      } catch {
        /* fall through */
      }
    }
    // 无下载桥（旧壳）：走浏览器兜底
    setPhase('failed');
    setShowManual(true);
    try {
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch {}
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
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
              {phase === 'installing' ? '准备安装' : required ? '需要更新' : '发现新版本'}
            </div>
            <div className="text-[11px] text-[var(--ink-3)] mt-0.5">
              v{installed} → <span className="text-[var(--accent)]">v{release.version}</span>
              {release.size ? ` · ${release.size}` : ''}
            </div>
          </div>
          {!required && phase === 'ready' && (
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

        {reason && phase === 'ready' && (
          <p className="text-xs text-[var(--danger)] mb-2">{reason}</p>
        )}
        {release.notes && phase === 'ready' && (
          <p className="text-xs text-[var(--ink-3)] leading-relaxed mb-3">{release.notes}</p>
        )}

        {/* 下载进度 */}
        {(phase === 'downloading' || phase === 'installing') && (
          <div className="mb-3">
            <div className="flex items-center gap-2 mb-1.5">
              {phase === 'installing' ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              )}
              <span className="text-xs text-[var(--ink-2)]">
                {phase === 'installing' ? '下载完成，正在打开安装界面…' : `正在下载… ${progress}%`}
              </span>
            </div>
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ background: 'var(--glass-bg-hover)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${phase === 'installing' ? 100 : progress}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
            {phase === 'downloading' && (
              <p className="text-[10px] text-[var(--ink-4)] mt-1.5">
                可切换到其他页面，下载会在后台继续，完成后自动弹出安装
              </p>
            )}
          </div>
        )}

        {/* 操作按钮 */}
        {phase === 'ready' && (
          <div className="flex items-center gap-2">
            <button
              onClick={startDownload}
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
        )}

        {phase === 'failed' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setPhase('ready');
                startDownload();
              }}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded text-xs"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Loader2 className="w-3.5 h-3.5" />
              重试下载
            </button>
            <button
              onClick={() => setShowManual((v) => !v)}
              className="px-3 py-2.5 rounded border text-xs text-[var(--ink-3)]"
              style={{ borderColor: 'var(--line)' }}
            >
              手动安装
            </button>
          </div>
        )}

        {/* 手动安装兜底 */}
        {showManual && downloadUrl && (
          <div
            className="mt-3 rounded border p-2.5"
            style={{ borderColor: 'var(--line)', background: 'var(--glass-bg)' }}
          >
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-2)] mb-1.5">
              <ExternalLink className="w-3 h-3 shrink-0" />
              复制链接到手机浏览器打开下载安装：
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
          </div>
        )}

        <p className="text-[10px] text-[var(--ink-4)] mt-2 leading-relaxed">
          {required ? '更新后才能继续使用。' : '可稍后更新，继续使用当前版本。'}
          {phase === 'ready' ? ' 安装包下载后自动弹出安装界面。' : ''}
        </p>
      </div>
    </div>
  );
}
