'use client';

import { useEffect } from 'react';
import { checkUiUpdate, isOtaEnabled } from '@/lib/ota-update';

/** 启动时检测界面热更新（服务端有新版则切换到线上界面） */
export default function OtaBoot() {
  useEffect(() => {
    if (!isOtaEnabled()) return;

    const run = () => {
      checkUiUpdate({ silent: true }).catch(() => {});
    };

    // 延迟 1s，避开首屏渲染
    const t = window.setTimeout(run, 1000);
    // 从后台回到前台 / 可见时再检查
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        window.setTimeout(run, 300);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return null;
}
