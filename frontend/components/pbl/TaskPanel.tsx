'use client';

import { useState, useEffect } from 'react';
import {
  CheckSquare, Square, Save, CheckCircle2, Loader2,
  ClipboardList, NotebookPen, PackageCheck, ListChecks,
} from 'lucide-react';
import type { PblMilestone } from '@/lib/pbl-api';

interface TaskPanelProps {
  milestone: PblMilestone | null;
  saving: boolean;
  onSave: (patch: {
    status?: 'pending' | 'in_progress' | 'done';
    notes?: string;
    deliverable_text?: string;
  }) => Promise<void>;
}

export default function TaskPanel({ milestone, saving, onSave }: TaskPanelProps) {
  const [checked, setChecked] = useState<boolean[]>([]);
  const [notes, setNotes] = useState('');
  const [deliverable, setDeliverable] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!milestone) return;
    setChecked((milestone.tasks || []).map(() => false));
    setNotes(milestone.notes || '');
    setDeliverable(milestone.deliverable_text || '');
    setDirty(false);
  }, [milestone?.idx, milestone?.notes, milestone?.deliverable_text, milestone?.status]);

  if (!milestone) {
    return (
      <div className="glass rounded-2xl p-8 text-center text-white/40">
        <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-40" />
        请选择左侧的里程碑查看任务清单
      </div>
    );
  }

  const toggleTask = (i: number) => {
    setChecked((prev) => prev.map((v, j) => (j === i ? !v : v)));
    setDirty(true);
  };

  const save = async (status?: 'pending' | 'in_progress' | 'done') => {
    await onSave({ status, notes, deliverable_text: deliverable });
    setDirty(false);
  };

  const doneCount = checked.filter(Boolean).length;
  const total = checked.length || 1;
  const isDone = milestone.status === 'done';

  return (
    <div className="glass rounded-2xl p-6 space-y-6">
      {/* 标题 */}
      <div>
        <div className="flex items-center gap-2 text-xs text-amber-400/80 font-mono mb-1.5">
          <ListChecks className="w-3.5 h-3.5" /> MILESTONE {milestone.idx}
          <span className="text-white/25">·</span>
          <span className="text-white/40">预计 {milestone.estimated_days} 天</span>
        </div>
        <h3 className="text-white font-bold text-xl leading-snug">{milestone.title}</h3>
        <p className="text-white/55 text-sm mt-2 leading-relaxed">{milestone.objective}</p>
      </div>

      {/* 任务清单 */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-white/70 text-sm font-medium flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-amber-400" /> 任务清单
          </h4>
          <span className="text-xs text-white/40 font-mono">
            {doneCount}/{milestone.tasks?.length || 0} 完成
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mb-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
            style={{ width: `${Math.round((doneCount / total) * 100)}%` }}
          />
        </div>
        <ul className="space-y-2">
          {(milestone.tasks || []).map((t, i) => (
            <li key={i}>
              <button
                onClick={() => toggleTask(i)}
                className={`w-full flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition border ${
                  checked[i]
                    ? 'bg-emerald-500/10 border-emerald-400/25'
                    : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                }`}
              >
                {checked[i] ? (
                  <CheckSquare className="w-4.5 h-4.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4.5 h-4.5 text-white/30 shrink-0 mt-0.5" />
                )}
                <span className={`text-sm leading-relaxed ${checked[i] ? 'text-white/45 line-through' : 'text-white/80'}`}>
                  {t}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* 验收标准 */}
      <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4">
        <h4 className="text-white/70 text-sm font-medium mb-2 flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-amber-400" /> 验收标准
        </h4>
        <ul className="space-y-1.5">
          {(milestone.check_criteria || []).map((c, i) => (
            <li key={i} className="text-white/55 text-sm flex items-start gap-2">
              <span className="text-amber-400/70 mt-0.5">›</span> {c}
            </li>
          ))}
        </ul>
        <div className="mt-3 pt-3 border-t border-white/10">
          <span className="text-white/40 text-xs">交付物要求：</span>
          <span className="text-white/65 text-sm">{milestone.deliverable}</span>
        </div>
      </div>

      {/* 交付物 */}
      <div>
        <label className="block text-white/70 text-sm font-medium mb-2 flex items-center gap-2">
          <Save className="w-4 h-4 text-amber-400" /> 我的交付物
        </label>
        <textarea
          value={deliverable}
          onChange={(e) => { setDeliverable(e.target.value); setDirty(true); }}
          rows={5}
          placeholder="粘贴或撰写本阶段交付物内容（方案、代码、作品说明、成果链接…）"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white/85 text-sm placeholder:text-white/25 focus:border-amber-400/60 focus:outline-none resize-y"
        />
      </div>

      {/* 阶段笔记 */}
      <div>
        <label className="block text-white/70 text-sm font-medium mb-2 flex items-center gap-2">
          <NotebookPen className="w-4 h-4 text-amber-400" /> 阶段笔记
        </label>
        <textarea
          value={notes}
          onChange={(e) => { setNotes(e.target.value); setDirty(true); }}
          rows={3}
          placeholder="记录你的思考、遇到的问题、关键发现…"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white/85 text-sm placeholder:text-white/25 focus:border-amber-400/60 focus:outline-none resize-y"
        />
      </div>

      {/* 操作按钮 */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          onClick={() => save()}
          disabled={saving || !dirty}
          className="btn-ghost px-5 py-2.5 rounded-xl text-sm disabled:opacity-40"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          保存进度
        </button>
        {!isDone ? (
          <button
            onClick={() => save('done')}
            disabled={saving}
            className="btn-solid px-5 py-2.5 rounded-xl text-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            标记完成
          </button>
        ) : (
          <button
            onClick={() => save('in_progress')}
            disabled={saving}
            className="btn-ghost px-5 py-2.5 rounded-xl text-sm disabled:opacity-40"
          >
            重新打开
          </button>
        )}
        {dirty && <span className="text-amber-400/70 text-xs">有未保存的修改</span>}
      </div>
    </div>
  );
}
