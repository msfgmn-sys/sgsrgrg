import {
  BookOpen,
  CheckCircle2,
  FileText,
  LogIn,
  LogOut,
  MessageSquareText,
  Trophy,
  User,
} from 'lucide-react';
import type { AppView, StageItem, StudentProfile } from '../types';
import { SUBJECT_COLOR_STYLES } from '../data/defaultCurriculum';
import {
  computeAverageScore,
  countCompletedInSubject,
  formatArabicDate,
  resolveCurriculumSelection,
} from '../utils/education';

interface StudentProfileViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  isSynced: boolean;
  onOpenAuth: () => void;
  onLogout: () => void;
  onNavigate: (view: AppView) => void;
  onOpenStagePicker: () => void;
}

export function StudentProfileView({
  stages,
  profile,
  isSynced,
  onOpenAuth,
  onLogout,
  onNavigate,
  onOpenStagePicker,
}: StudentProfileViewProps) {
  const { stage, grade } = resolveCurriculumSelection(stages, profile.selection);
  const avgScore = computeAverageScore(profile.quizAttempts);

  return (
    <div className="space-y-6 animate-enter">
      {/* Header Profile Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/20 shrink-0">
            <User className="w-8 h-8" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {profile.name}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {stage?.name} · {grade?.name}
              {profile.email ? ` · ${profile.email}` : ''}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isSynced
                ? 'حسابك مسجل ومُتزامن مع الخادم'
                : 'وضع الحفظ المحلي على هذا الجهاز — سجّل حسابًا للمزامنة بين أجهزتك'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenStagePicker}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            تغيير المرحلة / الصف
          </button>
          {isSynced ? (
            <button
              type="button"
              onClick={onLogout}
              className="h-10 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              تسجيل الخروج
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              تسجيل الدخول / حساب جديد
            </button>
          )}
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'دروس مكتملة', val: profile.completedLessonIds.length, icon: CheckCircle2, color: 'text-emerald-600' },
          { label: 'اختبارات أُجريت', val: profile.quizAttempts.length, icon: Trophy, color: 'text-amber-600' },
          { label: 'متوسط الدرجات', val: profile.quizAttempts.length ? `${avgScore}%` : '—', icon: BookOpen, color: 'text-blue-600' },
          { label: 'مذكرات محفوظة', val: profile.notes.length, icon: FileText, color: 'text-violet-600' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
            >
              <Icon className={`w-5 h-5 ${item.color} mb-2`} />
              <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {item.val}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {item.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* Progress per Subject */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          نسبة التقدم في كل مادة
        </h3>
        <div className="space-y-4">
          {(grade?.subjects || []).map((sub) => {
            const styles = SUBJECT_COLOR_STYLES[sub.color] || SUBJECT_COLOR_STYLES.blue;
            const stats = countCompletedInSubject(sub, profile.completedLessonIds);
            return (
              <div key={sub.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {sub.name}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span dir="ltr" className="inline-block">{stats.completed} / {stats.total}</span> ({stats.percentage}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${styles.bar}`}
                    style={{ width: `${Math.max(3, stats.percentage)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Previous Quizzes & Chat Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              درجاتك السابقة
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              إجراء اختبار
            </button>
          </div>
          {profile.quizAttempts.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              لم تجرِ أي اختبارات بعد.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.quizAttempts.slice(0, 6).map((a) => (
                <div
                  key={a.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {a.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {a.subjectName} · {formatArabicDate(a.createdAt)}
                    </div>
                  </div>
                  <span className="font-display font-bold text-blue-600 dark:text-sky-400 tabular-nums shrink-0">
                    {a.percentage}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              سجل محادثاتك مع المعلم الذكي
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              فتح المعلم
            </button>
          </div>
          {profile.chatSessions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              لا توجد محادثات محفوظة بعد.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.chatSessions.slice(0, 6).map((cs) => (
                <div
                  key={cs.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MessageSquareText className="w-4 h-4 text-sky-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {cs.lessonTitle}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {cs.subjectName} · {cs.messages.length} رسائل
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 shrink-0">
                    {formatArabicDate(cs.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
