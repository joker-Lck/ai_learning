'use client';

import { useEffect } from 'react';
import { checkUiUpdate, isOtaEnabled } from '@/lib/ota-update';

/** 启动时检测界面热更新（服务端有新版则切换到线上界面） */
export default function OtaBoot() {
  useEffect(() => {
    if (!isOtaEnabled()) return;
    // 延迟 1s，避开首屏渲染
    const t = window.setTimeout(() => {
      checkUiUpdate({ silent: true }).catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
