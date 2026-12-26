export type StageId = 'primary' | 'prep' | 'secondary' | 'baccalaureate';

export type TermId = 'term1' | 'term2';

export type BaccalaureateTrackId =
  | 'foundation'
  | 'medicine'
  | 'engineering'
  | 'business'
  | 'arts';

export type SubjectColorKey =
  | 'blue'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'teal'
  | 'indigo';

export interface LessonSource {
  id: string;
  title: string;
  type: 'pdf_text' | 'official_notes' | 'reference';
  content: string;
  fileName?: string;
  uploadedAt: string;
}

export interface LessonItem {
  id: string;
  title: string;
  summary: string;
  keyTopics: string[];
  estimatedMinutes: number;
  officialSource?: LessonSource;
}

export interface UnitItem {
  id: string;
  title: string;
  lessons: LessonItem[];
}

export interface SubjectItem {
  id: string;
  name: string;
  color: SubjectColorKey;
  description: string;
  icon: string;
  terms: Record<TermId, UnitItem[]>;
}

export interface GradeItem {
  id: string;
  stageId: StageId;
  name: string;
  shortName: string;
  trackId?: BaccalaureateTrackId;
  trackName?: string;
  subjects: SubjectItem[];
}

export interface StageItem {
  id: StageId;
  name: string;
  subtitle: string;
  description: string;
  badgeText: string;
  imageUrl?: string;
  grades: GradeItem[];
}

export interface SelectedContext {
  stageId: StageId;
  gradeId: string;
  trackId?: BaccalaureateTrackId;
  termId: TermId;
  subjectId: string;
  unitId: string;
  lessonId: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  sourceCitation?: string;
  lessonTitle?: string;
  subjectName?: string;
  imagePreview?: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  subjectName: string;
  gradeName: string;
  unitTitle: string;
  lessonTitle: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'essay';
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  topic: string;
}

export interface QuizAttempt {
  id: string;
  title: string;
  scope: 'lesson' | 'unit' | 'subject' | 'placement';
  subjectName: string;
  lessonTitle?: string;
  score: number;
  maxScore: number;
  percentage: number;
  levelLabel: string;
  weakTopics: string[];
  strongTopics: string[];
  recommendation: string;
  createdAt: string;
  questionsCount: number;
}

export interface PlacementReport {
  id: string;
  level: 'beginner' | 'developing' | 'proficient' | 'advanced';
  levelArabic: string;
  scorePercentage: number;
  strengths: string[];
  needsReview: string[];
  unmasteredLessons: string[];
  suggestedPlan: string[];
  recommendedDifficulty: 'easy' | 'medium' | 'hard';
  summary: string;
  createdAt: string;
}

export interface StudyTask {
  id: string;
  day: string;
  timeRange: string;
  subjectName: string;
  lessonTitle: string;
  taskType: 'study' | 'review' | 'practice' | 'quiz' | 'break';
  durationMinutes: number;
  completed: boolean;
}

export interface StudyPlan {
  id: string;
  title: string;
  dailyHours: number;
  examNote?: string;
  tasks: StudyTask[];
  createdAt: string;
}

export interface VideoItem {
  id: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  videoUrl: string;
  embedUrl?: string;
  publishedAt?: string;
  subjectName?: string;
  lessonTitle?: string;
  isOfficialCurated?: boolean;
}

export interface StudentProfile {
  id: string;
  name: string;
  email?: string;
  isGuest?: boolean;
  role?: 'student' | 'admin';
  selection: SelectedContext;
  completedLessonIds: string[];
  recentLessons: Array<{
    lessonId: string;
    lessonTitle: string;
    subjectName: string;
    unitTitle: string;
    subjectColor: SubjectColorKey;
    visitedAt: string;
  }>;
  streakDays: number;
  totalMinutesStudied: number;
  adaptiveLevel: 'easy' | 'medium' | 'hard';
  favoriteVideos: VideoItem[];
  notes: NoteRecord[];
  quizAttempts: QuizAttempt[];
  placementReport?: PlacementReport;
  studyPlan?: StudyPlan;
  chatSessions: Array<{
    id: string;
    lessonTitle: string;
    subjectName: string;
    messages: ChatMessage[];
    updatedAt: string;
  }>;
}

export type AppView =
  | 'onboarding'
  | 'home'
  | 'tutor'
  | 'camera'
  | 'voice'
  | 'placement'
  | 'notes'
  | 'videos'
  | 'quiz'
  | 'planner'
  | 'profile'
  | 'admin';

export interface PlatformStats {
  totalStudents: number;
  totalNotes: number;
  totalQuizzes: number;
  totalMessages: number;
  totalLessons: number;
  totalSources: number;
}
