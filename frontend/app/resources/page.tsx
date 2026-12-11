'use client';

import { useEffect } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';

export default function ResourcesPage() {
  useEffect(() => {
    appReplace('/dashboard?module=resources');
  }, []);
  return null;
}


