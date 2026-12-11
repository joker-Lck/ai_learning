'use client';

import { useState, useEffect } from 'react';
import { appNavigate } from '@/lib/app-nav';
import { motion } from 'framer-motion';
import { useAuthStore } from '@/stores';
import api from '@/lib/api';
import { CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import ThemeToggle from '@/components/shared/ThemeToggle';

interface Question {
  id: number;
  type: string;
  dimension: string;
  question: string;
  options: string[];
  mapping: Record<string, string>;
}

const dimensionLabels: Record<string, string> = {
  knowledge_base: '知识基础',
  cognitive_style: '认知风格',
  learning_goals: '学习目标',
  interest_areas: '兴趣领域',
  preferred_resources: '资源偏好',
  learning_history: '学习历史',
  weak_points: '学习难点',
  major: '专业方向',
  grade_level: '年级',
};

export default function AssessmentQuizPage() {
  const { token, restoreAuth } = useAuthStore();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string>('');
  const [currentStep, setCurrentStep] = useState(0); // 0: quiz, 1: result

  useEffect(() => {
    // 从 localStorage 恢复认证状态
    restoreAuth();
  }, []);

  useEffect(() => {
    if (!token) {
      // 尝试从 localStorage 直接读取
      const stored = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!stored) {
        appNavigate('/');
        return;
      }
    }
    // 检查是否已有画像，有则直接跳转
    checkExistingProfile();
  }, [token]);

  const checkExistingProfile = async () => {
    try {
      const res: any = await api.getProfile();
      if (res.success && res.data?.has_profile) {
        // 已有真实画像，直接跳转到 dashboard
        appNavigate('/dashboard');
        return;
      }
    } catch {}
    // 没有画像，加载评估题目
    loadQuiz();
  };

  const loadQuiz = async () => {
    try {
      const res: any = await api.getProfileAssessmentQuiz();
      if (res.success) {
        setQuestions(res.data.questions || []);
      }
    } catch (err) {
      console.error('加载评估题目失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (questionId: number, answer: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const allAnswered = questions.length > 0 && questions.every(q => answers[q.id]);

  const handleSubmit = async () => {
    if (!allAnswered) return;
    setSubmitting(true);
    setError('');
    try {
      const res: any = await api.submitProfileAssessment(answers);
      if (res?.success) {
        setResult(res.data);
        setCompleted(true);
        setCurrentStep(1);
      } else {
        setError(res?.message || res?.error || '提交失败，请重试');
      }
    } catch (err: any) {
      console.error('提交评估失败:', err);
      setError(err?.message || '网络异常，提交失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoDashboard = () => {
    appNavigate('/dashboard');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-purple-400 animate-spin mx-auto mb-4" />
          <p className="text-white/40 text-sm">加载评估题目...</p>
        </div>
      </div>
    );
  }

  if (completed && result) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg bg-[var(--panel)] rounded-2xl border border-white/[0.05] p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-8 h-8 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">画像评估完成！</h2>
          <p className="text-white/40 text-sm mb-6">{result.message || '已根据你的回答生成个性化学习画像'}</p>

          {result.knowledge_test && result.knowledge_test.total > 0 && (
            <div className="bg-purple-500/[0.08] border border-purple-500/20 rounded-xl p-4 mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-purple-300 font-medium">知识测评成绩</span>
                <span className="text-xs text-white/40">
                  答对 {result.knowledge_test.correct} / {result.knowledge_test.total} 题
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-purple-300">{result.knowledge_test.score}</span>
                <span className="text-sm text-white/40 mb-1">分</span>
                <span className="ml-auto text-sm px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-200">
                  评定等级：{result.knowledge_test.level}
                </span>
              </div>
            </div>
          )}

          {result.profile && (
            <div className="bg-white/[0.02] rounded-xl p-4 mb-6 text-left space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/50">知识水平</span>
                <span className="text-sm text-purple-400 font-medium">
                  {typeof result.profile.knowledge_base === 'object' ? result.profile.knowledge_base.level : result.profile.knowledge_base || '待评估'}
                </span>
              </div>
              {result.profile.interest_areas?.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-white/50">兴趣方向</span>
                  <span className="text-sm text-cyan-400">{result.profile.interest_areas.slice(0, 3).join('、')}</span>
                </div>
              )}
              {result.profile.learning_goals?.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-white/50">学习目标</span>
                  <span className="text-sm text-amber-400">{result.profile.learning_goals.slice(0, 2).join('、')}</span>
                </div>
              )}
              {result.profile.major && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-white/50">专业</span>
                  <span className="text-sm text-white/70">{result.profile.major}</span>
                </div>
              )}
              {result.profile.grade_level && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-white/50">年级</span>
                  <span className="text-sm text-white/70">{result.profile.grade_level}</span>
                </div>
              )}
            </div>
          )}

          <button onClick={handleGoDashboard}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-violet-500 text-white font-medium text-sm hover:from-purple-600 hover:to-violet-600 transition-all flex items-center justify-center gap-2">
            进入学习工作台 <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;

  return (
    <div className="min-h-screen bg-[var(--bg)] py-8 px-4">
      <div className="fixed top-5 right-5 z-50">
        <ThemeToggle />
      </div>
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="tech-kicker mb-3">{'// LEARNING PROFILER · V9.1'}</div>
          <h1 className="text-2xl font-bold text-white mb-2">学习能力评估</h1>
          <p className="text-white/40 text-sm">回答以下问题，帮助我们了解你的学习特点，为你生成个性化学习方案</p>
        </div>

        {/* Progress */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-white/40 font-mono tracking-[0.12em]">已完成 {answeredCount}/{questions.length} 题</span>
            <span className="text-xs text-[var(--accent)] font-mono">{Math.round(answeredCount / questions.length * 100)}%</span>
          </div>
          <div className="w-full h-1.5 bg-white/5 rounded-sm overflow-hidden border border-[var(--line)]">
            <div className="h-full transition-all duration-500"
              style={{ width: `${(answeredCount / questions.length) * 100}%`, background: 'var(--accent)', boxShadow: 'var(--glow)' }} />
          </div>
        </div>

        {/* Questions */}
        <div className="space-y-4 mb-8">
          {questions.map((q, i) => {
            const dimLabel = dimensionLabels[q.dimension] || q.dimension;
            const isAnswered = !!answers[q.id];
            return (
              <motion.div key={q.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03, duration: 0.3 }}
                className={`bg-[var(--panel)] rounded-xl border p-5 transition-all ${isAnswered ? 'border-purple-500/20' : 'border-white/[0.05]'}`}>
                <div className="flex items-start gap-3 mb-4">
                  <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 mt-0.5 ${q.type === 'knowledge'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-purple-500/10 text-purple-400'}`}>
                    {q.type === 'knowledge' ? '知识测评' : dimLabel}
                  </span>
                  <p className="text-white text-sm leading-relaxed">{i + 1}. {q.question}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {q.options.map((opt, j) => {
                    const optLabel = String.fromCharCode(65 + j);
                    const optText = opt.replace(/^[A-D][.、.]\s*/, '');
                    const isSelected = answers[q.id] === optLabel;
                    return (
                      <button key={j} onClick={() => handleSelect(q.id, optLabel)}
                        className={`p-3 rounded-lg border text-left text-sm transition-all ${isSelected
                          ? 'border-purple-500/50 bg-purple-500/10 text-white'
                          : 'border-white/[0.05] bg-white/[0.02] text-white/60 hover:border-white/[0.1] hover:text-white/80'
                        }`}>
                        <span className={`inline-block w-5 h-5 rounded-md text-xs font-medium mr-2 text-center leading-5 ${isSelected ? 'bg-purple-500/30 text-purple-300' : 'bg-white/5 text-white/30'}`}>
                          {optLabel}
                        </span>
                        {optText}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Submit */}
        <div className="sticky bottom-4">
          {error && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
              <span className="text-red-400 text-sm leading-relaxed">{error}</span>
            </div>
          )}
          <button onClick={handleSubmit} disabled={!allAnswered || submitting}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-500 text-white font-medium text-sm hover:from-purple-600 hover:to-violet-600 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {submitting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> 提交中...</>
            ) : allAnswered ? (
              <><span>提交评估</span> <ArrowRight className="w-4 h-4" /></>
            ) : (
              `还需回答 ${questions.length - answeredCount} 题`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

