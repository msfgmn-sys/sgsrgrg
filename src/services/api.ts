import type {
  ChatMessage,
  PlacementReport,
  PlatformStats,
  QuizQuestion,
  StageItem,
  StudentProfile,
  StudyPlan,
  VideoItem,
} from '../types';

// Keep auth bearer tokens strictly in JS memory (never localStorage/sessionStorage)
let studentToken: string | null = null;
let adminToken: string | null = null;

export function setStudentToken(token: string | null): void {
  studentToken = token;
}
export function getStudentToken(): string | null {
  return studentToken;
}
export function setAdminToken(token: string | null): void {
  adminToken = token;
}
export function getAdminToken(): string | null {
  return adminToken;
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(url, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `تعذر إتمام الطلب (رمز الحالة: ${resp.status})`
    );
  }
  return data as T;
}

export const api = {
  getConfigStatus: () =>
    apiFetch<{
      hasGeminiKey: boolean;
      hasYoutubeKey: boolean;
      adminConfigured: boolean;
      adminRequiresClaim: boolean;
    }>('/api/config/status'),

  getCurriculum: () => apiFetch<{ stages: StageItem[] }>('/api/curriculum'),

  registerStudent: (payload: {
    name: string;
    email: string;
    password: string;
    profile?: Partial<StudentProfile>;
  }) =>
    apiFetch<{ token: string; profile: StudentProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginStudent: (email: string, password: string) =>
    apiFetch<{ token: string; profile: StudentProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logoutStudent: () =>
    apiFetch<{ ok: boolean }>(
      '/api/auth/logout',
      { method: 'POST' },
      studentToken
    ),

  syncProfile: (profile: StudentProfile) =>
    apiFetch<{ ok: boolean; profile: StudentProfile }>(
      '/api/student/profile',
      { method: 'PUT', body: JSON.stringify({ profile }) },
      studentToken
    ),

  askTutor: (payload: {
    question: string;
    lessonId?: string;
    adaptiveLevel?: string;
    history: ChatMessage[];
  }) =>
    apiFetch<{
      answer: string;
      sourceCitation: string;
      hasOfficialSource: boolean;
    }>('/api/ai/tutor', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  solveImage: (payload: {
    data: string;
    mimeType: string;
    question?: string;
    lessonId?: string;
  }) =>
    apiFetch<{ answer: string; sourceCitation: string }>(
      '/api/ai/solve-image',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  transcribeAudio: (data: string, mimeType: string) =>
    apiFetch<{ text: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ data, mimeType }),
    }),

  generateSpeech: (text: string) =>
    apiFetch<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  generateNote: (payload: {
    lessonId?: string;
    scope: 'lesson' | 'unit';
    topic?: string;
  }) =>
    apiFetch<{
      title: string;
      content: string;
      subjectName: string;
      gradeName: string;
      unitTitle: string;
      lessonTitle: string;
    }>('/api/ai/note', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateQuiz: (payload: {
    lessonId?: string;
    scope: 'lesson' | 'unit' | 'subject' | 'placement';
    difficulty?: string;
    count?: number;
  }) =>
    apiFetch<{ title: string; questions: QuizQuestion[] }>('/api/ai/quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzePlacement: (payload: {
    scorePercentage: number;
    weakTopics: string[];
    strongTopics: string[];
    subjectName: string;
    gradeName: string;
  }) =>
    apiFetch<{ report: Omit<PlacementReport, 'id' | 'scorePercentage' | 'createdAt'> }>(
      '/api/ai/placement-analyze',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  generateStudyPlan: (payload: {
    subjects: string[];
    dailyHours: number;
    daysCount: number;
    examNote?: string;
    gradeName?: string;
  }) =>
    apiFetch<{ plan: StudyPlan }>('/api/ai/study-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchVideos: (params: { q?: string; subject?: string; lesson?: string }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.subject) sp.set('subject', params.subject);
    if (params.lesson) sp.set('lesson', params.lesson);
    return apiFetch<{
      youtubeConfigured: boolean;
      query: string;
      fallbackSearchUrl: string;
      videos: VideoItem[];
      message?: string;
    }>(`/api/videos?${sp.toString()}`);
  },

  // Admin APIs
  getAdminStatus: () =>
    apiFetch<{
      configured: boolean;
      requiresClaim: boolean;
      usesEnvPasscode: boolean;
    }>('/api/admin/status'),

  claimAdmin: (passcode: string) =>
    apiFetch<{ token: string }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  loginAdmin: (passcode: string) =>
    apiFetch<{ token: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getAdminOverview: () =>
    apiFetch<{
      stats: PlatformStats;
      students: Array<{
        id: string;
        name: string;
        email: string;
        createdAt: string;
        completedLessons: number;
        quizzesCount: number;
        notesCount: number;
      }>;
      curatedVideos: VideoItem[];
    }>('/api/admin/overview', {}, adminToken),

  saveCurriculum: (stages: StageItem[]) =>
    apiFetch<{ ok: boolean; stages: StageItem[] }>(
      '/api/admin/curriculum',
      { method: 'PUT', body: JSON.stringify({ stages }) },
      adminToken
    ),

  uploadLessonSource: (payload: {
    lessonId: string;
    title: string;
    content: string;
    fileName?: string;
  }) =>
    apiFetch<{ ok: boolean; stages: StageItem[] }>(
      '/api/admin/lesson-source',
      { method: 'POST', body: JSON.stringify(payload) },
      adminToken
    ),

  addCuratedVideo: (payload: {
    title: string;
    channelTitle: string;
    videoUrl: string;
    subjectName?: string;
    lessonTitle?: string;
  }) =>
    apiFetch<{ ok: boolean; video: VideoItem }>(
      '/api/admin/videos',
      { method: 'POST', body: JSON.stringify(payload) },
      adminToken
    ),

  deleteCuratedVideo: (id: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/admin/videos/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      adminToken
    ),

  deleteStudent: (id: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/admin/students/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      adminToken
    ),
};
