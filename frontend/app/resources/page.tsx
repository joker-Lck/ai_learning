'use client';

import { useEffect } from 'react';

export default function ResourcesPage() {
  useEffect(() => {
    window.location.replace('/dashboard?module=resources');
  }, []);
  return null;
}

