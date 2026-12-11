'use client';

import { useEffect } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';

export default function ProfilePage() {
  useEffect(() => {
    appReplace('/dashboard?module=profile');
  }, []);
  return null;
}


