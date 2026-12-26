import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  PlacementReport,
  QuizAttempt,
  QuizQuestion,
  SelectedContext,
  StageItem,
  StudentProfile,
} from '../types';
import { evaluateQuizLocally, resolveCurriculumSelection } from '../utils/education';
import { ContextBar } from './ContextBar';

interface QuizAndPlacementViewProps {
  mode: 'quiz' | 'placement';
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onRecordQuizAttempt: (
    attempt: QuizAttempt,
    adaptiveLevel: 'easy' | 'medium' | 'hard',
    placementReport?: PlacementReport
  ) => void;
  onOpenStagePicker: () => void;
}

export function QuizAndPlacementView({
  mode,
  stages,
  profile,
  onUpdateSelection,
  onRecordQuizAttempt,
  onOpenStagePicker,
}: QuizAndPlacementViewProps) {
  const { grade, subject, unit, lesson } = resolveCurriculumSelection(
    stages,
    profile.selection
  );
  const [scope, setScope] = useState<'lesson' | 'unit' | 'subject'>(
    mode === 'placement' ? 'subject' : 'lesson'
  );
  const [difficulty, setDifficulty] = useState<'mixed' | 'easy' | 'medium' | 'hard'>(
    'mixed'
  );
  const [questionCount, setQuestionCount] = useState(mode === 'placement' ? 6 : 5);
  const [quizTitle, setQuizTitle] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReturnType<typeof evaluateQuizLocally> | null>(null);
  const [placementReport, setPlacementReport] = useState<PlacementReport | null>(
    mode === 'placement' ? profile.placementReport || null : null
  );
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    try {
      const res = await api.generateQuiz({
        lessonId: lesson?.id,
        scope: mode === 'placement' ? 'placement' : scope,
        difficulty,
        count: questionCount,
      });
      setQuizTitle(res.title);
      setQuestions(res.questions);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر إنشاء الاختبار حاليًا.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitQuiz() {
    if (!questions.length) return;
    const evaluated = evaluateQuizLocally(questions, answers);
    setResult(evaluated);

    const attempt: QuizAttempt = {
      id: `qa-${Date.now()}`,
      title: quizTitle || (mode === 'placement' ? 'اختبار تحديد المستوى' : 'اختبار تدريبي'),
      scope: mode === 'placement' ? 'placement' : scope,
      subjectName: subject?.name || 'مادة دراسية',
      lessonTitle: lesson?.title,
      score: evaluated.score,
      maxScore: evaluated.maxScore,
      percentage: evaluated.percentage,
      levelLabel: evaluated.levelLabel,
      weakTopics: evaluated.weakTopics,
      strongTopics: evaluated.strongTopics,
      recommendation:
        evaluated.weakTopics.length > 0
          ? `ننصح بمراجعة: ${evaluated.weakTopics.join('، ')}`
          : 'أداء ممتاز! انتقل للدرس التالي أو جرب أسئلة أكثر تحديًا.',
      createdAt: new Date().toISOString(),
      questionsCount: questions.length,
    };

    if (mode === 'placement') {
      setAnalyzing(true);
      try {
        const analysis = await api.analyzePlacement({
          scorePercentage: evaluated.percentage,
          weakTopics: evaluated.weakTopics,
          strongTopics: evaluated.strongTopics,
          subjectName: subject?.name || 'المادة',
          gradeName: grade?.name || '',
        });
        const report: PlacementReport = {
          id: `pl-${Date.now()}`,
          scorePercentage: evaluated.percentage,
          createdAt: new Date().toISOString(),
          ...analysis.report,
        };
        setPlacementReport(report);
        onRecordQuizAttempt(attempt, report.recommendedDifficulty, report);
      } catch {
        // Still record numeric score even if AI narrative analysis hits quota
        const fallbackReport: PlacementReport = {
          id: `pl-${Date.now()}`,
          level:
            evaluated.percentage >= 85
              ? 'advanced'
              : evaluated.percentage >= 65
              ? 'proficient'
              : evaluated.percentage >= 45
              ? 'developing'
              : 'beginner',
          levelArabic: evaluated.levelLabel,
          scorePercentage: evaluated.percentage,
          strengths: evaluated.strongTopics,
          needsReview: evaluated.weakTopics,
          unmasteredLessons: evaluated.weakTopics,
          suggestedPlan:
            evaluated.weakTopics.length > 0
              ? evaluated.weakTopics.map((t) => `مراجعة وتدريب على موضوع: ${t}`)
              : ['الاستمرار على نفس الوتيرة وحل امتحانات شاملة.'],
          recommendedDifficulty: evaluated.adaptiveLevel,
          summary: `حصلت على ${evaluated.percentage}% في اختبار تحديد المستوى.`,
          createdAt: new Date().toISOString(),
        };
        setPlacementReport(fallbackReport);
        onRecordQuizAttempt(attempt, evaluated.adaptiveLevel, fallbackReport);
      } finally {
        setAnalyzing(false);
      }
    } else {
      onRecordQuizAttempt(attempt, evaluated.adaptiveLevel);
    }
  }

  return (
    <div className="space-y-5 animate-enter">
      <ContextBar
        stages={stages}
        selection={profile.selection}
        onChange={onUpdateSelection}
        compact
        onOpenStagePicker={onOpenStagePicker}
      />

      {/* Setup Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              {mode === 'placement' ? (
                <Target className="w-6 h-6 text-rose-500" />
              ) : (
                <ClipboardCheck className="w-6 h-6 text-blue-600 dark:text-sky-400" />
              )}
              <span>
                {mode === 'placement'
                  ? 'اختبار تحديد المستوى الذكي'
                  : 'الاختبارات والتدريبات'}
              </span>
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              {mode === 'placement'
                ? 'يقيس هذا الاختبار مستواك الحالي في المادة ثم يحلل نقاط القوة والدروس التي تحتاج لمراجعة ويضبط صعوبة شرح المعلم الذكي تلقائيًا.'
                : 'أنشئ اختبارًا متدرج الصعوبة (اختيار من متعدد، صح وخطأ، وسؤال مقالي) على الدرس أو الوحدة أو المادة كاملة مع تصحيح فوري وشرح الأخطاء.'}
            </p>
          </div>
          {questions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuestions([]);
                setResult(null);
                setAnswers({});
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              إعداد اختبار جديد
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          {mode === 'quiz' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                نطاق الاختبار
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'lesson' | 'unit' | 'subject')}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                <option value="lesson">درس: {lesson?.title}</option>
                <option value="unit">وحدة: {unit?.title}</option>
                <option value="subject">امتحان شامل للمادة</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              مستوى الصعوبة
            </label>
            <select
              value={difficulty}
              onChange={(e) =>
                setDifficulty(e.target.value as 'mixed' | 'easy' | 'medium' | 'hard')
              }
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="mixed">متدرج الصعوبة</option>
              <option value="easy">أساسي (سهل)</option>
              <option value="medium">متوسط</option>
              <option value="hard">متقدم (أفكار عليا)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              عدد الأسئلة
            </label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value={4}>٤ أسئلة</option>
              <option value={5}>٥ أسئلة</option>
              <option value={6}>٦ أسئلة</option>
              <option value={8}>٨ أسئلة</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className={`h-11 px-5 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
              mode === 'placement'
                ? 'bg-gradient-to-l from-rose-500 to-pink-500 hover:brightness-105'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جارٍ التجهيز...</span>
              </>
            ) : (
              <span>{mode === 'placement' ? 'ابدأ اختبار تحديد المستوى' : 'أنشئ الاختبار'}</span>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Placement Report Card (Previous or Fresh) */}
      {mode === 'placement' && placementReport && questions.length === 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                آخر تقرير تحديد مستوى
              </p>
              <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                {placementReport.levelArabic}
              </h3>
            </div>
            <div className="font-display text-3xl font-extrabold text-blue-600 dark:text-sky-400 tabular-nums">
              {placementReport.scorePercentage}%
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-7">
            {placementReport.summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60">
              <h4 className="font-bold text-sm text-emerald-800 dark:text-emerald-300 mb-2">
                نقاط القوة
              </h4>
              <ul className="space-y-1 text-sm text-emerald-900/80 dark:text-emerald-200 list-disc pr-4">
                {(placementReport.strengths.length ? placementReport.strengths : ['مستعد لاكتشاف نقاط قوتك في الاختبار القادم']).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/60">
              <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300 mb-2">
                الموضوعات التي تحتاج مراجعة
              </h4>
              <ul className="space-y-1 text-sm text-amber-900/80 dark:text-amber-200 list-disc pr-4">
                {(placementReport.needsReview.length ? placementReport.needsReview : ['لا توجد فجوات حرجة مسجلة']).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
          {placementReport.suggestedPlan.length > 0 && (
            <div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white mb-2">
                خطة التعلم المقترحة لك
              </h4>
              <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-decimal pr-5">
                {placementReport.suggestedPlan.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Active Quiz Questions */}
      {questions.length > 0 && (
        <div className="space-y-4">
          {result && (
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-sky-800 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                    <Trophy className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      نتيجتك: {result.score} من {result.maxScore} ({result.percentage}%)
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {result.levelLabel}
                    </p>
                  </div>
                </div>
                {analyzing && (
                  <div className="flex items-center gap-2 text-xs text-blue-600">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    جارٍ تحليل مستواك وتحديث خطتك...
                  </div>
                )}
              </div>
              {result.weakTopics.length > 0 && (
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  الدروس/الموضوعات التي تحتاج إلى مراجعة: {result.weakTopics.join(' · ')}
                </p>
              )}
            </div>
          )}

          {questions.map((q, idx) => {
            const evalItem = result?.itemResults.find((r) => r.questionId === q.id);
            const isCorrect = evalItem?.correct;
            return (
              <div
                key={q.id}
                className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    سؤال {idx + 1} · {q.topic} ·{' '}
                    {q.difficulty === 'easy'
                      ? 'سهل'
                      : q.difficulty === 'hard'
                      ? 'متقدم'
                      : 'متوسط'}
                  </span>
                  <span>
                    {q.type === 'mcq'
                      ? 'اختيار من متعدد'
                      : q.type === 'true_false'
                      ? 'صح أم خطأ'
                      : 'سؤال مقالي'}
                  </span>
                </div>

                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
                  {q.question}
                </h3>

                {q.type === 'essay' ? (
                  <textarea
                    rows={3}
                    disabled={Boolean(result)}
                    value={answers[q.id] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="اكتب إجابتك النموذجية هنا..."
                    className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(q.options || (q.type === 'true_false' ? ['صح', 'خطأ'] : [])).map(
                      (opt) => {
                        const chosen = answers[q.id] === opt;
                        const isRightOpt = result && opt.trim() === q.correctAnswer.trim();
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(result)}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`p-3.5 rounded-xl border text-right text-sm font-medium transition-colors cursor-pointer disabled:cursor-default ${
                              isRightOpt
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                                : chosen && result && !isCorrect
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200'
                                : chosen
                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-sky-200'
                                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      }
                    )}
                  </div>
                )}

                {result && (
                  <div
                    className={`p-4 rounded-xl text-sm flex items-start gap-2.5 ${
                      isCorrect
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-bold">
                        {isCorrect ? 'إجابة صحيحة!' : `الإجابة الصحيحة: ${q.correctAnswer}`}
                      </p>
                      <p className="leading-relaxed opacity-90">{q.explanation}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {!result && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="h-12 px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base shadow-lg shadow-emerald-600/20 cursor-pointer"
              >
                تصحيح الاختبار وعرض النتيجة
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
