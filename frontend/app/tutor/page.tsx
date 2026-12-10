'use client';

import { useEffect } from 'react';

export default function TutorPage() {
  useEffect(() => {
    window.location.replace('/dashboard?module=tutor');
  }, []);
  return null;
}

