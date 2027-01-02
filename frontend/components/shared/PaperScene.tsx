/**
 * 纸感背景大插画 —— 巨型摊开纸页 + 铅笔落纸 + 手写笔迹
 * 登录页全强度使用；内部页面 dim 淡化后铺底，内容浮在上面
 */

interface PaperSceneProps {
  /** 内部页面用淡化版，避免抢内容 */
  dim?: boolean;
}

export default function PaperScene({ dim = false }: PaperSceneProps) {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ opacity: dim ? 0.38 : 1 }}
      viewBox="0 0 1200 1300"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      {/* ═══ 上半幅：大笔迹 ═══ */}

      {/* 黄色荧光笔一抹（大） */}
      <path
        d="M250,300 q130,-22 280,4 q130,22 250,-10"
        fill="none" stroke="#f2e14c" strokeWidth="26" opacity="0.32" strokeLinecap="round"
        filter="url(#sk-b)"
      />

      {/* 大波浪下划线 */}
      <path
        d="M140,236 q24,-18 48,0 t48,0 t48,0 t48,0"
        fill="none" stroke="#1a1814" strokeWidth="3.2" opacity="0.28" strokeLinecap="round"
        filter="url(#sk-f)"
      />
      {/* 大对勾 */}
      <path
        d="M960,220 l34,44 l70,-92"
        fill="none" stroke="#1a1814" strokeWidth="4.4" opacity="0.3" strokeLinecap="round" strokeLinejoin="round"
        filter="url(#sk-a)"
      />
      {/* 大圈画 */}
      <path
        d="M140,470 q56,-44 124,-10 q60,30 22,78 q-38,44 -98,22 q-60,-24 -48,-90"
        fill="none" stroke="#1a1814" strokeWidth="3.2" opacity="0.26" strokeLinecap="round"
        filter="url(#sk-b)"
      />
      {/* 大箭头 */}
      <path
        d="M1030,470 l92,52 m0,0 l-36,-4 m36,4 l-13,-32"
        fill="none" stroke="#1a1814" strokeWidth="3.4" opacity="0.28" strokeLinecap="round" strokeLinejoin="round"
        filter="url(#sk-f)"
      />

      {/* ═══ 中段：稀疏小笔迹 ═══ */}
      <g opacity="0.18" filter="url(#sk-b)" strokeLinecap="round" fill="none" stroke="#1a1814">
        <path d="M80,620 l54,0 M92,638 l40,0" strokeWidth="2.6" />
        <path d="M1080,640 l48,0 M1092,658 l34,0" strokeWidth="2.6" />
        <path d="M60,860 q22,-14 44,0 t44,0" strokeWidth="2.8" />
        <path d="M1090,880 q22,-14 44,0 t44,0" strokeWidth="2.8" />
      </g>

      {/* ═══ 下半幅：巨型摊开的纸页 ═══ */}
      <g filter="url(#sk-f)" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M30,1295 Q30,980 96,910 L556,762 Q600,752 644,762 L1104,910 Q1170,980 1170,1295 Z"
          fill="none" stroke="#1a1814" strokeWidth="6"
        />
        <path d="M600,764 L600,1290" fill="none" stroke="#1a1814" strokeWidth="4.6" />
        <path d="M160,1010 Q330,932 528,882" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M172,1062 Q342,984 540,934" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M184,1114 Q354,1036 552,986" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M196,1166 Q366,1088 564,1038" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M208,1218 Q378,1140 576,1090" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M672,882 Q870,932 1040,1010" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M660,934 Q858,984 1028,1062" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M648,986 Q846,1036 1016,1114" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M636,1038 Q834,1088 1004,1166" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
        <path d="M624,1090 Q822,1140 992,1218" fill="none" stroke="#1a1814" strokeWidth="3" opacity="0.5" />
      </g>

      {/* 笔尖落纸处的随手划痕 */}
      <g filter="url(#sk-b)" opacity="0.55">
        <path
          d="M356,1150 q60,-14 118,2 q40,8 76,-2"
          fill="none" stroke="#1a1814" strokeWidth="5" strokeLinecap="round"
        />
      </g>

      {/* 巨大铅笔 —— 笔尖抵在纸上 */}
      <g filter="url(#sk-a)" strokeLinecap="round" strokeLinejoin="round" transform="translate(-382,927) rotate(135 1042 123)">
        <rect x="120" y="92" width="800" height="62" rx="11" fill="none" stroke="#1a1814" strokeWidth="5" />
        <path d="M120,123 L920,123" fill="none" stroke="#1a1814" strokeWidth="2.2" opacity="0.35" />
        <path d="M920,92 L1042,123 L920,154 Z" fill="none" stroke="#1a1814" strokeWidth="5" />
        <path d="M998,111 L1042,123 L998,135 Z" fill="#1a1814" stroke="#1a1814" strokeWidth="2.8" />
        <path d="M120,92 L68,92 Q44,92 44,123 Q44,154 68,154 L120,154" fill="none" stroke="#1a1814" strokeWidth="5" />
        <path d="M86,92 L86,154" fill="none" stroke="#1a1814" strokeWidth="2.8" />
      </g>

      {/* 书旁的涂抹笔迹 */}
      <g filter="url(#sk-a)" strokeLinecap="round" fill="none" stroke="#1a1814" opacity="0.3">
        <path d="M80,940 l72,0 M94,962 l54,0 M86,984 l64,0" strokeWidth="3" />
        <path d="M1030,900 q28,-16 56,0 t56,0" strokeWidth="3" />
      </g>
    </svg>
  );
}
