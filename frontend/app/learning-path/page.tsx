'use client';

import { useEffect } from 'react';

export default function LearningPathPage() {
  useEffect(() => {
    window.location.replace('/dashboard?module=path');
  }, []);
  return null;
}

