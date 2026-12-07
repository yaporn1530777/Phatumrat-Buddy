import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  FileCheck2,
  LayoutDashboard,
  Megaphone,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getBranchDisplayName } from '../data/amphoeCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SmartQueueRecord, UserProfileRecord } from '../types';
import { triggerQueueCallAlert, unlockQueueAudio } from '../utils/queueAlert';
import { formatIsoToDayFirst } from './ThaiDateField';

interface QueueCallerConsoleProps {
  queues: SmartQueueRecord[];
  isSuperAdmin?: boolean;
  currentUserProfile?: UserProfileRecord | null;
  canOpenBackOffice?: boolean;
  onBackToHome: () => void;
  onOpenBackOffice: () => void;
}

interface CounterDeskConfig {
  id: string;
  label: string;
  shortDesc: string;
}

const COUNTER_DESKS: CounterDeskConfig[] = [
  { id: 'ช่องหมายเลข 1', label: 'ช่อง 1', shortDesc: 'บัตรประจำตัวประชาชน' },
  { id: 'ช่องหมายเลข 2', label: 'ช่อง 2', shortDesc: 'ศูนย์ดำรงธรรม' },
  { id: 'ช่องหมายเลข 3', label: 'ช่อง 3', shortDesc: 'ทะเบียนราษฎร 1' },
  { id: 'ช่องหมายเลข 4', label: 'ช่อง 4', shortDesc: 'ทะเบียนราษฎร 2' },
  { id: 'ช่องหมายเลข 5', label: 'ช่อง 5', shortDesc: 'เทศบาลฯ ปทุมรัตต์ 1' },
  { id: 'ช่องหมายเลข 6', label: 'ช่อง 6', shortDesc: 'เทศบาลฯ ปทุมรัตต์ 2' },
  { id: 'ช่องหมายเลข 7', label: 'ช่อง 7', shortDesc: 'ปกครอง-ใบอนุญาต' },
];

const QUEUE_STATUS_LABELS: Record<SmartQueueRecord['status'], string> = {
  waiting: 'รอเรียกคิว',
  pre_checked: 'ตรวจเอกสารล่วงหน้าแล้ว',
  called: 'กำลังเรียกเข้าเคาน์เตอร์',
  serving: 'กำลังให้บริการ',
  completed: 'เสร็จสิ้นแล้ว',
  cancelled: 'ยกเลิก/ข้ามคิว',
};

const PREVERIFY_LABELS: Record<SmartQueueRecord['preVerifyStatus'], string> = {
  pending: 'ยังไม่อัปโหลดเอกสาร',
  uploaded: 'ส่งเอกสารรอตรวจ',
  approved: 'เอกสารผ่านแล้ว',
  needs_fix: 'แจ้งแก้ไขเอกสาร',
};

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultCounterForQueue(q: SmartQueueRecord): string {
  const isIdCardQueue =
    q.serviceId?.startsWith('id_') ||
    q.serviceName.includes('บัตรประชาชน') ||
    q.serviceName.includes('บัตรประจำตัวประชาชน');
  if (q.branch === 'municipality_pathumrat') return 'ช่องหมายเลข 5';
  if (isIdCardQueue) return 'ช่องหมายเลข 1';
  if (q.divisionId === 'damrongdhama') return 'ช่องหมายเลข 2';
  if (q.divisionId === 'licensing') return 'ช่องหมายเลข 7';
  return 'ช่องหมายเลข 3';
}

function queueMatchesCounterDesk(q: SmartQueueRecord, deskId: string): boolean {
  const def = getDefaultCounterForQueue(q);
  if (deskId === 'ช่องหมายเลข 3' || deskId === 'ช่องหมายเลข 4') {
    return def === 'ช่องหมายเลข 3';
  }
  if (deskId === 'ช่องหมายเลข 5' || deskId === 'ช่องหมายเลข 6') {
    return def === 'ช่องหมายเลข 5';
  }
  return def === deskId;
}

function sortQueuesChronological(a: SmartQueueRecord, b: SmartQueueRecord): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const aWalkIn = a.timeSlot.startsWith('Walk-in') || a.ticketNumber.startsWith('W');
  const bWalkIn = b.timeSlot.startsWith('Walk-in') || b.ticketNumber.startsWith('W');
  if (aWalkIn !== bWalkIn) return aWalkIn ? -1 : 1;
  if (a.timeSlot !== b.timeSlot) return a.timeSlot.localeCompare(b.timeSlot);
  const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
  const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
  return ta - tb;
}

export const QueueCallerConsole: React.FC<QueueCallerConsoleProps> = ({
  queues,
  isSuperAdmin = false,
  currentUserProfile = null,
  canOpenBackOffice = true,
  onBackToHome,
  onOpenBackOffice,
}) => {
  const todayIso = getLocalTodayIso();
  const [selectedDesk, setSelectedDesk] = useState<string>('ช่องหมายเลข 1');
  const [dateScope, setDateScope] = useState<'today' | 'all'>('today');
  const [channelScope, setChannelScope] = useState<'all' | 'walkin' | 'online'>('all');
  const [deskOnlyFilter, setDeskOnlyFilter] = useState<boolean>(false);
  const [listTab, setListTab] = useState<'waiting' | 'active' | 'done'>('waiting');
  const [searchTerm, setSearchTerm] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [docModalQueue, setDocModalQueue] = useState<SmartQueueRecord | null>(null);
  const [docOfficerNote, setDocOfficerNote] = useState('');

  const dateFilteredQueues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return queues.filter((item) => {
      if (dateScope === 'today' && item.date !== todayIso) return false;
      const isWalkIn = item.timeSlot.startsWith('Walk-in') || item.ticketNumber.startsWith('W');
      if (channelScope === 'walkin' && !isWalkIn) return false;
      if (channelScope === 'online' && isWalkIn) return false;
      if (deskOnlyFilter && !queueMatchesCounterDesk(item, selectedDesk)) return false;
      if (q) {
        const branchName = getBranchDisplayName(item.branch, item.divisionId);
        const hay = [item.ticketNumber, item.citizenName, item.serviceName, branchName, item.counterNumber || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [queues, dateScope, todayIso, channelScope, deskOnlyFilter, selectedDesk, searchTerm]);

  const waitingQueues = useMemo(() => {
    return dateFilteredQueues
      .filter((q) => q.status === 'waiting' || q.status === 'pre_checked')
      .sort(sortQueuesChronological);
  }, [dateFilteredQueues]);

  const activeQueues = useMemo(() => {
    return dateFilteredQueues
      .filter((q) => q.status === 'called' || q.status === 'serving')
      .sort((a, b) => {
        const ta = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
  }, [dateFilteredQueues]);

  const doneQueues = useMemo(() => {
    return dateFilteredQueues.filter(
      (q) => q.status === 'completed' || q.status === 'cancelled'
    );
  }, [dateFilteredQueues]);

  // Active ticket specifically at the selected counter desk (fallback to latest active overall)
  const deskActiveQueue = useMemo(() => {
    const exact = activeQueues.find((q) => q.counterNumber === selectedDesk);
    return exact || activeQueues[0] || null;
  }, [activeQueues, selectedDesk]);

  // Best next ticket: prefer waiting queue matching selected desk first, else earliest overall
  const nextWaitingQueue = useMemo(() => {
    const matched = waitingQueues.find((q) => queueMatchesCounterDesk(q, selectedDesk));
    return matched || waitingQueues[0] || null;
  }, [waitingQueues, selectedDesk]);

  // Board mapping: active ticket per counter 1..7 (scoped to today or current filter)
  const counterBoard = useMemo(() => {
    return COUNTER_DESKS.map((desk) => {
      const current = queues.find(
        (q) =>
          (dateScope === 'all' || q.date === todayIso) &&
          (q.status === 'called' || q.status === 'serving') &&
          q.counterNumber === desk.id
      );
      const waitingForDesk = queues.filter(
        (q) =>
          (dateScope === 'all' || q.date === todayIso) &&
          (q.status === 'waiting' || q.status === 'pre_checked') &&
          queueMatchesCounterDesk(q, desk.id)
      ).length;
      return { ...desk, current, waitingForDesk };
    });
  }, [queues, dateScope, todayIso]);

  const announceQueueOnDesk = (ticketNumber: string, counterNumber: string, queue: SmartQueueRecord) => {
    if (!soundOn) return;
    void unlockQueueAudio();
    void triggerQueueCallAlert({
      ticketNumber,
      counterNumber,
      branchName: getBranchDisplayName(queue.branch, queue.divisionId),
      soundEnabled: true,
      vibrationEnabled: false,
      lang: 'th',
    });
  };

  const handleCallQueue = async (q: SmartQueueRecord, customCounter?: string) => {
    const targetCounter = (customCounter || selectedDesk || getDefaultCounterForQueue(q)).slice(0, 20);
    setUpdatingId(q.id);
    setErrorMessage(null);
    try {
      await updateDoc(doc(db, 'queues', q.id), {
        status: 'called',
        counterNumber: targetCounter,
        updatedAt: serverTimestamp(),
      });
      announceQueueOnDesk(q.ticketNumber, targetCounter, q);
      setStatusMessage(`เรียกคิว ${q.ticketNumber} (${q.citizenName}) เข้า ${targetCounter} แล้ว`);
    } catch (err) {
      setErrorMessage('ไม่สามารถเรียกคิวได้ กรุณาตรวจสอบสิทธิ์ผู้ดูแลระบบ');
      handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateQueueStatus = async (
    q: SmartQueueRecord,
    status: SmartQueueRecord['status'],
    note?: string
  ) => {
    setUpdatingId(q.id);
    setErrorMessage(null);
    try {
      const payload: Record<string, unknown> = {
        status,
        counterNumber: (q.counterNumber || selectedDesk || getDefaultCounterForQueue(q)).slice(0, 20),
        updatedAt: serverTimestamp(),
      };
      if (note && note.trim()) {
        payload.officerNote = note.trim().slice(0, 500);
      }
      await updateDoc(doc(db, 'queues', q.id), payload);
      setStatusMessage(`อัปเดตคิว ${q.ticketNumber} เป็น "${QUEUE_STATUS_LABELS[status]}" แล้ว`);
    } catch (err) {
      setErrorMessage('ไม่สามารถอัปเดตสถานะคิวได้');
      handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePreVerifyDecision = async (
    q: SmartQueueRecord,
    decision: 'approved' | 'needs_fix'
  ) => {
    setUpdatingId(q.id);
    setErrorMessage(null);
    try {
      const payload: Record<string, unknown> = {
        preVerifyStatus: decision,
        updatedAt: serverTimestamp(),
      };
      if (docOfficerNote.trim()) {
        payload.officerNote = docOfficerNote.trim().slice(0, 500);
      }
      await updateDoc(doc(db, 'queues', q.id), payload);
      setStatusMessage(
        decision === 'approved'
          ? `ตรวจเอกสารคิว ${q.ticketNumber} ผ่านแล้ว`
          : `แจ้งแก้ไขเอกสารคิว ${q.ticketNumber} แล้ว`
      );
      setDocModalQueue(null);
      setDocOfficerNote('');
    } catch (err) {
      setErrorMessage('ไม่สามารถบันทึกผลตรวจเอกสารได้');
      handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="space-y-5">
      {/* Top Fast-Control Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-blue-950">
              {isSuperAdmin
                ? 'ผู้ดูแลระบบหลัก (Super Admin) · เฉพาะเจ้าหน้าที่ผู้มีสิทธิ์เรียกคิว'
                : `${
                    currentUserProfile?.officerTier === 'lead'
                      ? 'เจ้าหน้าที่ดูแลหลัก'
                      : 'เจ้าหน้าที่ประจำงาน'
                  }${
                    currentUserProfile?.officerPosition
                      ? ` · ${currentUserProfile.officerPosition}`
                      : ''
                  }${
                    currentUserProfile?.displayName ? ` · ${currentUserProfile.displayName}` : ''
                  }`}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 flex items-center gap-2">
              <Megaphone className="w-6 h-6 text-blue-900 shrink-0" />
              <span>ระบบเรียกคิว (เคาน์เตอร์บริการ)</span>
            </h1>
            <p className="text-xs text-slate-500">
              จัดการเรียกคิว เริ่มให้บริการ และปิดงานแบบ 1-Click พร้อมเสียงประกาศเข้าเครื่องประชาชนแบบเรียลไทม์
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!soundOn) void unlockQueueAudio();
                setSoundOn((prev) => !prev);
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                soundOn
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-slate-50 text-slate-600 border-slate-300'
              }`}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{soundOn ? 'เสียงประกาศเคาน์เตอร์: เปิด' : 'เสียงประกาศ: ปิด'}</span>
            </button>

            {canOpenBackOffice && (
              <button
                type="button"
                onClick={onOpenBackOffice}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4 text-blue-900" />
                <span>ระบบหลังบ้าน / Dashboard</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>กลับหน้าหลัก</span>
            </button>
          </div>
        </div>

        {/* Counter Desk Selector (ช่อง 1 - 7) */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            เลือกช่องบริการประจำเคาน์เตอร์ของท่าน:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {counterBoard.map((desk) => {
              const isSelected = selectedDesk === desk.id;
              return (
                <button
                  key={desk.id}
                  type="button"
                  onClick={() => setSelectedDesk(desk.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{desk.label}</span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      รอ {desk.waitingForDesk}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] truncate mt-0.5 ${
                      isSelected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {desk.shortDesc}
                  </p>
                  <p
                    className={`font-mono text-xs font-bold tabular-nums mt-1 ${
                      isSelected
                        ? 'text-amber-300'
                        : desk.current
                        ? 'text-rose-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {desk.current ? desk.current.ticketNumber : 'ว่าง'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
          {errorMessage}
        </div>
      )}

      {/* Hero 2-Column Fast Action Desk */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Currently Calling / Serving */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="text-xs font-semibold text-rose-700 flex items-center gap-1.5">
              <BellRing className="w-4 h-4" />
              <span>กำลังเรียก / ให้บริการ ({selectedDesk})</span>
            </span>
            {deskActiveQueue && (
              <span className="text-xs font-semibold text-slate-700">
                {QUEUE_STATUS_LABELS[deskActiveQueue.status]}
              </span>
            )}
          </div>

          {deskActiveQueue ? (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <p className="font-mono text-4xl sm:text-5xl font-bold text-blue-950 tabular-nums tracking-tight">
                    {deskActiveQueue.ticketNumber}
                  </p>
                  <span className="text-sm font-semibold text-blue-900">
                    {deskActiveQueue.counterNumber || selectedDesk}
                  </span>
                </div>
                <p className="text-base font-semibold text-slate-900">
                  {deskActiveQueue.citizenName} · {deskActiveQueue.serviceName}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {getBranchDisplayName(deskActiveQueue.branch, deskActiveQueue.divisionId)} ·{' '}
                  {formatIsoToDayFirst(deskActiveQueue.date)} · {deskActiveQueue.timeSlot}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                <button
                  type="button"
                  disabled={updatingId === deskActiveQueue.id}
                  onClick={() => handleCallQueue(deskActiveQueue, deskActiveQueue.counterNumber || selectedDesk)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-600 text-white hover:bg-amber-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>เรียกซ้ำ</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === deskActiveQueue.id || deskActiveQueue.status === 'serving'}
                  onClick={() => handleUpdateQueueStatus(deskActiveQueue, 'serving')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-blue-900 text-white hover:bg-blue-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>กำลังบริการ</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === deskActiveQueue.id}
                  onClick={() => handleUpdateQueueStatus(deskActiveQueue, 'completed')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>ปิดงาน</span>
                </button>
                <button
                  type="button"
                  disabled={updatingId === deskActiveQueue.id}
                  onClick={() =>
                    handleUpdateQueueStatus(
                      deskActiveQueue,
                      'cancelled',
                      'ไม่มาแสดงตัวตามเวลาเรียก'
                    )
                  }
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>ข้ามคิว</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-1">
              <p className="text-sm font-medium text-slate-600">
                ยังไม่มีคิวที่กำลังเรียกหรือให้บริการในขณะนี้
              </p>
              <p className="text-xs text-slate-400">
                กดปุ่ม &ldquo;เรียกคิวถัดไปทันที&rdquo; ด้านขวาเพื่อเริ่มเรียกคิว
              </p>
            </div>
          )}
        </div>

        {/* Right: Next Ticket in Queue (1-Click Call Next) */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="text-xs font-semibold text-blue-900">
              คิวถัดไปที่รอเรียก ({waitingQueues.length} คิวรอ)
            </span>
            {nextWaitingQueue && (
              <span className="text-xs text-slate-500">
                {PREVERIFY_LABELS[nextWaitingQueue.preVerifyStatus]}
              </span>
            )}
          </div>

          {nextWaitingQueue ? (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <p className="font-mono text-4xl sm:text-5xl font-bold text-slate-900 tabular-nums tracking-tight">
                    {nextWaitingQueue.ticketNumber}
                  </p>
                  <span
                    className={`text-xs font-semibold ${
                      nextWaitingQueue.timeSlot.startsWith('Walk-in') ||
                      nextWaitingQueue.ticketNumber.startsWith('W')
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {nextWaitingQueue.timeSlot.startsWith('Walk-in') ||
                    nextWaitingQueue.ticketNumber.startsWith('W')
                      ? 'Walk in'
                      : 'จองคิวออนไลน์'}
                  </span>
                </div>
                <p className="text-base font-semibold text-slate-900">
                  {nextWaitingQueue.citizenName} · {nextWaitingQueue.serviceName}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {getBranchDisplayName(nextWaitingQueue.branch, nextWaitingQueue.divisionId)} ·{' '}
                  {formatIsoToDayFirst(nextWaitingQueue.date)} · {nextWaitingQueue.timeSlot}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={updatingId === nextWaitingQueue.id}
                  onClick={() => handleCallQueue(nextWaitingQueue, selectedDesk)}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-blue-900 text-white hover:bg-blue-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>
                    เรียกคิว {nextWaitingQueue.ticketNumber} เข้า {selectedDesk}
                  </span>
                </button>
                {(nextWaitingQueue.docPreviewDataUrl || nextWaitingQueue.uploadedDocSummary) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocModalQueue(nextWaitingQueue);
                      setDocOfficerNote(nextWaitingQueue.officerNote || '');
                    }}
                    className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4 text-blue-900" />
                    <span>ตรวจเอกสาร</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-8 text-center space-y-1">
              <p className="text-sm font-medium text-slate-600">
                ไม่มีคิวรอเรียกตามตัวกรองที่เลือก
              </p>
              {dateScope === 'today' && (
                <button
                  type="button"
                  onClick={() => setDateScope('all')}
                  className="mt-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-blue-900 hover:bg-slate-50 cursor-pointer"
                >
                  แสดงคิวทุกวัน
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Queue List & Fast Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['waiting', `รอเรียก (${waitingQueues.length})`],
                ['active', `กำลังเรียก/ให้บริการ (${activeQueues.length})`],
                ['done', `เสร็จสิ้น/ยกเลิก (${doneQueues.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setListTab(key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  listTab === key
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setDateScope('today')}
                className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                  dateScope === 'today' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={() => setDateScope('all')}
                className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                  dateScope === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                ทุกวัน
              </button>
            </div>

            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  ['all', 'ทุกช่องทาง'],
                  ['walkin', 'Walk-in'],
                  ['online', 'ออนไลน์'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannelScope(key)}
                  className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                    channelScope === key ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDeskOnlyFilter((p) => !p)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                deskOnlyFilter
                  ? 'bg-blue-50 text-blue-900 border-blue-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {deskOnlyFilter ? `เฉพาะ ${selectedDesk}` : 'แสดงงานทุกช่อง'}
            </button>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาเลขคิว / ชื่อ..."
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              />
            </div>
          </div>
        </div>

        {(() => {
          const rows =
            listTab === 'waiting'
              ? waitingQueues
              : listTab === 'active'
              ? activeQueues
              : doneQueues;

          if (rows.length === 0) {
            return (
              <p className="text-sm text-slate-500 py-8 text-center">
                ไม่พบรายการคิวในหมวดและตัวกรองนี้
              </p>
            );
          }

          return (
            <div className="divide-y divide-slate-100">
              {rows.map((q) => {
                const isWalkIn =
                  q.timeSlot.startsWith('Walk-in') || q.ticketNumber.startsWith('W');
                const branchName = getBranchDisplayName(q.branch, q.divisionId);
                const hasDocs = Boolean(q.docPreviewDataUrl || q.uploadedDocSummary);

                return (
                  <div
                    key={q.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono text-base font-bold text-blue-950 tabular-nums">
                          {q.ticketNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            isWalkIn ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isWalkIn ? 'Walk in' : 'จองคิวออนไลน์'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-900">{q.citizenName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatIsoToDayFirst(q.date)} {q.timeSlot}
                        </span>
                        {q.counterNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-blue-900">{q.counterNumber}</span>
                          </>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800">
                        {q.serviceName}{' '}
                        <span className="text-slate-500">({branchName})</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasDocs && (
                        <button
                          type="button"
                          onClick={() => {
                            setDocModalQueue(q);
                            setDocOfficerNote(q.officerNote || '');
                          }}
                          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5 text-blue-900" />
                          <span>
                            {q.preVerifyStatus === 'approved'
                              ? 'เอกสารผ่าน'
                              : q.preVerifyStatus === 'needs_fix'
                              ? 'ให้แก้ไข'
                              : 'ตรวจเอกสาร'}
                          </span>
                        </button>
                      )}

                      {(q.status === 'waiting' || q.status === 'pre_checked') && (
                        <>
                          <button
                            type="button"
                            disabled={updatingId === q.id}
                            onClick={() => handleCallQueue(q, selectedDesk)}
                            className="px-3.5 py-2 rounded-lg bg-blue-900 text-white hover:bg-blue-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Megaphone className="w-3.5 h-3.5" />
                            <span>เรียกเข้า {selectedDesk.replace('ช่องหมายเลข ', 'ช่อง ')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingId === q.id}
                            onClick={() =>
                              handleUpdateQueueStatus(q, 'cancelled', 'ยกเลิกโดยเจ้าหน้าที่')
                            }
                            className="px-3 py-2 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer disabled:opacity-50"
                          >
                            ยกเลิก
                          </button>
                        </>
                      )}

                      {(q.status === 'called' || q.status === 'serving') && (
                        <>
                          <button
                            type="button"
                            disabled={updatingId === q.id}
                            onClick={() => handleCallQueue(q, q.counterNumber || selectedDesk)}
                            className="px-3 py-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            เรียกซ้ำ
                          </button>
                          <button
                            type="button"
                            disabled={updatingId === q.id}
                            onClick={() => handleUpdateQueueStatus(q, 'completed')}
                            className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            ปิดงาน
                          </button>
                        </>
                      )}

                      {(q.status === 'completed' || q.status === 'cancelled') && (
                        <span className="text-xs font-semibold text-slate-600">
                          {QUEUE_STATUS_LABELS[q.status]}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Pre-Check Document Modal */}
      {docModalQueue && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ตรวจเอกสารล่วงหน้า"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ตรวจเอกสารคิว {docModalQueue.ticketNumber} · {docModalQueue.citizenName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{docModalQueue.serviceName}</p>
              </div>
              <button
                type="button"
                onClick={() => setDocModalQueue(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {docModalQueue.uploadedDocSummary && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">รายละเอียดเอกสารที่แนบ:</p>
                <p>{docModalQueue.uploadedDocSummary}</p>
              </div>
            )}

            {docModalQueue.docPreviewDataUrl && (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                <img
                  src={docModalQueue.docPreviewDataUrl}
                  alt="เอกสารที่ประชาชนแนบมา"
                  className="w-full max-h-72 object-contain"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หมายเหตุถึงประชาชน
              </label>
              <input
                type="text"
                value={docOfficerNote}
                onChange={(e) => setDocOfficerNote(e.target.value)}
                placeholder="เช่น เอกสารครบถ้วน / กรุณานำสำเนาทะเบียนบ้านฉบับจริงมาด้วย"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={updatingId === docModalQueue.id}
                onClick={() => handlePreVerifyDecision(docModalQueue, 'needs_fix')}
                className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
              >
                แจ้งแก้ไขเอกสาร
              </button>
              <button
                type="button"
                disabled={updatingId === docModalQueue.id}
                onClick={() => handlePreVerifyDecision(docModalQueue, 'approved')}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-semibold cursor-pointer"
              >
                เอกสารผ่านแล้ว
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
