'use client';

/**
 * 手机端安全输入框（非受控）
 *
 * 部分 Android/iOS WebView + 中文输入法下，受控 value/onChange 会丢字，
 * 导致「后面输入把前面清掉」「提交时读到空值」。这里改为非受控 + ref 取值。
 */
import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export const MobileInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    /** 外部需要同步一份值时用（不参与渲染） */
    onValue?: (v: string) => void;
  }
>(function MobileInput({ className, onInput, onValue, defaultValue, ...rest }, ref) {
  return (
    <input
      {...rest}
      ref={ref}
      defaultValue={defaultValue}
      className={className}
      onInput={(e) => {
        const v = (e.target as HTMLInputElement).value;
        onValue?.(v);
        onInput?.(e);
      }}
    />
  );
});

export const MobileTextarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & {
    onValue?: (v: string) => void;
  }
>(function MobileTextarea({ className, onInput, onValue, defaultValue, ...rest }, ref) {
  return (
    <textarea
      {...rest}
      ref={ref}
      defaultValue={defaultValue}
      className={className}
      onInput={(e) => {
        const v = (e.target as HTMLTextAreaElement).value;
        onValue?.(v);
        onInput?.(e);
      }}
    />
  );
});

/** 读取输入值：优先 ref，其次表单元素 */
export function readInput(ref: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>): string {
  return (ref.current?.value ?? '').trim();
}

export default MobileInput;
