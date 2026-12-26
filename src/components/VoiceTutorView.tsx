import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api';
import type { SelectedContext, StageItem, StudentProfile } from '../types';
import { resolveCurriculumSelection } from '../utils/education';
import { ContextBar } from './ContextBar';
import { MarkdownRenderer } from './MarkdownRenderer';

interface VoiceTutorViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onOpenStagePicker: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceTutorView({
  stages,
  profile,
  onUpdateSelection,
  onOpenStagePicker,
}: VoiceTutorViewProps) {
  const { lesson, subject } = resolveCurriculumSelection(stages, profile.selection);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [answer, setAnswer] = useState('');
  const [lastAudioUrl, setLastAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      stopAllAudio();
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  function stopAllAudio() {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  async function startVoiceCapture() {
    setError(null);
    setStatusNote('');
    stopAllAudio();

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    // Prefer MediaRecorder + Gemini transcription for high Arabic accuracy, with Web Speech fallback
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          setTranscribing(true);
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
              reader.onerror = () => reject(new Error('تعذر قراءة التسجيل الصوتي.'));
              reader.readAsDataURL(blob);
            });
            const resp = await api.transcribeAudio(base64, blob.type || 'audio/webm');
            if (resp.text) {
              setTranscript(resp.text);
              await askGeminiAndSpeak(resp.text);
            } else {
              setError('لم أسمع كلامًا واضحًا. جرب التحدث بصوت أوضح أو اكتب سؤالك بالأسفل.');
            }
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : 'تعذر تحويل الصوت إلى نص. يمكنك الكتابة بالأسفل كبديل سريع.'
            );
          } finally {
            setTranscribing(false);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        setStatusNote('أنا أستمع إليك الآن... اضغط إيقاف عند الانتهاء.');
        return;
      } catch {
        // fall through to browser SpeechRecognition if mic blocked or unavailable
      }
    }

    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        if (last?.[0]?.transcript) {
          setTranscript(last[0].transcript);
        }
      };
      rec.onerror = () => {
        setRecording(false);
        setError('تعذر الوصول للميكروفون في هذا المتصفح. يمكنك كتابة سؤالك مباشرة بالأسفل.');
      };
      rec.onend = () => {
        setRecording(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setRecording(true);
      setStatusNote('جارٍ الاستماع عبر المتصفح... تحدث الآن.');
      return;
    }

    setError(
      'متصفحك لا يدعم التسجيل الصوتي المباشر حاليًا. استخدم مربع الكتابة بالأسفل وسأقرأ لك الإجابة بصوت عربي واضح.'
    );
  }

  function stopVoiceCapture() {
    setRecording(false);
    setStatusNote('');
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }

  async function askGeminiAndSpeak(text: string) {
    const q = text.trim();
    if (!q) return;
    setThinking(true);
    setError(null);
    setLastAudioUrl(null);
    try {
      const res = await api.askTutor({
        question: q,
        lessonId: lesson?.id,
        adaptiveLevel: profile.adaptiveLevel,
        history: [],
      });
      setAnswer(res.answer);
      await playAnswerAudio(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالمعلم الذكي.');
    } finally {
      setThinking(false);
    }
  }

  async function playAnswerAudio(text: string) {
    stopAllAudio();
    setSpeaking(true);
    try {
      const tts = await api.generateSpeech(text.slice(0, 900));
      const dataUrl = `data:${tts.mimeType};base64,${tts.audioBase64}`;
      setLastAudioUrl(dataUrl);
      const audio = new Audio(dataUrl);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => fallbackBrowserSpeak(text);
      await audio.play();
    } catch {
      fallbackBrowserSpeak(text);
    }
  }

  function fallbackBrowserSpeak(text: string) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text.replace(/[#*_`>~]/g, ' '));
      utter.lang = 'ar-EG';
      utter.rate = 0.95;
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeaking(false);
    }
  }

  function replayAudio() {
    if (lastAudioUrl) {
      stopAllAudio();
      const audio = new Audio(lastAudioUrl);
      audioPlayerRef.current = audio;
      setSpeaking(true);
      audio.onended = () => setSpeaking(false);
      audio.play().catch(() => fallbackBrowserSpeak(answer));
    } else if (answer) {
      playAnswerAudio(answer);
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

      <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm text-center space-y-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            اتكلم مع مدرسك
          </h2>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1.5">
            اسأل بصوتك في درس «{lesson?.title || subject?.name}» وسأحول كلامك إلى نص وأرد عليك بصوت عربي واضح.
          </p>
        </div>

        {/* Central Microphone Button */}
        <div className="flex flex-col items-center gap-3 py-2">
          <button
            type="button"
            onClick={recording ? stopVoiceCapture : startVoiceCapture}
            disabled={transcribing || thinking}
            aria-label={recording ? 'إيقاف التسجيل الصوتي' : 'ابدأ التحدث مع مدرسك'}
            className={`w-28 h-28 rounded-full flex items-center justify-center transition-all duration-200 shadow-xl cursor-pointer active:scale-95 disabled:opacity-60 ${
              recording
                ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/30 scale-105'
                : 'bg-gradient-to-br from-blue-600 via-sky-500 to-emerald-500 hover:brightness-105 text-white shadow-blue-600/25'
            }`}
          >
            {recording ? (
              <MicOff className="w-11 h-11" />
            ) : transcribing || thinking ? (
              <Loader2 className="w-11 h-11 animate-spin" />
            ) : (
              <Mic className="w-11 h-11" />
            )}
          </button>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {recording
              ? 'اضغط لإيقاف التسجيل وإرسال السؤال'
              : transcribing
              ? 'جارٍ تحويل كلامك إلى نص...'
              : thinking
              ? 'المدرس الذكي يحضّر الإجابة الصوتية...'
              : 'اضغط وتحدث سؤالك'}
          </p>
          {statusNote && (
            <p className="text-xs text-blue-600 dark:text-sky-400">{statusNote}</p>
          )}
        </div>

        {/* Typing alternative */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askGeminiAndSpeak(transcript);
          }}
          className="flex flex-col sm:flex-row gap-2.5 text-right"
        >
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="أو اكتب سؤالك هنا ليقرأ المدرس الإجابة بصوته..."
            className="flex-1 h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm sm:text-base focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={thinking || !transcript.trim()}
            className="h-12 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4 rotate-180" />
            <span>اسأل واستمع</span>
          </button>
        </form>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2 text-right">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Answer playback area */}
        {answer && (
          <div className="text-right p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-700">
              <span className="font-display font-bold text-slate-900 dark:text-white">
                إجابة مدرس مذاكرتنا
              </span>
              <div className="flex items-center gap-2">
                {speaking ? (
                  <button
                    type="button"
                    onClick={stopAllAudio}
                    className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    إيقاف الصوت
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={replayAudio}
                    className="h-9 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {lastAudioUrl ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    {lastAudioUrl ? 'إعادة التشغيل' : 'تشغيل الصوت'}
                  </button>
                )}
              </div>
            </div>
            <MarkdownRenderer content={answer} />
          </div>
        )}
      </div>
    </div>
  );
}
