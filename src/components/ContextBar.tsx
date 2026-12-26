import { BookMarked, SlidersHorizontal } from 'lucide-react';
import type { SelectedContext, StageItem, TermId } from '../types';
import { resolveCurriculumSelection } from '../utils/education';

interface ContextBarProps {
  stages: StageItem[];
  selection: SelectedContext;
  onChange: (next: SelectedContext) => void;
  compact?: boolean;
  onOpenStagePicker?: () => void;
}

export function ContextBar({
  stages,
  selection,
  onChange,
  compact = false,
  onOpenStagePicker,
}: ContextBarProps) {
  const { stage, grade, subject, unit, lesson } = resolveCurriculumSelection(
    stages,
    selection
  );
  const units = subject?.terms[selection.termId] ?? [];
  const lessons = unit?.lessons ?? [];

  function handleGradeChange(gradeId: string) {
    const nextGrade = stage?.grades.find((g) => g.id === gradeId);
    const nextSubject = nextGrade?.subjects[0];
    const nextUnit = nextSubject?.terms[selection.termId][0];
    const nextLesson = nextUnit?.lessons[0];
    onChange({
      ...selection,
      gradeId,
      trackId: nextGrade?.trackId,
      subjectId: nextSubject?.id || '',
      unitId: nextUnit?.id || '',
      lessonId: nextLesson?.id || '',
    });
  }

  function handleTermChange(termId: TermId) {
    const nextUnit = subject?.terms[termId][0];
    const nextLesson = nextUnit?.lessons[0];
    onChange({
      ...selection,
      termId,
      unitId: nextUnit?.id || '',
      lessonId: nextLesson?.id || '',
    });
  }

  function handleSubjectChange(subjectId: string) {
    const nextSubject = grade?.subjects.find((s) => s.id === subjectId);
    const nextUnit = nextSubject?.terms[selection.termId][0];
    const nextLesson = nextUnit?.lessons[0];
    onChange({
      ...selection,
      subjectId,
      unitId: nextUnit?.id || '',
      lessonId: nextLesson?.id || '',
    });
  }

  function handleUnitChange(unitId: string) {
    const nextUnit = units.find((u) => u.id === unitId);
    const nextLesson = nextUnit?.lessons[0];
    onChange({
      ...selection,
      unitId,
      lessonId: nextLesson?.id || '',
    });
  }

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0 text-sm">
          <BookMarked className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
          <div className="truncate text-slate-700 dark:text-slate-200">
            <span className="font-semibold text-slate-900 dark:text-white">
              {subject?.name || 'اختر المادة'}
            </span>
            <span className="mx-1.5 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>{lesson?.title || 'اختر الدرس'}</span>
            <span className="hidden sm:inline mx-1.5 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
              {grade?.shortName}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="تغيير المادة"
            value={subject?.id || ''}
            onChange={(e) => handleSubjectChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 max-w-[145px]"
          >
            {(grade?.subjects || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="تغيير الدرس"
            value={lesson?.id || ''}
            onChange={(e) =>
              onChange({ ...selection, lessonId: e.target.value })
            }
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 max-w-[165px]"
          >
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
          {onOpenStagePicker && (
            <button
              type="button"
              onClick={onOpenStagePicker}
              className="h-9 px-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 text-xs font-semibold hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              تغيير الصف
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <div>
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          الصف / المسار
        </label>
        <select
          value={grade?.id || ''}
          onChange={(e) => handleGradeChange(e.target.value)}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
        >
          {(stage?.grades || []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          الفصل الدراسي
        </label>
        <select
          value={selection.termId}
          onChange={(e) => handleTermChange(e.target.value as TermId)}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
        >
          <option value="term1">الفصل الدراسي الأول</option>
          <option value="term2">الفصل الدراسي الثاني</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          المادة الدراسية
        </label>
        <select
          value={subject?.id || ''}
          onChange={(e) => handleSubjectChange(e.target.value)}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
        >
          {(grade?.subjects || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          الوحدة
        </label>
        <select
          value={unit?.id || ''}
          onChange={(e) => handleUnitChange(e.target.value)}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.title}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          الدرس
        </label>
        <select
          value={lesson?.id || ''}
          onChange={(e) => onChange({ ...selection, lessonId: e.target.value })}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
        >
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
