import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  FileText,
  Loader2,
  Send,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  ChatMessage,
  SelectedContext,
  StageItem,
  StudentProfile,
} from '../types';
import { resolveCurriculumSelection } from '../utils/education';
import { ContextBar } from './ContextBar';
import { MarkdownRenderer } from './MarkdownRenderer';

interface AITutorViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onToggleLessonComplete: (lessonId: string) => void;
  onSaveChatMessages: (
    lessonTitle: string,
    subjectName: string,
    messages: ChatMessage[]
  ) => void;
  onOpenStagePicker: () => void;
  onGoToNotes: () => void;
}

export function AITutorView({
  stages,
  profile,
  onUpdateSelection,
  onToggleLessonComplete,
  onSaveChatMessages,
  onOpenStagePicker,
  onGoToNotes,
}: AITutorViewProps) {
  const { grade, subject, unit, lesson } = resolveCurriculumSelection(
    stages,
    profile.selection
  );
  const currentLessonKey = `${subject?.name || 'مادة'} — ${lesson?.title || 'درس'}`;
  const existingSession = profile.chatSessions.find(
    (s) => s.lessonTitle === (lesson?.title || 'درس') && s.subjectName === (subject?.name || 'مادة')
  );

  const [messages, setMessages] = useState<ChatMessage[]>(
    existingSession?.messages || []
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const found = profile.chatSessions.find(
      (s) =>
        s.lessonTitle === (lesson?.title || 'درس') &&
        s.subjectName === (subject?.name || 'مادة')
    );
    setMessages(found?.messages || []);
    setError(null);
  }, [lesson?.id, subject?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const isCompleted = Boolean(
    lesson?.id && profile.completedLessonIds.includes(lesson.id)
  );

  const quickPrompts = [
    `اشرح لي درس «${lesson?.title || 'هذا الدرس'}» بالتدريج وبأسلوب سهل`,
    'اشرح لي هذا الجزء كأني في الصف السادس الابتدائي',
    'أعطني أمثلة من الحياة اليومية على الدرس',
    'اعمل لي ملخصًا مركزًا للوحدة الحالية',
    'اختبرني بـ ٣ أسئلة سريعة وصحح إجاباتي',
  ];

  async function sendQuestion(textToSend?: string) {
    const q = (textToSend ?? input).trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      text: q,
      createdAt: new Date().toISOString(),
      lessonTitle: lesson?.title,
      subjectName: subject?.name,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const resp = await api.askTutor({
        question: q,
        lessonId: lesson?.id,
        adaptiveLevel: profile.adaptiveLevel,
        history: messages.slice(-8),
      });

      const botMsg: ChatMessage = {
        id: `m-${Date.now()}-a`,
        role: 'assistant',
        text: resp.answer,
        sourceCitation: resp.sourceCitation,
        createdAt: new Date().toISOString(),
        lessonTitle: lesson?.title,
        subjectName: subject?.name,
      };
      const updated = [...nextMessages, botMsg];
      setMessages(updated);
      onSaveChatMessages(lesson?.title || 'درس', subject?.name || 'مادة', updated);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'تعذر الوصول إلى المعلم الذكي حاليًا.'
      );
    } finally {
      setLoading(false);
    }
  }

  function stopSpeaking() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }

  async function speakMessage(msg: ChatMessage) {
    if (speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    setSpeakingId(msg.id);

    try {
      const res = await api.generateSpeech(msg.text.slice(0, 900));
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => fallbackSpeak(msg.text);
      await audio.play();
    } catch {
      fallbackSpeak(msg.text);
    }
  }

  function fallbackSpeak(text: string) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const clean = text.replace(/[#*_`>~]/g, ' ');
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = 'ar-EG';
      utter.rate = 0.96;
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingId(null);
    }
  }

  function clearConversation() {
    stopSpeaking();
    setMessages([]);
    setError(null);
    onSaveChatMessages(lesson?.title || 'درس', subject?.name || 'مادة', []);
  }

  return (
    <div className="space-y-4 animate-enter">
      {/* Compact context bar */}
      <ContextBar
        stages={stages}
        selection={profile.selection}
        onChange={onUpdateSelection}
        compact
        onOpenStagePicker={onOpenStagePicker}
      />

      {/* Main chat card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col min-h-[62vh] max-h-[calc(100vh-200px)] overflow-hidden">
        {/* Chat header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-l from-blue-50/70 via-white to-sky-50/40 dark:from-blue-950/30 dark:via-slate-900 dark:to-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/ai_tutor_emblem_1798291757397.jpg"
              alt="مدرس مذاكرتنا الذكي"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-contain bg-white border border-blue-100 p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                مدرس مذاكرتنا الذكي
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {lesson?.officialSource
                  ? `يعتمد على المصدر المعتمد: ${lesson.officialSource.title}`
                  : `مرتبط بدرس: ${currentLessonKey} · ${unit?.title || ''}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lesson && (
              <button
                type="button"
                onClick={() => onToggleLessonComplete(lesson.id)}
                className={`h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isCompleted
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <BookCheck className="w-4 h-4" />
                )}
                <span>{isCompleted ? 'درس مكتمل' : 'تحديد كمكتمل'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToNotes}
              className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span className="hidden sm:inline">مذكرة للدرس</span>
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearConversation}
                aria-label="بدء محادثة جديدة"
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.length === 0 && (
            <div className="max-w-2xl mx-auto text-center py-6 sm:py-10">
              <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                اسألني أي سؤال في درس «{lesson?.title || 'منهجك'}»
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                أشرح لك الدرس بالتدريج حسب صفك ({grade?.name})، وأعطي أمثلة من الحياة اليومية، وأنشئ لك تدريبات وملخصات.
                {!lesson?.officialSource && (
                  <span className="block mt-1 text-amber-700 dark:text-amber-400 text-xs">
                    ملاحظة أمانة علمية: لا يوجد ملف PDF رسمي مرفوع لهذا الدرس بعد؛ لذلك يوضح المعلم المصدر بشفافية دون اختلاق نصوص منسوبة للكتاب.
                  </span>
                )}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendQuestion(p)}
                    className="px-4 py-2.5 rounded-xl bg-blue-50/80 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-slate-700 text-blue-800 dark:text-sky-200 text-xs sm:text-sm font-medium transition-colors border border-blue-100 dark:border-slate-700 cursor-pointer text-right"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.role === 'user' ? 'justify-start' : 'justify-end'
              }`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl p-4 ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white rounded-tr-sm shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-tl-sm'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="text-[15px] leading-7 whitespace-pre-wrap">
                    {msg.text}
                  </p>
                ) : (
                  <>
                    <MarkdownRenderer content={msg.text} />
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate max-w-md">
                        {msg.sourceCitation || 'مدرس مذاكرتنا الذكي'}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakMessage(msg)}
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-sky-400 font-semibold hover:underline cursor-pointer shrink-0"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>إيقاف الصوت</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>استمع للشرح</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-end">
              <div className="rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                <span>مدرس مذاكرتنا الذكي يفكر ويجهز الشرح...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion();
          }}
          className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendQuestion();
                }
              }}
              placeholder="اكتب سؤالك هنا... مثال: مش فاهم قانون نيوتن الثاني"
              className="flex-1 min-h-[46px] max-h-32 py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-[15px] focus:outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 resize-none transition-colors"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="إرسال السؤال إلى المعلم الذكي"
              className="h-[46px] px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold flex items-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4 rotate-180" />
              <span className="hidden sm:inline">إرسال</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
