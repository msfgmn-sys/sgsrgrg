import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  Flame,
  MessageSquareText,
  Mic,
  PlayCircle,
  Target,
  Trophy,
} from 'lucide-react';
import type {
  AppView,
  SelectedContext,
  StageItem,
  StudentProfile,
  SubjectItem,
} from '../types';
import { SUBJECT_COLOR_STYLES } from '../data/defaultCurriculum';
import {
  calculatePlanProgress,
  computeAverageScore,
  countAllLessonsInGrade,
  countCompletedInSubject,
  resolveCurriculumSelection,
} from '../utils/education';
import { SubjectIcon } from './SubjectIcon';

interface HomeDashboardProps {
  stages: StageItem[];
  profile: StudentProfile;
  onNavigate: (view: AppView) => void;
  onSelectSubject: (subject: SubjectItem) => void;
  onUpdateSelection: (next: SelectedContext) => void;
  onOpenStagePicker: () => void;
}

export function HomeDashboard({
  stages,
  profile,
  onNavigate,
  onSelectSubject,
  onOpenStagePicker,
}: HomeDashboardProps) {
  const { stage, grade, subject, lesson } = resolveCurriculumSelection(
    stages,
    profile.selection
  );
  const totalLessons = countAllLessonsInGrade(grade);
  const completedCount = profile.completedLessonIds.length;
  const averageScore = computeAverageScore(profile.quizAttempts);
  const planProgress = calculatePlanProgress(profile.studyPlan);
  const todayTasks = (profile.studyPlan?.tasks || []).slice(0, 4);

  const quickActions: Array<{
    id: AppView;
    title: string;
    subtitle: string;
    icon: typeof BookOpen;
    gradient: string;
    shadow: string;
  }> = [
    {
      id: 'tutor',
      title: 'ابدأ المذاكرة',
      subtitle: 'شرح تفاعلي للدرس',
      icon: BookOpen,
      gradient: 'from-blue-600 to-sky-500',
      shadow: 'shadow-blue-600/20',
    },
    {
      id: 'tutor',
      title: 'اسأل مساعدك الذكي',
      subtitle: 'إجابة فورية ومبسطة',
      icon: MessageSquareText,
      gradient: 'from-indigo-600 to-violet-500',
      shadow: 'shadow-indigo-600/20',
    },
    {
      id: 'camera',
      title: 'حل واجبك',
      subtitle: 'صوّر الورقة واسأل',
      icon: Camera,
      gradient: 'from-emerald-500 to-teal-500',
      shadow: 'shadow-emerald-600/20',
    },
    {
      id: 'notes',
      title: 'أنشئ مذكرة',
      subtitle: 'ملخص منظم للطباعة',
      icon: FileText,
      gradient: 'from-amber-500 to-orange-500',
      shadow: 'shadow-amber-500/20',
    },
    {
      id: 'placement',
      title: 'اختبر مستواك',
      subtitle: 'تحليل ذكي لنقاط القوة',
      icon: ClipboardCheck,
      gradient: 'from-rose-500 to-pink-500',
      shadow: 'shadow-rose-500/20',
    },
  ];

  return (
    <div className="space-y-8 animate-enter">
      {/* Greeting + Hero Box «ابدأ رحلتك التعليمية» */}
      <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="absolute inset-0 bg-gradient-to-l from-blue-50/80 via-white to-sky-50/60 dark:from-blue-950/30 dark:via-slate-900 dark:to-indigo-950/20 pointer-events-none" />
        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3">
                <span className="font-semibold text-blue-600 dark:text-sky-400">
                  أهلًا بك يا {profile.name}
                </span>
                <span aria-hidden="true">·</span>
                <span>{grade?.name || stage?.name}</span>
                {grade?.trackName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{grade.trackName}</span>
                  </>
                )}
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 dark:text-white leading-tight tracking-tight text-balance">
                ابدأ رحلتك التعليمية
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-3 max-w-xl leading-7">
                مدرّسك الذكي جاهز لشرح درس{' '}
                <strong className="text-slate-900 dark:text-white font-semibold">
                  {lesson?.title || 'اليوم'}
                </strong>{' '}
                في مادة{' '}
                <strong className="text-blue-700 dark:text-sky-300 font-semibold">
                  {subject?.name || 'منهجك'}
                </strong>{' '}
                خطوة بخطوة، أو حل أسئلة واجبك من الصورة، أو إنشاء مذكرة منظمة للطباعة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base shadow-lg shadow-blue-600/20 transition-all hover:-translate-y-0.5 flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>ابدأ المذاكرة الآن</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="h-12 px-5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-300 text-slate-800 dark:text-slate-100 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>اتكلم مع مدرسك</span>
              </button>
              <button
                type="button"
                onClick={onOpenStagePicker}
                className="h-12 px-4 rounded-xl text-sm font-semibold text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                تغيير الصف
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[270px] lg:min-h-full overflow-hidden bg-white dark:bg-slate-900">
            <img
              src="/src/assets/images/hero_mzakertna_study_1798291757591.jpg"
              alt="مكتب مذاكرة حديث وأدوات تعليمية لمنصة مذاكرتنا"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* 5 Requested Vibrant Action Tiles */}
      <section aria-label="الأدوات السريعة">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.title}
                type="button"
                onClick={() => onNavigate(act.id)}
                className="group text-right items-start p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-sky-700 hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-3 cursor-pointer"
              >
                <span
                  className={`w-11 h-11 rounded-xl bg-gradient-to-br ${act.gradient} text-white flex items-center justify-center shadow-md ${act.shadow} shrink-0`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                    {act.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {act.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Progress Statistics Row (Tabular Numerals) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'الدروس المكتملة',
            value: `${completedCount}/${totalLessons || 0}`,
            hint: 'تقدمك في الصف الحالي',
            icon: CheckCircle2,
            color: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
          {
            label: 'متوسط الاختبارات',
            value: profile.quizAttempts.length > 0 ? `${averageScore}%` : '—',
            hint: `${profile.quizAttempts.length} اختبارات مكتملة`,
            icon: Trophy,
            color: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/50',
          },
          {
            label: 'المذكرات المحفوظة',
            value: `${profile.notes.length}`,
            hint: 'جاهزة للمراجعة والطباعة',
            icon: FileText,
            color: 'text-violet-600 dark:text-violet-400',
            bg: 'bg-violet-50 dark:bg-violet-950/50',
          },
          {
            label: 'أيام الاستمرارية',
            value: `${profile.streakDays} يوم`,
            hint: `دقائق مذاكرة: ${profile.totalMinutesStudied}`,
            icon: Flame,
            color: 'text-rose-600 dark:text-rose-400',
            bg: 'bg-rose-50 dark:bg-rose-950/50',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {stat.value}
                  </span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {stat.hint}
                </p>
              </div>
              <span
                className={`w-10 h-10 rounded-xl ${stat.bg} ${stat.color} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-5 h-5" />
              </span>
            </div>
          );
        })}
      </section>

      {/* Subjects Grid */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              موادك الدراسية
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {grade?.name} · {profile.selection.termId === 'term1' ? 'الترم الأول' : 'الترم الثاني'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('videos')}
            className="text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline flex items-center gap-1 whitespace-nowrap"
          >
            <PlayCircle className="w-4 h-4" />
            فيديوهات الشرح
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(grade?.subjects || []).map((sub) => {
            const styles = SUBJECT_COLOR_STYLES[sub.color] || SUBJECT_COLOR_STYLES.blue;
            const stats = countCompletedInSubject(sub, profile.completedLessonIds);
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectSubject(sub)}
                className="group text-right p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-sky-700 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${styles.gradient} text-white flex items-center justify-center shrink-0 shadow-sm`}
                  >
                    <SubjectIcon name={sub.icon} className="w-6 h-6" />
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span dir="ltr" className="inline-block">{stats.completed} / {stats.total}</span> درس
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors">
                    {sub.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {sub.description}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">نسبة الإنجاز</span>
                    <span className={`font-bold tabular-nums ${styles.text}`}>
                      {stats.percentage}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${styles.bar} transition-all duration-300`}
                      style={{ width: `${Math.max(4, stats.percentage)}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Recent Lessons + Daily Study Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Lessons */}
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock3 className="w-5 h-5 text-sky-500" />
              آخر الدروس التي زرتها
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="text-xs sm:text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline"
            >
              فتح المعلم الذكي
            </button>
          </div>

          {profile.recentLessons.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                لم تفتح أي درس بعد. ابدأ أول درس لك مع «مدرس مذاكرتنا الذكي».
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="h-10 px-4 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-sm font-semibold hover:bg-sky-100 transition-colors"
              >
                اشرح لي درس {lesson?.title || 'اليوم'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.recentLessons.slice(0, 4).map((item) => {
                const styles =
                  SUBJECT_COLOR_STYLES[item.subjectColor] || SUBJECT_COLOR_STYLES.blue;
                return (
                  <button
                    key={item.lessonId}
                    type="button"
                    onClick={() => onNavigate('tutor')}
                    className="w-full py-3 flex items-center justify-between gap-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl ${styles.soft} ${styles.text} flex items-center justify-center shrink-0`}
                      >
                        <BookOpen className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.lessonTitle}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.subjectName} · {item.unitTitle}
                        </div>
                      </div>
                    </div>
                    <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Daily Study Schedule Preview */}
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-emerald-500" />
              جدول المذاكرة اليومي
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs sm:text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline"
            >
              {profile.studyPlan ? 'إدارة الجدول' : 'أنشئ خطتك'}
            </button>
          </div>

          {todayTasks.length === 0 ? (
            <div className="py-8 text-center">
              <Target className="w-9 h-9 text-emerald-500 mx-auto mb-2 opacity-80" />
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                دع الذكاء الاصطناعي يبني لك جدول مذاكرة متوازن حسب وقتك وموادك.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="h-10 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm font-semibold hover:bg-emerald-100 transition-colors"
              >
                إنشاء جدول مذاكرة ذكي
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>إنجاز الخطة الحالية</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {planProgress.completed} / {planProgress.total} ({planProgress.percentage}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${Math.max(4, planProgress.percentage)}%` }}
                />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayTasks.map((t) => (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p
                        className={`font-semibold truncate ${
                          t.completed
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {t.lessonTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.subjectName} · {t.timeRange}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {t.durationMinutes} د
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
