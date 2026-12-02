import React, { useState, useMemo, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Calendar,
  Clock,
  MapPin,
  Upload,
  CheckCircle2,
  FileCheck2,
  AlertCircle,
  Star,
  Volume2,
  XCircle,
  Ticket,
} from 'lucide-react';
import {
  BRANCH_OPTIONS,
  CIVIC_SERVICES,
  TIME_SLOTS,
} from '../data/amphoeCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SmartQueueRecord } from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface SmartQueueModuleProps {
  user: User | null;
  queues: SmartQueueRecord[];
  preselectedServiceId?: string;
  onRequestSignIn: () => void;
  onSpeakText?: (text: string) => void;
}

const STATUS_LABELS: Record<SmartQueueRecord['status'], string> = {
  waiting: 'รอตรวจเอกสาร / รอเรียกคิว',
  pre_checked: 'ตรวจเอกสารล่วงหน้าแล้ว',
  called: 'กำลังเรียกคิวของคุณ',
  serving: 'กำลังให้บริการที่เคาน์เตอร์',
  completed: 'เสร็จสิ้นภารกิจแล้ว',
  cancelled: 'ยกเลิกคิวแล้ว',
};

const PREVERIFY_LABELS: Record<SmartQueueRecord['preVerifyStatus'], string> = {
  pending: 'ยังไม่อัปโหลดเอกสาร',
  uploaded: 'อัปโหลดแล้ว · รอเจ้าหน้าที่ตรวจ',
  approved: 'เอกสารครบถ้วน ผ่านการตรวจสอบ',
  needs_fix: 'กรุณาอัปโหลดเอกสารเพิ่มเติม',
};

export const SmartQueueModule: React.FC<SmartQueueModuleProps> = ({
  user,
  queues,
  preselectedServiceId,
  onRequestSignIn,
  onSpeakText,
}) => {
  const availableServices = useMemo(
    () => CIVIC_SERVICES.filter((s) => s.divisionId === 'registration'),
    []
  );

  const [selectedServiceId, setSelectedServiceId] = useState<string>(() => {
    const matched = availableServices.find((s) => s.id === preselectedServiceId);
    return matched ? matched.id : availableServices[0].id;
  });

  useEffect(() => {
    if (preselectedServiceId) {
      const matched = availableServices.find((s) => s.id === preselectedServiceId);
      if (matched) {
        setSelectedServiceId(matched.id);
        setCheckedDocs([]);
      }
    }
  }, [preselectedServiceId, availableServices]);

  const branch = 'district_office' as const;
  const [date, setDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[1]);
  const [checkedDocs, setCheckedDocs] = useState<string[]>([]);
  const [docNote, setDocNote] = useState<string>('');
  const [docPreviewDataUrl, setDocPreviewDataUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Rating modal/inline state
  const [ratingQueueId, setRatingQueueId] = useState<string | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  // Upload docs to existing waiting queue
  const [uploadingQueueId, setUploadingQueueId] = useState<string | null>(null);

  const selectedService = useMemo(() => {
    return (
      availableServices.find((s) => s.id === selectedServiceId) || availableServices[0]
    );
  }, [selectedServiceId, availableServices]);

  const toggleDocCheck = (docLabel: string) => {
    setCheckedDocs((prev) =>
      prev.includes(docLabel) ? prev.filter((item) => item !== docLabel) : [...prev, docLabel]
    );
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetQueue?: SmartQueueRecord
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      if (targetQueue) {
        if (!user) return;
        setUploadingQueueId(targetQueue.id);
        const ref = doc(db, 'queues', targetQueue.id);
        try {
          await updateDoc(ref, {
            preVerifyStatus: 'uploaded',
            uploadedDocNames:
              targetQueue.uploadedDocNames && targetQueue.uploadedDocNames.length > 0
                ? targetQueue.uploadedDocNames
                : ['เอกสารแนบเพิ่มเติม'],
            uploadedDocSummary: (targetQueue.uploadedDocSummary || 'แนบภาพถ่ายเอกสารล่วงหน้า').slice(
              0,
              1500
            ),
            docPreviewDataUrl: compressed,
            updatedAt: serverTimestamp(),
          });
          setFeedbackMsg(`อัปโหลดเอกสารสำหรับคิว ${targetQueue.ticketNumber} เรียบร้อยแล้ว`);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `queues/${targetQueue.id}`);
        } finally {
          setUploadingQueueId(null);
        }
      } else {
        setDocPreviewDataUrl(compressed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    }
  };

  const handleBookQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestSignIn();
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const ref = doc(collection(db, 'queues'));
    const randomNum = Math.floor(100 + Math.random() * 900);
    const ticketNumber = `${selectedService.counterPrefix}${randomNum}`;
    const hasUploaded = Boolean(docPreviewDataUrl) || checkedDocs.length > 0;

    const payload: Record<string, unknown> = {
      userId: user.uid,
      citizenName: (user.displayName || user.email || 'ผู้รับบริการ').slice(0, 120),
      ticketNumber,
      divisionId: selectedService.divisionId,
      serviceId: selectedService.id,
      serviceName: selectedService.name.slice(0, 160),
      branch,
      date,
      timeSlot,
      status: 'waiting',
      preVerifyStatus: hasUploaded ? 'uploaded' : 'pending',
      uploadedDocNames: checkedDocs.slice(0, 10),
      uploadedDocSummary: (
        docNote.trim() ||
        (checkedDocs.length > 0
          ? `เตรียมเอกสารครบ ${checkedDocs.length}/${selectedService.requiredDocs.length} รายการ`
          : 'ยังไม่ได้แนบเอกสารล่วงหน้า')
      ).slice(0, 1500),
      rated: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (docPreviewDataUrl) {
      payload.docPreviewDataUrl = docPreviewDataUrl;
    }

    try {
      await setDoc(ref, payload);
      setFeedbackMsg(
        `จองคิวสำเร็จ! หมายเลขคิวของคุณคือ ${ticketNumber} (ที่ว่าการอำเภอปทุมรัตต์)`
      );
      if (onSpeakText) {
        onSpeakText(`จองคิวสำเร็จ หมายเลขคิว ${ticketNumber} วันที่ ${date} เวลา ${timeSlot}`);
      }
      setDocPreviewDataUrl('');
      setDocNote('');
      setCheckedDocs([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `queues/${ref.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelQueue = async (queue: SmartQueueRecord) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'queues', queue.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setFeedbackMsg(`ยกเลิกคิว ${queue.ticketNumber} แล้ว`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `queues/${queue.id}`);
    }
  };

  const handleSubmitFeedback = async (queue: SmartQueueRecord) => {
    if (!user) return;
    setRatingSubmitting(true);
    setErrorMsg(null);

    const feedbackRef = doc(collection(db, 'feedback'));
    const payload: Record<string, unknown> = {
      userId: user.uid,
      queueId: queue.id,
      counterNumber: (queue.counterNumber || 'เคาน์เตอร์ 1').slice(0, 20),
      serviceName: queue.serviceName.slice(0, 160),
      rating: ratingValue,
      createdAt: serverTimestamp(),
    };
    if (ratingComment.trim()) {
      payload.comment = ratingComment.trim().slice(0, 800);
    }

    try {
      await setDoc(feedbackRef, payload);
      await updateDoc(doc(db, 'queues', queue.id), {
        rated: true,
        updatedAt: serverTimestamp(),
      });
      setRatingQueueId(null);
      setRatingComment('');
      setFeedbackMsg(`ขอบคุณสำหรับคะแนนประเมินเคาน์เตอร์ (${ratingValue}/5 ดาว)`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `feedback/${feedbackRef.id}`);
    } finally {
      setRatingSubmitting(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Booking & Pre-Verification Form */}
        <form
          onSubmit={handleBookQueue}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <p className="text-xs font-medium text-blue-900">
                01. งานทะเบียนและบัตรประจำตัวประชาชน
              </p>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-1">
                จองคิวอัจฉริยะและตรวจเอกสารล่วงหน้า
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                เฉพาะบริการงานทะเบียนราษฎร บัตรประชาชน ทะเบียนครอบครัว และคัดรับรองเอกสาร
              </p>
            </div>
            {onSpeakText && (
              <button
                type="button"
                onClick={() =>
                  onSpeakText(
                    `หน้าจองคิวอัจฉริยะ งานทะเบียนและบัตรประชาชน กำลังเลือกบริการ ${selectedService.name} ใช้เวลาประมาณ ${selectedService.estimatedMinutes} นาที`
                  )
                }
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                ฟังคำแนะนำ
              </button>
            )}
          </div>

          {/* Step 1: Specific Registration & ID Service */}
          <div className="space-y-2">
            <label htmlFor="service-select" className="block text-sm font-medium text-slate-800">
              1. เลือกประเภทบริการงานทะเบียนและบัตรฯ
            </label>
            <select
              id="service-select"
              value={selectedService.id}
              onChange={(e) => {
                setSelectedServiceId(e.target.value);
                setCheckedDocs([]);
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              {availableServices.map((service) => (
                <option key={service.id} value={service.id}>
                  [{service.subGroup}] {service.name}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-1">
              <span>{selectedService.description}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-slate-700">
                ใช้เวลา ~{selectedService.estimatedMinutes} นาที
              </span>
              <span aria-hidden="true">·</span>
              <span>ค่าธรรมเนียม: {selectedService.feeText}</span>
            </div>
          </div>

          {/* Step 2: Location */}
          <div className="space-y-2.5">
            <label className="block text-sm font-medium text-slate-800">
              2. สถานที่ให้บริการ
            </label>
            {BRANCH_OPTIONS.map((b) => (
              <div
                key={b.id}
                className="text-left p-4 rounded-xl border border-blue-900 bg-blue-50/50"
              >
                <div className="flex items-center gap-2 font-medium text-sm text-slate-900">
                  <MapPin className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>{b.name}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5">{b.address}</p>
                <p className="text-xs text-slate-700 mt-1 tabular-nums">{b.hours}</p>
              </div>
            ))}
          </div>

          {/* Step 3 & 4: Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="queue-date" className="block text-sm font-medium text-slate-800">
                3. วันที่นัดหมาย
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  id="queue-date"
                  type="date"
                  required
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="queue-slot" className="block text-sm font-medium text-slate-800">
                4. ช่วงเวลา
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <select
                  id="queue-slot"
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 5: Pre-Verification Document Checklist & Photo Upload */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-blue-900" />
                ตรวจสอบเอกสารล่วงหน้า (Pre-Verification)
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                เตรียมแล้ว {checkedDocs.length}/{selectedService.requiredDocs.length} รายการ
              </span>
            </div>

            <div className="space-y-2">
              {selectedService.requiredDocs.map((reqDoc) => {
                const isChecked = checkedDocs.includes(reqDoc);
                return (
                  <label
                    key={reqDoc}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleDocCheck(reqDoc)}
                      className="mt-0.5 w-4 h-4 accent-blue-900 shrink-0"
                    />
                    <span className="text-sm text-slate-800 leading-snug">{reqDoc}</span>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  อัปโหลดภาพถ่ายเอกสารให้เจ้าหน้าที่ตรวจล่วงหน้า (ไม่บังคับ)
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-xl text-sm text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-blue-900" />
                  <span>{docPreviewDataUrl ? 'เปลี่ยนภาพถ่ายเอกสาร' : 'ถ่ายภาพ / เลือกไฟล์เอกสาร'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileChange(e)}
                    className="hidden"
                  />
                </label>
                {docPreviewDataUrl && (
                  <div className="mt-2 relative rounded-lg overflow-hidden border border-slate-200">
                    <img
                      src={docPreviewDataUrl}
                      alt="ตัวอย่างเอกสารที่อัปโหลด"
                      className="w-full h-32 object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="doc-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                  หมายเหตุถึงเจ้าหน้าที่ตรวจเอกสาร
                </label>
                <textarea
                  id="doc-note"
                  rows={3}
                  value={docNote}
                  onChange={(e) => setDocNote(e.target.value)}
                  placeholder="เช่น เจ้าบ้านมอบอำนาจ หรือมีใบแจ้งความแนบมาด้วย"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {feedbackMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 bg-blue-900 text-white font-medium text-sm rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {user
                ? submitting
                  ? 'กำลังออกบัตรคิว...'
                  : 'ยืนยันการจองคิวและส่งเอกสารตรวจล่วงหน้า'
                : 'เข้าสู่ระบบด้วยบัญชี Google เพื่อจองคิว'}
            </button>
          </div>
        </form>

        {/* Right: Real-time Queue Status & Counter Feedback */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-blue-900" />
                  คิวของคุณแบบ Real-time
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  อัปเดตสถานะการตรวจเอกสารและเสียงเรียกคิวอัตโนมัติ
                </p>
              </div>
              <span className="text-sm font-mono tabular-nums font-semibold text-blue-900">
                {queues.filter((q) => q.status !== 'cancelled').length} รายการ
              </span>
            </div>

            {!user ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  กรุณาเข้าสู่ระบบด้วยอีเมล Google เพื่อดูบัตรคิวและการแจ้งเตือน Real-time
                </p>
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="px-4 py-2 bg-blue-900 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  เข้าสู่ระบบ Google
                </button>
              </div>
            ) : queues.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">ยังไม่มีรายการจองคิว</p>
                <p className="text-xs text-slate-500">
                  เลือกบริการและช่วงเวลาทางซ้ายเพื่อรับบัตรคิวอัจฉริยะทันที
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {queues.map((q) => {
                  const isActive = ['waiting', 'pre_checked', 'called', 'serving'].includes(
                    q.status
                  );
                  const isCalled = q.status === 'called' || q.status === 'serving';
                  return (
                    <div
                      key={q.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        isCalled
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-slate-50/60 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span>ที่ว่าการอำเภอปทุมรัตต์</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{q.date}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{q.timeSlot}</span>
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 mt-1">
                            {q.serviceName}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block font-mono tabular-nums text-2xl font-bold text-blue-900">
                            {q.ticketNumber}
                          </span>
                          {q.counterNumber && (
                            <span className="text-xs font-medium text-amber-800">
                              {q.counterNumber}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Real-time status & pre-verify line */}
                      <div className="text-xs space-y-1 pt-2 border-t border-slate-200/80">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">สถานะคิว:</span>
                          <span
                            className={`font-medium ${
                              q.status === 'completed'
                                ? 'text-emerald-700'
                                : isCalled
                                ? 'text-amber-800 font-semibold'
                                : q.status === 'cancelled'
                                ? 'text-slate-400'
                                : 'text-blue-900'
                            }`}
                          >
                            {STATUS_LABELS[q.status]}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">ผลตรวจเอกสาร:</span>
                          <span
                            className={`font-medium ${
                              q.preVerifyStatus === 'approved'
                                ? 'text-emerald-700'
                                : q.preVerifyStatus === 'needs_fix'
                                ? 'text-red-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {PREVERIFY_LABELS[q.preVerifyStatus]}
                          </span>
                        </div>
                        {q.officerNote && (
                          <p className="text-slate-700 bg-white border border-slate-200 rounded-md p-2 mt-1">
                            เจ้าหน้าที่: {q.officerNote}
                          </p>
                        )}
                      </div>

                      {/* Actions for waiting/pre_checked */}
                      {isActive && (q.status === 'waiting' || q.status === 'pre_checked') && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingQueueId === q.id
                                ? 'กำลังอัปโหลด...'
                                : q.docPreviewDataUrl
                                ? 'อัปโหลดเอกสารใหม่'
                                : 'แนบภาพเอกสาร'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleFileChange(e, q)}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleCancelQueue(q)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            ยกเลิกคิว
                          </button>
                        </div>
                      )}

                      {/* Counter Satisfaction Rating immediately upon completion */}
                      {q.status === 'completed' && !q.rated && (
                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          {ratingQueueId === q.id ? (
                            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-800">
                                  ประเมินการให้บริการ ({q.counterNumber || 'เคาน์เตอร์บริการ'})
                                </span>
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onClick={() => setRatingValue(star)}
                                      className="p-1 cursor-pointer"
                                      aria-label={`ให้ ${star} ดาว`}
                                    >
                                      <Star
                                        className={`w-5 h-5 ${
                                          star <= ratingValue
                                            ? 'fill-amber-500 text-amber-500'
                                            : 'text-slate-300'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <input
                                type="text"
                                value={ratingComment}
                                onChange={(e) => setRatingComment(e.target.value)}
                                placeholder="ข้อเสนอแนะเพิ่มเติมเพื่อปรับปรุงบริการ..."
                                className="w-full px-3 py-1.5 border border-slate-300 rounded-md text-xs"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setRatingQueueId(null)}
                                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                                <button
                                  type="button"
                                  disabled={ratingSubmitting}
                                  onClick={() => handleSubmitFeedback(q)}
                                  className="px-3 py-1.5 text-xs font-medium bg-blue-900 text-white rounded-md hover:bg-blue-800 cursor-pointer"
                                >
                                  {ratingSubmitting ? 'กำลังส่ง...' : 'ส่งผลประเมิน'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRatingQueueId(q.id);
                                setRatingValue(5);
                              }}
                              className="w-full py-2 px-3 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5" />
                              ประเมินความพึงพอใจรายเคาน์เตอร์
                            </button>
                          )}
                        </div>
                      )}

                      {q.status === 'completed' && q.rated && (
                        <p className="text-xs text-emerald-700 font-medium pt-1">
                          ส่งแบบประเมินความพึงพอใจเรียบร้อยแล้ว
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
