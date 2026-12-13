'use client';

import { useEffect, useState } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';
import { useAuthStore } from '@/stores';
import UserSession from '@/lib/user-session';
import TeacherDashboard from '@/components/TeacherDashboard';

export default function TeacherPage() {
  const { restoreAuth } = useAuthStore();
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const token = UserSession.getToken();
    if (!token) {
      appNavigate('/');
      return;
    }
    restoreAuth();

    // 统一用户模型判断角色
    const user = UserSession.restoreSession();
    const role = user?.role || '';
    if (role === 'teacher' || role === 'admin') {
      setReady(true);
    } else {
      setDenied(true);
    }
  }, []);

  if (denied) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <p className="text-white/40 text-lg mb-4">仅限老师 / 管理员访问</p>
          <a onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }} className="text-purple-400 hover:text-purple-300 underline text-sm">
            返回学生端 →
          </a>
        </div>
      </div>
    );
  }

  if (!ready) return null;

  return <TeacherDashboard />;
}

