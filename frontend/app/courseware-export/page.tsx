'use client';

import { appNavigate } from '@/lib/app-nav';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, FileCode, FileText, Film, Loader2, Package, Sparkles, Upload } from 'lucide-react';
import {
  exportCourseware,
  getCoursewareDownloadUrl,
  listCoursewareExports,
  type ExportResult,
} from '@/lib/export-api';

const SAMPLE_SLIDES = {
  title: '函数的概念',
  slides: [
    {
      type: 'slide',
      title: '学习目标',
      content: ['理解函数的定义', '掌握定义域与值域', '能判断两个函数是否相同'],
      narration: '同学们，今天我们一起来学习函数的概念。',
    },
    {
      type: 'quiz',
      title: '随堂测验',
      quiz: {
        question: '下列哪个对应关系是函数？',
        options: ['一个 x 对应多个 y', '每个 x 都有唯一 y 与之对应', 'y 随 x 任意变化', '只有图像连续才是函数'],
        answer: 1,
        explanation: '函数要求定义域内每个 x 都有唯一的 y 与之对应。',
      },
    },
    {
      type: 'discussion',
      title: '课堂讨论',
      bubbles: ['生活中有哪些"输入—输出"的例子？', '自动售货机投币出货算函数吗？', '为什么说"每个输入只能有一个输出"？'],
    },
    {
      type: 'interactive',
      title: '互动演示',
      interactive: { kind: 'wave', params: { amplitude: 40, frequency: 2 }, caption: '拖动滑杆观察波动变化' },
      content: ['用模拟器观察参数对图像的影响'],
    },
    {
      type: 'whiteboard',
      title: '板书回顾',
      caption: '函数三要素：定义域、对应关系、值域',
      diagram: '左侧为定义域圆圈，箭头指向右侧值域圆圈，标注对应关系 f',
      actions: [
        { type: 'circle', cx: 200, cy: 180, r: 80, color: '#E8833A', width: 3 },
        { type: 'line', x1: 300, y1: 180, x2: 560, y2: 180, color: '#F2A66B', width: 3 },
        { type: 'text', x: 400, y: 140, text: 'f', color: '#E8833A' },
      ],
    },
  ],
};

const FORMAT_OPTIONS = [
  { key: 'pptx', label: 'PPTX', icon: FileText, desc: '教师版/学生版幻灯片' },
  { key: 'html', label: '离线 HTML', icon: FileCode, desc: '单文件课堂播放器' },
  { key: 'mp4', label: 'MP4', icon: Film, desc: '配音视频（无 ffmpeg 降级帧包）' },
] as const;

export default function CoursewareExportPage() {
  const [title, setTitle] = useState('函数的概念');
  const [jsonText, setJsonText] = useState(JSON.stringify(SAMPLE_SLIDES, null, 2));
  const [format, setFormat] = useState<'pptx' | 'html' | 'mp4'>('html');
  const [withNarration, setWithNarration] = useState(() => {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem('pref_export_narration') !== '0';
  });
  const [studentVersion, setStudentVersion] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<any[]>([]);

  const loadHistory = useCallback(async () => {
    try {
      const res: any = await listCoursewareExports();
      if (res?.success) setHistory(res.data?.exports || []);
    } catch {
      /* 未登录或后端未就绪时静默 */
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleExport = async () => {
    setError('');
    setResult(null);
    let slides: any;
    try {
      slides = JSON.parse(jsonText);
    } catch {
      setError('slides JSON 解析失败，请检查格式');
      return;
    }
    setLoading(true);
    try {
      const payload: any = {
        title: title.trim() || '未命名课件',
        format,
        with_narration: withNarration,
        student_version: studentVersion,
      };
      if (Array.isArray(slides)) {
        payload.slides = slides;
      } else if (slides && Array.isArray(slides.slides)) {
        payload.slides = slides;
        if (slides.title && !title.trim()) payload.title = slides.title;
      } else if (slides && Array.isArray(slides.session_scenes)) {
        payload.session_scenes = slides.session_scenes;
        if (slides.title) payload.title = slides.title;
      } else {
        setError('JSON 需为 {title, slides:[...]} 或 scenes 数组');
        return;
      }
      const res = await exportCourseware(payload);
      setResult(res);
      if (!res.success && !res.file_path) setError(res.message || '导出失败');
      loadHistory();
    } catch (e: any) {
      setError(e?.message || '导出请求失败');
    } finally {
      setLoading(false);
    }
  };

  const downloadHref = (rec: any) =>
    rec?.download_url || (rec?.id ? getCoursewareDownloadUrl(rec.id, rec.format || format) : '');

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-center gap-3 mb-2">
          <a
            onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/[0.04] text-white/70 text-sm hover:text-white hover:border-amber-400/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> 返回工作台
          </a>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center">
            <Package className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">课件导出工作台</h1>
            <p className="text-white/45 text-sm">PPTX / 离线 HTML / MP4 — 一次导出，随时带走</p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 左：配置 */}
          <div className="lg:col-span-2 space-y-5">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <label className="block text-sm text-white/60 mb-2">课件标题</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：函数的概念"
                className="w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-4 py-2.5 text-white outline-none focus:border-amber-400/50"
              />

              <label className="block text-sm text-white/60 mt-5 mb-2">
                slides / scenes JSON（{'{title, slides:[...]}'})
              </label>
              <textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                rows={16}
                spellCheck={false}
                className="w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-4 py-3 text-white/85 text-xs font-mono outline-none focus:border-amber-400/50"
              />
              <div className="flex items-center gap-3 mt-2">
                <button
                  onClick={() => setJsonText(JSON.stringify(SAMPLE_SLIDES, null, 2))}
                  className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/20 text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  <Sparkles className="w-3 h-3 inline mr-1" />
                  填入示例
                </button>
                <button
                  onClick={() => setJsonText('')}
                  className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-white/55 hover:text-white/80 transition-colors"
                >
                  清空
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="text-sm text-white/60 mb-3">导出格式</div>
              <div className="grid grid-cols-3 gap-3">
                {FORMAT_OPTIONS.map((f) => {
                  const Icon = f.icon;
                  const active = format === f.key;
                  return (
                    <button
                      key={f.key}
                      onClick={() => setFormat(f.key)}
                      className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                        active
                          ? 'border-amber-400/50 bg-amber-500/12'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-amber-400' : 'text-white/45'}`} />
                      <div className={`text-sm font-medium ${active ? 'text-amber-300' : 'text-white/85'}`}>{f.label}</div>
                      <div className="text-[11px] text-white/40 mt-0.5 leading-snug">{f.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-4 mt-5">
                <label className="flex items-center gap-2 text-sm text-white/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={withNarration}
                    onChange={(e) => setWithNarration(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  生成配音（TTS，失败不影响导出）
                </label>
                <label className="flex items-center gap-2 text-sm text-white/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studentVersion}
                    onChange={(e) => setStudentVersion(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  学生版（PPTX 隐藏答案与解析）
                </label>
              </div>

              <button
                onClick={handleExport}
                disabled={loading}
                className="mt-5 w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#2A1600] font-semibold py-3 flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {loading ? '导出中…（TTS/视频合成可能较久）' : '开始导出'}
              </button>
            </div>
          </div>

          {/* 右：结果与历史 */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="text-sm text-white/60 mb-3">导出结果</div>
              {error && (
                <div className="rounded-xl border border-red-400/25 bg-red-500/10 text-red-300 text-sm px-3 py-2.5">
                  {error}
                </div>
              )}
              {!error && !result && (
                <div className="text-white/35 text-sm py-6 text-center">尚未导出</div>
              )}
              {result && (
                <div className="space-y-3">
                  <div
                    className={`rounded-xl border px-3 py-2.5 text-sm ${
                      result.success
                        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    {result.message}
                  </div>
                  {result.file_path && (
                    <div className="text-xs text-white/45 break-all">产物：{result.file_path}</div>
                  )}
                  {(result.download_url || result.export_id) && (
                    <a
                      href={
                        result.download_url ||
                        getCoursewareDownloadUrl(result.export_id as number, format)
                      }
                      className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20 py-2.5 text-sm transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      下载导出文件
                    </a>
                  )}
                  {result.degraded && (
                    <div className="text-[11px] text-white/40 leading-relaxed">
                      MP4 需要 ffmpeg；本次已降级为 PNG 帧 + 配音 ZIP 包，安装 ffmpeg 后可重新导出。
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm text-white/60">导出记录</div>
                <button
                  onClick={loadHistory}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.1] text-white/55 hover:text-white/80"
                >
                  刷新
                </button>
              </div>
              {history.length === 0 ? (
                <div className="text-white/35 text-sm py-4 text-center">暂无记录</div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-auto pr-1">
                  {history.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2"
                    >
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 uppercase shrink-0">
                        {rec.format}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-white/80 truncate">{rec.title}</div>
                        <div className="text-[10px] text-white/35">{rec.created_at}</div>
                      </div>
                      {downloadHref(rec) && (
                        <a
                          href={downloadHref(rec)}
                          className="text-white/50 hover:text-amber-300 transition-colors"
                          title="下载"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
