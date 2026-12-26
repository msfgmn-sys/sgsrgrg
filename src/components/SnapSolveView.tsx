import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  FileUp,
  Loader2,
  RotateCcw,
  Send,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import type { SelectedContext, StageItem, StudentProfile } from '../types';
import { resolveCurriculumSelection } from '../utils/education';
import { ContextBar } from './ContextBar';
import { MarkdownRenderer } from './MarkdownRenderer';

interface SnapSolveViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onOpenStagePicker: () => void;
}

async function compressImageToBase64(file: File): Promise<{ data: string; mimeType: string; preview: string }> {
  if (file.type === 'application/pdf') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        resolve({ data: base64, mimeType: 'application/pdf', preview: '' });
      };
      reader.onerror = () => reject(new Error('تعذر قراءة ملف PDF.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1400;
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('تعذر تجهيز الصورة للتحليل.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const base64 = dataUrl.split(',')[1] || '';
      resolve({ data: base64, mimeType: 'image/jpeg', preview: dataUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('الملف المرفوع ليس صورة واضحة أو صالحة.'));
    };
    img.src = objectUrl;
  });
}

export function SnapSolveView({
  stages,
  profile,
  onUpdateSelection,
  onOpenStagePicker,
}: SnapSolveViewProps) {
  const { lesson } = resolveCurriculumSelection(stages, profile.selection);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [fileMime, setFileMime] = useState<string>('');
  const [base64Data, setBase64Data] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [promptText, setPromptText] = useState('');
  const [solution, setSolution] = useState<string>('');
  const [citation, setCitation] = useState<string>('');
  const [followUp, setFollowUp] = useState('');
  const [followUpReply, setFollowUpReply] = useState<Array<{ q: string; a: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSolution('');
    setFollowUpReply([]);

    if (file.size > 15 * 1024 * 1024) {
      setError('حجم الملف كبير جدًا (الحد الأقصى ١٥ ميجابايت).');
      return;
    }

    try {
      const processed = await compressImageToBase64(file);
      setBase64Data(processed.data);
      setFileMime(processed.mimeType);
      setPreviewUrl(processed.preview);
      setSelectedFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة الملف.');
    }
  }

  async function handleAnalyze() {
    if (!base64Data) {
      setError('يرجى تصوير أو رفع ورقة سؤال أو ملف PDF أولًا.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.solveImage({
        data: base64Data,
        mimeType: fileMime,
        question: promptText.trim(),
        lessonId: lesson?.id,
      });
      setSolution(res.answer);
      setCitation(res.sourceCitation);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء تحليل الصورة.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followUp.trim() || !solution) return;
    const q = followUp.trim();
    setFollowUp('');
    setFollowLoading(true);
    setError(null);
    try {
      const res = await api.askTutor({
        question: q,
        lessonId: lesson?.id,
        adaptiveLevel: profile.adaptiveLevel,
        history: [
          {
            id: 'ctx-a',
            role: 'assistant',
            text: solution,
            createdAt: new Date().toISOString(),
          },
          ...followUpReply.flatMap((item, idx) => [
            { id: `fq-${idx}`, role: 'user' as const, text: item.q, createdAt: '' },
            { id: `fa-${idx}`, role: 'assistant' as const, text: item.a, createdAt: '' },
          ]),
        ],
      });
      setFollowUpReply((prev) => [...prev, { q, a: res.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال السؤال الإضافي.');
    } finally {
      setFollowLoading(false);
    }
  }

  function resetAll() {
    setBase64Data('');
    setPreviewUrl('');
    setSelectedFileName('');
    setFileMime('');
    setPromptText('');
    setSolution('');
    setCitation('');
    setFollowUpReply([]);
    setError(null);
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload / Camera Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              صوّر واسأل
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              صوّر المسألة أو الصفحة بكاميرا هاتفك أو ارفع صورة / ملف PDF وسأقرأ السؤال وأشرحه خطوة بخطوة مع القانون المستخدم.
            </p>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelected}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={handleFileSelected}
            className="hidden"
          />

          {!base64Data ? (
            <div className="border-2 border-dashed border-sky-200 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-800/40 rounded-2xl p-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
                <Camera className="w-7 h-7" />
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  التقط صورة واضحة للسؤال
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  يدعم JPG, PNG, WebP وملفات PDF (يتم ضغط الصور تلقائيًا للسرعة)
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  <span>فتح الكاميرا</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-11 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 hover:border-blue-400 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>رفع صورة / PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[200px] flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="معاينة صورة السؤال"
                    className="w-full max-h-[340px] object-contain"
                  />
                ) : (
                  <div className="p-8 text-center">
                    <FileUp className="w-10 h-10 text-blue-600 mx-auto mb-2" />
                    <p className="font-semibold text-slate-800 dark:text-white text-sm">
                      {selectedFileName}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">ملف PDF جاهز للتحليل</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="truncate">{selectedFileName}</span>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 text-rose-600 font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  تغيير الملف
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="snap-note"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              توضيح إضافي (اختياري)
            </label>
            <input
              id="snap-note"
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="مثال: حل السؤال رقم ٣ فقط مع شرح القانون"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading || !base64Data}
            className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جارٍ قراءة السؤال وحله...</span>
              </>
            ) : (
              <span>اقرأ السؤال وحله خطوة بخطوة</span>
            )}
          </button>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Solution Panel */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 min-h-[360px] flex flex-col">
          <div className="pb-3 mb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              الحل المفصل خطوة بخطوة
            </h3>
            {citation && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {citation}
              </span>
            )}
          </div>

          {!solution && !loading && (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-500 dark:text-slate-400">
              <p className="text-sm sm:text-base font-medium text-slate-700 dark:text-slate-300">
                سيظهر هنا تحليل السؤال والقانون المستخدم وخطوات الحل كاملة
              </p>
              <p className="text-xs mt-1.5 max-w-md leading-relaxed">
                للحصول على أدق نتيجة، احرص على إضاءة جيدة وتصوير الورقة بشكل مستقيم وواضح.
              </p>
            </div>
          )}

          {loading && (
            <div className="flex-1 flex flex-col items-center justify-center py-14 gap-3 text-slate-600 dark:text-slate-300">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm font-medium">
                يتعرف الذكاء الاصطناعي على النص والمعادلات الآن...
              </p>
            </div>
          )}

          {solution && (
            <div className="space-y-6">
              <MarkdownRenderer content={solution} />

              {/* Follow-up conversation */}
              {followUpReply.map((item, idx) => (
                <div
                  key={idx}
                  className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
                >
                  <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-sky-200 text-sm font-medium">
                    سؤالك الإضافي: {item.q}
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <MarkdownRenderer content={item.a} />
                  </div>
                </div>
              ))}

              <form
                onSubmit={handleFollowUp}
                className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  placeholder="اسأل سؤالًا إضافيًا حول أي خطوة في الحل..."
                  className="flex-1 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={followLoading || !followUp.trim()}
                  className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {followLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 rotate-180" />
                  )}
                  <span>اسأل</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
