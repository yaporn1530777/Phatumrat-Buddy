import React, { useMemo, useState } from 'react';
import {
  deleteDoc,
  deleteField,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Newspaper,
  Pin,
  PinOff,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AnnouncementCategory,
  AnnouncementStatus,
  DistrictAnnouncementRecord,
} from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { formatIsoToDayFirst, ThaiDateField } from './ThaiDateField';

export const ANNOUNCEMENT_CATEGORY_META: Record<
  AnnouncementCategory,
  { label: string; badgeClass: string }
> = {
  urgent: {
    label: 'ประกาศด่วน / เตือนภัย',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  service_notice: {
    label: 'แจ้งบริการ / ระเบียบใหม่',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  mobile_unit: {
    label: 'ออกหน่วยเคลื่อนที่ / อำเภอยิ้ม',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  event: {
    label: 'กิจกรรม / โครงการอำเภอ',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  general: {
    label: 'ข่าวประชาสัมพันธ์ทั่วไป',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
};

export const ANNOUNCEMENT_STATUS_LABELS: Record<AnnouncementStatus, string> = {
  published: 'เผยแพร่แล้ว',
  draft: 'ฉบับร่าง',
  archived: 'เก็บเข้าคลัง',
};

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface NewsAnnouncementsManagerProps {
  announcements: DistrictAnnouncementRecord[];
  searchQuery: string;
  currentUserUid: string;
  currentUserName: string;
  updatingId: string | null;
  setUpdatingId: React.Dispatch<React.SetStateAction<string | null>>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const NewsAnnouncementsManager: React.FC<NewsAnnouncementsManagerProps> = ({
  announcements,
  searchQuery,
  currentUserUid,
  currentUserName,
  updatingId,
  setUpdatingId,
  onSuccess,
  onError,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | AnnouncementStatus>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DistrictAnnouncementRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [publishedDate, setPublishedDate] = useState<string>(() => getLocalTodayIso());
  const [authorName, setAuthorName] = useState<string>(
    () => currentUserName || 'ที่ทำการปกครองอำเภอปทุมรัตต์'
  );
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [status, setStatus] = useState<AnnouncementStatus>('published');
  const [isPinned, setIsPinned] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let archived = 0;
    announcements.forEach((a) => {
      if (a.status === 'published') published += 1;
      else if (a.status === 'draft') draft += 1;
      else archived += 1;
    });
    return { total: announcements.length, published, draft, archived };
  }, [announcements]);

  const filteredList = useMemo(() => {
    return [...announcements]
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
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
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        if (a.publishedDate !== b.publishedDate) {
          return b.publishedDate.localeCompare(a.publishedDate);
        }
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  }, [announcements, statusFilter, normalizedQuery]);

  const openCreateForm = () => {
    setEditingItem(null);
    setTitle('');
    setCategory('general');
    setPublishedDate(getLocalTodayIso());
    setAuthorName(currentUserName || 'ที่ทำการปกครองอำเภอปทุมรัตต์');
    setSummary('');
    setContent('');
    setImageDataUrl('');
    setAttachmentUrl('');
    setStatus('published');
    setIsPinned(false);
    setEditorOpen(true);
  };

  const openEditForm = (item: DistrictAnnouncementRecord) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category);
    setPublishedDate(item.publishedDate || getLocalTodayIso());
    setAuthorName(item.authorName || currentUserName || 'ที่ทำการปกครองอำเภอปทุมรัตต์');
    setSummary(item.summary || '');
    setContent(item.content);
    setImageDataUrl(item.imageDataUrl || '');
    setAttachmentUrl(item.attachmentUrl || '');
    setStatus(item.status);
    setIsPinned(Boolean(item.isPinned));
    setEditorOpen(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressImageToDataUrl(file, 960, 0.72);
      setImageDataUrl(compressed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพประกอบข่าวได้');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 180);
    const cleanContent = content.trim().slice(0, 4000);
    const cleanSummary = summary.trim().slice(0, 300);
    const cleanAuthor = (authorName.trim() || currentUserName || 'ที่ทำการปกครองอำเภอปทุมรัตต์').slice(
      0,
      120
    );
    const cleanUrl = attachmentUrl.trim().slice(0, 500);
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(publishedDate.trim())
      ? publishedDate.trim()
      : getLocalTodayIso();

    if (cleanTitle.length < 2) {
      onError('กรุณากรอกหัวข้อข่าวประชาสัมพันธ์อย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (cleanContent.length < 2) {
      onError('กรุณากรอกรายละเอียดเนื้อหาข่าวอย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (cleanUrl && !/^https?:\/\/.+/.test(cleanUrl)) {
      onError('ลิงก์เอกสารเพิ่มเติมต้องขึ้นต้นด้วย https:// หรือ http://');
      return;
    }

    const docId = editingItem
      ? editingItem.id
      : `news_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    setUpdatingId(docId);
    try {
      if (editingItem) {
        const updatePayload: Record<string, unknown> = {
          title: cleanTitle,
          category,
          content: cleanContent,
          summary: cleanSummary ? cleanSummary : deleteField(),
          imageDataUrl: imageDataUrl ? imageDataUrl : deleteField(),
          attachmentUrl: cleanUrl ? cleanUrl : deleteField(),
          isPinned,
          status,
          publishedDate: cleanDate,
          authorName: cleanAuthor,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'announcements', editingItem.id), updatePayload);
        onSuccess(`อัปเดตข่าว "${cleanTitle}" เรียบร้อยแล้ว`);
      } else {
        const createPayload: Record<string, unknown> = {
          title: cleanTitle,
          category,
          content: cleanContent,
          isPinned,
          status,
          publishedDate: cleanDate,
          authorUid: currentUserUid,
          authorName: cleanAuthor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanSummary) createPayload.summary = cleanSummary;
        if (imageDataUrl) createPayload.imageDataUrl = imageDataUrl;
        if (cleanUrl) createPayload.attachmentUrl = cleanUrl;

        await setDoc(doc(db, 'announcements', docId), createPayload);
        onSuccess(
          status === 'published'
            ? `เผยแพร่ข่าวประชาสัมพันธ์ "${cleanTitle}" ขึ้นหน้าแอปเรียบร้อยแล้ว`
            : `บันทึกฉบับร่าง "${cleanTitle}" เรียบร้อยแล้ว`
        );
      }

      setEditorOpen(false);
      setEditingItem(null);
    } catch (err) {
      onError('ไม่สามารถบันทึกข่าวประชาสัมพันธ์ได้ กรุณาตรวจสอบสิทธิ์ผู้ใช้งาน');
      handleFirestoreError(
        err,
        editingItem ? OperationType.UPDATE : OperationType.CREATE,
        `announcements/${docId}`
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleQuickTogglePin = async (item: DistrictAnnouncementRecord) => {
    setUpdatingId(item.id);
    try {
      await updateDoc(doc(db, 'announcements', item.id), {
        isPinned: !item.isPinned,
        updatedAt: serverTimestamp(),
      });
      onSuccess(
        !item.isPinned
          ? `ปักหมุดข่าว "${item.title}" ด้านบนสุดแล้ว`
          : `ยกเลิกปักหมุดข่าว "${item.title}" แล้ว`
      );
    } catch (err) {
      onError('ไม่สามารถเปลี่ยนสถานะปักหมุดได้');
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${item.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleQuickStatusChange = async (
    item: DistrictAnnouncementRecord,
    nextStatus: AnnouncementStatus
  ) => {
    setUpdatingId(item.id);
    try {
      await updateDoc(doc(db, 'announcements', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onSuccess(`เปลี่ยนสถานะข่าวเป็น "${ANNOUNCEMENT_STATUS_LABELS[nextStatus]}" เรียบร้อยแล้ว`);
    } catch (err) {
      onError('ไม่สามารถเปลี่ยนสถานะข่าวได้');
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${item.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteAnnouncement = async (item: DistrictAnnouncementRecord) => {
    setUpdatingId(item.id);
    try {
      await deleteDoc(doc(db, 'announcements', item.id));
      setConfirmDeleteId(null);
      onSuccess(`ลบข่าว "${item.title}" ออกจากระบบแล้ว`);
    } catch (err) {
      onError('ไม่สามารถลบข่าวได้');
      handleFirestoreError(err, OperationType.DELETE, `announcements/${item.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-blue-900" />
              <span>ระบบลงข่าวประชาสัมพันธ์อำเภอปทุมรัตต์</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              สร้าง แก้ไข ปักหมุด และเผยแพร่ประกาศข่าวสารให้ประชาชนเห็นได้ทันทีทั้งหน้าเข้าสู่ระบบ (ก่อนล็อกอิน) และหน้าหลักหลังเข้าสู่ระบบ
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ลงข่าวประชาสัมพันธ์ใหม่</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `ทั้งหมด (${counts.total})`],
              ['published', `เผยแพร่แล้ว (${counts.published})`],
              ['draft', `ฉบับร่าง (${counts.draft})`],
              ['archived', `เก็บเข้าคลัง (${counts.archived})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                statusFilter === key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Announcements List */}
        {filteredList.length === 0 ? (
          <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            <Newspaper className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-700">
                ยังไม่มีข่าวประชาสัมพันธ์ในหมวดนี้
              </p>
              <p className="text-xs text-slate-500">
                กดปุ่ม &ldquo;ลงข่าวประชาสัมพันธ์ใหม่&rdquo; เพื่อเริ่มประกาศข่าวสารให้ประชาชนทราบ
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredList.map((item) => {
              const catMeta = ANNOUNCEMENT_CATEGORY_META[item.category];
              const isBusy = updatingId === item.id;
              return (
                <article
                  key={item.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    item.isPinned
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row gap-4">
                    {item.imageDataUrl && (
                      <div className="sm:w-36 sm:h-28 w-full h-40 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                        <img
                          src={item.imageDataUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-md border font-semibold ${catMeta.badgeClass}`}
                        >
                          {catMeta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border font-semibold ${
                            item.status === 'published'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : item.status === 'draft'
                              ? 'bg-slate-100 text-slate-700 border-slate-300'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          }`}
                        >
                          {ANNOUNCEMENT_STATUS_LABELS[item.status]}
                        </span>
                        {item.isPinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-semibold">
                            <Pin className="w-3 h-3" />
                            <span>ปักหมุด</span>
                          </span>
                        )}
                        <span className="text-slate-500 tabular-nums ml-auto">
                          วันที่ประกาศ: {formatIsoToDayFirst(item.publishedDate)} · โดย {item.authorName}
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-slate-950 leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                        {item.summary || item.content}
                      </p>

                      {item.attachmentUrl && (
                        <a
                          href={item.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>เปิดลิงก์เอกสารแนบ</span>
                        </a>
                      )}

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditForm(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-900 bg-blue-900 text-white font-medium hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>แก้ไข</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickTogglePin(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                        >
                          {item.isPinned ? (
                            <>
                              <PinOff className="w-3.5 h-3.5" />
                              <span>เลิกปักหมุด</span>
                            </>
                          ) : (
                            <>
                              <Pin className="w-3.5 h-3.5 text-amber-600" />
                              <span>ปักหมุด</span>
                            </>
                          )}
                        </button>

                        {item.status !== 'published' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatusChange(item, 'published')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-600 bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>เผยแพร่ขึ้นหน้าแอป</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatusChange(item, 'archived')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>เก็บเข้าคลัง</span>
                          </button>
                        )}

                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteAnnouncement(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              ยืนยันลบข่าว
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 font-medium hover:bg-red-100 disabled:opacity-50 ml-auto cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบ</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit News Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="news-editor-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveAnnouncement}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 my-8 relative"
          >
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              aria-label="ปิดหน้าต่าง"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="border-b border-slate-100 pb-3 pr-10">
              <h3
                id="news-editor-title"
                className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2"
              >
                <Newspaper className="w-5 h-5 text-blue-900" />
                <span>
                  {editingItem ? 'แก้ไขข่าวประชาสัมพันธ์' : 'ลงข่าวประชาสัมพันธ์ใหม่'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ข่าวที่เลือกสถานะ &ldquo;เผยแพร่แล้ว&rdquo; จะแสดงในหน้าหลักและหน้าข่าวประชาสัมพันธ์ของประชาชนทันที
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="news-title-input"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  หัวข้อข่าว / ประกาศ <span className="text-rose-600">*</span>
                </label>
                <input
                  id="news-title-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น กำหนดการออกหน่วยอำเภอยิ้มเคลื่อนที่ ประจำเดือน..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="news-category-select"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    หมวดหมู่ข่าว
                  </label>
                  <select
                    id="news-category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  >
                    {(Object.keys(ANNOUNCEMENT_CATEGORY_META) as AnnouncementCategory[]).map(
                      (catKey) => (
                        <option key={catKey} value={catKey}>
                          {ANNOUNCEMENT_CATEGORY_META[catKey].label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="news-date-input"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    วันที่ประกาศ
                  </label>
                  <ThaiDateField
                    id="news-date-input"
                    required
                    value={publishedDate}
                    onChange={setPublishedDate}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="news-author-input"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    ผู้ประกาศ / กลุ่มงานเจ้าของเรื่อง
                  </label>
                  <input
                    id="news-author-input"
                    type="text"
                    required
                    maxLength={120}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="เช่น ที่ทำการปกครองอำเภอปทุมรัตต์"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="news-status-select"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    สถานะการเผยแพร่
                  </label>
                  <select
                    id="news-status-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AnnouncementStatus)}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  >
                    <option value="published">เผยแพร่ทันที (ประชาชนเห็นบนแอป)</option>
                    <option value="draft">บันทึกเป็นฉบับร่าง (ยังไม่แสดง)</option>
                    <option value="archived">เก็บเข้าคลังข่าวเก่า</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="news-summary-input"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  ข้อความเกริ่นนำ / สรุปย่อ (ไม่บังคับ)
                </label>
                <input
                  id="news-summary-input"
                  type="text"
                  maxLength={300}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="ข้อความสั้น ๆ สำหรับแสดงบนการ์ดข่าวหน้าหลัก..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div>
                <label
                  htmlFor="news-content-input"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  รายละเอียดเนื้อหาข่าว <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="news-content-input"
                  required
                  minLength={2}
                  maxLength={4000}
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="ระบุรายละเอียด วัน เวลา สถานที่ เงื่อนไข หรือสิ่งที่ประชาชนต้องเตรียม..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              {/* Image Upload */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  รูปภาพประกอบข่าว / โปสเตอร์ประชาสัมพันธ์ (ไม่บังคับ)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                    <ImageIcon className="w-4 h-4 text-blue-900" />
                    <span>
                      {processingImage ? 'กำลังย่อขนาดภาพ...' : 'เลือกรูปภาพประกอบ'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={processingImage}
                      onChange={handleImagePick}
                      className="sr-only"
                    />
                  </label>
                  {imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setImageDataUrl('')}
                      className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      ลบรูปภาพ
                    </button>
                  )}
                </div>
                {imageDataUrl && (
                  <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 max-h-48 bg-slate-100">
                    <img
                      src={imageDataUrl}
                      alt="ตัวอย่างภาพประกอบข่าว"
                      className="w-full max-h-48 object-contain"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="news-url-input"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  ลิงก์เอกสารประกาศ / เว็บไซต์อ้างอิง (ไม่บังคับ)
                </label>
                <input
                  id="news-url-input"
                  type="url"
                  maxLength={500}
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs font-semibold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>ปักหมุดข่าวสำคัญไว้ด้านบนสุด</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={processingImage || Boolean(updatingId)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{editingItem ? 'บันทึกการแก้ไข' : 'บันทึกข่าวประชาสัมพันธ์'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
