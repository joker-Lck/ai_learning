'use client';

import { useEffect } from 'react';
import { appNavigate, appReplace } from '@/lib/app-nav';

export default function TutorPage() {
  useEffect(() => {
    appReplace('/dashboard?module=tutor');
  }, []);
  return null;
}


