import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  Loader2,
  Printer,
  Save,
  Share2,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  NoteRecord,
  SelectedContext,
  StageItem,
  StudentProfile,
} from '../types';
import { formatArabicDate, resolveCurriculumSelection } from '../utils/education';
import { ContextBar } from './ContextBar';
import { MarkdownRenderer } from './MarkdownRenderer';

interface NotesViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onSaveNote: (note: NoteRecord) => void;
  onDeleteNote: (noteId: string) => void;
  onOpenStagePicker: () => void;
}

export function NotesView({
  stages,
  profile,
  onUpdateSelection,
  onSaveNote,
  onDeleteNote,
  onOpenStagePicker,
}: NotesViewProps) {
  const { grade, subject, unit, lesson } = resolveCurriculumSelection(
    stages,
    profile.selection
  );
  const [scope, setScope] = useState<'lesson' | 'unit'>('lesson');
  const [customTopic, setCustomTopic] = useState('');
  const [activeNote, setActiveNote] = useState<NoteRecord | null>(
    profile.notes[0] || null
  );
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(activeNote?.title || '');
  const [draftContent, setDraftContent] = useState(activeNote?.content || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function showToast(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  }

  async function handleGenerateNote() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateNote({
        lessonId: lesson?.id,
        scope,
        topic: customTopic.trim() || undefined,
      });
      const now = new Date().toISOString();
      const created: NoteRecord = {
        id: `note-${Date.now()}`,
        title: res.title,
        subjectName: res.subjectName,
        gradeName: res.gradeName || grade?.name || '',
        unitTitle: res.unitTitle || unit?.title || '',
        lessonTitle: res.lessonTitle || lesson?.title || '',
        content: res.content,
        tags: [res.subjectName, scope === 'unit' ? 'ملخص وحدة' : 'مذكرة درس'],
        createdAt: now,
        updatedAt: now,
      };
      onSaveNote(created);
      setActiveNote(created);
      setDraftTitle(created.title);
      setDraftContent(created.content);
      setIsEditing(false);
      showToast('تم إنشاء المذكرة وحفظها في مكتبتك.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر إنشاء المذكرة حاليًا.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleCreateBlank() {
    const now = new Date().toISOString();
    const blank: NoteRecord = {
      id: `note-${Date.now()}`,
      title: lesson?.title || 'مذكرة جديدة',
      subjectName: subject?.name || 'مادة دراسية',
      gradeName: grade?.name || '',
      unitTitle: unit?.title || '',
      lessonTitle: lesson?.title || '',
      content: `## ${lesson?.title || 'عنوان الدرس'}\n\n### أهم النقاط\n- \n\n### ملاحظاتي\n`,
      tags: [subject?.name || 'عام'],
      createdAt: now,
      updatedAt: now,
    };
    onSaveNote(blank);
    setActiveNote(blank);
    setDraftTitle(blank.title);
    setDraftContent(blank.content);
    setIsEditing(true);
  }

  function handleSaveEdits() {
    if (!activeNote) return;
    const updated: NoteRecord = {
      ...activeNote,
      title: draftTitle.trim() || activeNote.title,
      content: draftContent,
      updatedAt: new Date().toISOString(),
    };
    onSaveNote(updated);
    setActiveNote(updated);
    setIsEditing(false);
    showToast('تم حفظ التعديلات بنجاح.');
  }

  function handleDownloadFile() {
    if (!activeNote) return;
    const content = `# ${activeNote.title}\n${activeNote.subjectName} · ${activeNote.gradeName}\n\n${activeNote.content}`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.replace(/\s+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تحميل المذكرة.');
  }

  async function handleShare() {
    if (!activeNote) return;
    const text = `${activeNote.title}\n${activeNote.subjectName} - ${activeNote.gradeName}\n\n${activeNote.content}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: activeNote.title, text });
        return;
      } catch {
        // user canceled or unsupported, fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('تم نسخ المذكرة لمشاركتها.');
    } catch {
      showToast('تعذر النسخ التلقائي. يمكنك تحديد النص ونسخه يدويًا.');
    }
  }

  return (
    <div className="space-y-5 animate-enter">
      <div className="no-print">
        <ContextBar
          stages={stages}
          selection={profile.selection}
          onChange={onUpdateSelection}
          compact
          onOpenStagePicker={onOpenStagePicker}
        />
      </div>

      {/* Generator panel */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              مذكراتي
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              أنشئ مذكرة منظمة بالذكاء الاصطناعي تشمل الشرح المبسط والتعريفات والقوانين والأمثلة والأسئلة، ثم عدّلها واطبعها PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateBlank}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>مذكرة يدوية</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-3 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setScope('lesson')}
              className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                scope === 'lesson'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              مذكرة درس
            </button>
            <button
              type="button"
              onClick={() => setScope('unit')}
              className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                scope === 'unit'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ملخص وحدة
            </button>
          </div>

          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder={`موضوع مخصص (افتراضي: ${scope === 'unit' ? unit?.title : lesson?.title})`}
            className="md:col-span-6 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />

          <button
            type="button"
            onClick={handleGenerateNote}
            disabled={loading}
            className="md:col-span-3 h-11 px-4 rounded-xl bg-gradient-to-l from-amber-500 to-orange-500 hover:brightness-105 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جارٍ الإنشاء...</span>
              </>
            ) : (
              <span>أنشئ المذكرة بالذكاء</span>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Saved notes list + Editor/Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="no-print lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 max-h-[600px] overflow-y-auto">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white px-2 mb-3">
            المذكرات المحفوظة ({profile.notes.length})
          </h3>
          {profile.notes.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 px-2 py-8 text-center">
              لا توجد مذكرات محفوظة بعد. اضغط «أنشئ المذكرة بالذكاء» لإنشاء أول مذكرة لك.
            </p>
          ) : (
            <div className="space-y-2">
              {profile.notes.map((n) => {
                const selected = activeNote?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveNote(n);
                      setDraftTitle(n.title);
                      setDraftContent(n.content);
                      setIsEditing(false);
                    }}
                    className={`w-full text-right p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-400 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {n.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {n.subjectName} · {formatArabicDate(n.updatedAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <div className="print-only-area lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-8 min-h-[420px]">
          {!activeNote ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-14 text-slate-500 dark:text-slate-400">
              <FileText className="w-10 h-10 mb-3 opacity-50" />
              <p className="font-medium text-slate-700 dark:text-slate-300">
                اختر مذكرة من القائمة أو أنشئ مذكرة جديدة
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Note Toolbar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {activeNote.subjectName} · {activeNote.gradeName}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isEditing ? (
                    <button
                      type="button"
                      onClick={handleSaveEdits}
                      className="h-9 px-3 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      حفظ التعديلات
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTitle(activeNote.title);
                        setDraftContent(activeNote.content);
                        setIsEditing(true);
                      }}
                      className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      تعديل
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-9 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    طباعة / PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadFile}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تنزيل
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    مشاركة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteNote(activeNote.id);
                      setActiveNote(null);
                    }}
                    aria-label={`حذف المذكرة ${activeNote.title}`}
                    className="h-9 w-9 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-display font-bold text-lg text-slate-900 dark:text-white"
                  />
                  <textarea
                    rows={14}
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm leading-7 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              ) : (
                <article className="space-y-3">
                  <header className="pb-3 border-b border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                      مذاكرتنا – MZAKERTNA AI · {activeNote.subjectName} · {activeNote.gradeName}
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                      {activeNote.title}
                    </h1>
                  </header>
                  <MarkdownRenderer content={activeNote.content} />
                </article>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
