'use client';

import { Suspense, useEffect, useState } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';
import { useAuthStore } from '@/stores';
import DashboardContent from '@/components/DashboardContent';

export default function DashboardPage() {
  const { restoreAuth } = useAuthStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const hasToken = !!localStorage.getItem('auth_token');
    const isGuest = localStorage.getItem('is_guest') === 'true';
    if (!hasToken && !isGuest) {
      appNavigate('/');
      return;
    }
    restoreAuth();
    setReady(true);
  }, []);

  if (!ready) return null;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <Suspense fallback={null}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

