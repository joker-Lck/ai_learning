'use client';

import { useEffect } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';

export default function AssessmentPage() {
  useEffect(() => {
    appReplace('/dashboard?module=assessment');
  }, []);
  return null;
}


