import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Loader2,
  PlayCircle,
  Search,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  SelectedContext,
  StageItem,
  StudentProfile,
  VideoItem,
} from '../types';
import {
  buildYouTubeSearchUrl,
  isSafeHttpUrl,
  resolveCurriculumSelection,
} from '../utils/education';
import { ContextBar } from './ContextBar';

interface VideosViewProps {
  stages: StageItem[];
  profile: StudentProfile;
  onUpdateSelection: (next: SelectedContext) => void;
  onToggleFavoriteVideo: (video: VideoItem) => void;
  onOpenStagePicker: () => void;
}

export function VideosView({
  stages,
  profile,
  onUpdateSelection,
  onToggleFavoriteVideo,
  onOpenStagePicker,
}: VideosViewProps) {
  const { subject, lesson, grade } = resolveCurriculumSelection(
    stages,
    profile.selection
  );
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [youtubeConfigured, setYoutubeConfigured] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [tab, setTab] = useState<'search' | 'favorites'>('search');
  const [loading, setLoading] = useState(false);

  async function runSearch(overrideQ?: string) {
    setLoading(true);
    setInfoMessage(null);
    const q = (overrideQ ?? query).trim();
    try {
      const res = await api.searchVideos({
        q: q || undefined,
        subject: subject?.name,
        lesson: lesson?.title,
      });
      setVideos(res.videos);
      setFallbackUrl(res.fallbackSearchUrl);
      setYoutubeConfigured(res.youtubeConfigured);
      if (res.message) setInfoMessage(res.message);
    } catch {
      const built = buildYouTubeSearchUrl(
        q || `${subject?.name || ''} ${lesson?.title || ''} شرح`
      );
      setFallbackUrl(built);
      setInfoMessage('استخدم رابط البحث المباشر على YouTube بالأسفل للوصول إلى أحدث الشروحات.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setQuery('');
    runSearch('');
  }, [lesson?.id, subject?.id]);

  const favIds = new Set(profile.favoriteVideos.map((v) => v.id));
  const listToDisplay = tab === 'favorites' ? profile.favoriteVideos : videos;

  return (
    <div className="space-y-5 animate-enter">
      <ContextBar
        stages={stages}
        selection={profile.selection}
        onChange={onUpdateSelection}
        compact
        onOpenStagePicker={onOpenStagePicker}
      />

      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              فيديوهات تشرح لك
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              نتائج حقيقية من YouTube أو الفيديوهات المضافة من إدارة المنصة بدون روابط وهمية.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'search'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              بحث عن شروحات
            </button>
            <button
              type="button"
              onClick={() => setTab('favorites')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'favorites'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              المفضلة ({profile.favoriteVideos.length})
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTab('search');
            runSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`ابحث عن شرح درس: ${lesson?.title || subject?.name || ''}`}
              className="w-full h-11 pr-10 pl-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-11 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer shrink-0"
          >
            بحث
          </button>
          {isSafeHttpUrl(fallbackUrl) && (
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-400 text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 text-rose-500" />
              <span>بحث مباشر في YouTube</span>
            </a>
          )}
        </form>

        {infoMessage && tab === 'search' && (
          <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 text-xs sm:text-sm text-sky-900 dark:text-sky-200 leading-relaxed">
            {infoMessage}
            {!youtubeConfigured && (
              <span className="block mt-1 text-slate-600 dark:text-slate-400">
                لإظهار نتائج YouTube تلقائيًا داخل الموقع، أضف المتغير <code dir="ltr" className="font-mono-math">YOUTUBE_API_KEY</code> في إعدادات الخادم، أو اطلب من مسؤول المنصة إضافة روابط الشرح المعتمدة من لوحة الإدارة.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Embedded Player */}
      {activeVideo && activeVideo.embedUrl && isSafeHttpUrl(activeVideo.embedUrl) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="aspect-video w-full bg-slate-950">
            <iframe
              src={activeVideo.embedUrl}
              title={activeVideo.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-slate-900 dark:text-white">
                {activeVideo.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeVideo.channelTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveVideo(null)}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              إغلاق المشغل
            </button>
          </div>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>جارٍ البحث عن فيديوهات الشرح...</span>
        </div>
      ) : listToDisplay.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <PlayCircle className="w-10 h-10 text-blue-500 mx-auto opacity-80" />
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {tab === 'favorites'
              ? 'لا توجد فيديوهات في المفضلة بعد'
              : `ابحث عن شرح درس «${lesson?.title || subject?.name}» على YouTube`}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            {tab === 'favorites'
              ? 'احفظ الفيديوهات التي تفيدك للرجوع إليها سريعًا قبل الامتحان.'
              : 'حرصًا على عدم عرض أي روابط أو فيديوهات وهمية، نعرض فقط النتائج الحقيقية أو رابط البحث المباشر لصفك الدراسي.'}
          </p>
          {tab === 'search' && isSafeHttpUrl(fallbackUrl) && (
            <div className="pt-2">
              <a
                href={fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>افتح شروحات «{grade?.shortName} · {lesson?.title}» على YouTube</span>
              </a>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {listToDisplay.map((vid) => {
            const isFav = favIds.has(vid.id);
            return (
              <div
                key={vid.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div className="aspect-video bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                  {vid.thumbnailUrl && isSafeHttpUrl(vid.thumbnailUrl) ? (
                    <img
                      src={vid.thumbnailUrl}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-sky-100 dark:from-slate-800 dark:to-slate-900">
                      <PlayCircle className="w-12 h-12 text-blue-500" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                      {vid.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {vid.channelTitle}
                      {vid.isOfficialCurated ? ' · مضاف من الإدارة' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {vid.embedUrl ? (
                      <button
                        type="button"
                        onClick={() => setActiveVideo(vid)}
                        className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PlayCircle className="w-4 h-4" />
                        تشغيل داخل الموقع
                      </button>
                    ) : isSafeHttpUrl(vid.videoUrl) ? (
                      <a
                        href={vid.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        مشاهدة
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteVideo(vid)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                      className={`h-9 w-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                        isFav
                          ? 'bg-amber-50 border-amber-300 text-amber-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-600'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
