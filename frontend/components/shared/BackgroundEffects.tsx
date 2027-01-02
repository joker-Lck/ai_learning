/**
 * 纸感背景 —— 稿纸纹理由 body 承担 + 手绘大插画铺底
 * 与登录页同一套视觉：摊开纸页 / 铅笔 / 笔迹
 */
'use client';

import { memo } from 'react';
import PaperScene from '@/components/shared/PaperScene';

export const FullBackground = memo(function FullBackground() {
  return (
    <div
      className="absolute inset-0 pointer-events-none z-0 paper-bg overflow-hidden"
      aria-hidden="true"
    >
      <PaperScene dim />
    </div>
  );
});

export const DashboardBackground = memo(function DashboardBackground() {
  return (
    <div
      className="absolute inset-0 pointer-events-none z-0 paper-bg overflow-hidden"
      aria-hidden="true"
    >
      <PaperScene dim />
    </div>
  );
});
