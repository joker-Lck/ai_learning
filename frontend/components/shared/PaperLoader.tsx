'use client';

import './PaperLoader.css';

/**
 * 纸感加载动画 —— 与登录页掉落硬币同语言的轻量版（纯 CSS，无 JS 动画开销）
 * 用法：<PaperLoader /> 页面级居中  ·  <PaperLoader compact /> 行内小尺寸
 */
export default function PaperLoader({
  label = 'LOADING..',
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <span className="paper-loader-compact" role="status" aria-label="加载中">
        <span className="plc-dot" /><span className="plc-dot" /><span className="plc-dot" />
      </span>
    );
  }
  return (
    <div className="paper-loader" role="status" aria-label="加载中">
      <div className="pl-stage">
        <svg viewBox="0 0 220 120" className="pl-svg" aria-hidden="true">
          {/* 底部两摞硬币 */}
          <g fill="none" stroke="#1a1814" strokeWidth="2.2" strokeLinecap="round">
            {[70, 150].map((cx) =>
              [0, 1, 2].map((i) => (
                <g key={`${cx}-${i}`} transform={`translate(${cx},${92 - i * 11})`}>
                  <ellipse cx="0" cy="0" rx="18" ry="7" />
                  <path d="M-18,0 L-18,-5.5 A18,7 0 0,1 18,-5.5 L18,0" />
                </g>
              ))
            )}
          </g>
          {/* 掉落的三枚（定位由 CSS transform 控制） */}
          <g fill="none" stroke="#1a1814" strokeWidth="2.2" strokeLinecap="round">
            <g className="pl-coin pl-coin-1">
              <circle cx="0" cy="0" r="11" />
              <path d="M-4,0 L4,0 M0,-4 L0,4" strokeWidth="1.6" />
            </g>
            <g className="pl-coin pl-coin-2">
              <circle cx="0" cy="0" r="11" />
              <path d="M-4,0 L4,0 M0,-4 L0,4" strokeWidth="1.6" />
            </g>
            <g className="pl-coin pl-coin-3">
              <circle cx="0" cy="0" r="11" />
              <path d="M-4,0 L4,0 M0,-4 L0,4" strokeWidth="1.6" />
            </g>
          </g>
        </svg>
      </div>
      <p className="pl-label">{label}</p>
    </div>
  );
}
