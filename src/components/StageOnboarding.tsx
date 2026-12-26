import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Layers,
} from 'lucide-react';
import type { SelectedContext, StageId, StageItem, TermId } from '../types';
import { SUBJECT_COLOR_STYLES } from '../data/defaultCurriculum';
import { SubjectIcon } from './SubjectIcon';

interface StageOnboardingProps {
  stages: StageItem[];
  initialName: string;
  initialSelection: SelectedContext;
  onComplete: (name: string, selection: SelectedContext) => void;
  onCancel?: () => void;
}

export function StageOnboarding({
  stages,
  initialName,
  initialSelection,
  onComplete,
  onCancel,
}: StageOnboardingProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [studentName, setStudentName] = useState(initialName || '');
  const [stageId, setStageId] = useState<StageId>(initialSelection.stageId);
  const [gradeId, setGradeId] = useState<string>(initialSelection.gradeId);
  const [termId, setTermId] = useState<TermId>(initialSelection.termId);
  const [subjectId, setSubjectId] = useState<string>(initialSelection.subjectId);
  const [unitId, setUnitId] = useState<string>(initialSelection.unitId);
  const [lessonId, setLessonId] = useState<string>(initialSelection.lessonId);

  const selectedStage = stages.find((s) => s.id === stageId) ?? stages[0];
  const selectedGrade =
    selectedStage?.grades.find((g) => g.id === gradeId) ??
    selectedStage?.grades[0];
  const selectedSubject =
    selectedGrade?.subjects.find((s) => s.id === subjectId) ??
    selectedGrade?.subjects[0];
  const units = selectedSubject?.terms[termId] ?? [];
  const selectedUnit = units.find((u) => u.id === unitId) ?? units[0];
  const lessons = selectedUnit?.lessons ?? [];
  const selectedLesson =
    lessons.find((l) => l.id === lessonId) ?? lessons[0];

  function pickStage(nextStageId: StageId) {
    setStageId(nextStageId);
    const st = stages.find((s) => s.id === nextStageId);
    const gr = st?.grades[0];
    const sub = gr?.subjects[0];
    const u = sub?.terms[termId][0];
    const l = u?.lessons[0];
    setGradeId(gr?.id || '');
    setSubjectId(sub?.id || '');
    setUnitId(u?.id || '');
    setLessonId(l?.id || '');
    setStep(2);
  }

  function pickGrade(nextGradeId: string) {
    setGradeId(nextGradeId);
    const gr = selectedStage?.grades.find((g) => g.id === nextGradeId);
    const sub = gr?.subjects[0];
    const u = sub?.terms[termId][0];
    const l = u?.lessons[0];
    setSubjectId(sub?.id || '');
    setUnitId(u?.id || '');
    setLessonId(l?.id || '');
    setStep(3);
  }

  function pickTerm(nextTerm: TermId) {
    setTermId(nextTerm);
    const u = selectedSubject?.terms[nextTerm][0];
    const l = u?.lessons[0];
    setUnitId(u?.id || '');
    setLessonId(l?.id || '');
  }

  function pickSubject(nextSubjectId: string) {
    setSubjectId(nextSubjectId);
    const sub = selectedGrade?.subjects.find((s) => s.id === nextSubjectId);
    const u = sub?.terms[termId][0];
    const l = u?.lessons[0];
    setUnitId(u?.id || '');
    setLessonId(l?.id || '');
  }

  function handleFinish(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedStage || !selectedGrade || !selectedSubject) return;
    onComplete(studentName.trim() || 'بطل مذاكرتنا', {
      stageId: selectedStage.id,
      gradeId: selectedGrade.id,
      trackId: selectedGrade.trackId,
      termId,
      subjectId: selectedSubject.id,
      unitId: selectedUnit?.id || '',
      lessonId: selectedLesson?.id || '',
    });
  }

  const stageAccent = (id: StageId) => {
    switch (id) {
      case 'primary':
        return {
          border: 'hover:border-sky-400',
          tint: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300',
          btn: 'bg-sky-500',
        };
      case 'prep':
        return {
          border: 'hover:border-emerald-400',
          tint: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
          btn: 'bg-emerald-600',
        };
      case 'secondary':
        return {
          border: 'hover:border-blue-500',
          tint: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300',
          btn: 'bg-blue-600',
        };
      default:
        return {
          border: 'hover:border-violet-500',
          tint: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300',
          btn: 'bg-violet-600',
        };
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 bg-edu-grid flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex-1 flex flex-col">
        {/* Top clean brand header */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/ai_tutor_emblem_1798291757397.jpg"
              alt="شعار مذاكرتنا"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-100 shadow-xs p-0.5"
            />
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                مذاكرتنا
              </h1>
              <p className="text-xs sm:text-sm text-blue-600 dark:text-sky-400 font-medium">
                مستقبلك يبدأ من هنا
              </p>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
            >
              العودة للرئيسية
            </button>
          )}
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 sm:gap-4 mb-8 text-xs sm:text-sm">
          {[
            { num: 1, label: 'المرحلة التعليمية' },
            { num: 2, label: 'الصف أو المسار' },
            { num: 3, label: 'المادة والدرس' },
          ].map((s, idx) => (
            <React.Fragment key={s.num}>
              <button
                type="button"
                onClick={() => setStep(s.num as 1 | 2 | 3)}
                className={`flex items-center gap-2 font-semibold transition-colors whitespace-nowrap ${
                  step === s.num
                    ? 'text-blue-600 dark:text-sky-400'
                    : step > s.num
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    step === s.num
                      ? 'bg-blue-600 text-white'
                      : step > s.num
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {step > s.num ? <Check className="w-4 h-4" /> : s.num}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
              {idx < 2 && (
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800 max-w-16" />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* STEP 1: Choose Stage */}
        {step === 1 && (
          <div className="animate-enter">
            <div className="max-w-2xl mb-8">
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug text-balance">
                اختر مرحلتك الدراسية لتبدأ رحلتك الذكية
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                ندعم جميع الصفوف الدراسية في مصر من الأول الابتدائي حتى الثالث الثانوي، بما في ذلك نظام البكالوريا المصرية الجديد ومساراته الرسمية.
              </p>
            </div>

            <div className="mb-7 max-w-sm">
              <label
                htmlFor="onboarding-name"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                ما اسمك؟ (اختياري)
              </label>
              <input
                id="onboarding-name"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="مثال: سلمى أو يوسف"
                className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 shadow-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {stages.map((st) => {
                const accent = stageAccent(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => pickStage(st.id)}
                    className={`group text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 ${accent.border} p-5 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 flex flex-col sm:flex-row gap-5 items-stretch cursor-pointer`}
                  >
                    <div className="w-full sm:w-36 h-36 sm:h-auto rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800 shrink-0">
                      {st.id === 'baccalaureate' ? (
                        <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white p-4 flex flex-col items-center justify-center text-center gap-2">
                          <GraduationCap className="w-11 h-11 opacity-95" />
                          <span className="text-[11px] font-bold opacity-90 leading-tight">
                            ٤ مسارات تخصصية
                          </span>
                        </div>
                      ) : st.imageUrl ? (
                        <img
                          src={st.imageUrl}
                          alt={st.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <GraduationCap className="w-10 h-10 text-blue-500" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 flex flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                          <span>{st.badgeText}</span>
                          <span aria-hidden="true">·</span>
                          <span>{st.subtitle}</span>
                        </div>
                        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                          {st.name}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                          {st.description}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-sky-400">
                        <span>اختر هذه المرحلة</span>
                        <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: Choose Grade or Baccalaureate Track */}
        {step === 2 && selectedStage && (
          <div className="animate-enter">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 mb-4"
            >
              <ArrowRight className="w-4 h-4" />
              العودة لاختيار المرحلة
            </button>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mb-2">
              {selectedStage.id === 'baccalaureate'
                ? 'اختر السنة أو المسار في البكالوريا المصرية'
                : `اختر صفك في ${selectedStage.name}`}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mb-7">
              {selectedStage.id === 'baccalaureate'
                ? 'سيتم عرض المواد المقررة تلقائيًا وفق المسار الذي تختاره.'
                : 'اختر الصف الدراسي لتظهر لك المواد والوحدات والدروس المناسبة.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedStage.grades.map((gr) => {
                const active = gr.id === selectedGrade?.id;
                return (
                  <button
                    key={gr.id}
                    type="button"
                    onClick={() => pickGrade(gr.id)}
                    className={`text-right p-5 rounded-2xl border transition-all duration-200 cursor-pointer hover:shadow-md ${
                      active
                        ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5" />
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {gr.subjects.length} مواد
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {gr.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                      {gr.subjects.map((s) => s.name).join(' · ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: Choose Term, Subject, Unit, Lesson */}
        {step === 3 && selectedGrade && (
          <form onSubmit={handleFinish} className="animate-enter space-y-6">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600"
            >
              <ArrowRight className="w-4 h-4" />
              العودة لاختيار الصف / المسار
            </button>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs sm:text-sm font-medium text-blue-600 dark:text-sky-400 mb-1">
                  {selectedStage?.name} · {selectedGrade.name}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  اختر الفصل الدراسي والمادة والدرس
                </h2>
              </div>

              {/* Term segmented control */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => pickTerm('term1')}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    termId === 'term1'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  الترم الأول
                </button>
                <button
                  type="button"
                  onClick={() => pickTerm('term2')}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    termId === 'term2'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  الترم الثاني
                </button>
              </div>
            </div>

            {/* Subjects grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {selectedGrade.subjects.map((sub) => {
                const styles = SUBJECT_COLOR_STYLES[sub.color] || SUBJECT_COLOR_STYLES.blue;
                const active = sub.id === selectedSubject?.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => pickSubject(sub.id)}
                    className={`text-right p-4 rounded-2xl border transition-all cursor-pointer ${
                      active
                        ? `${styles.border} ${styles.soft} ring-2 ring-blue-500/40`
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${styles.gradient} text-white flex items-center justify-center mb-3`}
                    >
                      <SubjectIcon name={sub.icon} className="w-5 h-5" />
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      {sub.name}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Unit & Lesson pickers */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  الوحدة الدراسية
                </label>
                <select
                  value={selectedUnit?.id || ''}
                  onChange={(e) => {
                    const nextU = units.find((u) => u.id === e.target.value);
                    setUnitId(e.target.value);
                    setLessonId(nextU?.lessons[0]?.id || '');
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  الدرس الذي تريد البدء به
                </label>
                <select
                  value={selectedLesson?.id || ''}
                  onChange={(e) => setLessonId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                <span>يمكنك تغيير الصف أو المادة في أي وقت لاحقًا.</span>
              </div>
              <button
                type="submit"
                className="h-12 px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base shadow-lg shadow-blue-600/20 transition-all hover:-translate-y-0.5 cursor-pointer flex items-center gap-2"
              >
                <span>ادخل إلى منصتك التعليمية</span>
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
