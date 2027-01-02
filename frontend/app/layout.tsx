// Polyfill for older browsers
import '../polyfill';

import type { Metadata, Viewport } from 'next';
import '@/styles/globals.css';
import PwaInstall from '@/components/shared/PwaInstall';
import OtaBoot from '@/components/shared/OtaBoot';
import ApkUpdatePrompt from '@/components/shared/ApkUpdatePrompt';
import SketchDefs from '@/components/shared/SketchDefs';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#121214',
};

export const metadata: Metadata = {
  title: {
    default: '启智',
    template: '%s | 启智',
  },
  description: '基于多智能体协作的 AI 自适应学习引擎 — 6大智能体协同，个性化学习路径，班级学情管理',
  applicationName: '启智',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '启智',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  keywords: ['AI教学', '个性化学习', '智能辅导', '学习资源生成', '多智能体', '班级管理', '学情分析'],
  authors: [{ name: 'AI Learning Team' }],
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    title: '多模态 AI 教学智能体',
    description: '基于多智能体协同架构的个性化学习辅助系统',
    siteName: '启智',
  },
  robots: {
    index: true,
    follow: true,
  },
};

/* 主题已固定为纸感单主题；仅保留字号缩放初始化 */
const themeInitScript = `(function(){try{var fs=localStorage.getItem('qizhi_font_scale');var map={small:0.88,standard:1,large:1.12};document.documentElement.style.setProperty('--ui-font-scale',String(map[fs]||1));}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script src="/ui-version.js" defer></script>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+SC:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <meta httpEquiv="x-dns-prefetch-control" content="on" />
      </head>
      <body className="min-h-screen antialiased" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
        <SketchDefs />
        {children}
        <PwaInstall />
        <OtaBoot />
        <ApkUpdatePrompt />
      </body>
    </html>
  );
}
