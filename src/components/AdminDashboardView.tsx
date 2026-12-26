import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileUp,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { api, getAdminToken, setAdminToken } from '../services/api';
import type { PlatformStats, StageItem, VideoItem } from '../types';
import { formatArabicDate } from '../utils/education';

interface AdminDashboardViewProps {
  stages: StageItem[];
  onCurriculumUpdated: (next: StageItem[]) => void;
}

export function AdminDashboardView({
  stages,
  onCurriculumUpdated,
}: AdminDashboardViewProps) {
  const [adminReady, setAdminReady] = useState(Boolean(getAdminToken()));
  const [requiresClaim, setRequiresClaim] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<'overview' | 'curriculum' | 'sources' | 'videos' | 'students'>(
    'overview'
  );
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [configStatus, setConfigStatus] = useState<{
    hasGeminiKey: boolean;
    hasYoutubeKey: boolean;
  } | null>(null);
  const [students, setStudents] = useState<
    Array<{
      id: string;
      name: string;
      email: string;
      createdAt: string;
      completedLessons: number;
      quizzesCount: number;
      notesCount: number;
    }>
  >([]);
  const [curatedVideos, setCuratedVideos] = useState<VideoItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add lesson state
  const [targetStageId, setTargetStageId] = useState(stages[0]?.id || 'primary');
  const targetStage = stages.find((s) => s.id === targetStageId) || stages[0];
  const [targetGradeId, setTargetGradeId] = useState(targetStage?.grades[0]?.id || '');
  const targetGrade = targetStage?.grades.find((g) => g.id === targetGradeId) || targetStage?.grades[0];
  const [targetSubjectId, setTargetSubjectId] = useState(targetGrade?.subjects[0]?.id || '');
  const targetSubject =
    targetGrade?.subjects.find((s) => s.id === targetSubjectId) || targetGrade?.subjects[0];
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonSummary, setNewLessonSummary] = useState('');

  // Official source upload state
  const [sourceLessonId, setSourceLessonId] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceContent, setSourceContent] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');

  // Curated video form state
  const [vidTitle, setVidTitle] = useState('');
  const [vidChannel, setVidChannel] = useState('');
  const [vidUrl, setVidUrl] = useState('');
  const [vidSubject, setVidSubject] = useState('');

  useEffect(() => {
    api
      .getAdminStatus()
      .then((st) => {
        setRequiresClaim(st.requiresClaim);
      })
      .catch(() => {});
    api
      .getConfigStatus()
      .then((cfg) => setConfigStatus(cfg))
      .catch(() => {});
    if (getAdminToken()) {
      loadOverview();
    }
  }, []);

  async function loadOverview() {
    try {
      const ov = await api.getAdminOverview();
      setStats(ov.stats);
      setStudents(ov.students);
      setCuratedVideos(ov.curatedVideos);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الإدارة.');
    }
  }

  async function handleAdminAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      const res = requiresClaim
        ? await api.claimAdmin(passcode)
        : await api.loginAdmin(passcode);
      setAdminToken(res.token);
      setAdminReady(true);
      setRequiresClaim(false);
      setPasscode('');
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'فشل التحقق من كلمة مرور الإدارة.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!newLessonTitle.trim() || !targetStage || !targetGrade || !targetSubject) return;
    setActionError(null);
    setNotice(null);

    const cloned: StageItem[] = JSON.parse(JSON.stringify(stages));
    const st = cloned.find((s) => s.id === targetStage.id);
    const gr = st?.grades.find((g) => g.id === targetGrade.id);
    const sub = gr?.subjects.find((s) => s.id === targetSubject.id);
    if (!sub) return;
    if (!sub.terms.term1.length) {
      sub.terms.term1.push({
        id: `u-${Date.now()}`,
        title: 'الوحدة الأولى',
        lessons: [],
      });
    }
    sub.terms.term1[0].lessons.push({
      id: `l-${Date.now()}`,
      title: newLessonTitle.trim(),
      summary: newLessonSummary.trim() || 'درس مضاف من لوحة الإدارة.',
      keyTopics: ['شرح مبسط', 'أمثلة محلولة'],
      estimatedMinutes: 30,
    });

    try {
      const res = await api.saveCurriculum(cloned);
      onCurriculumUpdated(res.stages);
      setNewLessonTitle('');
      setNewLessonSummary('');
      setNotice('تمت إضافة الدرس وتحديث المنهج فورًا دون إعادة بناء الموقع.');
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حفظ الدرس.');
    }
  }

  async function handleDeleteLesson(lessonId: string) {
    setActionError(null);
    const cloned: StageItem[] = JSON.parse(JSON.stringify(stages));
    for (const s of cloned) {
      for (const g of s.grades) {
        for (const sub of g.subjects) {
          for (const term of [sub.terms.term1, sub.terms.term2]) {
            for (const u of term) {
              u.lessons = u.lessons.filter((l) => l.id !== lessonId);
            }
          }
        }
      }
    }
    try {
      const res = await api.saveCurriculum(cloned);
      onCurriculumUpdated(res.stages);
      setNotice('تم حذف الدرس.');
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حذف الدرس.');
    }
  }

  async function handleSourceFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceFileName(file.name);
    if (file.type.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.txt')) {
      const txt = await file.text();
      setSourceContent(txt.slice(0, 60000));
    } else {
      setNotice('تم اختيار الملف. للملفات PDF المصوّرة الصق النص المعتمد في مربع المحتوى بالأسفل ليعتمد عليه المعلم الذكي بدقة.');
    }
  }

  async function handleAttachSource(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceLessonId || !sourceTitle.trim() || !sourceContent.trim()) {
      setActionError('حدد الدرس واكتب عنوان ومحتوى المصدر المعتمد.');
      return;
    }
    setActionError(null);
    setNotice(null);
    try {
      const res = await api.uploadLessonSource({
        lessonId: sourceLessonId,
        title: sourceTitle.trim(),
        content: sourceContent.trim(),
        fileName: sourceFileName || undefined,
      });
      onCurriculumUpdated(res.stages);
      setSourceTitle('');
      setSourceContent('');
      setSourceFileName('');
      setNotice('تم ربط المصدر الرسمي بالدرس وسيذكره المعلم الذكي عند الشرح.');
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حفظ المصدر.');
    }
  }

  async function handleAddVideo(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    try {
      await api.addCuratedVideo({
        title: vidTitle.trim(),
        channelTitle: vidChannel.trim() || 'مصدر معتمد',
        videoUrl: vidUrl.trim(),
        subjectName: vidSubject.trim(),
      });
      setVidTitle('');
      setVidChannel('');
      setVidUrl('');
      setVidSubject('');
      setNotice('تمت إضافة الفيديو إلى مكتبة «فيديوهات تشرح لك».');
      await loadOverview();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر إضافة الفيديو.');
    }
  }

  // Flatten lessons for dropdown
  const allLessonsFlat: Array<{ id: string; label: string }> = [];
  for (const s of stages) {
    for (const g of s.grades) {
      for (const sub of g.subjects) {
        for (const term of [sub.terms.term1, sub.terms.term2]) {
          for (const u of term) {
            for (const l of u.lessons) {
              allLessonsFlat.push({
                id: l.id,
                label: `${g.shortName} · ${sub.name} · ${l.title}`,
              });
            }
          }
        }
      }
    }
  }

  if (!adminReady) {
    return (
      <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm animate-enter">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          {requiresClaim
            ? 'إعداد كلمة مرور الإدارة (لأول مرة)'
            : 'دخول لوحة تحكم الإدارة'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
          {requiresClaim
            ? 'هذه اللوحة منفصلة تمامًا عن حسابات الطلاب. عيّن كلمة مرور قوية (٨ أحرف على الأقل) لحماية تعديل المناهج الرسمية وإدارة الحسابات.'
            : 'أدخل كلمة مرور المسؤول للوصول إلى إدارة المناهج والمصادر والفيديوهات وحسابات الطلاب.'}
        </p>

        <form onSubmit={handleAdminAuth} className="space-y-4 mt-5">
          <div>
            <label
              htmlFor="admin-passcode"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
            >
              كلمة مرور الإدارة
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={requiresClaim ? 8 : 4}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={requiresClaim ? '٨ أحرف على الأقل' : 'أدخل كلمة المرور'}
                className="w-full h-11 pr-10 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold cursor-pointer transition-colors"
          >
            {loading
              ? 'جارٍ التحقق...'
              : requiresClaim
              ? 'تعيين كلمة المرور والدخول'
              : 'دخول الإدارة'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            لوحة تحكم الإدارة
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            إدارة المناهج الرسمية والمصادر والفيديوهات وحسابات الطلاب بشكل منفصل وآمن.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setAdminToken(null);
            setAdminReady(false);
          }}
          className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          قفل لوحة الإدارة
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 w-fit">
        {[
          { id: 'overview', label: 'الإحصائيات' },
          { id: 'curriculum', label: 'المناهج والدروس' },
          { id: 'sources', label: 'ملفات المصادر الرسمية' },
          { id: 'videos', label: 'الفيديوهات المعتمدة' },
          { id: 'students', label: 'حسابات الطلاب' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'حسابات الطلاب المسجلة', val: stats?.totalStudents ?? 0, icon: Users },
              { label: 'إجمالي الدروس بالمنصة', val: stats?.totalLessons ?? 0, icon: BookOpen },
              { label: 'المصادر الرسمية المرفقة', val: stats?.totalSources ?? 0, icon: FileUp },
              { label: 'أسئلة المعلم الذكي', val: stats?.totalMessages ?? 0, icon: CheckCircle2 },
              { label: 'المذكرات المنشأة', val: stats?.totalNotes ?? 0, icon: BookOpen },
              { label: 'الاختبارات المكتملة', val: stats?.totalQuizzes ?? 0, icon: CheckCircle2 },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                >
                  <Icon className="w-5 h-5 text-indigo-600 dark:text-sky-400 mb-2" />
                  <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {s.val}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {s.label}
                  </div>
                </div>
              );
            })}
          </div>

          {configStatus && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2 text-sm">
              <h3 className="font-display font-bold text-slate-900 dark:text-white">
                حالة الربط الخارجي
              </h3>
              <p className="text-slate-600 dark:text-slate-300">
                اتصال Gemini API على الخادم:{' '}
                <strong className={configStatus.hasGeminiKey ? 'text-emerald-600' : 'text-amber-600'}>
                  {configStatus.hasGeminiKey ? 'مهيأ' : 'غير مهيأ (أضف GEMINI_API_KEY في Secrets)'}
                </strong>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                اتصال YouTube Data API:{' '}
                <strong className={configStatus.hasYoutubeKey ? 'text-emerald-600' : 'text-amber-600'}>
                  {configStatus.hasYoutubeKey
                    ? 'مهيأ للبحث المباشر'
                    : 'غير مضاف (يعمل رابط البحث المباشر والفيديوهات المعتمدة)'}
                </strong>
              </p>
            </div>
          )}
        </div>
      )}

      {/* Curriculum Management */}
      {tab === 'curriculum' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddLesson}
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-600" />
              إضافة درس جديد للمنهج
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={targetStageId}
                onChange={(e) => {
                  const st = stages.find((s) => s.id === e.target.value);
                  setTargetStageId(e.target.value as typeof targetStageId);
                  setTargetGradeId(st?.grades[0]?.id || '');
                  setTargetSubjectId(st?.grades[0]?.subjects[0]?.id || '');
                }}
                className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={targetGrade?.id || ''}
                onChange={(e) => {
                  const gr = targetStage?.grades.find((g) => g.id === e.target.value);
                  setTargetGradeId(e.target.value);
                  setTargetSubjectId(gr?.subjects[0]?.id || '');
                }}
                className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {(targetStage?.grades || []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={targetSubject?.id || ''}
                onChange={(e) => setTargetSubjectId(e.target.value)}
                className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {(targetGrade?.subjects || []).map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newLessonTitle}
                onChange={(e) => setNewLessonTitle(e.target.value)}
                placeholder="عنوان الدرس الجديد"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={newLessonSummary}
                onChange={(e) => setNewLessonSummary(e.target.value)}
                placeholder="ملخص مختصر للدرس"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              إضافة وحفظ المنهج
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5">
            <h3 className="font-display font-bold text-base mb-3">
              دروس المادة المختارة ({targetSubject?.name})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(targetSubject?.terms.term1 || []).flatMap((u) =>
                u.lessons.map((l) => (
                  <div
                    key={l.id}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {l.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {u.title} ·{' '}
                        {l.officialSource
                          ? `مصدر رسمي مرفق: ${l.officialSource.title}`
                          : 'بدون مصدر PDF مرفق'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLesson(l.id)}
                      aria-label={`حذف ${l.title}`}
                      className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Official Sources Upload */}
      {tab === 'sources' && (
        <form
          onSubmit={handleAttachSource}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            إرفاق مصدر منهج رسمي للدرس (PDF / نص معتمد)
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            عند إرفاق نص الدرس أو الكتاب الرسمي هنا، يعتمد عليه «مدرس مذاكرتنا الذكي» ويذكر اسمه كمصدر موثوق في كل إجابة.
          </p>
          <select
            required
            value={sourceLessonId}
            onChange={(e) => setSourceLessonId(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="">اختر الدرس المطلوب ربط المصدر به...</option>
            {allLessonsFlat.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={sourceTitle}
            onChange={(e) => setSourceTitle(e.target.value)}
            placeholder="اسم المصدر الرسمي (مثال: كتاب الوزارة ٢٠٢٦ - الدرس الأول)"
            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              رفع ملف نصي / Markdown / PDF مرجعي (اختياري)
            </label>
            <input
              type="file"
              accept=".txt,.md,.pdf"
              onChange={handleSourceFilePick}
              className="block w-full text-sm text-slate-600 file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold"
            />
          </div>
          <textarea
            rows={7}
            required
            value={sourceContent}
            onChange={(e) => setSourceContent(e.target.value)}
            placeholder="ألصق هنا النص المعتمد للدرس أو التعريفات والقوانين من الكتاب المدرسي..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm leading-7"
          />
          <button
            type="submit"
            className="h-11 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer"
          >
            حفظ وربط المصدر الرسمي بالدرس
          </button>
        </form>
      )}

      {/* Curated Videos */}
      {tab === 'videos' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddVideo}
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 space-y-3"
          >
            <h3 className="font-display text-lg font-bold flex items-center gap-2">
              <Video className="w-5 h-5 text-rose-500" />
              إضافة فيديو شرح حقيقي (YouTube)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={vidTitle}
                onChange={(e) => setVidTitle(e.target.value)}
                placeholder="عنوان الفيديو"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={vidChannel}
                onChange={(e) => setVidChannel(e.target.value)}
                placeholder="اسم القناة / المعلم"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="url"
                required
                value={vidUrl}
                onChange={(e) => setVidUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                dir="ltr"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-right"
              />
              <input
                type="text"
                value={vidSubject}
                onChange={(e) => setVidSubject(e.target.value)}
                placeholder="المادة الدراسية"
                className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
            >
              إضافة الفيديو للمكتبة
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5">
            {curatedVideos.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                لا توجد فيديوهات معتمدة مضافة بعد.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {curatedVideos.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold">{v.title}</p>
                      <p className="text-xs text-slate-500">{v.channelTitle} · {v.subjectName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteCuratedVideo(v.id);
                        await loadOverview();
                      }}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Students Table */}
      {tab === 'students' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 overflow-x-auto">
          {students.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              لا توجد حسابات طلاب مسجلة على الخادم بعد.
            </p>
          ) : (
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-2 font-semibold">الطالب</th>
                  <th className="py-3 px-2 font-semibold">البريد</th>
                  <th className="py-3 px-2 font-semibold">الدروس</th>
                  <th className="py-3 px-2 font-semibold">الاختبارات</th>
                  <th className="py-3 px-2 font-semibold">التاريخ</th>
                  <th className="py-3 px-2 font-semibold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-2 font-semibold text-slate-900 dark:text-white">
                      {st.name}
                    </td>
                    <td className="py-3 px-2 text-slate-500" dir="ltr">
                      {st.email}
                    </td>
                    <td className="py-3 px-2 tabular-nums">{st.completedLessons}</td>
                    <td className="py-3 px-2 tabular-nums">{st.quizzesCount}</td>
                    <td className="py-3 px-2 text-slate-500">{formatArabicDate(st.createdAt)}</td>
                    <td className="py-3 px-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteStudent(st.id);
                          await loadOverview();
                        }}
                        className="text-rose-600 text-xs font-semibold hover:underline cursor-pointer"
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
