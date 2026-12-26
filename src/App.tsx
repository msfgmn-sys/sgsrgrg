import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Camera,
  ClipboardCheck,
  FileText,
  Home,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  PlayCircle,
  ShieldCheck,
  Sun,
  Target,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_CURRICULUM } from './data/defaultCurriculum';
import { api, getStudentToken, setStudentToken } from './services/api';
import type {
  AppView,
  ChatMessage,
  NoteRecord,
  PlacementReport,
  QuizAttempt,
  SelectedContext,
  StageItem,
  StudentProfile,
  StudyPlan,
  SubjectItem,
  VideoItem,
} from './types';
import { resolveCurriculumSelection } from './utils/education';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AITutorView } from './components/AITutorView';
import { AuthModal } from './components/AuthModal';
import { HomeDashboard } from './components/HomeDashboard';
import { NotesView } from './components/NotesView';
import { PlannerView } from './components/PlannerView';
import { QuizAndPlacementView } from './components/QuizAndPlacementView';
import { SnapSolveView } from './components/SnapSolveView';
import { StageOnboarding } from './components/StageOnboarding';
import { StudentProfileView } from './components/StudentProfileView';
import { VideosView } from './components/VideosView';
import { VoiceTutorView } from './components/VoiceTutorView';

const PROFILE_STORAGE_KEY = 'mzakertna_profile_v1';
const ONBOARDED_STORAGE_KEY = 'mzakertna_onboarded_v1';
const THEME_STORAGE_KEY = 'mzakertna_theme_v1';

const DEFAULT_SELECTION: SelectedContext = {
  stageId: 'prep',
  gradeId: 'prep-g3',
  termId: 'term1',
  subjectId: 'pr3-sci',
  unitId: 'pr3-sci-u1',
  lessonId: 'pr3-sci-l1',
};

function createDefaultProfile(): StudentProfile {
  return {
    id: 'guest-local',
    name: 'بطل مذاكرتنا',
    isGuest: true,
    role: 'student',
    selection: DEFAULT_SELECTION,
    completedLessonIds: [],
    recentLessons: [],
    streakDays: 1,
    totalMinutesStudied: 0,
    adaptiveLevel: 'medium',
    favoriteVideos: [],
    notes: [],
    quizAttempts: [],
    chatSessions: [],
  };
}

function loadSavedProfile(): StudentProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<StudentProfile>;
    return {
      ...createDefaultProfile(),
      ...parsed,
      selection: parsed.selection || DEFAULT_SELECTION,
    };
  } catch {
    return createDefaultProfile();
  }
}

export default function App() {
  const [stages, setStages] = useState<StageItem[]>(DEFAULT_CURRICULUM);
  const [profile, setProfile] = useState<StudentProfile>(loadSavedProfile);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('autostart') === '1') return 'home';
      const reqView = sp.get('view') as AppView | null;
      if (
        reqView &&
        [
          'home',
          'tutor',
          'camera',
          'voice',
          'placement',
          'notes',
          'videos',
          'quiz',
          'planner',
          'profile',
          'admin',
        ].includes(reqView)
      ) {
        return reqView;
      }
    }
    try {
      return localStorage.getItem(ONBOARDED_STORAGE_KEY) === '1'
        ? 'home'
        : 'onboarding';
    } catch {
      return 'onboarding';
    }
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isSynced, setIsSynced] = useState(false);

  // Apply dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Fetch dynamic curriculum from backend
  useEffect(() => {
    api
      .getCurriculum()
      .then((res) => {
        if (Array.isArray(res.stages) && res.stages.length > 0) {
          setStages(res.stages);
        }
      })
      .catch(() => {
        // Keep bundled starter curriculum seamlessly
      });
  }, []);

  // Persist profile locally & sync to server when signed in
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore quota errors
    }
    if (isSynced && getStudentToken()) {
      const timer = setTimeout(() => {
        api.syncProfile(profile).catch(() => {});
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [profile, isSynced]);

  function navigateTo(next: AppView) {
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function recordRecentLesson(nextSel: SelectedContext) {
    const resolved = resolveCurriculumSelection(stages, nextSel);
    if (!resolved.lesson || !resolved.subject) return;
    setProfile((prev) => {
      const filtered = prev.recentLessons.filter(
        (r) => r.lessonId !== resolved.lesson!.id
      );
      return {
        ...prev,
        selection: nextSel,
        recentLessons: [
          {
            lessonId: resolved.lesson!.id,
            lessonTitle: resolved.lesson!.title,
            subjectName: resolved.subject!.name,
            unitTitle: resolved.unit?.title || '',
            subjectColor: resolved.subject!.color,
            visitedAt: new Date().toISOString(),
          },
          ...filtered,
        ].slice(0, 12),
      };
    });
  }

  function handleCompleteOnboarding(name: string, sel: SelectedContext) {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setProfile((prev) => ({
      ...prev,
      name,
      selection: sel,
    }));
    recordRecentLesson(sel);
    navigateTo('home');
  }

  function handleSelectSubjectFromHome(subject: SubjectItem) {
    const firstUnit = subject.terms[profile.selection.termId][0];
    const firstLesson = firstUnit?.lessons[0];
    const nextSel: SelectedContext = {
      ...profile.selection,
      subjectId: subject.id,
      unitId: firstUnit?.id || '',
      lessonId: firstLesson?.id || '',
    };
    recordRecentLesson(nextSel);
    navigateTo('tutor');
  }

  function handleToggleLessonComplete(lessonId: string) {
    setProfile((prev) => {
      const exists = prev.completedLessonIds.includes(lessonId);
      const completedLessonIds = exists
        ? prev.completedLessonIds.filter((id) => id !== lessonId)
        : [...prev.completedLessonIds, lessonId];
      return {
        ...prev,
        completedLessonIds,
        totalMinutesStudied: exists
          ? prev.totalMinutesStudied
          : prev.totalMinutesStudied + 25,
      };
    });
  }

  function handleSaveChatMessages(
    lessonTitle: string,
    subjectName: string,
    messages: ChatMessage[]
  ) {
    setProfile((prev) => {
      const filtered = prev.chatSessions.filter(
        (s) => !(s.lessonTitle === lessonTitle && s.subjectName === subjectName)
      );
      if (messages.length === 0) {
        return { ...prev, chatSessions: filtered };
      }
      return {
        ...prev,
        totalMinutesStudied: prev.totalMinutesStudied + 2,
        chatSessions: [
          {
            id: `chat-${Date.now()}`,
            lessonTitle,
            subjectName,
            messages: messages.slice(-24),
            updatedAt: new Date().toISOString(),
          },
          ...filtered,
        ].slice(0, 20),
      };
    });
  }

  function handleSaveNote(note: NoteRecord) {
    setProfile((prev) => {
      const exists = prev.notes.some((n) => n.id === note.id);
      const notes = exists
        ? prev.notes.map((n) => (n.id === note.id ? note : n))
        : [note, ...prev.notes];
      return { ...prev, notes };
    });
  }

  function handleDeleteNote(noteId: string) {
    setProfile((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
  }

  function handleRecordQuizAttempt(
    attempt: QuizAttempt,
    adaptiveLevel: 'easy' | 'medium' | 'hard',
    placementReport?: PlacementReport
  ) {
    setProfile((prev) => ({
      ...prev,
      adaptiveLevel,
      totalMinutesStudied: prev.totalMinutesStudied + 10,
      quizAttempts: [attempt, ...prev.quizAttempts].slice(0, 50),
      placementReport: placementReport ?? prev.placementReport,
    }));
  }

  function handleSavePlan(plan: StudyPlan) {
    setProfile((prev) => ({ ...prev, studyPlan: plan }));
  }

  function handleTogglePlanTask(taskId: string) {
    setProfile((prev) => {
      if (!prev.studyPlan) return prev;
      return {
        ...prev,
        studyPlan: {
          ...prev.studyPlan,
          tasks: prev.studyPlan.tasks.map((t) =>
            t.id === taskId ? { ...t, completed: !t.completed } : t
          ),
        },
      };
    });
  }

  function handleToggleFavoriteVideo(video: VideoItem) {
    setProfile((prev) => {
      const exists = prev.favoriteVideos.some((v) => v.id === video.id);
      return {
        ...prev,
        favoriteVideos: exists
          ? prev.favoriteVideos.filter((v) => v.id !== video.id)
          : [video, ...prev.favoriteVideos].slice(0, 30),
      };
    });
  }

  async function handleLogout() {
    try {
      await api.logoutStudent();
    } catch {
      // ignore network errors
    }
    setStudentToken(null);
    setIsSynced(false);
    setProfile((prev) => ({ ...prev, isGuest: true, email: undefined }));
  }

  // Show Onboarding screen when active
  if (view === 'onboarding') {
    return (
      <StageOnboarding
        stages={stages}
        initialName={profile.isGuest ? '' : profile.name}
        initialSelection={profile.selection}
        onComplete={handleCompleteOnboarding}
        onCancel={
          localStorage.getItem(ONBOARDED_STORAGE_KEY) === '1'
            ? () => navigateTo('home')
            : undefined
        }
      />
    );
  }

  const sidebarItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Home;
    accent: string;
  }> = [
    { id: 'home', label: 'الرئيسية', icon: Home, accent: 'text-blue-600' },
    { id: 'tutor', label: 'المعلم الذكي', icon: MessageSquareText, accent: 'text-indigo-600' },
    { id: 'camera', label: 'صوّر واسأل', icon: Camera, accent: 'text-emerald-600' },
    { id: 'voice', label: 'اتكلم مع مدرسك', icon: Mic, accent: 'text-sky-600' },
    { id: 'notes', label: 'مذكراتي', icon: FileText, accent: 'text-amber-600' },
    { id: 'videos', label: 'فيديوهات الشرح', icon: PlayCircle, accent: 'text-rose-600' },
    { id: 'quiz', label: 'الاختبارات', icon: ClipboardCheck, accent: 'text-blue-600' },
    { id: 'placement', label: 'تحديد المستوى', icon: Target, accent: 'text-rose-500' },
    { id: 'planner', label: 'خطة المذاكرة', icon: CalendarClock, accent: 'text-emerald-600' },
    { id: 'profile', label: 'لوحتي الشخصية', icon: User, accent: 'text-violet-600' },
    { id: 'admin', label: 'لوحة الإدارة', icon: ShieldCheck, accent: 'text-slate-600' },
  ];

  const mobileTabs: Array<{ id: AppView; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'tutor', label: 'المعلم', icon: MessageSquareText },
    { id: 'camera', label: 'صوّر', icon: Camera },
    { id: 'notes', label: 'مذكراتي', icon: FileText },
    { id: 'quiz', label: 'اختبارات', icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFF] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar (Compact 56px on mobile, 64px on desktop) */}
      <header className="no-print sticky top-0 z-30 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand wordmark (single clean line) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="فتح قائمة الأدوات"
            className="lg:hidden min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="font-display text-xl font-extrabold tracking-tight text-blue-700 dark:text-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            مذاكرتنا
          </button>
        </div>

        {/* Zone 2: 5 concise single-line nav links on desktop */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
          {[
            { id: 'home', label: 'الرئيسية' },
            { id: 'tutor', label: 'المعلم الذكي' },
            { id: 'camera', label: 'صوّر واسأل' },
            { id: 'notes', label: 'مذكراتي' },
            { id: 'quiz', label: 'الاختبارات' },
          ].map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => navigateTo(link.id as AppView)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                view === link.id
                  ? 'text-blue-600 dark:text-sky-400 border-blue-600 dark:border-sky-400'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              isSynced ? navigateTo('profile') : setAuthModalOpen(true)
            }
            className="h-9 lg:h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {isSynced ? 'حسابي' : 'تسجيل الدخول'}
          </button>
        </div>
      </header>

      {/* Main Content Layout with Desktop Sidebar */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:flex flex-col w-60 shrink-0 p-4 border-l border-slate-200/70 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/40 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          <div className="space-y-1 flex-1">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-600 dark:text-sky-400' : item.accent
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
            <button
              type="button"
              onClick={() => navigateTo('onboarding')}
              className="w-full h-10 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-blue-500" />
              <span>تغيير المرحلة / المسار</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="w-full h-10 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-500" />
              )}
              <span>{darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
            </button>
          </div>
        </aside>

        {/* Active View Surface */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {view === 'home' && (
            <HomeDashboard
              stages={stages}
              profile={profile}
              onNavigate={navigateTo}
              onSelectSubject={handleSelectSubjectFromHome}
              onUpdateSelection={recordRecentLesson}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'tutor' && (
            <AITutorView
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onToggleLessonComplete={handleToggleLessonComplete}
              onSaveChatMessages={handleSaveChatMessages}
              onOpenStagePicker={() => navigateTo('onboarding')}
              onGoToNotes={() => navigateTo('notes')}
            />
          )}

          {view === 'camera' && (
            <SnapSolveView
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'voice' && (
            <VoiceTutorView
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'notes' && (
            <NotesView
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onSaveNote={handleSaveNote}
              onDeleteNote={handleDeleteNote}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'videos' && (
            <VideosView
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onToggleFavoriteVideo={handleToggleFavoriteVideo}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'quiz' && (
            <QuizAndPlacementView
              mode="quiz"
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onRecordQuizAttempt={handleRecordQuizAttempt}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'placement' && (
            <QuizAndPlacementView
              mode="placement"
              stages={stages}
              profile={profile}
              onUpdateSelection={recordRecentLesson}
              onRecordQuizAttempt={handleRecordQuizAttempt}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'planner' && (
            <PlannerView
              stages={stages}
              profile={profile}
              onSavePlan={handleSavePlan}
              onToggleTask={handleTogglePlanTask}
            />
          )}

          {view === 'profile' && (
            <StudentProfileView
              stages={stages}
              profile={profile}
              isSynced={isSynced}
              onOpenAuth={() => setAuthModalOpen(true)}
              onLogout={handleLogout}
              onNavigate={navigateTo}
              onOpenStagePicker={() => navigateTo('onboarding')}
            />
          )}

          {view === 'admin' && (
            <AdminDashboardView
              stages={stages}
              onCurriculumUpdated={(next) => setStages(next)}
            />
          )}
        </main>
      </div>

      {/* Mobile Drawer Menu (All tools + Theme toggle) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة منصة مذاكرتنا"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full shadow-2xl p-5 flex flex-col overflow-y-auto animate-enter">
            <div className="flex items-center justify-between pb-4 mb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="font-display text-xl font-extrabold text-blue-700 dark:text-sky-400">
                  مذاكرتنا
                </div>
                <div className="text-xs text-slate-500">مستقبلك يبدأ من هنا</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1 flex-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => navigateTo('onboarding')}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-sky-300 text-sm font-semibold flex items-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                <span>تغيير المرحلة / المسار</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-500" />
                )}
                <span>{darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Thumb-Zone Tab Bar (64px height -> combined with 56px top bar = 120px <= 15% of 844px) */}
      <nav
        aria-label="التنقل السريع"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTo(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-blue-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        currentProfile={profile}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(syncedProfile) => {
          setProfile(syncedProfile);
          setIsSynced(true);
        }}
      />
    </div>
  );
}
