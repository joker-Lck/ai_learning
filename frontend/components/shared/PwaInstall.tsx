'use client';

import { useEffect, useState } from 'react';
import { Download, X, Share, Plus } from 'lucide-react';

/** Chromium/Android 安装事件 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'qizhi-pwa-install-dismissed';

function isStandalone() {
  if (typeof window === 'undefined') return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIOS() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** 注册 Service Worker + 提供「添加到主屏幕」引导 */
export default function PwaInstall() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [showIOSHelp, setShowIOSHelp] = useState(false);

  // 注册 SW
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    // 仅在生产/https 或 localhost 注册
    const swUrl = '/sw.js';
    const register = () => {
      navigator.serviceWorker.register(swUrl, { scope: '/' }).catch(() => {});
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  // 捕获安装事件 / iOS 引导
  useEffect(() => {
    if (isStandalone()) return;
    const dismissed = localStorage.getItem(DISMISS_KEY);
    if (dismissed && Date.now() - Number(dismissed) < 7 * 24 * 3600 * 1000) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setShow(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);

    // iOS 没有 beforeinstallprompt，延迟显示手动引导
    if (isIOS()) {
      const t = window.setTimeout(() => setShow(true), 1200);
      return () => {
        clearTimeout(t);
        window.removeEventListener('beforeinstallprompt', onPrompt);
      };
    }
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!show) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  const handleInstall = async () => {
    if (deferred) {
      try {
        await deferred.prompt();
        const { outcome } = await deferred.userChoice;
        if (outcome === 'accepted') setShow(false);
        else dismiss();
      } catch {
        dismiss();
      }
      setDeferred(null);
      return;
    }
    // iOS / 无法捕获安装事件 → 显示分步引导
    setShowIOSHelp(true);
  };

  return (
    <>
      {/* 底部安装条 */}
      <div
        className="fixed left-3 right-3 bottom-3 z-[70] sm:left-auto sm:right-5 sm:w-[340px]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        role="region"
        aria-label="安装应用"
      >
        <div
          className="relative rounded-sm border p-4 shadow-xl"
          style={{
            background: 'var(--panel)',
            borderColor: 'var(--accent)',
            boxShadow: 'var(--glow)',
          }}
        >
          <button
            onClick={dismiss}
            aria-label="关闭安装提示"
            className="absolute top-2 right-2 p-1.5 rounded-sm text-[var(--ink-4)] hover:text-[var(--ink)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3 pr-6">
            <div
              className="w-11 h-11 shrink-0 grid grid-cols-3 grid-rows-3 gap-[2px] p-[3px] border border-[var(--accent)]"
              aria-hidden="true"
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <span
                  key={i}
                  className="block"
                  style={{ background: [0, 2, 4, 6, 8, 3].includes(i) ? 'var(--accent)' : 'transparent' }}
                />
              ))}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--ink)] tracking-wide">安装「启智 AI」</p>
              <p className="text-xs text-[var(--ink-3)] mt-1 leading-relaxed">
                添加到手机桌面，像原生应用一样打开，离线也能看已缓存内容。
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={handleInstall}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm text-xs font-mono tracking-[0.12em] uppercase transition-colors"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              添加到桌面
            </button>
            <button
              onClick={dismiss}
              className="px-4 py-2.5 rounded-sm border text-xs font-mono tracking-[0.12em] uppercase text-[var(--ink-3)] hover:text-[var(--ink)] transition-colors"
              style={{ borderColor: 'var(--line)' }}
            >
              稍后
            </button>
          </div>
        </div>
      </div>

      {/* iOS 手动安装说明 */}
      {showIOSHelp && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4" style={{ background: 'var(--overlay)' }}>
          <div
            className="w-full max-w-md rounded-sm border p-5"
            style={{ background: 'var(--panel)', borderColor: 'var(--line)' }}
            role="dialog"
            aria-label="iOS 安装步骤"
          >
            <h3 className="text-base font-semibold text-[var(--ink)] mb-3">iPhone / iPad 添加到主屏幕</h3>
            <ol className="space-y-3 text-sm text-[var(--ink-2)]">
              <li className="flex items-start gap-2.5">
                <Share className="w-4 h-4 mt-0.5 text-[var(--accent)] shrink-0" />
                <span>点击浏览器底部的「分享」按钮</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Plus className="w-4 h-4 mt-0.5 text-[var(--accent)] shrink-0" />
                <span>选择「添加到主屏幕」</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Download className="w-4 h-4 mt-0.5 text-[var(--accent)] shrink-0" />
                <span>确认名称后点「添加」，桌面会出现「启智AI」</span>
              </li>
            </ol>
            <button
              onClick={() => {
                setShowIOSHelp(false);
                dismiss();
              }}
              className="w-full mt-5 px-4 py-2.5 rounded-sm text-xs font-mono tracking-[0.12em] uppercase"
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
}
