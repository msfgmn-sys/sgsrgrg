import React, { useState } from 'react';
import { Lock, Mail, User, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api, setStudentToken } from '../services/api';
import type { StudentProfile } from '../types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  currentProfile: StudentProfile;
  onClose: () => void;
  onSuccess: (profile: StudentProfile) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  currentProfile,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [name, setName] = useState(currentProfile.isGuest ? '' : currentProfile.name);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === 'reset') {
      if (!email.trim()) {
        setError('يرجى إدخال بريدك الإلكتروني أولًا.');
        return;
      }
      setInfo(
        'تم تسجيل طلب المساعدة. في وضع الحسابات المحلية على الخادم بدون Firebase، يمكن لمسؤول المنصة إعادة ضبط الحساب أو يمكنك إنشاء حساب جديد.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.registerStudent({
          name: name.trim(),
          email: email.trim(),
          password,
          profile: currentProfile,
        });
        setStudentToken(res.token);
        onSuccess(res.profile);
        onClose();
      } else {
        const res = await api.loginStudent(email.trim(), password);
        setStudentToken(res.token);
        onSuccess(res.profile);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء العملية.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 animate-enter">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-white"
            >
              {mode === 'register'
                ? 'إنشاء حساب طالب جديد'
                : mode === 'reset'
                ? 'استعادة كلمة المرور'
                : 'تسجيل الدخول إلى مذاكرتنا'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {mode === 'register'
                ? 'احفظ مذكراتك وتقدمك الدراسي ونتائج اختباراتك بشكل آمن.'
                : mode === 'reset'
                ? 'أدخل بريدك الإلكتروني لخطوات استعادة الوصول.'
                : 'تابع رحلتك التعليمية من حيث توقفت.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الحساب"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              حساب جديد
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                اسم الطالب
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: أحمد محمد"
                  className="w-full h-11 pr-10 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                dir="ltr"
                className="w-full h-11 pr-10 pl-3 text-right rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="٦ أحرف على الأقل"
                  className="w-full h-11 pr-10 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm border border-rose-100 dark:border-rose-900/50">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 text-sm border border-sky-100 dark:border-sky-900/50">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold transition-colors cursor-pointer"
          >
            {loading
              ? 'جارٍ المعالجة...'
              : mode === 'register'
              ? 'إنشاء الحساب وحفظ بياناتي'
              : mode === 'reset'
              ? 'إرسال طلب المساعدة'
              : 'دخول'}
          </button>
        </form>

        <div className="mt-4 text-center text-sm">
          {mode === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
              }}
              className="text-blue-600 dark:text-sky-400 hover:underline font-medium"
            >
              نسيت كلمة المرور؟
            </button>
          ) : mode === 'reset' ? (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className="text-blue-600 dark:text-sky-400 hover:underline font-medium"
            >
              العودة إلى تسجيل الدخول
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
