/**
 * 全局手绘 SVG 滤镜 —— 给边框/线条/图标加手绘抖动毛边
 * 所有 sketch 滤镜统一放这里，各页面用 filter: url(#sk-a/b/f) 引用
 */
export default function SketchDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
      <defs>
        <filter id="sk-a">
          <feTurbulence type="turbulence" baseFrequency="0.028" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.3" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="sk-b">
          <feTurbulence type="turbulence" baseFrequency="0.04" numOctaves="2" seed="8" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="sk-f">
          <feTurbulence type="turbulence" baseFrequency="0.035" numOctaves="2" seed="14" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}
