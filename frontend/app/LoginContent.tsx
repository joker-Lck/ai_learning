'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/stores';
import api from '@/lib/api';
import { appNavigate } from '@/lib/app-nav';
import { MobileInput } from '@/components/shared/MobileInput';
import PaperScene from '@/components/shared/PaperScene';
import { getCurrentUiVersion } from '@/lib/ota-update';
import { Eye, EyeOff, User, Lock, Mail, ArrowRight } from 'lucide-react';

/* ═══════════════════════════════════════════
   主界面 — 纸感手绘 · dontlookup 风格
   「启」「智」大字分列左右，中间只放登录
   ═══════════════════════════════════════════ */

/* 手绘掉落加载动画 — 参考 dontlookup 的硬币堆叠 */
function LoadingOverlay({ label = 'LOADING..' }: { label?: string }) {
  // 底部 5 摞硬币，每摞竖着叠 3-4 枚，摞与摞横向分开
  const stacks = [
    { cx: 62, coins: 3 },
    { cx: 126, coins: 3 },
    { cx: 190, coins: 4 },
    { cx: 254, coins: 3 },
    { cx: 318, coins: 3 },
  ];
  // 掉落中的硬币 —— 各自落向一摞的顶部，横向互不重叠
  const drops = [
    { cx: 126, topY: 178, size: 42, rot: -6, delay: 0.15 },
    { cx: 190, topY: 152, size: 46, rot: 5, delay: 0.85 },
    { cx: 254, topY: 178, size: 42, rot: -3, delay: 1.55 },
    { cx: 62, topY: 178, size: 40, rot: 8, delay: 2.25 },
    { cx: 318, topY: 178, size: 40, rot: -8, delay: 2.95 },
  ];
  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center paper-bg">
      <div className="relative w-[380px] h-[300px]">
        <svg viewBox="0 0 380 300" className="absolute inset-0 w-full h-full">
          {/* 底部堆叠 —— 每摞竖着叠 3-4 枚 */}
          {stacks.map((s, si) =>
            Array.from({ length: s.coins }).map((_, ci) => {
              const y = 246 - ci * 13;
              return (
                <g key={`${si}-${ci}`} transform={`translate(${s.cx},${y}) rotate(${ci % 2 ? 2 : -2})`}>
                  <ellipse cx="0" cy="0" rx="21" ry="8.5" fill="none" stroke="#1a1814" strokeWidth="2.2" filter="url(#sk-f)" />
                  <path d="M-21,0 L-21,-6 A21,8.5 0 0,1 21,-6 L21,0" fill="none" stroke="#1a1814" strokeWidth="2.2" filter="url(#sk-f)" />
                </g>
              );
            })
          )}
        </svg>

        {/* 掉落中的手绘硬币 —— 一枚一枚，落向各自的摞顶 */}
        {drops.map((d, i) => (
          <motion.div
            key={i}
            className="absolute top-0 left-0"
            style={{ width: d.size, height: d.size, marginLeft: d.cx - d.size / 2 }}
            initial={{ y: -110, opacity: 0, rotate: d.rot - 22 }}
            animate={{
              y: [-110, d.topY * 0.5, d.topY],
              opacity: [0, 1, 1],
              rotate: [d.rot - 22, d.rot + 6, d.rot],
            }}
            transition={{
              duration: 1.9,
              delay: d.delay,
              repeat: Infinity,
              repeatDelay: 2.2,
              ease: [0.36, 0.02, 0.6, 0.98],
              times: [0, 0.55, 1],
            }}
          >
            <svg viewBox="0 0 48 48" className="w-full h-full">
              <circle cx="24" cy="24" r="18" fill="none" stroke="#1a1814" strokeWidth="2.4" filter="url(#sk-f)" />
              <circle cx="24" cy="24" r="11" fill="none" stroke="#1a1814" strokeWidth="1.8" filter="url(#sk-f)" />
              <path d="M20,24 L28,24 M24,20 L24,28" stroke="#1a1814" strokeWidth="1.8" strokeLinecap="round" filter="url(#sk-f)" />
            </svg>
          </motion.div>
        ))}
      </div>

      <p className="mt-8 text-[11px] tracking-[0.42em] text-[#1a1814]/55 uppercase">{label}</p>
    </div>
  );
}

/* 手绘线框卡片 */
function SketchFrame({ seed = 1, radius = 14 }: { seed?: number; radius?: number }) {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none" aria-hidden="true">
      <rect
        x="2" y="2"
        width="calc(100% - 4px)" height="calc(100% - 4px)"
        rx={radius}
        fill="none" stroke="#1a1814" strokeWidth="1.7"
        filter={`url(#sk-${seed % 3 === 0 ? 'a' : seed % 3 === 1 ? 'b' : 'f'})`}
      />
    </svg>
  );
}

/* 大幅手绘背景插画 —— 撑满大半版面（铅笔在上 · 巨书小人在下 · 中间留白给表单） */

export default function LoginPage() {
  const { login, setGuest } = useAuthStore();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [guestPrompt, setGuestPrompt] = useState(false);
  const [booting, setBooting] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<'student' | 'teacher'>('student');
  // 手机 WebView 自动填充可能不触发 React onChange，用 ref 兜底取值
  const regUsernameRef = useRef<HTMLInputElement>(null);
  const regPasswordRef = useRef<HTMLInputElement>(null);
  const regEmailRef = useRef<HTMLInputElement>(null);
  const loginUserRef = useRef<HTMLInputElement>(null);
  const loginPassRef = useRef<HTMLInputElement>(null);

  const readRegForm = () => {
    const u = (regUsernameRef.current?.value || regUsername || '').trim();
    const p = regPasswordRef.current?.value || regPassword || '';
    const m = (regEmailRef.current?.value || regEmail || '').trim();
    setRegUsername(u);
    setRegPassword(p);
    setRegEmail(m);
    return { u, p, m };
  };

  // 开场加载动效
  useEffect(() => {
    const t = setTimeout(() => setBooting(false), 2100);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem('guest_prompt') === '1') {
      sessionStorage.removeItem('guest_prompt');
      setGuestPrompt(true);
      setIsLogin(false);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const loginUser = (loginUserRef.current?.value || username || '').trim();
    const loginPass = loginPassRef.current?.value || password || '';
    setUsername(loginUser);
    setPassword(loginPass);
    if (!loginUser || !loginPass) { setError('请输入用户名和密码'); return; }
    setLoading(true); setError('');

    localStorage.removeItem('is_guest');

    try {
      const res: any = await api.login(loginUser, loginPass);
      const token = res.token || res.access_token;
      const user = res.user;
      if (token && user) {
        login(user, token);
        sessionStorage.removeItem('new_user_register');
        sessionStorage.removeItem('new_user_name');
        sessionStorage.removeItem('new_user_pass');

        const role = user.role;
        if (role === 'teacher' || role === 'admin') {
          appNavigate('/teacher');
          return;
        }
        try {
          const profileRes: any = await api.getProfile();
          const hasProfile = profileRes?.success && profileRes?.data?.has_profile;
          appNavigate('/dashboard');
        } catch {
          appNavigate('/dashboard');
        }
        return;
      } else {
        setError(res.message || '登录失败，请检查用户名和密码');
      }
    } catch (err: any) {
      setError(err.message || '网络错误，请检查后端服务是否启动');
    }
    setLoading(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const { u, p, m } = readRegForm();
    if (!u || !p) { setError(!u ? '请填写用户名' : '请填写密码'); return; }
    if (u.length < 3) { setError('用户名至少 3 个字符'); return; }
    if (p.length < 6) { setError('密码至少 6 位'); return; }
    setLoading(true); setError('');
    try {
      const res: any = await api.register(u, p, m || undefined, regRole);
      if (res.success) {
        if (res.token) {
          localStorage.removeItem('is_guest');
          const userRole = res.user?.role || regRole;
          login({
            id: res.user?.id || 0,
            username: res.user?.username || regUsername,
            role: userRole,
            email: res.user?.email || regEmail || undefined,
          }, res.token);
          sessionStorage.setItem('new_user_register', '1');
          if (userRole === 'teacher' || userRole === 'admin') {
            appNavigate('/teacher');
          } else {
            appNavigate('/dashboard');
          }
        } else {
          sessionStorage.setItem('new_user_register', '1');
          setIsLogin(true);
          setUsername(regUsername);
          setPassword('');
          setError('注册成功，正在自动登录...');
          setTimeout(() => { handleLoginAuto(regUsername, regPassword); }, 800);
        }
      }
      else { setError(res.message || '注册失败'); }
    } catch (err: any) { setError(err.message || '网络错误'); }
    finally { setLoading(false); }
  };

  const handleLoginAuto = async (u: string, p: string) => {
    setLoading(true); setError('');
    localStorage.removeItem('is_guest');
    try {
      const res: any = await api.login(u, p);
      if (res.success && res.token) {
        login(res.user, res.token);
        sessionStorage.removeItem('new_user_register');
        appNavigate('/dashboard');
        return;
      }
      setError(res.message || '自动登录失败，请手动输入密码登录');
      setPassword('');
    } catch {
      setError('自动登录失败，请手动输入密码登录');
      setPassword('');
    }
    setLoading(false);
  };

  const handleGuest = async () => {
    setLoading(true);
    setGuest();
    appNavigate('/dashboard');
  };

  /* 纸感输入框 */
  const inputCls = `
    w-full pl-11 pr-4 py-3 rounded-[9px]
    bg-[#f7f4ee] border border-[#1a1814]/25
    text-[#1a1814] text-[15px] placeholder:text-[#1a1814]/35
    focus:border-[#1a1814] focus:bg-[#faf8f3]
    outline-none transition-all duration-200
    font-[Chill_ZhuoKai]
  `;
  const labelCls = 'flex items-center gap-2 text-[10px] tracking-[0.22em] uppercase text-[#1a1814]/50 mb-2';

  return (
    <div className="min-h-screen relative overflow-hidden paper-bg text-[#1a1814]">
      {/* 手绘滤镜由全局 SketchDefs 提供 */}

      {/* 开场加载 */}
      <AnimatePresence>{booting && <LoadingOverlay />}</AnimatePresence>

      {/* 大幅手绘背景插画 —— 撑满大半版面 */}
      <div className="absolute inset-0 z-0">
        <PaperScene />
      </div>

      {/* 主舞台：海报标题 + 登录表单 */}
      <main className="relative z-10 min-h-[calc(100vh-140px)] flex flex-col items-center justify-center px-4 sm:px-8">
        {/* 唯一的「启智」大标题 —— 海报体 */}
        <motion.h1
          initial={{ opacity: 0, y: 34, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.85, delay: 2.1, ease: [0.22, 0.9, 0.28, 1] }}
          className="poster-title select-none text-center leading-[0.92] mb-8 sm:mb-10"
          style={{ fontSize: 'clamp(88px, 15vw, 190px)' }}
        >
          启智
        </motion.h1>

        {/* 登录表单 */}
        <div className="w-full max-w-[420px]">
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 2.35, ease: [0.22, 0.9, 0.28, 1] }}
            className="w-full"
          >
            <div className="relative p-7 sm:p-9 rounded-[18px]" style={{ background: 'rgba(240,236,227,0.92)' }}>
              <SketchFrame seed={2} radius={16} />

              {/* 卡头 */}
              <div className="flex items-baseline justify-between mb-7">
                <h2 className="text-[26px] font-bold tracking-[0.04em]">
                  {isLogin ? '登录' : '注册'}
                </h2>
                <span className="text-[10px] tracking-[0.24em] uppercase text-[#1a1814]/45">
                  QIZHI · {getCurrentUiVersion()}
                </span>
              </div>

              {/* 游客提示 */}
              {guestPrompt && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 px-4 py-3 rounded-[9px] border border-[#1a1814]/25 bg-[#1a1814]/[0.04] text-[13px]"
                >
                  该功能需要注册账号后才能使用，请先注册或登录
                </motion.div>
              )}

              {/* 登录 / 注册 切换 —— 胶囊按钮 */}
              <div className="flex gap-2.5 mb-7">
                {['登录', '注册'].map((tab, i) => {
                  const on = i === 0 ? isLogin : !isLogin;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => { setIsLogin(i === 0); setError(''); }}
                      className={`flex-1 py-2.5 rounded-full text-[14px] tracking-[0.14em] border-2 transition-all duration-200 ${
                        on
                          ? 'bg-[#1a1814] text-[#f0ece3] border-[#1a1814]'
                          : 'border-[#1a1814] text-[#1a1814]/75 hover:bg-[#1a1814]/[0.06] hover:text-[#1a1814]'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {isLogin ? (
                  <motion.form
                    key="login"
                    onSubmit={handleLogin}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28 }}
                    className="space-y-5"
                  >
                    <div>
                      <label className={labelCls}>01 · 用户名</label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#1a1814]/35" />
                        <MobileInput
                          ref={loginUserRef}
                          type="text"
                          name="username"
                          autoComplete="username"
                          defaultValue=""
                          onValue={(v) => setUsername(v)}
                          placeholder="请输入用户名"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>02 · 密码</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#1a1814]/35" />
                        <MobileInput
                          ref={loginPassRef}
                          type={showPassword ? 'text' : 'password'}
                          name="current-password"
                          autoComplete="current-password"
                          defaultValue=""
                          onValue={(v) => setPassword(v)}
                          placeholder="请输入密码"
                          className={inputCls}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#1a1814]/35 hover:text-[#1a1814] transition-colors"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <AnimatePresence>
                      {error && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="text-[13px] text-[#1a1814]/80 flex items-center gap-2"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1a1814]" />
                          {error}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    <motion.button
                      type="submit"
                      disabled={loading}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-3.5 rounded-full bg-[#1a1814] text-[#f0ece3] text-[15px] tracking-[0.18em] disabled:opacity-40 flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <span className="w-4 h-4 border-2 border-[#f0ece3]/30 border-t-[#f0ece3] rounded-full animate-spin" />
                      ) : (<>登录 <ArrowRight className="w-4 h-4" /></>)}
                    </motion.button>

                    <button
                      type="button"
                      onClick={handleGuest}
                      disabled={loading}
                      className="w-full py-3 rounded-full border-2 border-[#1a1814] text-[14px] tracking-[0.14em] text-[#1a1814] hover:bg-[#1a1814]/[0.06] transition-all disabled:opacity-40"
                    >
                      游客体验
                    </button>
                  </motion.form>
                ) : (
                  <motion.form
                    key="register"
                    onSubmit={handleRegister}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28 }}
                    className="space-y-4"
                  >
                    <div>
                      <label className={labelCls}>01 · 身份</label>
                      <div className="grid grid-cols-2 gap-2">
                        {([
                          { value: 'student', label: '我是学生' },
                          { value: 'teacher', label: '我是老师' },
                        ] as const).map(({ value, label }) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setRegRole(value)}
                            className={`px-3 py-2.5 rounded-full border-2 text-[14px] transition-all duration-200 ${
                              regRole === value
                                ? 'bg-[#1a1814] text-[#f0ece3] border-[#1a1814]'
                                : 'border-[#1a1814]/40 text-[#1a1814]/70 hover:border-[#1a1814] hover:bg-[#1a1814]/[0.05]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>02 · 用户名</label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#1a1814]/35" />
                        <MobileInput
                          ref={regUsernameRef}
                          type="text"
                          name="username"
                          autoComplete="username"
                          defaultValue=""
                          onValue={(v) => setRegUsername(v)}
                          placeholder="3-20 个字符"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>03 · 密码</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#1a1814]/35" />
                        <MobileInput
                          ref={regPasswordRef}
                          type="password"
                          name="new-password"
                          autoComplete="new-password"
                          defaultValue=""
                          onValue={(v) => setRegPassword(v)}
                          placeholder="至少 6 位"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>04 · 邮箱（可选）</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#1a1814]/35" />
                        <MobileInput
                          ref={regEmailRef}
                          type="email"
                          name="email"
                          autoComplete="email"
                          defaultValue=""
                          onValue={(v) => setRegEmail(v)}
                          placeholder="your@email.com"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <AnimatePresence>
                      {error && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="text-[13px] text-[#1a1814]/80 flex items-center gap-2"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1a1814]" />
                          {error}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    <motion.button
                      type="submit"
                      disabled={loading}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-3.5 rounded-full bg-[#1a1814] text-[#f0ece3] text-[15px] tracking-[0.18em] disabled:opacity-40"
                    >
                      {loading ? (
                        <span className="w-4 h-4 border-2 border-[#f0ece3]/30 border-t-[#f0ece3] rounded-full animate-spin inline-block" />
                      ) : '创建账号'}
                    </motion.button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </main>

      {/* 底栏：黄色跳色点缀 */}
      <footer className="relative z-10 px-6 sm:px-10 pb-7">
        <div className="flex flex-col items-center gap-5">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 2.6, ease: [0.22, 0.9, 0.28, 1] }}
          >
            {/* 黄色跳色胶囊 —— 呼应 dontlookup 的 DISTRACTION 钮 */}
            <span
              className="inline-block px-5 py-2.5 rounded-full text-[11px] tracking-[0.18em] uppercase text-[#1a1814] border-2 border-[#1a1814]"
              style={{ background: '#f2e14c', transform: 'rotate(-2deg)' }}
            >
              Start · 启程
            </span>
          </motion.div>

          <div className="w-full flex items-center justify-between text-[10px] tracking-[0.22em] uppercase text-[#1a1814]/45">
            <span>启智</span>
            <span>© 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
