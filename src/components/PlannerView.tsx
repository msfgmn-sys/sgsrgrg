import { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Circle,
  Coffee,
  Loader2,
} from 'lucide-react';
import { api } from '../services/api';
import type { StageItem, StudentProfile, StudyPlan } from '../types';
import {
  calculatePlanProgress,
  resolveCurriculumSelection,
} from '../utils/education';

interface PlannerViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onSavePlan: (plan: StudyPlan) => void;
  onToggleTask: (taskId: string) => void;
}

const TASK_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  study: { label: 'مذاكرة', color: 'text-blue-600 dark:text-sky-400' },
  review: { label: 'مراجعة', color: 'text-violet-600 dark:text-violet-400' },
  practice: { label: 'تدريب', color: 'text-emerald-600 dark:text-emerald-400' },
  quiz: { label: 'اختبار', color: 'text-amber-600 dark:text-amber-400' },
  break: { label: 'استراحة', color: 'text-slate-500 dark:text-slate-400' },
};

export function PlannerView({
  stages,
  profile,
  onSavePlan,
  onToggleTask,
}: PlannerViewProps) {
  const { grade } = resolveCurriculumSelection(stages, profile.selection);
  const allSubjects = grade?.subjects.map((s) => s.name) || [];
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    allSubjects.slice(0, 4)
  );
  const [dailyHours, setDailyHours] = useState(3);
  const [daysCount, setDaysCount] = useState(5);
  const [examNote, setExamNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = profile.studyPlan;
  const progress = calculatePlanProgress(plan);

  function toggleSubject(name: string) {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  }

  async function handleGeneratePlan() {
    if (selectedSubjects.length === 0) {
      setError('اختر مادة واحدة على الأقل.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateStudyPlan({
        subjects: selectedSubjects,
        dailyHours,
        daysCount,
        examNote: examNote.trim(),
        gradeName: grade?.name,
      });
      onSavePlan(res.plan);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر توليد جدول المذاكرة الآن.'
      );
    } finally {
      setLoading(false);
    }
  }

  // Group tasks by day
  const groupedDays = new Map<string, StudyPlan['tasks']>();
  for (const t of plan?.tasks || []) {
    const list = groupedDays.get(t.day) || [];
    list.push(t);
    groupedDays.set(t.day, list);
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Builder Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            <span>خطة المذاكرة الذكية</span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            اختر المواد والوقت المتاح يوميًا وسيبني لك الذكاء الاصطناعي جدولًا متوازنًا يشمل المذاكرة والمراجعة والتدريبات والاختبارات وفترات الراحة.
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
            المواد المطلوب جدولتها ({grade?.shortName})
          </p>
          <div className="flex flex-wrap gap-2">
            {allSubjects.map((name) => {
              const active = selectedSubjects.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleSubject(name)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              الوقت المتاح يوميًا: {dailyHours} ساعات
            </label>
            <input
              type="range"
              min={1}
              max={8}
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
              className="w-full accent-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              عدد أيام الخطة
            </label>
            <select
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value={3}>٣ أيام</option>
              <option value={5}>٥ أيام</option>
              <option value={7}>أسبوع كامل (٧ أيام)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              ملاحظة أو امتحان قريب (اختياري)
            </label>
            <input
              type="text"
              value={examNote}
              onChange={(e) => setExamNote(e.target.value)}
              placeholder="مثال: اختبار فيزياء يوم الخميس"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleGeneratePlan}
          disabled={loading}
          className="h-12 px-7 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جارٍ إعداد الجدول الذكي...</span>
            </>
          ) : (
            <span>أنشئ خطة المذاكرة الذكية</span>
          )}
        </button>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Active Study Plan */}
      {plan && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {plan.title}
              </h3>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {progress.completed} / {progress.total} مهمة مكتملة ({progress.percentage}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.max(4, progress.percentage)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from(groupedDays.entries()).map(([day, tasks]) => (
              <div
                key={day}
                className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <h4 className="font-display text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
                  {day}
                </h4>
                <div className="space-y-2.5">
                  {tasks.map((task) => {
                    const meta = TASK_TYPE_LABELS[task.taskType] || TASK_TYPE_LABELS.study;
                    const isBreak = task.taskType === 'break';
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className={`w-full text-right p-3 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                          task.completed
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/40 opacity-80'
                            : isBreak
                            ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 hover:border-blue-300'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {isBreak ? (
                            <Coffee className="w-4 h-4 text-amber-500" />
                          ) : task.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                          )}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-sm font-bold ${
                              task.completed
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {task.lessonTitle}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{task.subjectName}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="tabular-nums">{task.timeRange}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
