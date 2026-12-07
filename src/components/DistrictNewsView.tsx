import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  Newspaper,
  Pin,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { AnnouncementCategory, DistrictAnnouncementRecord } from '../types';
import { ANNOUNCEMENT_CATEGORY_META } from './NewsAnnouncementsManager';
import { formatIsoToDayFirst } from './ThaiDateField';

interface DistrictNewsViewProps {
  announcements: DistrictAnnouncementRecord[];
  initialArticleId?: string | null;
  onClearInitialArticle?: () => void;
}

export const DistrictNewsView: React.FC<DistrictNewsViewProps> = ({
  announcements,
  initialArticleId = null,
  onClearInitialArticle,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AnnouncementCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<DistrictAnnouncementRecord | null>(null);

  useEffect(() => {
    if (!initialArticleId) return;
    const found = announcements.find((item) => item.id === initialArticleId);
    if (found) {
      setActiveArticle(found);
    }
  }, [initialArticleId, announcements]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredNews = useMemo(() => {
    return announcements.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!normalizedQuery) return true;
      return [
        item.title,
        item.summary || '',
        item.content,
        item.authorName,
        ANNOUNCEMENT_CATEGORY_META[item.category]?.label || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [announcements, categoryFilter, normalizedQuery]);

  const closeArticle = () => {
    setActiveArticle(null);
    onClearInitialArticle?.();
  };

  return (
    <section className="space-y-5 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0f2344] via-[#173b6c] to-[#0e5a7a] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-blue-900/30 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-bold flex items-center gap-2.5">
            <Newspaper className="w-6 h-6 text-amber-300 shrink-0" />
            <span>ข่าวประชาสัมพันธ์ อำเภอปทุมรัตต์</span>
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/90">
            ประกาศราชการ กำหนดการออกหน่วยเคลื่อนที่ แจ้งเตือนประชาชน และข่าวสารจากที่ทำการปกครองอำเภอปทุมรัตต์
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 text-xs font-semibold tabular-nums">
          ประกาศที่เผยแพร่ {announcements.length} รายการ
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              ทั้งหมด ({announcements.length})
            </button>
            {(Object.keys(ANNOUNCEMENT_CATEGORY_META) as AnnouncementCategory[]).map((catKey) => {
              const count = announcements.filter((a) => a.category === catKey).length;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setCategoryFilter(catKey)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                    categoryFilter === catKey
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {ANNOUNCEMENT_CATEGORY_META[catKey].label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาหัวข้อข่าว, เนื้อหา..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>
        </div>
      </div>

      {/* Articles Grid */}
      {filteredNews.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Newspaper className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            ยังไม่มีข่าวประชาสัมพันธ์ในหมวดหมู่ที่เลือก
          </p>
          <p className="text-xs text-slate-500">
            เมื่อเจ้าหน้าที่ประกาศข่าวจากระบบหลังบ้าน ข้อมูลจะแสดงขึ้นที่นี่โดยอัตโนมัติ
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNews.map((item) => {
            const catMeta = ANNOUNCEMENT_CATEGORY_META[item.category];
            return (
              <article
                key={item.id}
                onClick={() => setActiveArticle(item)}
                className={`bg-white rounded-2xl border overflow-hidden shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col ${
                  item.isPinned
                    ? 'border-amber-300 ring-1 ring-amber-200/70'
                    : 'border-slate-200 hover:border-blue-300'
                }`}
              >
                {item.imageDataUrl && (
                  <div className="h-44 w-full bg-slate-100 border-b border-slate-100 overflow-hidden">
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-4 sm:p-5 flex-1 flex flex-col space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-md border font-semibold ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                    {item.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-semibold">
                        <Pin className="w-3 h-3" />
                        <span>ปักหมุด</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums ml-auto">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatIsoToDayFirst(item.publishedDate)}</span>
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-950 leading-snug">
                    {item.title}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3 flex-1">
                    {item.summary || item.content}
                  </p>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 truncate">
                      โดย {item.authorName}
                    </span>
                    <span className="text-blue-900 font-semibold whitespace-nowrap">
                      อ่านรายละเอียด &rarr;
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Article Reader Modal */}
      {activeArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="news-reader-title"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-8 relative">
            <button
              type="button"
              onClick={closeArticle}
              aria-label="ปิดข่าวประชาสัมพันธ์"
              className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-sm border border-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {activeArticle.imageDataUrl && (
              <div className="w-full max-h-80 bg-slate-100 border-b border-slate-200 overflow-hidden">
                <img
                  src={activeArticle.imageDataUrl}
                  alt={activeArticle.title}
                  className="w-full max-h-80 object-contain mx-auto"
                />
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs pr-8">
                <span
                  className={`px-2.5 py-0.5 rounded-md border font-semibold ${
                    ANNOUNCEMENT_CATEGORY_META[activeArticle.category].badgeClass
                  }`}
                >
                  {ANNOUNCEMENT_CATEGORY_META[activeArticle.category].label}
                </span>
                {activeArticle.isPinned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-semibold">
                    <Pin className="w-3 h-3" />
                    <span>ประกาศสำคัญ</span>
                  </span>
                )}
              </div>

              <h2
                id="news-reader-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-950 leading-snug"
              >
                {activeArticle.title}
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pb-3 border-b border-slate-100">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-blue-900" />
                  <span>ประกาศวันที่ {formatIsoToDayFirst(activeArticle.publishedDate)}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-blue-900" />
                  <span>{activeArticle.authorName}</span>
                </span>
              </div>

              {activeArticle.summary && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs sm:text-sm font-medium text-blue-950 leading-relaxed">
                  {activeArticle.summary}
                </div>
              )}

              <div className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>

              {activeArticle.attachmentUrl && (
                <div className="pt-2">
                  <a
                    href={activeArticle.attachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm font-semibold text-blue-900 hover:bg-blue-100 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>เปิดเอกสาร / ลิงก์รายละเอียดเพิ่มเติม</span>
                  </a>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeArticle}
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
