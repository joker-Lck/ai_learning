'use client';

import { useAuthStore } from '@/stores';
import { appNavigate } from '@/lib/app-nav';
import UserSession from '@/lib/user-session';
import { LogIn, LogOut, Settings2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import ThemeToggle from '@/components/shared/ThemeToggle';

export default function FloatingMenu() {
  const { user, logout } = useAuthStore();
  const [loggedIn, setLoggedIn] = useState(false);
  const [display, setDisplay] = useState('');

  useEffect(() => {
    const check = () => {
      const hasToken = !!UserSession.getToken();
      const isGuest = UserSession.isGuest();
      setLoggedIn(hasToken && !isGuest);
      // 统一显示名
      const u = UserSession.readUser();
      setDisplay(u?.displayName || u?.username || user?.displayName || user?.username || '用户');
    };
    check();
    const interval = setInterval(check, 300);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogout = () => {
    logout();
    appNavigate('/');
  };

  const handleLogin = () => {
    appNavigate('/');
  };

  return (
    <div className="fixed top-3 sm:top-5 right-3 sm:right-5 z-50 flex items-center gap-1.5 sm:gap-2.5 max-w-[calc(100vw-1.5rem)]">
      {/* 品牌标识 */}
      <div className="flex items-center gap-2 sm:gap-2.5 mr-1 sm:mr-2">
        <div
          className="brand-logo w-8 h-8 grid grid-cols-3 grid-rows-3 gap-[2px] p-[2px] border border-[var(--accent)]"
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
        <span className="font-display font-bold text-sm tracking-[0.22em] text-[var(--ink)] hidden sm:block">
          QIZHI<span className="text-[var(--accent)]">.AI</span>
        </span>
      </div>

      {/* 昼夜切换 */}
      <ThemeToggle />

      {/* 用户状态 */}
      {loggedIn ? (
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="flex items-center gap-2 px-2.5 sm:px-3.5 py-2 rounded-sm border border-[var(--line)]"
            style={{ background: 'var(--glass-bg)', backdropFilter: 'blur(12px)' }}
          >
            <User className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span className="text-xs font-mono tracking-[0.08em] text-[var(--ink-2)] max-w-[64px] sm:max-w-none truncate">{display}</span>
          </div>
          <a
            onClick={() => appNavigate('/settings/models')}
            role="button"
            title="设置"
            className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-sm border border-[var(--line)] text-xs font-mono tracking-[0.12em] uppercase transition-colors duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)]"
            style={{ background: 'var(--glass-bg)', backdropFilter: 'blur(12px)', color: 'var(--ink-2)', cursor: 'pointer' }}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="mobile-hide-sm">设置</span>
          </a>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-sm border text-xs font-mono tracking-[0.12em] uppercase transition-colors duration-200"
            style={{
              background: 'var(--glass-bg)',
              borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
              color: 'var(--danger)',
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="mobile-hide-sm">退出</span>
          </button>
        </div>
      ) : (
        <button
          onClick={handleLogin}
          className="btn-solid px-4 sm:px-5 py-2 text-xs"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>登录</span>
        </button>
      )}
    </div>
  );
}

