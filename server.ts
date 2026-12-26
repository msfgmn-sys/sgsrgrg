import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { DEFAULT_CURRICULUM } from './src/data/defaultCurriculum';
import type {
  LessonSource,
  StageItem,
  StudentProfile,
  VideoItem,
} from './src/types';

// ---------------------------------------------------------------------------
// Server Setup & Security Helpers
// ---------------------------------------------------------------------------
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  profile: StudentProfile;
}

interface AdminCredential {
  passwordHash: string;
  passwordSalt: string;
  claimedAt: string;
}

interface StoreData {
  curriculum: StageItem[];
  users: StoredUser[];
  curatedVideos: VideoItem[];
  adminCredential: AdminCredential | null;
  metrics: {
    totalMessages: number;
  };
}

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, storedSalt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function ensureSafeUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        curriculum:
          Array.isArray(parsed.curriculum) && parsed.curriculum.length > 0
            ? parsed.curriculum
            : DEFAULT_CURRICULUM,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        curatedVideos: Array.isArray(parsed.curatedVideos) ? parsed.curatedVideos : [],
        adminCredential: parsed.adminCredential ?? null,
        metrics: {
          totalMessages: Number(parsed.metrics?.totalMessages || 0),
        },
      };
    }
  } catch (err) {
    console.error('Failed to read store.json, initializing fresh store:', err);
  }
  const initial: StoreData = {
    curriculum: DEFAULT_CURRICULUM,
    users: [],
    curatedVideos: [],
    adminCredential: null,
    metrics: { totalMessages: 0 },
  };
  saveStore(initial);
  return initial;
}

function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const store = loadStore();

// In-memory session token store (clients hold bearer token in JS memory only)
interface SessionRecord {
  role: 'student' | 'admin';
  userId?: string;
  email?: string;
  expiresAt: number;
}
const sessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function createSession(role: 'student' | 'admin', userId?: string, email?: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, {
    role,
    userId,
    email,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function getBearerSession(req: express.Request): SessionRecord | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const rec = sessions.get(token);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return rec;
}

function requireStudent(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const session = getBearerSession(req);
  if (!session || session.role !== 'student' || !session.userId) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول لحفظ ومزامنة بياناتك.' });
    return;
  }
  (req as express.Request & { sessionUserId?: string }).sessionUserId = session.userId;
  next();
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const session = getBearerSession(req);
  if (!session || session.role !== 'admin') {
    res.status(403).json({ error: 'غير مصرح لك بالوصول إلى لوحة الإدارة.' });
    return;
  }
  next();
}

// Simple rate limiter for AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(req: express.Request, res: express.Response, maxPerMin = 24): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= maxPerMin) {
    res.status(429).json({
      error: 'تم تجاوز عدد الطلبات المسموح بها مؤقتًا. انتظر قليلًا ثم حاول مجددًا.',
    });
    return false;
  }
  bucket.count += 1;
  return true;
}

// ---------------------------------------------------------------------------
// Gemini API Clients (Server-Side Only)
// ---------------------------------------------------------------------------
function hasGeminiApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription & TTS require v1beta
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (!hasGeminiApiKey()) {
    return {
      status: 503,
      message:
        'مفتاح Gemini API غير مهيأ على الخادم حاليًا. يرجى إضافته من لوحة Settings > Secrets لتفعيل المعلم الذكي.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'تم الوصول إلى حد الاستخدام المتاح (Quota Exceeded) مؤقتًا. يرجى المحاولة بعد قليل أو ترقية مفتاح API من لوحة Settings > Secrets.',
    };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('unauthorized')
  ) {
    return {
      status: 403,
      message:
        'تعذر التحقق من مفتاح Gemini API. يرجى التأكد من صحة المفتاح في لوحة Settings > Secrets.',
    };
  }
  if (lower.includes('timeout') || lower.includes('network') || lower.includes('fetch failed')) {
    return {
      status: 504,
      message: 'تعذر الاتصال بخدمة الذكاء الاصطناعي حاليًا. تحقق من اتصال الإنترنت وحاول مرة أخرى.',
    };
  }
  return {
    status: 502,
    message: `حدث خطأ أثناء معالجة طلب الذكاء الاصطناعي. يرجى المحاولة مجددًا.`,
  };
}

function findLessonSource(lessonId?: string): {
  stageName?: string;
  gradeName?: string;
  subjectName?: string;
  unitTitle?: string;
  lessonTitle?: string;
  summary?: string;
  keyTopics?: string[];
  officialSource?: LessonSource;
} {
  if (!lessonId) return {};
  for (const stage of store.curriculum) {
    for (const grade of stage.grades) {
      for (const subject of grade.subjects) {
        for (const termId of ['term1', 'term2'] as const) {
          for (const unit of subject.terms[termId]) {
            for (const lesson of unit.lessons) {
              if (lesson.id === lessonId) {
                return {
                  stageName: stage.name,
                  gradeName: grade.name,
                  subjectName: subject.name,
                  unitTitle: unit.title,
                  lessonTitle: lesson.title,
                  summary: lesson.summary,
                  keyTopics: lesson.keyTopics,
                  officialSource: lesson.officialSource,
                };
              }
            }
          }
        }
      }
    }
  }
  return {};
}

function buildCurriculumSystemPrompt(ctx: {
  stageName?: string;
  gradeName?: string;
  subjectName?: string;
  unitTitle?: string;
  lessonTitle?: string;
  summary?: string;
  keyTopics?: string[];
  officialSource?: LessonSource;
  adaptiveLevel?: string;
}): string {
  const sourceBlock = ctx.officialSource
    ? `\nمصدر المنهج الرسمي المرفق للدرس (${ctx.officialSource.title}):\n"""\n${ctx.officialSource.content.slice(0, 12000)}\n"""\nيجب الاعتماد على هذا المصدر المرفق وذكر اسمه بوضوح في إجابتك.`
    : `\nتنبيه أمانة علمية: لا يوجد ملف كتاب وزاري PDF مرفوع لهذا الدرس بعد داخل المنصة. اشرح الدرس بدقة وفق المفاهيم العلمية واللغوية المتعارف عليها للمنهج المصري في هذا الصف، ونبّه الطالب بلطف إذا طلب نصًا حرفيًا أو رقم صفحة من الكتاب الرسمي أن هذا الجزء غير مرفق بعد ولا تختلق أرقام صفحات أو نصوصًا منسوبة للوزارة.`;

  const levelHint =
    ctx.adaptiveLevel === 'easy'
      ? 'مستوى الطالب الحالي يحتاج شرحًا مبسطًا جدًا، متدرجًا خطوة بخطوة مع أمثلة يومية سهلة.'
      : ctx.adaptiveLevel === 'hard'
      ? 'مستوى الطالب متقدم، أضف ملاحظات عميقة وأفكار تفكير عليا وتطبيقات امتحانية متميزة.'
      : 'مستوى الطالب متوسط، وازن بين التبسيط والتعمق والأمثلة المحلولة.';

  return [
    'أنت «مدرس مذاكرتنا الذكي»، معلم مصري خبير وصبور ومشجع في منصة «مذاكرتنا – MZAKERTNA AI».',
    'تحدث بالعربية الفصحى السلسة القريبة للطالب المصري (مع لمسة دافئة مفهومة عند التبسيط).',
    `المرحلة: ${ctx.stageName || 'غير محددة'} | الصف/المسار: ${ctx.gradeName || 'غير محدد'} | المادة: ${ctx.subjectName || 'غير محددة'}`,
    `الوحدة: ${ctx.unitTitle || 'غير محددة'} | الدرس: ${ctx.lessonTitle || 'غير محدد'}`,
    ctx.summary ? `ملخص الدرس في المنصة: ${ctx.summary}` : '',
    ctx.keyTopics?.length ? `محاور الدرس: ${ctx.keyTopics.join('، ')}` : '',
    levelHint,
    sourceBlock,
    'قواعد الإجابة:',
    '1. التزم بالدرس والسياق المختار، وربط الإجابة بمستوى عمر الطالب.',
    '2. استخدم تنسيق Markdown واضح: عناوين فرعية، نقاط مرقمة، خطوات حل مرتبة، أمثلة من الحياة اليومية، واكتب المعادلات برموز بسيطة واضحة (مثل: =، ×، ÷) دون رموز LaTeX معقدة.',
    '3. إذا سألك الطالب سؤالًا لا توجد عنه معلومة موثوقة في المنهج المرفق، وضّح ذلك بأمانة ولا تخترع محتوى منسوبًا للمنهج.',
    '4. اختم أحيانًا بسؤال تدريبي قصير مشجع للتأكد من الفهم.',
  ]
    .filter(Boolean)
    .join('\n');
}

function parseJsonSafe<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Express App & Routes
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

// Basic safe headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/config/status', (_req, res) => {
  const envAdmin = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const claimedAdmin = Boolean(store.adminCredential);
  res.json({
    hasGeminiKey: hasGeminiApiKey(),
    hasYoutubeKey: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
    adminConfigured: envAdmin || claimedAdmin,
    adminRequiresClaim: !envAdmin && !claimedAdmin,
  });
});

app.get('/api/curriculum', (_req, res) => {
  res.json({ stages: store.curriculum });
});

// ---------------------------------------------------------------------------
// Videos API (YouTube Data API v3 when configured + Admin Curated + Search Fallback)
// ---------------------------------------------------------------------------
app.get('/api/videos', async (req, res) => {
  const rawQuery = String(req.query.q || '').trim().slice(0, 140);
  const subjectName = String(req.query.subject || '').trim().slice(0, 80);
  const lessonTitle = String(req.query.lesson || '').trim().slice(0, 120);
  const searchQuery = rawQuery || `${subjectName} ${lessonTitle} شرح منهج مصري`.trim();
  const fallbackSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery || 'شرح المنهج المصري')}`;

  const matchedCurated = store.curatedVideos.filter((v) => {
    if (!rawQuery && !subjectName && !lessonTitle) return true;
    const hay = `${v.title} ${v.subjectName || ''} ${v.lessonTitle || ''} ${v.channelTitle}`.toLowerCase();
    const needles = [rawQuery, subjectName, lessonTitle].filter(Boolean).map((s) => s.toLowerCase());
    return needles.some((n) => hay.includes(n));
  });

  const ytKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!ytKey) {
    res.json({
      youtubeConfigured: false,
      query: searchQuery,
      fallbackSearchUrl,
      videos: matchedCurated,
      message:
        'مفتاح YouTube Data API غير مضاف حاليًا، لذلك نعرض الفيديوهات المضافة من الإدارة ورابط البحث المباشر في YouTube دون اختراع روابط.',
    });
    return;
  }

  try {
    const apiUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    apiUrl.searchParams.set('part', 'snippet');
    apiUrl.searchParams.set('type', 'video');
    apiUrl.searchParams.set('maxResults', '8');
    apiUrl.searchParams.set('videoEmbeddable', 'true');
    apiUrl.searchParams.set('safeSearch', 'strict');
    apiUrl.searchParams.set('relevanceLanguage', 'ar');
    apiUrl.searchParams.set('q', searchQuery);
    apiUrl.searchParams.set('key', ytKey);

    const ytResp = await fetch(apiUrl.toString());
    if (!ytResp.ok) {
      res.status(502).json({
        youtubeConfigured: true,
        query: searchQuery,
        fallbackSearchUrl,
        videos: matchedCurated,
        message: 'تعذر جلب نتائج YouTube الآن. يمكنك استخدام رابط البحث المباشر أدناه.',
      });
      return;
    }

    const ytJson = (await ytResp.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
        };
      }>;
    };

    const liveVideos: VideoItem[] = (ytJson.items || [])
      .filter((item) => item.id?.videoId && item.snippet?.title)
      .map((item) => {
        const vid = item.id!.videoId!;
        return {
          id: `yt-${vid}`,
          title: item.snippet!.title!,
          channelTitle: item.snippet?.channelTitle || 'YouTube',
          thumbnailUrl:
            item.snippet?.thumbnails?.high?.url ||
            item.snippet?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          videoUrl: `https://www.youtube.com/watch?v=${vid}`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${vid}`,
          publishedAt: item.snippet?.publishedAt,
          subjectName,
          lessonTitle,
        };
      });

    res.json({
      youtubeConfigured: true,
      query: searchQuery,
      fallbackSearchUrl,
      videos: [...matchedCurated, ...liveVideos],
    });
  } catch {
    res.json({
      youtubeConfigured: true,
      query: searchQuery,
      fallbackSearchUrl,
      videos: matchedCurated,
      message: 'حدث خطأ أثناء الاتصال بخدمة YouTube. استخدم رابط البحث المباشر أدناه.',
    });
  }
});

// ---------------------------------------------------------------------------
// Student Auth & Sync Routes (scrypt hashed passwords + in-memory Bearer tokens)
// ---------------------------------------------------------------------------
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');
  const initialProfile = req.body?.profile as Partial<StudentProfile> | undefined;

  if (name.length < 2) {
    res.status(400).json({ error: 'يرجى إدخال اسم الطالب (حرفان على الأقل).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.' });
    return;
  }
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const userId = `stu-${crypto.randomUUID()}`;
  const defaultSelection = initialProfile?.selection || {
    stageId: 'prep',
    gradeId: 'prep-g3',
    termId: 'term1',
    subjectId: 'pr3-sci',
    unitId: 'pr3-sci-u1',
    lessonId: 'pr3-sci-l1',
  };

  const profile: StudentProfile = {
    id: userId,
    name,
    email,
    isGuest: false,
    role: 'student',
    selection: defaultSelection,
    completedLessonIds: Array.isArray(initialProfile?.completedLessonIds)
      ? initialProfile!.completedLessonIds.slice(0, 500)
      : [],
    recentLessons: Array.isArray(initialProfile?.recentLessons)
      ? initialProfile!.recentLessons.slice(0, 20)
      : [],
    streakDays: Number(initialProfile?.streakDays || 1),
    totalMinutesStudied: Number(initialProfile?.totalMinutesStudied || 0),
    adaptiveLevel: initialProfile?.adaptiveLevel || 'medium',
    favoriteVideos: Array.isArray(initialProfile?.favoriteVideos)
      ? initialProfile!.favoriteVideos.slice(0, 50)
      : [],
    notes: Array.isArray(initialProfile?.notes) ? initialProfile!.notes.slice(0, 100) : [],
    quizAttempts: Array.isArray(initialProfile?.quizAttempts)
      ? initialProfile!.quizAttempts.slice(0, 100)
      : [],
    placementReport: initialProfile?.placementReport,
    studyPlan: initialProfile?.studyPlan,
    chatSessions: Array.isArray(initialProfile?.chatSessions)
      ? initialProfile!.chatSessions.slice(0, 30)
      : [],
  };

  store.users.push({
    id: userId,
    name,
    email,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: new Date().toISOString(),
    profile,
  });
  saveStore(store);

  const token = createSession('student', userId, email);
  res.status(201).json({ token, profile });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const user = store.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
    return;
  }

  const token = createSession('student', user.id, user.email);
  res.json({ token, profile: user.profile });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    sessions.delete(header.slice(7).trim());
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireStudent, (req, res) => {
  const uid = (req as express.Request & { sessionUserId?: string }).sessionUserId;
  const user = store.users.find((u) => u.id === uid);
  if (!user) {
    res.status(404).json({ error: 'الحساب غير موجود.' });
    return;
  }
  res.json({ profile: user.profile });
});

app.put('/api/student/profile', requireStudent, (req, res) => {
  const uid = (req as express.Request & { sessionUserId?: string }).sessionUserId;
  const user = store.users.find((u) => u.id === uid);
  if (!user) {
    res.status(404).json({ error: 'الحساب غير موجود.' });
    return;
  }

  const incoming = req.body?.profile as Partial<StudentProfile> | undefined;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ error: 'بيانات الملف غير صالحة.' });
    return;
  }

  // Strictly preserve immutable server-assigned identity fields
  user.profile = {
    ...user.profile,
    name: typeof incoming.name === 'string' ? incoming.name.trim().slice(0, 80) || user.name : user.profile.name,
    selection: incoming.selection || user.profile.selection,
    completedLessonIds: Array.isArray(incoming.completedLessonIds)
      ? incoming.completedLessonIds.slice(0, 500)
      : user.profile.completedLessonIds,
    recentLessons: Array.isArray(incoming.recentLessons)
      ? incoming.recentLessons.slice(0, 20)
      : user.profile.recentLessons,
    streakDays: Math.max(0, Math.min(3650, Number(incoming.streakDays ?? user.profile.streakDays))),
    totalMinutesStudied: Math.max(
      0,
      Math.min(1000000, Number(incoming.totalMinutesStudied ?? user.profile.totalMinutesStudied))
    ),
    adaptiveLevel:
      incoming.adaptiveLevel === 'easy' || incoming.adaptiveLevel === 'medium' || incoming.adaptiveLevel === 'hard'
        ? incoming.adaptiveLevel
        : user.profile.adaptiveLevel,
    favoriteVideos: Array.isArray(incoming.favoriteVideos)
      ? incoming.favoriteVideos.slice(0, 50)
      : user.profile.favoriteVideos,
    notes: Array.isArray(incoming.notes) ? incoming.notes.slice(0, 100) : user.profile.notes,
    quizAttempts: Array.isArray(incoming.quizAttempts)
      ? incoming.quizAttempts.slice(0, 100)
      : user.profile.quizAttempts,
    placementReport: incoming.placementReport ?? user.profile.placementReport,
    studyPlan: incoming.studyPlan ?? user.profile.studyPlan,
    chatSessions: Array.isArray(incoming.chatSessions)
      ? incoming.chatSessions.slice(0, 30)
      : user.profile.chatSessions,
    id: user.id,
    email: user.email,
    isGuest: false,
    role: 'student',
  };
  user.name = user.profile.name;
  saveStore(store);
  res.json({ ok: true, profile: user.profile });
});

// ---------------------------------------------------------------------------
// Gemini AI Endpoints (Interactions API — Server-Side Only)
// ---------------------------------------------------------------------------
app.post('/api/ai/tutor', async (req, res) => {
  if (!checkRateLimit(req, res, 30)) return;
  const question = String(req.body?.question || '').trim().slice(0, 4000);
  const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : undefined;
  const adaptiveLevel = String(req.body?.adaptiveLevel || 'medium');
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];

  if (!question) {
    res.status(400).json({ error: 'يرجى كتابة سؤالك أولًا.' });
    return;
  }

  try {
    const ctx = findLessonSource(lessonId);
    const systemInstruction = buildCurriculumSystemPrompt({ ...ctx, adaptiveLevel });

    const inputSteps: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const msg of history) {
      if (!msg || typeof msg.text !== 'string' || !msg.text.trim()) continue;
      if (msg.role === 'user') {
        inputSteps.push({
          type: 'user_input',
          content: [{ type: 'text', text: msg.text.slice(0, 2000) }],
        });
      } else if (msg.role === 'assistant') {
        inputSteps.push({
          type: 'model_output',
          content: [{ type: 'text', text: msg.text.slice(0, 3000) }],
        });
      }
    }

    inputSteps.push({
      type: 'user_input',
      content: [{ type: 'text', text: question }],
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputSteps,
      system_instruction: systemInstruction,
      store: false,
    });

    store.metrics.totalMessages += 1;
    saveStore(store);

    const citation = ctx.officialSource
      ? `المصدر المعتمد: ${ctx.officialSource.title} — ${ctx.lessonTitle}`
      : ctx.lessonTitle
      ? `المنهج المصري (${ctx.gradeName || ''} · ${ctx.subjectName || ''} · ${ctx.lessonTitle}) — بدون ملف PDF رسمي مرفق`
      : 'إرشاد تعليمي عام';

    res.json({
      answer: interaction.output_text || 'عذرًا، لم أتمكن من توليد إجابة واضحة. حاول إعادة صياغة السؤال.',
      sourceCitation: citation,
      hasOfficialSource: Boolean(ctx.officialSource),
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/solve-image', async (req, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const base64Data = String(req.body?.data || '').trim();
  const mimeType = String(req.body?.mimeType || 'image/jpeg').trim();
  const userPrompt = String(req.body?.question || '').trim().slice(0, 1500);
  const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : undefined;

  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowedMimes.includes(mimeType)) {
    res.status(400).json({ error: 'صيغة الملف غير مدعومة. يرجى رفع صورة (JPG/PNG/WebP) أو ملف PDF.' });
    return;
  }
  if (!base64Data || base64Data.length < 100) {
    res.status(400).json({ error: 'يرجى تصوير أو رفع صورة واضحة للسؤال أولًا.' });
    return;
  }
  if (base64Data.length > 14_000_000) {
    res.status(413).json({ error: 'حجم الملف كبير جدًا. يرجى ضغط الصورة أو اختيار ملف أصغر.' });
    return;
  }

  try {
    const ctx = findLessonSource(lessonId);
    const systemInstruction = [
      'أنت «مدرس مذاكرتنا الذكي» المتخصص في قراءة أوراق الأسئلة والمعادلات والصور الدراسية والملفات PDF للطلاب المصريين.',
      'افحص الصورة أو الملف بدقة:',
      '- إذا كانت الصورة غير واضحة أو مقطوعة أو لا تحتوي على سؤال مقروء، اذكر ذلك بوضوح واطلب إعادة التصوير بإضاءة جيدة.',
      '- إذا كان السؤال واضحًا، اعرض الإجابة بالترتيب التالي بعناوين Markdown واضحة:',
      '  1. **نص السؤال الذي قرأته**',
      '  2. **القانون أو القاعدة المستخدمة**',
      '  3. **خطوات الحل بالتفصيل (مع سبب كل خطوة)**',
      '  4. **الإجابة النهائية**',
      '  5. **ملاحظة سريعة للامتحان أو نصيحة لتجنب الخطأ**',
      ctx.subjectName ? `المادة الحالية للطالب: ${ctx.subjectName} — ${ctx.gradeName || ''}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const blockType = mimeType === 'application/pdf' ? 'document' : 'image';
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: blockType,
          mime_type: mimeType,
          data: base64Data,
        } as { type: 'image'; mime_type: string; data: string },
        {
          type: 'text',
          text: userPrompt || 'اقرأ السؤال الموجود في المرفق وحله خطوة بخطوة مع توضيح القانون وسبب كل خطوة.',
        },
      ],
      system_instruction: systemInstruction,
      store: false,
    });

    store.metrics.totalMessages += 1;
    saveStore(store);

    res.json({
      answer: interaction.output_text || 'لم أتمكن من قراءة المحتوى. تأكد من وضوح الإضاءة وحاول مرة أخرى.',
      sourceCitation: ctx.lessonTitle ? `تحليل مرفق ضمن: ${ctx.subjectName} · ${ctx.lessonTitle}` : 'تحليل ورقة سؤال — صوّر واسأل',
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/transcribe', async (req, res) => {
  if (!checkRateLimit(req, res, 20)) return;
  const audioData = String(req.body?.data || '').trim();
  const mimeType = String(req.body?.mimeType || 'audio/webm').trim();
  if (!audioData || audioData.length < 50) {
    res.status(400).json({ error: 'التسجيل الصوتي فارغ. حاول التحدث بوضوح مرة أخرى.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioData,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'حوّل هذا الصوت العربي (قد يكون بلهجة مصرية أو فصحى مع مصطلحات علمية) إلى نص دقيق بدون أي تعليق إضافي.',
        },
      ],
      store: false,
    });
    res.json({ text: (interaction.output_text || '').trim() });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/tts', async (req, res) => {
  if (!checkRateLimit(req, res, 20)) return;
  const rawText = String(req.body?.text || '')
    .replace(/[#*_`>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);

  if (!rawText) {
    res.status(400).json({ error: 'لا يوجد نص لقراءته صوتيًا.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: rawText,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, clear, encouraging Arabic teacher voice explaining a lesson smoothly.',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'ar-EG',
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'تعذر توليد الصوت حاليًا، سيتم استخدام قراءة المتصفح.' });
      return;
    }
    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/note', async (req, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : undefined;
  const customTopic = String(req.body?.topic || '').trim().slice(0, 200);
  const scope = req.body?.scope === 'unit' ? 'unit' : 'lesson';

  try {
    const ctx = findLessonSource(lessonId);
    const title = customTopic || (scope === 'unit' ? ctx.unitTitle : ctx.lessonTitle) || 'مذكرة دراسية';
    const systemInstruction = buildCurriculumSystemPrompt(ctx);

    const prompt = [
      `أنشئ مذكرة تعليمية احترافية ومنظمة جدًا باللغة العربية حول: "${title}" (النطاق: ${scope === 'unit' ? 'وحدة كاملة' : 'درس'}).`,
      'يجب أن تحتوي المذكرة على جميع الأقسام التالية بعناوين Markdown واضحة:',
      '## عنوان الدرس / الوحدة',
      '## 1. شرح مبسط للفكرة الرئيسية',
      '## 2. أهم النقاط الأساسية',
      '## 3. التعريفات والمصطلحات المهمة',
      '## 4. القوانين أو القواعد',
      '## 5. أمثلة محلولة وتطبيقات من الحياة اليومية',
      '## 6. أسئلة متوقعة بإجاباتها النموذجية',
      '## 7. أهم الملاحظات والأخطاء الشائعة',
      '## 8. مراجعة سريعة في دقيقة واحدة',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({
      title,
      content: interaction.output_text || '',
      subjectName: ctx.subjectName || 'مادة دراسية',
      gradeName: ctx.gradeName || '',
      unitTitle: ctx.unitTitle || '',
      lessonTitle: ctx.lessonTitle || title,
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/quiz', async (req, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : undefined;
  const scope = (req.body?.scope || 'lesson') as 'lesson' | 'unit' | 'subject' | 'placement';
  const difficulty = String(req.body?.difficulty || 'mixed');
  const count = Math.max(3, Math.min(10, Number(req.body?.count || 6)));

  try {
    const ctx = findLessonSource(lessonId);
    const scopeText =
      scope === 'placement'
        ? `اختبار تحديد مستوى شامل لمادة ${ctx.subjectName || 'المادة المختارة'} (${ctx.gradeName || ''})`
        : scope === 'subject'
        ? `امتحان شامل على مادة ${ctx.subjectName || ''}`
        : scope === 'unit'
        ? `اختبار على الوحدة: ${ctx.unitTitle || ''}`
        : `اختبار على الدرس: ${ctx.lessonTitle || ''}`;

    const prompt = [
      `أنشئ ${scopeText} مكونًا من ${count} أسئلة متنوعة ومتدرجة الصعوبة (المستوى المطلوب: ${difficulty}).`,
      'نوّع بين: mcq (اختيار من متعدد مع 4 خيارات)، و true_false (صح أو خطأ مع خيارين: ["صح", "خطأ"])، وسؤال واحد essay (مقالي قصير).',
      'اجعل كل الأسئلة واضحة ودقيقة ومناسبة تمامًا للمنهج المصري والصف الدراسي، مع شرح مختصر وواضح للإجابة الصحيحة وتحديد topic دقيق لكل سؤال.',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: buildCurriculumSystemPrompt(ctx),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string', enum: ['mcq', 'true_false', 'essay'] },
                  difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  explanation: { type: 'string' },
                  topic: { type: 'string' },
                },
                required: ['id', 'type', 'difficulty', 'question', 'correctAnswer', 'explanation', 'topic'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });

    const parsed = parseJsonSafe<{ title?: string; questions?: unknown[] }>(
      interaction.output_text,
      { title: scopeText, questions: [] }
    );
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(502).json({ error: 'تعذر إنشاء الأسئلة بالتنسيق المطلوب. حاول مرة أخرى.' });
      return;
    }

    res.json({
      title: parsed.title || scopeText,
      questions: parsed.questions,
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/placement-analyze', async (req, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const scorePercentage = Number(req.body?.scorePercentage || 0);
  const weakTopics = Array.isArray(req.body?.weakTopics) ? req.body.weakTopics : [];
  const strongTopics = Array.isArray(req.body?.strongTopics) ? req.body.strongTopics : [];
  const subjectName = String(req.body?.subjectName || '').slice(0, 80);
  const gradeName = String(req.body?.gradeName || '').slice(0, 80);

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `حلل نتيجة اختبار تحديد المستوى لطالب في ${gradeName} لمادة ${subjectName}.\nالنسبة المئوية: ${scorePercentage}%\nالموضوعات القوية: ${strongTopics.join('، ') || 'لا يوجد بعد'}\nالموضوعات التي تحتاج مراجعة: ${weakTopics.join('، ') || 'لا يوجد'}\nقدّم تحليلًا عمليًا مشجعًا وخطة تعلم واضحة من 4 خطوات.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            level: { type: 'string', enum: ['beginner', 'developing', 'proficient', 'advanced'] },
            levelArabic: { type: 'string' },
            strengths: { type: 'array', items: { type: 'string' } },
            needsReview: { type: 'array', items: { type: 'string' } },
            unmasteredLessons: { type: 'array', items: { type: 'string' } },
            suggestedPlan: { type: 'array', items: { type: 'string' } },
            recommendedDifficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            summary: { type: 'string' },
          },
          required: [
            'level',
            'levelArabic',
            'strengths',
            'needsReview',
            'unmasteredLessons',
            'suggestedPlan',
            'recommendedDifficulty',
            'summary',
          ],
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown> | null>(interaction.output_text, null);
    if (!parsed) {
      res.status(502).json({ error: 'تعذر تحليل النتيجة حاليًا. حاول مجددًا.' });
      return;
    }
    res.json({ report: parsed });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/study-plan', async (req, res) => {
  if (!checkRateLimit(req, res, 15)) return;
  const subjects = Array.isArray(req.body?.subjects)
    ? req.body.subjects.map((s: unknown) => String(s).slice(0, 80)).slice(0, 10)
    : [];
  const dailyHours = Math.max(1, Math.min(10, Number(req.body?.dailyHours || 3)));
  const daysCount = Math.max(1, Math.min(7, Number(req.body?.daysCount || 5)));
  const examNote = String(req.body?.examNote || '').slice(0, 200);
  const gradeName = String(req.body?.gradeName || '').slice(0, 80);

  if (subjects.length === 0) {
    res.status(400).json({ error: 'اختر مادة واحدة على الأقل لإنشاء الجدول.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `أنشئ جدول مذاكرة ذكي وواقعي لمدة ${daysCount} أيام لطالب في ${gradeName}.\nالمواد: ${subjects.join('، ')}\nالوقت المتاح يوميًا: ${dailyHours} ساعات.\nملاحظة الامتحانات/الأولويات: ${examNote || 'لا توجد'}.\nأضف فترات راحة (break) بين الجلسات، ومواعيد مراجعة (review)، وتدريبات (practice)، واختبار (quiz).`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  day: { type: 'string' },
                  timeRange: { type: 'string' },
                  subjectName: { type: 'string' },
                  lessonTitle: { type: 'string' },
                  taskType: { type: 'string', enum: ['study', 'review', 'practice', 'quiz', 'break'] },
                  durationMinutes: { type: 'integer' },
                },
                required: ['id', 'day', 'timeRange', 'subjectName', 'lessonTitle', 'taskType', 'durationMinutes'],
              },
            },
          },
          required: ['title', 'tasks'],
        },
      },
    });

    const parsed = parseJsonSafe<{ title?: string; tasks?: Array<Record<string, unknown>> }>(
      interaction.output_text,
      { title: 'خطة المذاكرة الذكية', tasks: [] }
    );
    if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0) {
      res.status(502).json({ error: 'تعذر توليد خطة المذاكرة الآن. حاول مرة أخرى.' });
      return;
    }

    res.json({
      plan: {
        id: `plan-${Date.now()}`,
        title: parsed.title || 'خطة المذاكرة الذكية',
        dailyHours,
        examNote,
        createdAt: new Date().toISOString(),
        tasks: parsed.tasks.map((t, idx) => ({
          id: String(t.id || `task-${idx}`),
          day: String(t.day || 'اليوم ١'),
          timeRange: String(t.timeRange || '4:00 م - 4:45 م'),
          subjectName: String(t.subjectName || subjects[0]),
          lessonTitle: String(t.lessonTitle || 'جلسة مذاكرة'),
          taskType:
            t.taskType === 'review' ||
            t.taskType === 'practice' ||
            t.taskType === 'quiz' ||
            t.taskType === 'break'
              ? t.taskType
              : 'study',
          durationMinutes: Number(t.durationMinutes || 45),
          completed: false,
        })),
      },
    });
  } catch (err) {
    const mapped = formatGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------------------------------------------------------------------------
// Admin Auth & Management Routes (Strict Role Separation)
// ---------------------------------------------------------------------------
app.get('/api/admin/status', (_req, res) => {
  const envAdmin = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const claimedAdmin = Boolean(store.adminCredential);
  res.json({
    configured: envAdmin || claimedAdmin,
    requiresClaim: !envAdmin && !claimedAdmin,
    usesEnvPasscode: envAdmin,
  });
});

app.post('/api/admin/claim', (req, res) => {
  const envAdmin = Boolean(process.env.ADMIN_PASSCODE?.trim());
  if (envAdmin || store.adminCredential) {
    res.status(409).json({ error: 'تم إعداد كلمة مرور الإدارة مسبقًا.' });
    return;
  }
  const passcode = String(req.body?.passcode || '');
  if (passcode.length < 8) {
    res.status(400).json({ error: 'كلمة مرور الإدارة يجب أن تكون 8 أحرف على الأقل.' });
    return;
  }
  const { hash, salt } = hashPassword(passcode);
  store.adminCredential = {
    passwordHash: hash,
    passwordSalt: salt,
    claimedAt: new Date().toISOString(),
  };
  saveStore(store);

  const token = createSession('admin', 'admin', 'admin@mzakertna.local');
  res.status(201).json({ token });
});

app.post('/api/admin/login', (req, res) => {
  const passcode = String(req.body?.passcode || '');
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  let valid = false;
  if (envPasscode) {
    valid = safeEqualText(passcode, envPasscode);
  } else if (store.adminCredential) {
    valid = verifyPassword(passcode, store.adminCredential.passwordHash, store.adminCredential.passwordSalt);
  }

  if (!valid) {
    res.status(401).json({ error: 'كلمة مرور الإدارة غير صحيحة.' });
    return;
  }

  const token = createSession('admin', 'admin', 'admin@mzakertna.local');
  res.json({ token });
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  let totalLessons = 0;
  let totalSources = 0;
  for (const stage of store.curriculum) {
    for (const grade of stage.grades) {
      for (const subject of grade.subjects) {
        for (const term of [subject.terms.term1, subject.terms.term2]) {
          for (const unit of term) {
            totalLessons += unit.lessons.length;
            for (const lesson of unit.lessons) {
              if (lesson.officialSource) totalSources += 1;
            }
          }
        }
      }
    }
  }

  const totalNotes = store.users.reduce((acc, u) => acc + u.profile.notes.length, 0);
  const totalQuizzes = store.users.reduce((acc, u) => acc + u.profile.quizAttempts.length, 0);

  res.json({
    stats: {
      totalStudents: store.users.length,
      totalNotes,
      totalQuizzes,
      totalMessages: store.metrics.totalMessages,
      totalLessons,
      totalSources,
    },
    students: store.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      completedLessons: u.profile.completedLessonIds.length,
      quizzesCount: u.profile.quizAttempts.length,
      notesCount: u.profile.notes.length,
    })),
    curatedVideos: store.curatedVideos,
  });
});

app.put('/api/admin/curriculum', requireAdmin, (req, res) => {
  const stages = req.body?.stages;
  if (!Array.isArray(stages) || stages.length === 0) {
    res.status(400).json({ error: 'بيانات المنهج غير صالحة.' });
    return;
  }
  store.curriculum = stages as StageItem[];
  saveStore(store);
  res.json({ ok: true, stages: store.curriculum });
});

app.post('/api/admin/lesson-source', requireAdmin, (req, res) => {
  const lessonId = String(req.body?.lessonId || '');
  const title = String(req.body?.title || '').trim().slice(0, 160);
  const content = String(req.body?.content || '').trim().slice(0, 80000);
  const fileName = String(req.body?.fileName || '').trim().slice(0, 120);

  if (!lessonId || !title || !content) {
    res.status(400).json({ error: 'يرجى تحديد الدرس وإدخال عنوان ومحتوى المصدر.' });
    return;
  }

  let updated = false;
  for (const stage of store.curriculum) {
    for (const grade of stage.grades) {
      for (const subject of grade.subjects) {
        for (const term of [subject.terms.term1, subject.terms.term2]) {
          for (const unit of term) {
            for (const lesson of unit.lessons) {
              if (lesson.id === lessonId) {
                lesson.officialSource = {
                  id: `src-${Date.now()}`,
                  title,
                  type: fileName.endsWith('.pdf') ? 'pdf_text' : 'official_notes',
                  content,
                  fileName: fileName || undefined,
                  uploadedAt: new Date().toISOString(),
                };
                updated = true;
              }
            }
          }
        }
      }
    }
  }

  if (!updated) {
    res.status(404).json({ error: 'الدرس المحدد غير موجود.' });
    return;
  }

  saveStore(store);
  res.json({ ok: true, stages: store.curriculum });
});

app.post('/api/admin/videos', requireAdmin, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 160);
  const channelTitle = String(req.body?.channelTitle || '').trim().slice(0, 100);
  const rawUrl = String(req.body?.videoUrl || '').trim();
  const subjectName = String(req.body?.subjectName || '').trim().slice(0, 80);
  const lessonTitle = String(req.body?.lessonTitle || '').trim().slice(0, 120);

  const safeUrl = ensureSafeUrl(rawUrl);
  if (!title || !safeUrl) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الفيديو ورابط https صالح.' });
    return;
  }

  // Extract YouTube ID if it's a valid YouTube link for safe in-app embed
  let embedUrl: string | undefined;
  let thumbnailUrl = '';
  try {
    const parsed = new URL(safeUrl);
    if (parsed.hostname.includes('youtube.com')) {
      const vid = parsed.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        embedUrl = `https://www.youtube-nocookie.com/embed/${vid}`;
        thumbnailUrl = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      }
    } else if (parsed.hostname === 'youtu.be') {
      const vid = parsed.pathname.slice(1);
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        embedUrl = `https://www.youtube-nocookie.com/embed/${vid}`;
        thumbnailUrl = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      }
    }
  } catch {
    // keep undefined
  }

  const video: VideoItem = {
    id: `cur-${Date.now()}`,
    title,
    channelTitle: channelTitle || 'مصدر معتمد',
    videoUrl: safeUrl,
    embedUrl,
    thumbnailUrl,
    subjectName,
    lessonTitle,
    isOfficialCurated: true,
  };
  store.curatedVideos.unshift(video);
  saveStore(store);
  res.status(201).json({ ok: true, video });
});

app.delete('/api/admin/videos/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  store.curatedVideos = store.curatedVideos.filter((v) => v.id !== id);
  saveStore(store);
  res.json({ ok: true });
});

app.delete('/api/admin/students/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  store.users = store.users.filter((u) => u.id !== id);
  saveStore(store);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Frontend Serving (Vite Dev Middleware or Static Production Build)
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MZAKERTNA AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
