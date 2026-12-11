'use client';

import { useEffect } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';

export default function LearningPathPage() {
  useEffect(() => {
    appReplace('/dashboard?module=path');
  }, []);
  return null;
}


