'use client';

/**
 * 模型插槽设置页 /settings/models
 * 对接后端 /api/models/*（model_slots）：槽位切换 / provider 管理 / 热重载
 */

import { useCallback, useEffect, useState } from 'react';
import UserSession from '@/lib/user-session';
import { appNavigate } from '@/lib/app-nav';
import { getApiBase, setApiBase, getDefaultApiBase } from '@/lib/api-base';
import { FONT_SCALES, getFontScale, applyFontScale, type FontScale } from '@/lib/font-scale';
import {
  checkUiUpdate,
  getCurrentUiVersion,
  isOtaEnabled,
  isRemoteUi,
  pullLatestUi,
  setOtaEnabled,
  useBundledUi as switchToBundledUi,
} from '@/lib/ota-update';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Eye,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  ScanText,
  Settings2,
  Sun,
  Trash2,
  User,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import {
  getModelProviders,
  getModelSlots,
  reloadModelConfig,
  updateModelSlot,
  upsertModelProvider,
  type ModelProvider,
  type ModelSlot,
} from '@/lib/models-api';

const SLOT_ICONS: Record<string, { icon: any; label: string; color: string }> = {
  llm: { icon: Brain, label: '对话', color: 'text-[var(--accent)] bg-[var(--accent-soft)]' },
  llm_fast: { icon: Brain, label: '快速', color: 'text-[var(--accent)] bg-[var(--accent-soft)]' },
  llm_deep: { icon: Brain, label: '深度', color: 'text-[var(--accent)] bg-[var(--accent-soft)]' },
  vision: { icon: Eye, label: '视觉', color: 'text-[var(--info)] bg-[var(--accent-soft)]' },
  image: { icon: ImageIcon, label: '图像', color: 'text-[var(--accent)] bg-[var(--accent-soft)]' },
  tts: { icon: Volume2, label: '语音', color: 'text-[var(--ok)] bg-[var(--accent-soft)]' },
  ocr: { icon: ScanText, label: 'OCR', color: 'text-[var(--danger)] bg-[var(--accent-soft)]' },
};

function slotMeta(slot: string) {
  return (
    SLOT_ICONS[slot] || { icon: Settings2, label: '模型', color: 'text-[var(--ink-2)] bg-[var(--glass-bg-hover)]' }
  );
}

export default function ModelsSettingsPage() {
  const [slots, setSlots] = useState<ModelSlot[]>([]);
  const [providers, setProviders] = useState<ModelProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState<string | null>(null);
  const [formProvider, setFormProvider] = useState('');
  const [formModel, setFormModel] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    base_url: '',
    api_key_env: '',
    fallback_api_key_env: '',
    api_key: '',
  });
  const [savingProvider, setSavingProvider] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // ── 账号 / 外观 / 偏好 ──
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('');
  const [pwOld, setPwOld] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [apiBaseInput, setApiBaseInput] = useState('');
  const [apiBaseSaved, setApiBaseSaved] = useState(false);
  const [uiVersion, setUiVersion] = useState('—');
  const [otaOn, setOtaOn] = useState(true);
  const [remoteUi, setRemoteUi] = useState(false);
  const [otaMsg, setOtaMsg] = useState('');
  const [apkVer, setApkVer] = useState('—');
  const [apkMsg, setApkMsg] = useState('');
  const defaultApiBase = getDefaultApiBase();
  const [pwSaving, setPwSaving] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [fontScale, setFontScale] = useState<FontScale>('standard');
  const [prefMode, setPrefMode] = useState<'standard' | 'deep_interactive'>('standard');
  const [prefAudio, setPrefAudio] = useState(true);
  const [prefNarr, setPrefNarr] = useState(true);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3600);
  };

  // ── 加载账号与偏好 ──
  useEffect(() => {
    try {
      const u = UserSession.readUser();
      setUsername(u ? u.displayName || u.username : '未登录');
      setRole(UserSession.roleLabel(u?.role));
    } catch {
      setUsername('未登录');
      setRole('学生');
    }
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
    const fs = getFontScale();
    setFontScale(fs);
    applyFontScale(fs);
    setPrefMode(localStorage.getItem('pref_classroom_mode') === 'deep_interactive' ? 'deep_interactive' : 'standard');
    setPrefAudio(localStorage.getItem('pref_classroom_audio') !== '0');
    setPrefNarr(localStorage.getItem('pref_export_narration') !== '0');
    setApiBaseInput(localStorage.getItem('api_base_url') || '');
    setUiVersion(getCurrentUiVersion());
    import('@/lib/apk-update').then((m) => setApkVer(m.getInstalledApkVersion())).catch(() => {});
    setOtaOn(isOtaEnabled());
    setRemoteUi(isRemoteUi());
    checkUiUpdate({ silent: true })
      .then((info) => {
        if (info?.ui_version) setUiVersion(info.ui_version);
      })
      .catch(() => {});
  }, []);

  const applyTheme = (t: 'dark' | 'light') => {
    setTheme(t);
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('qizhi-theme', t); } catch {}
    showToast('ok', `已切换到${t === 'dark' ? '夜间' : '白天'}模式`);
  };

  const savePref = (key: string, value: string, msg: string) => {
    try { localStorage.setItem(key, value); } catch {}
    showToast('ok', msg);
  };

  const handleChangePassword = async () => {
    if (!pwOld || !pwNew) {
      showToast('err', '请填写原密码与新密码');
      return;
    }
    if (pwNew.length < 6) {
      showToast('err', '新密码至少 6 位');
      return;
    }
    if (pwNew !== pwConfirm) {
      showToast('err', '两次输入的新密码不一致');
      return;
    }
    setPwSaving(true);
    try {
      const token = localStorage.getItem('auth_token') || '';
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ old_password: pwOld, new_password: pwNew }),
      }).then((r) => r.json());
      if (res.success) {
        showToast('ok', res.message || '密码已修改');
        setPwOld(''); setPwNew(''); setPwConfirm('');
      } else {
        showToast('err', res.message || res.error || '修改失败');
      }
    } catch {
      showToast('err', '网络错误');
    } finally {
      setPwSaving(false);
    }
  };

  const handleClearCache = () => {
    if (!window.confirm('将清除本地缓存的列表/画像/评估数据（不影响登录态与服务器数据），继续？')) return;
    try {
      const keep = new Set(['auth_token', 'user_info', 'is_guest', 'qizhi-theme', 'session_start']);
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || keep.has(k)) continue;
        if (
          k.startsWith('activity_logs_') || k.startsWith('generated_resources_') ||
          k.startsWith('profile_') || k.startsWith('radar_ai_scores_') ||
          k.startsWith('onboarding_done_') || k.startsWith('courses_') ||
          k.startsWith('grades_') || k.startsWith('pref_') || k.startsWith('classroom_')
        ) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
      showToast('ok', `已清除 ${toRemove.length} 条本地缓存`);
    } catch {
      showToast('err', '清除失败');
    }
  };

  const handleMemoryMaintenance = async () => {
    try {
      const token = UserSession.getToken() || '';
      const res = await fetch('/api/agent/memory/maintenance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: '{}',
      }).then((r) => r.json());
      showToast(res.success ? 'ok' : 'err', res.message || (res.success ? '记忆维护完成' : '维护失败'));
    } catch {
      showToast('err', '网络错误');
    }
  };

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [slotsRes, provRes]: any[] = await Promise.all([getModelSlots(), getModelProviders()]);
      setSlots(slotsRes?.data?.slots || []);
      setProviders(provRes?.data?.providers || []);
    } catch (e: any) {
      showToast('err', e?.message || '加载模型配置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openSwitch = (slot: ModelSlot) => {
    setSwitching(slot.slot);
    setFormProvider(slot.provider || providers[0]?.name || '');
    setFormModel(slot.model || '');
  };

  const handleSaveSlot = async () => {
    if (!switching || !formProvider.trim() || !formModel.trim()) {
      showToast('err', 'provider 与 model 均不能为空');
      return;
    }
    setSavingSlot(true);
    try {
      const res: any = await updateModelSlot(switching, formProvider.trim(), formModel.trim());
      if (res?.success) {
        showToast('ok', res.message || `槽位 ${switching} 已切换（立即生效）`);
        setSwitching(null);
        refresh();
      } else {
        showToast('err', res?.message || '切换失败');
      }
    } catch (e: any) {
      showToast('err', e?.message || '切换请求失败');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleAddProvider = async () => {
    if (!addForm.name.trim() || !addForm.base_url.trim()) {
      showToast('err', '名称与 base_url 不能为空');
      return;
    }
    setSavingProvider(true);
    try {
      const payload: any = { name: addForm.name.trim(), base_url: addForm.base_url.trim() };
      if (addForm.api_key_env.trim()) payload.api_key_env = addForm.api_key_env.trim();
      if (addForm.fallback_api_key_env.trim()) payload.fallback_api_key_env = addForm.fallback_api_key_env.trim();
      if (addForm.api_key.trim()) payload.api_key = addForm.api_key.trim();
      const res: any = await upsertModelProvider(payload);
      if (res?.success) {
        showToast('ok', res.message || 'provider 已保存');
        setShowAdd(false);
        setAddForm({ name: '', base_url: '', api_key_env: '', fallback_api_key_env: '', api_key: '' });
        refresh();
      } else {
        showToast('err', res?.message || '保存失败');
      }
    } catch (e: any) {
      showToast('err', e?.message || '保存请求失败');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleReload = async () => {
    try {
      const res: any = await reloadModelConfig();
      if (res?.success) {
        showToast('ok', res.message || '已重新加载配置');
        refresh();
      } else {
        showToast('err', res?.message || '重载失败');
      }
    } catch (e: any) {
      showToast('err', e?.message || '重载请求失败');
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
      <div className="max-w-5xl mx-auto px-6 py-10">
        {/* 头部 */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <a
              onClick={() => appNavigate('/dashboard')} role="button" style={{ cursor: 'pointer' }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--accent-soft-2)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> 返回工作台
            </a>
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft-2)] border border-[var(--accent-soft-2)] flex items-center justify-center">
              <Settings2 className="w-5 h-5 text-[var(--accent)]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[var(--ink)]">设置</h1>
              <p className="text-[var(--ink-3)] text-sm">账号 · 外观 · 偏好 · 模型插槽</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAdd((v) => !v)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] text-[var(--on-accent)] text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              添加 provider
            </button>
            <button
              onClick={handleReload}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              重新加载
            </button>
          </div>
        </div>

        {/* 热生效提示 */}
        <div className="mt-5 rounded-xl border border-[var(--accent-soft-2)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--ink-2)] leading-relaxed">
          修改即热生效，无需重启 / 无需改代码：切换槽位或保存 provider 后，后续请求立即按新绑定解析模型；
          密钥推荐用环境变量（api_key_env）管理，页面只展示脱敏值。
        </div>

        {/* ═══ 账号 ═══ */}
        <div className="mt-8 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-[var(--accent)]" />
            <div className="text-sm text-[var(--ink-2)] font-medium">账号</div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <div className="px-3.5 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)]">
              <span className="text-[var(--ink-3)] text-xs mr-2">当前用户</span>
              <span className="text-[var(--ink)] font-medium">{username}</span>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)]">
              <span className="text-[var(--ink-3)] text-xs mr-2">角色</span>
              <span className="text-[var(--accent)] font-medium">{role || '学生'}</span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { v: pwOld, set: setPwOld, ph: '原密码', type: 'password' },
              { v: pwNew, set: setPwNew, ph: '新密码（≥6位）', type: 'password' },
              { v: pwConfirm, set: setPwConfirm, ph: '确认新密码', type: 'password' },
            ].map((f, i) => (
              <input
                key={i}
                type={f.type}
                value={f.v}
                onChange={(e) => f.set(e.target.value)}
                placeholder={f.ph}
                className="rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            ))}
          </div>
          <button
            onClick={handleChangePassword}
            disabled={pwSaving}
            className="mt-3 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] disabled:opacity-50 text-[var(--on-accent)] text-sm font-semibold transition-colors"
          >
            {pwSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            修改密码
          </button>
        </div>

        {/* ═══ 服务器地址（App 联网） ═══ */}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-2">
            <Globe className="w-4 h-4 text-[var(--accent)]" />
            <div className="text-sm text-[var(--ink-2)] font-medium">服务器地址</div>
          </div>
          <p className="text-xs text-[var(--ink-3)] leading-relaxed mb-3">
            手机 App 联网用：填后端 API 地址（例如 <span className="font-mono text-[var(--accent)]">https://api.example.com/api</span>）。
            留空则使用安装包内置地址。修改后立即生效，无需重装。
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={apiBaseInput}
              onChange={(e) => setApiBaseInput(e.target.value)}
              placeholder={defaultApiBase}
              className="flex-1 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)] px-3 py-2.5 text-sm text-[var(--ink)] font-mono outline-none focus:border-[var(--accent)]"
            />
            <button
              onClick={() => {
                setApiBase(apiBaseInput);
                setApiBaseSaved(true);
                showToast('ok', apiBaseInput.trim() ? '服务器地址已保存' : '已恢复默认服务器地址');
                setTimeout(() => setApiBaseSaved(false), 2000);
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] text-[var(--on-accent)] text-sm font-semibold transition-colors"
            >
              {apiBaseSaved ? <CheckCircle2 className="w-4 h-4" /> : null}
              {apiBaseSaved ? '已保存' : '保存'}
            </button>
            <button
              onClick={() => {
                setApiBase('');
                setApiBaseInput('');
                showToast('ok', '已恢复默认服务器地址');
              }}
              className="px-4 py-2.5 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
            >
              恢复默认
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[var(--ink-4)] font-mono">
            当前：{apiBaseInput || defaultApiBase || '/api'}
          </p>
        </div>

        {/* ═══ 界面热更新 ═══ */}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-2">
            <RefreshCw className="w-4 h-4 text-[var(--accent)]" />
            <div className="text-sm text-[var(--ink-2)] font-medium">界面热更新</div>
          </div>
          <p className="text-xs text-[var(--ink-3)] leading-relaxed mb-3">
            开启后，发布新界面会自动同步到 App，<span className="text-[var(--accent)]">无需重新安装</span>。
            服务端发布命令：<span className="font-mono">node mobile/publish-ui.js</span>
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <div className="px-3.5 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)]">
              <span className="text-[var(--ink-3)] text-xs mr-2">界面版本</span>
              <span className="text-[var(--ink)] font-mono">{uiVersion}</span>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)]">
              <span className="text-[var(--ink-3)] text-xs mr-2">当前来源</span>
              <span className={remoteUi ? 'text-[var(--accent)] font-medium' : 'text-[var(--ink-2)] font-medium'}>
                {remoteUi ? '线上（可热更）' : '安装包内置'}
              </span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={async () => {
                setOtaMsg('正在检查更新…');
                const r = await pullLatestUi();
                setOtaMsg(r.message);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] text-[var(--on-accent)] text-sm font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              立即同步最新界面
            </button>
            <button
              onClick={() => {
                const next = !otaOn;
                setOtaOn(next);
                setOtaEnabled(next);
                showToast('ok', next ? '已开启界面自动更新' : '已关闭界面自动更新');
              }}
              className="px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
            >
              {otaOn ? '关闭自动更新' : '开启自动更新'}
            </button>
            {remoteUi && (
              <button
                onClick={() => switchToBundledUi()}
                className="px-4 py-2 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
              >
                使用内置界面
              </button>
            )}
          </div>
          {otaMsg && <p className="mt-2 text-xs text-[var(--accent)]">{otaMsg}</p>}

          {/* App 安装包更新 */}
          <div className="mt-4 pt-4 border-t border-[var(--line)]">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <div className="px-3.5 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)]">
                <span className="text-[var(--ink-3)] text-xs mr-2">App 版本</span>
                <span className="text-[var(--ink)] font-mono">{apkVer}</span>
              </div>
              <button
                onClick={async () => {
                  setApkMsg('正在检查更新…');
                  try {
                    const { checkApkUpdate } = await import('@/lib/apk-update');
                    const r = await checkApkUpdate();
                    if (r.hasUpdate && r.release) {
                      setApkMsg(`发现新版本 v${r.release.version}，请返回工作台按提示更新`);
                      showToast('ok', `发现新版本 v${r.release.version}`);
                    } else {
                      setApkMsg('已是最新版本');
                      showToast('ok', '已是最新版本');
                    }
                  } catch {
                    setApkMsg('检查失败，请稍后重试');
                  }
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] text-[var(--on-accent)] text-sm font-semibold transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                检查 App 更新
              </button>
            </div>
            {apkMsg && <p className="mt-2 text-xs text-[var(--accent)]">{apkMsg}</p>}
          </div>
        </div>

        {/* ═══ 外观 ═══ */}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-4">
            {theme === 'dark' ? <Moon className="w-4 h-4 text-[var(--accent)]" /> : <Sun className="w-4 h-4 text-[var(--accent)]" />}
            <div className="text-sm text-[var(--ink-2)] font-medium">外观</div>
          </div>
          <div className="flex gap-3">
            {([['dark', '夜间', Moon], ['light', '白天', Sun]] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => applyTheme(key)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  theme === key
                    ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-lg shadow-[0_4px_16px_rgba(var(--accent-rgb),0.35)]'
                    : 'bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-strong)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
          <div className="mt-4">
            <div className="text-sm text-[var(--ink-2)] font-medium mb-2">字体大小</div>
            <div className="flex gap-2">
              {FONT_SCALES.map((s) => (
                <button
                  key={s.key}
                  onClick={() => {
                    setFontScale(s.key);
                    applyFontScale(s.key);
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    fontScale === s.key
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[var(--ink-3)] mt-2">调整后立即生效，会记住你的选择</p>
          </div>
        </div>

        {/* ═══ 课堂与导出偏好 ═══ */}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Wrench className="w-4 h-4 text-[var(--accent)]" />
            <div className="text-sm text-[var(--ink-2)] font-medium">课堂与导出偏好</div>
          </div>
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-[var(--ink-2)]">课堂默认互动模式</div>
                <div className="text-xs text-[var(--ink-3)]">新建课堂时的默认选项，可随时更改</div>
              </div>
              <div className="flex gap-2">
                {([['standard', '标准互动'], ['deep_interactive', '深度互动']] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => { setPrefMode(k); savePref('pref_classroom_mode', k, `课堂默认模式已设为「${label}」`); }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      prefMode === k ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-[var(--ink-2)]">课堂旁白朗读</div>
                <div className="text-xs text-[var(--ink-3)]">进入课堂时是否默认开启 TTS 语音</div>
              </div>
              <button
                onClick={() => { const v = !prefAudio; setPrefAudio(v); savePref('pref_classroom_audio', v ? '1' : '0', `旁白朗读已默认${v ? '开启' : '关闭'}`); }}
                className={`w-28 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${prefAudio ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)]'}`}
              >
                {prefAudio ? '默认开启' : '默认关闭'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm text-[var(--ink-2)]">课件导出默认配音</div>
                <div className="text-xs text-[var(--ink-3)]">导出 PPTX / HTML / MP4 时默认合成旁白语音</div>
              </div>
              <button
                onClick={() => { const v = !prefNarr; setPrefNarr(v); savePref('pref_export_narration', v ? '1' : '0', `导出配音已默认${v ? '开启' : '关闭'}`); }}
                className={`w-28 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${prefNarr ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)]'}`}
              >
                {prefNarr ? '默认开启' : '默认关闭'}
              </button>
            </div>
          </div>
        </div>

        {/* ═══ 数据与维护 ═══ */}
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Trash2 className="w-4 h-4 text-[var(--accent)]" />
            <div className="text-sm text-[var(--ink-2)] font-medium">数据与维护</div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleMemoryMaintenance}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)] text-[var(--ink-2)] text-sm hover:text-[var(--ink)] hover:border-[var(--accent-soft-2)] transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> 记忆维护
            </button>
            <button
              onClick={handleClearCache}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--danger)] text-[var(--danger)] text-sm hover:bg-[var(--accent-soft)] transition-colors"
            >
              <Trash2 className="w-4 h-4" /> 清除本地缓存
            </button>
          </div>
        </div>

        {/* ═══ 模型插槽 ═══ */}
        <div className="mt-8 mb-3 text-sm text-[var(--ink-2)] font-medium">模型插槽</div>

        {/* 添加 provider 表单 */}
        {showAdd && (
          <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm text-[var(--ink-2)] font-medium">新增 / 更新 provider</div>
              <button onClick={() => setShowAdd(false)} className="text-[var(--ink-3)] hover:text-[var(--ink)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'name', label: '名称 *', ph: '例如：local / mimo / deepseek' },
                { key: 'base_url', label: 'Base URL *', ph: 'http://127.0.0.1:11434/v1' },
                { key: 'api_key_env', label: 'API Key 环境变量', ph: 'LOCAL_LLM_API_KEY' },
                { key: 'fallback_api_key_env', label: '备用 Key 环境变量', ph: 'MIMO_API_KEY' },
                { key: 'api_key', label: 'API Key（直接填写，不推荐）', ph: 'sk-...' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-[var(--ink-3)] mb-1.5">{f.label}</label>
                  <input
                    value={(addForm as any)[f.key]}
                    onChange={(e) => setAddForm((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.ph}
                    className="w-full rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={handleAddProvider}
              disabled={savingProvider}
              className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] disabled:opacity-50 text-[var(--on-accent)] text-sm font-medium transition-colors"
            >
              {savingProvider ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              保存 provider
            </button>
          </div>
        )}

        {/* 槽位表格 */}
        <div className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
            <div className="text-sm text-[var(--ink-2)] font-medium">槽位绑定（{slots.length}）</div>
            {loading && <Loader2 className="w-4 h-4 text-[var(--ink-3)] animate-spin" />}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[var(--ink-3)] text-xs">
                  <th className="text-left font-normal px-5 py-3">槽位</th>
                  <th className="text-left font-normal px-5 py-3">当前绑定</th>
                  <th className="text-left font-normal px-5 py-3">Base URL</th>
                  <th className="text-left font-normal px-5 py-3">密钥</th>
                  <th className="text-left font-normal px-5 py-3">来源</th>
                  <th className="text-right font-normal px-5 py-3">操作</th>
                </tr>
              </thead>
              <tbody>
                {slots.length === 0 && !loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[var(--ink-4)]">
                      暂无槽位配置，请检查 config/model_slots.yaml 或点击「重新加载」
                    </td>
                  </tr>
                )}
                {slots.map((slot) => {
                  const meta = slotMeta(slot.slot);
                  const Icon = meta.icon;
                  return (
                    <tr key={slot.slot} className="border-t border-[var(--line)] hover:bg-[var(--glass-bg)]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${meta.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-[var(--ink)] font-medium">{slot.slot}</div>
                            <div className="text-[10px] text-[var(--ink-4)]">{meta.label}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {slot.error ? (
                          <span className="text-[var(--danger)] text-xs">{slot.error}</span>
                        ) : (
                          <span className="text-[var(--ink)]">
                            <span className="text-[var(--accent)]">{slot.provider}</span>
                            <span className="text-[var(--ink-4)] mx-1">:</span>
                            {slot.model}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[var(--ink-3)] text-xs font-mono max-w-[220px] truncate">
                        {slot.base_url || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-[var(--ink-3)] text-xs font-mono">{slot.api_key_masked || '—'}</td>
                      <td className="px-5 py-3.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--glass-bg-hover)] text-[var(--ink-3)]">
                          {slot.source || 'yaml'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => openSwitch(slot)}
                          className="text-sm font-semibold px-5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] text-[var(--on-accent)] shadow-lg shadow-[0_4px_16px_rgba(var(--accent-rgb),0.35)] transition-colors"
                        >
                          切换
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* provider 列表 */}
        <div className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--glass-bg)] p-5">
          <div className="text-sm text-[var(--ink-2)] font-medium mb-4">可用 provider（{providers.length}）</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {providers.map((p) => (
              <div key={p.name} className="rounded-xl border border-[var(--line)] bg-[var(--glass-bg)] px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="text-[var(--ink)] font-medium">{p.name}</div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                      p.has_api_key ? 'bg-[var(--accent-soft)] text-[var(--ok)]' : 'bg-[var(--accent-soft)] text-[var(--danger)]'
                    }`}
                  >
                    {p.has_api_key ? '已配置密钥' : '缺密钥'}
                  </span>
                </div>
                <div className="text-xs text-[var(--ink-3)] font-mono mt-1.5 truncate">{p.base_url}</div>
                {p.api_key_env ? (
                  <div className="text-[11px] text-[var(--ink-4)] mt-1">env: {p.api_key_env}</div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 切换弹层 */}
      {switching && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center px-4 backdrop-blur-sm"
          style={{ background: 'rgba(0, 0, 0, 0.75)' }}
          onClick={() => setSwitching(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border-2 border-[var(--accent)] bg-[var(--panel)] p-6 shadow-[var(--glow-strong)]"
            style={{ animation: 'modelSlotPop .18s ease-out' }}
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`@keyframes modelSlotPop { from { transform: scale(.92); opacity: 0 } to { transform: scale(1); opacity: 1 } }`}</style>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2.5">
                {(() => { const meta = slotMeta(switching); const Icon = meta.icon; return (
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${meta.color}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                ); })()}
                <div>
                  <div className="text-[var(--ink)] text-lg font-bold">切换槽位 · <span className="text-[var(--accent)]">{switching}</span></div>
                  <div className="text-[var(--ink-3)] text-xs">{slotMeta(switching).label}能力</div>
                </div>
              </div>
              <button onClick={() => setSwitching(null)} className="text-[var(--ink-3)] hover:text-[var(--ink)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[var(--accent)] text-xs mb-5 mt-2">保存后立即热生效，无需重启服务或修改代码。</p>

            <label className="block text-xs text-[var(--ink-3)] mb-1.5">provider</label>
            <select
              value={formProvider}
              onChange={(e) => setFormProvider(e.target.value)}
              className="w-full rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line-strong)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            >
              {providers.map((p) => (
                <option key={p.name} value={p.name} style={{ background: 'var(--panel)' }}>
                  {p.name}（{p.has_api_key ? '有密钥' : '缺密钥'}）
                </option>
              ))}
            </select>

            <label className="block text-xs text-[var(--ink-3)] mt-4 mb-1.5">model</label>
            <input
              value={formModel}
              onChange={(e) => setFormModel(e.target.value)}
              placeholder="例如：mimo-v2.5-pro / deepseek-chat"
              className="w-full rounded-lg bg-[var(--glass-bg-hover)] border border-[var(--line-strong)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />

            <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--glass-bg)] px-3 py-2.5 text-[11px] text-[var(--ink-3)] leading-relaxed">
              测试说明：保存后可在本页查看最新绑定（provider : model 与 base_url）；
              也可直接触发一次业务请求（如课件导出的 TTS / 对话问答）验证连通性。
              若 provider 显示「缺密钥」，请先在下方表单补充 api_key_env 或 api_key。
            </div>

            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setSwitching(null)}
                className="flex-1 rounded-lg border border-[var(--line-strong)] py-2.5 text-sm text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleSaveSlot}
                disabled={savingSlot}
                className="flex-1 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-2)] disabled:opacity-50 py-2.5 text-sm font-semibold text-[var(--on-accent)] flex items-center justify-center gap-2 transition-colors"
              >
                {savingSlot ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                保存并生效
              </button>
            </div>
          </div>
        </div>
      )}

      {/* toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-[60] rounded-xl px-4 py-3 text-sm shadow-lg border ${
            toast.type === 'ok'
              ? 'border-[var(--ok)] bg-[var(--accent-soft)] text-[var(--ok)]'
              : 'border-[var(--danger)] bg-[var(--accent-soft)] text-[var(--danger)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
