import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeSearchUrl,
  calculatePlanProgress,
  computeAverageScore,
  countCompletedInSubject,
  evaluateQuizLocally,
  isSafeHttpUrl,
  normalizeArabic,
  resolveCurriculumSelection,
  searchLessons,
} from './education';
import { DEFAULT_CURRICULUM } from '../data/defaultCurriculum';

test('normalizeArabic removes diacritics and unifies alef/taa marbuta/yaa', () => {
  assert.equal(normalizeArabic('أَحمَدٌ'), 'احمد');
  assert.equal(normalizeArabic('المرحلة الثانوية'), normalizeArabic('المرحله الثانويه'));
  assert.equal(normalizeArabic('إلى'), normalizeArabic('الي'));
});

test('isSafeHttpUrl allows http/https and rejects dangerous schemes', () => {
  assert.equal(isSafeHttpUrl('https://www.youtube.com/watch?v=abc'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
});

test('resolveCurriculumSelection resolves Egyptian Baccalaureate track and lesson', () => {
  const resolved = resolveCurriculumSelection(DEFAULT_CURRICULUM, {
    stageId: 'baccalaureate',
    gradeId: 'bac-g2-med',
    trackId: 'medicine',
    termId: 'term1',
    subjectId: 'bac-med-bio',
    unitId: 'bac-bio-u1',
    lessonId: 'bac-bio-l1',
  });
  assert.equal(resolved.stage?.id, 'baccalaureate');
  assert.equal(resolved.grade?.trackId, 'medicine');
  assert.ok(resolved.subject?.name);
  assert.ok(resolved.lesson?.title);
});

test('countCompletedInSubject calculates exact ratio and percentage', () => {
  const stage = DEFAULT_CURRICULUM.find((s) => s.id === 'prep');
  const subject = stage!.grades[2].subjects[0];
  const firstLesson = subject.terms.term1[0].lessons[0];
  const stats = countCompletedInSubject(subject, [firstLesson.id]);
  assert.equal(stats.completed, 1);
  assert.ok(stats.total >= 2);
  assert.equal(stats.percentage, Math.round((1 / stats.total) * 100));
});

test('evaluateQuizLocally scores MCQ, true/false, essay and classifies weak/strong topics', () => {
  const result = evaluateQuizLocally(
    [
      {
        id: 'q1',
        type: 'mcq',
        difficulty: 'easy',
        question: 'ما وحدة قياس القوة؟',
        options: ['النيوتن', 'الجول', 'الوات', 'المتر'],
        correctAnswer: 'النيوتن',
        explanation: 'وحدة قياس القوة هي النيوتن.',
        topic: 'قانون نيوتن الثاني',
      },
      {
        id: 'q2',
        type: 'true_false',
        difficulty: 'medium',
        question: 'الكتلة تتغير باختلاف المكان.',
        options: ['صح', 'خطأ'],
        correctAnswer: 'خطأ',
        explanation: 'الكتلة مقدار ثابت لا يتغير بالمكان.',
        topic: 'الكتلة والوزن',
      },
      {
        id: 'q3',
        type: 'essay',
        difficulty: 'hard',
        question: 'اذكر نص قانون نيوتن الثاني.',
        correctAnswer: 'القوة المحصلة تساوي حاصل ضرب الكتلة في العجلة',
        explanation: 'F = m × a',
        topic: 'قانون نيوتن الثاني',
      },
    ],
    {
      q1: 'النيوتن',
      q2: 'صح',
      q3: 'القوة المحصلة تساوي الكتلة في العجلة',
    }
  );

  assert.equal(result.score, 2);
  assert.equal(result.maxScore, 3);
  assert.equal(result.percentage, 67);
  assert.equal(result.adaptiveLevel, 'medium');
  assert.deepEqual(result.strongTopics, ['قانون نيوتن الثاني']);
  assert.deepEqual(result.weakTopics, ['الكتلة والوزن']);
});

test('calculatePlanProgress ignores breaks when computing study completion', () => {
  const progress = calculatePlanProgress({
    id: 'p1',
    title: 'خطة اليوم',
    dailyHours: 3,
    createdAt: new Date().toISOString(),
    tasks: [
      {
        id: 't1',
        day: 'السبت',
        timeRange: '4:00 - 4:45',
        subjectName: 'رياضيات',
        lessonTitle: 'الجبر',
        taskType: 'study',
        durationMinutes: 45,
        completed: true,
      },
      {
        id: 't2',
        day: 'السبت',
        timeRange: '4:45 - 5:00',
        subjectName: 'راحة',
        lessonTitle: 'استراحة قصيرة',
        taskType: 'break',
        durationMinutes: 15,
        completed: false,
      },
      {
        id: 't3',
        day: 'السبت',
        timeRange: '5:00 - 5:45',
        subjectName: 'علوم',
        lessonTitle: 'الحركة',
        taskType: 'review',
        durationMinutes: 45,
        completed: false,
      },
    ],
  });
  assert.equal(progress.completed, 1);
  assert.equal(progress.total, 2);
  assert.equal(progress.percentage, 50);
});

test('searchLessons finds Egyptian syllabus topics across normalization variants', () => {
  const hits = searchLessons(DEFAULT_CURRICULUM, 'نيوتن');
  assert.ok(hits.length >= 1);
  assert.ok(hits.some((h) => normalizeArabic(h.lesson.title).includes('نيوتن')));
});

test('computeAverageScore handles empty and filled quiz histories', () => {
  assert.equal(computeAverageScore([]), 0);
  assert.equal(
    computeAverageScore([
      {
        id: 'a1',
        title: 't1',
        scope: 'lesson',
        subjectName: 'علوم',
        score: 8,
        maxScore: 10,
        percentage: 80,
        levelLabel: 'جيد',
        weakTopics: [],
        strongTopics: [],
        recommendation: '',
        createdAt: '',
        questionsCount: 10,
      },
      {
        id: 'a2',
        title: 't2',
        scope: 'lesson',
        subjectName: 'رياضيات',
        score: 10,
        maxScore: 10,
        percentage: 100,
        levelLabel: 'متفوق',
        weakTopics: [],
        strongTopics: [],
        recommendation: '',
        createdAt: '',
        questionsCount: 10,
      },
    ]),
    90
  );
});

test('buildYouTubeSearchUrl encodes Arabic query safely', () => {
  const url = buildYouTubeSearchUrl('شرح قانون نيوتن الثاني');
  assert.ok(url.startsWith('https://www.youtube.com/results?search_query='));
  assert.ok(isSafeHttpUrl(url));
});
