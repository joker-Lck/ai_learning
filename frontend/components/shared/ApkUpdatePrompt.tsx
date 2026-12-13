'use client';

import { useEffect, useState } from 'react';
import {
  checkApkUpdate,
  downloadAndInstall,
  getSkippedVersion,
  skipThisVersion,
  type ApkRelease,
} from '@/lib/apk-update';
import { Download, X } from 'lucide-react';

/**
 * 第一屏更新提示
 *  - 一般更新：可「稍后」继续用
 *  - 大版本 / 落后过多 / force：必须更新
 */
export default function ApkUpdatePrompt() {
  const [release, setRelease] = useState<ApkRelease | null>(null);
  const [installed, setInstalled] = useState('');
  const [required, setRequired] = useState(false);
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const run = async () => {
      try {
        const r = await checkApkUpdate();
        if (r.hasUpdate && r.release) {
          setRelease(r.release);
          setInstalled(r.installed);
          setRequired(r.required);
          setReason(r.reason);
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
            onClick={() => downloadAndInstall(release)}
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
        <p className="text-[10px] text-[var(--ink-4)] mt-2 leading-relaxed">
          {required ? '更新后才能继续使用。' : '可稍后更新，继续使用当前版本。'}
          {release.size ? ` 安装包 ${release.size}` : ''}
        </p>
      </div>
    </div>
  );
}
