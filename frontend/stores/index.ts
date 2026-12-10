/**
 * Zustand 全局状态管理
 * 用户信息读写统一走 lib/user-session，保证 Web / 移动端 / 教师端字段一致
 */
import { create } from 'zustand';
import api from '@/lib/api';
import UserSession, { type AppUser } from '@/lib/user-session';

// ==================== 认证状态 ====================

export type User = AppUser;

interface AuthState {
  user: User | null;
  token: string | null;
  isLoggedIn: boolean;
  isGuest: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  login: (user: {
    id?: number | string;
    username?: string;
    role?: string;
    email?: string;
    displayName?: string;
  }, token: string) => void;
  logout: () => void;
  setGuest: () => void;
  restoreAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoggedIn: false,
  isGuest: false,
  isTeacher: false,
  isStudent: false,

  login: (rawUser, token) => {
    const user = UserSession.writeUser(rawUser);
    UserSession.setToken(token);
    localStorage.removeItem('is_guest');
    api.setToken(token);
    set({
      user,
      token,
      isLoggedIn: true,
      isGuest: false,
      isTeacher: user.role === 'teacher' || user.role === 'admin',
      isStudent: user.role === 'student',
    });
  },

  logout: () => {
    UserSession.clearSession();
    api.setToken(null);
    set({ user: null, token: null, isLoggedIn: false, isGuest: false, isTeacher: false, isStudent: false });
  },

  setGuest: () => {
    localStorage.setItem('is_guest', 'true');
    const user = UserSession.writeUser({ id: 0, username: '游客', role: 'guest', displayName: '游客' });
    UserSession.setToken(null);
    set({
      user,
      token: null,
      isLoggedIn: true,
      isGuest: true,
      isTeacher: false,
      isStudent: false,
    });
  },

  restoreAuth: () => {
    const isGuest = UserSession.isGuest();
    if (isGuest) {
      const user = UserSession.restoreSession() || UserSession.writeUser({ id: 0, username: '游客', role: 'guest' });
      set({
        user,
        token: null,
        isLoggedIn: true,
        isGuest: true,
        isTeacher: false,
        isStudent: false,
      });
      return;
    }
    const token = UserSession.getToken();
    if (!token) return;
    api.setToken(token);
    const user = UserSession.restoreSession();
    if (!user) return;
    set({
      token,
      isLoggedIn: true,
      isGuest: false,
      user,
      isTeacher: user.role === 'teacher' || user.role === 'admin',
      isStudent: user.role === 'student',
    });
  },
}));

// ==================== UI 状态 ====================

interface UIState {
  sidebarOpen: boolean;
  currentPage: string;
  theme: 'light' | 'dark';
  toggleSidebar: () => void;
  setCurrentPage: (page: string) => void;
  setTheme: (theme: 'light' | 'dark') => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  currentPage: 'dashboard',
  theme: 'light',

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setCurrentPage: (page) => set({ currentPage: page }),
  setTheme: (theme) => set({ theme }),
}));
