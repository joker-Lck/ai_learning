'use client';

import { useEffect } from 'react';

export default function AssessmentPage() {
  useEffect(() => {
    window.location.replace('/dashboard?module=assessment');
  }, []);
  return null;
}

