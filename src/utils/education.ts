import type {
  GradeItem,
  LessonItem,
  QuizAttempt,
  QuizQuestion,
  SelectedContext,
  StageItem,
  StudyPlan,
  SubjectItem,
  UnitItem,
} from '../types';

export function normalizeArabic(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface ResolvedCurriculumPath {
  stage: StageItem | undefined;
  grade: GradeItem | undefined;
  subject: SubjectItem | undefined;
  unit: UnitItem | undefined;
  lesson: LessonItem | undefined;
}

export function resolveCurriculumSelection(
  stages: StageItem[],
  selection: SelectedContext
): ResolvedCurriculumPath {
  const stage = stages.find((s) => s.id === selection.stageId) ?? stages[0];
  const grade =
    stage?.grades.find((g) => g.id === selection.gradeId) ?? stage?.grades[0];
  const subject =
    grade?.subjects.find((sub) => sub.id === selection.subjectId) ??
    grade?.subjects[0];
  const units = subject?.terms[selection.termId] ?? [];
  const unit = units.find((u) => u.id === selection.unitId) ?? units[0];
  const lesson =
    unit?.lessons.find((l) => l.id === selection.lessonId) ?? unit?.lessons[0];

  return { stage, grade, subject, unit, lesson };
}

export function countAllLessonsInGrade(grade: GradeItem | undefined): number {
  if (!grade) return 0;
  let total = 0;
  for (const subject of grade.subjects) {
    for (const unit of subject.terms.term1) total += unit.lessons.length;
    for (const unit of subject.terms.term2) total += unit.lessons.length;
  }
  return total;
}

export function countCompletedInSubject(
  subject: SubjectItem,
  completedLessonIds: string[]
): { completed: number; total: number; percentage: number } {
  const completedSet = new Set(completedLessonIds);
  let total = 0;
  let completed = 0;
  for (const term of [subject.terms.term1, subject.terms.term2]) {
    for (const unit of term) {
      for (const lesson of unit.lessons) {
        total += 1;
        if (completedSet.has(lesson.id)) completed += 1;
      }
    }
  }
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percentage };
}

export function evaluateQuizLocally(
  questions: QuizQuestion[],
  answers: Record<string, string>
): {
  score: number;
  maxScore: number;
  percentage: number;
  levelLabel: string;
  adaptiveLevel: 'easy' | 'medium' | 'hard';
  weakTopics: string[];
  strongTopics: string[];
  itemResults: Array<{
    questionId: string;
    userAnswer: string;
    correct: boolean;
    isEssay: boolean;
  }>;
} {
  let score = 0;
  const maxScore = questions.length;
  const topicCorrect = new Map<string, number>();
  const topicTotal = new Map<string, number>();
  const itemResults: Array<{
    questionId: string;
    userAnswer: string;
    correct: boolean;
    isEssay: boolean;
  }> = [];

  for (const q of questions) {
    const userRaw = (answers[q.id] ?? '').trim();
    const isEssay = q.type === 'essay';
    let correct = false;

    if (isEssay) {
      const normalizedUser = normalizeArabic(userRaw);
      const normalizedTarget = normalizeArabic(q.correctAnswer);
      const targetWords = normalizedTarget
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      if (normalizedUser.length >= 8 && targetWords.length > 0) {
        const hits = targetWords.filter((w) => normalizedUser.includes(w));
        correct = hits.length >= Math.max(1, Math.floor(targetWords.length * 0.35));
      } else {
        correct = normalizedUser.length >= 15;
      }
    } else {
      correct =
        normalizeArabic(userRaw) === normalizeArabic(q.correctAnswer) &&
        userRaw.length > 0;
    }

    if (correct) score += 1;
    topicTotal.set(q.topic, (topicTotal.get(q.topic) ?? 0) + 1);
    topicCorrect.set(q.topic, (topicCorrect.get(q.topic) ?? 0) + (correct ? 1 : 0));

    itemResults.push({
      questionId: q.id,
      userAnswer: userRaw,
      correct,
      isEssay,
    });
  }

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  let levelLabel = 'مبتدئ — يحتاج إلى تأسيس ومراجعة';
  let adaptiveLevel: 'easy' | 'medium' | 'hard' = 'easy';
  if (percentage >= 85) {
    levelLabel = 'متفوق — جاهز للتحديات المتقدمة';
    adaptiveLevel = 'hard';
  } else if (percentage >= 65) {
    levelLabel = 'جيد جدًا — تقدم ملحوظ';
    adaptiveLevel = 'medium';
  } else if (percentage >= 45) {
    levelLabel = 'متوسط — يحتاج إلى تدريبات إضافية';
    adaptiveLevel = 'medium';
  }

  const weakTopics: string[] = [];
  const strongTopics: string[] = [];
  for (const [topic, total] of topicTotal.entries()) {
    const corr = topicCorrect.get(topic) ?? 0;
    if (corr / total >= 0.7) {
      strongTopics.push(topic);
    } else {
      weakTopics.push(topic);
    }
  }

  return {
    score,
    maxScore,
    percentage,
    levelLabel,
    adaptiveLevel,
    weakTopics,
    strongTopics,
    itemResults,
  };
}

export function calculatePlanProgress(plan: StudyPlan | undefined): {
  completed: number;
  total: number;
  percentage: number;
} {
  if (!plan || !plan.tasks.length) {
    return { completed: 0, total: 0, percentage: 0 };
  }
  const actionable = plan.tasks.filter((t) => t.taskType !== 'break');
  const pool = actionable.length > 0 ? actionable : plan.tasks;
  const completed = pool.filter((t) => t.completed).length;
  return {
    completed,
    total: pool.length,
    percentage: Math.round((completed / pool.length) * 100),
  };
}

export function computeAverageScore(attempts: QuizAttempt[]): number {
  if (!attempts.length) return 0;
  const sum = attempts.reduce((acc, item) => acc + item.percentage, 0);
  return Math.round(sum / attempts.length);
}

export function searchLessons(
  stages: StageItem[],
  query: string,
  stageId?: string
): Array<{
  stageName: string;
  gradeName: string;
  subjectName: string;
  unitTitle: string;
  lesson: LessonItem;
  context: SelectedContext;
}> {
  const q = normalizeArabic(query);
  if (!q) return [];
  const results: Array<{
    stageName: string;
    gradeName: string;
    subjectName: string;
    unitTitle: string;
    lesson: LessonItem;
    context: SelectedContext;
  }> = [];

  for (const stage of stages) {
    if (stageId && stage.id !== stageId) continue;
    for (const grade of stage.grades) {
      for (const subject of grade.subjects) {
        for (const termId of ['term1', 'term2'] as const) {
          for (const unit of subject.terms[termId]) {
            for (const lesson of unit.lessons) {
              const haystack = normalizeArabic(
                `${lesson.title} ${unit.title} ${subject.name} ${grade.name} ${lesson.keyTopics.join(' ')}`
              );
              if (haystack.includes(q)) {
                results.push({
                  stageName: stage.name,
                  gradeName: grade.name,
                  subjectName: subject.name,
                  unitTitle: unit.title,
                  lesson,
                  context: {
                    stageId: stage.id,
                    gradeId: grade.id,
                    trackId: grade.trackId,
                    termId,
                    subjectId: subject.id,
                    unitId: unit.id,
                    lessonId: lesson.id,
                  },
                });
                if (results.length >= 25) return results;
              }
            }
          }
        }
      }
    }
  }
  return results;
}

export function buildYouTubeSearchUrl(query: string): string {
  const safeQuery = encodeURIComponent(query.trim());
  return `https://www.youtube.com/results?search_query=${safeQuery}`;
}

export function formatArabicDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTimeArabic(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}
