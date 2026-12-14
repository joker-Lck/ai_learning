'use client';

import { useEffect, useRef, useState } from 'react';

interface MermaidDiagramProps {
  chart: string;
}

let mermaidInstance: any = null;
let mermaidId = 0;

/**
 * 清洗 Mermaid 语法：AI 生成的图表常混入中文破折号箭头、全角符号、
 * 节点标签里的特殊字符，导致解析失败。这里统一修复。
 */
function sanitizeMermaid(input: string): string {
  let s = input;
  // 代码围栏
  s = s.replace(/^```(?:mermaid)?\s*/i, '').replace(/```\s*$/, '');
  // 中文/全角箭头 → 标准 -->
  s = s.replace(/[—–─]{1,3}\s*>/g, '-->');
  s = s.replace(/→/g, '-->');
  s = s.replace(/←/g, '<--');
  s = s.replace(/⇒/g, '==>');
  // 全角冒号/竖线在边标签里
  s = s.replace(/\|([^|\n]*)\|/g, (_m, label: string) => {
    const clean = String(label).replace(/["“”]/g, "'").replace(/[：]/g, ':');
    return `|"${clean}"|`;
  });
  // 节点文本里的双引号、换行
  s = s.replace(/\[([^\]\n]*)\]/g, (_m, label: string) => {
    const clean = String(label).replace(/["“”]/g, "'").replace(/\s+/g, ' ').trim();
    return `[${clean}]`;
  });
  s = s.replace(/\{([^\}\n]*)\}/g, (_m, label: string) => {
    const clean = String(label).replace(/["“”]/g, "'").replace(/\s+/g, ' ').trim();
    return `{${clean}}`;
  });
  // 去掉行尾多余空格
  s = s.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');
  return s.trim();
}

async function getMermaid() {
  if (!mermaidInstance) {
    const mermaid = (await import('mermaid')).default;
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      themeVariables: {
        primaryColor: '#1e3a5f',
        primaryTextColor: 'var(--ink-2)',
        primaryBorderColor: 'var(--accent)',
        lineColor: 'var(--accent)',
        secondaryColor: 'var(--panel)',
        tertiaryColor: '#162033',
        fontFamily: 'system-ui, sans-serif',
      },
      flowchart: { curve: 'basis', padding: 15 },
    });
    mermaidInstance = mermaid;
  }
  return mermaidInstance;
}

export default function MermaidDiagram({ chart }: MermaidDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    if (!chart?.trim()) return;

    let cancelled = false;
    const renderChart = async () => {
      try {
        const mermaid = await getMermaid();
        const id = `mermaid-${++mermaidId}`;
        const safeChart = sanitizeMermaid(chart);
        const { svg: renderedSvg } = await mermaid.render(id, safeChart);
        if (!cancelled) {
          setSvg(renderedSvg);
          setError(null);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || '图表渲染失败');
          setSvg('');
        }
      }
    };

    renderChart();
    return () => { cancelled = true; };
  }, [chart]);

  if (error) {
    return (
      <div className="mt-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-sm text-red-400">
        <div className="font-medium mb-1">⚠️ 图表渲染失败</div>
        <pre className="text-xs text-red-300/70 whitespace-pre-wrap">{chart}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="mt-2 p-3 text-white/40 text-sm">图表加载中...</div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="mt-2 p-3 bg-white/[0.03] rounded-lg border border-white/[0.06] overflow-x-auto
                 [&>svg]:max-w-full [&>svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
