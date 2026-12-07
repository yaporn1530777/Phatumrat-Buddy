import React, { useState, useMemo, useEffect } from 'react';
import {
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Star,
  Volume2,
  VolumeX,
  Vibrate,
  BellRing,
  Bell,
  BellOff,
  XCircle,
  Ticket,
  Scale,
  IdCard,
  FileBadge,
  CalendarCheck,
  Footprints,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  runTransaction,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  BRANCH_OPTIONS,
  CIVIC_SERVICES,
  getBranchDisplayName,
  TIME_SLOTS,
} from '../data/amphoeCatalog';
import { db, handleFirestoreError, isPhoneCitizenEmail, OperationType } from '../firebase';
import { SmartQueueRecord } from '../types';
import { ThaiDateField, formatIsoToDayFirst } from './ThaiDateField';
import {
  formatCounterForThaiSpeech,
  formatTicketNumberForThaiSpeech,
  NotificationPermissionState,
} from '../utils/queueAlert';

export type QueueBookingMode = 'online' | 'walkin';

interface SmartQueueModuleProps {
  user: User | null;
  queues: SmartQueueRecord[];
  preselectedServiceId?: string;
  preselectedMode?: QueueBookingMode;
  preselectNonce?: number;
  onRequestSignIn: () => void;
  onSpeakText?: (text: string) => void;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  backgroundNotifyEnabled?: boolean;
  notifPermission?: NotificationPermissionState;
  onToggleSound?: () => void;
  onToggleVibration?: () => void;
  onToggleBackgroundNotify?: () => void;
  onTestAlert?: (targetQueue?: SmartQueueRecord) => void | Promise<void>;
}

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTomorrowLocalIso(): string {
  const tomorrow = new Date(Date.now() + 86400000);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const d = String(tomorrow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const WALKIN_TIME_SLOT = 'Walk-in (รับคิววันนี้)';

const STATUS_LABELS: Record<SmartQueueRecord['status'], string> = {
  waiting: 'รอเรียกคิว',
  pre_checked: 'ยืนยันคิวแล้ว',
  called: 'กำลังเรียกคิวของคุณ',
  serving: 'กำลังให้บริการที่เคาน์เตอร์',
  completed: 'เสร็จสิ้นภารกิจแล้ว',
  cancelled: 'ยกเลิกคิวแล้ว',
};

const ID_CARD_SUBGROUP = 'บัตรประจำตัวประชาชน';
const ID_CARD_COUNTERS: readonly string[] = ['ช่องหมายเลข 1'];
const DAMRONG_COUNTERS: readonly string[] = ['ช่องหมายเลข 2'];
const LICENSING_COUNTERS: readonly string[] = ['ช่องหมายเลข 7'];
type QueueDivisionMode = 'registration' | 'licensing' | 'damrongdhama';

function toQueueDivisionMode(divisionId?: string): QueueDivisionMode {
  if (divisionId === 'licensing') return 'licensing';
  if (divisionId === 'damrongdhama') return 'damrongdhama';
  return 'registration';
}

function extractCounterCode(counterLabel: string, fallbackPrefix: string): string {
  const digitsMatch = counterLabel.match(/\d+/);
  if (digitsMatch) {
    return digitsMatch[0];
  }
  const cleanPrefix = fallbackPrefix.replace(/[^a-zA-Z0-9]/g, '');
  return cleanPrefix || '1';
}

function formatCounterTicket(counterCode: string, seq: number): string {
  return `${counterCode}-${String(seq).padStart(3, '0')}`;
}

export const SmartQueueModule: React.FC<SmartQueueModuleProps> = ({
  user,
  queues,
  preselectedServiceId,
  preselectedMode,
  preselectNonce,
  onRequestSignIn,
  onSpeakText,
  soundEnabled = true,
  vibrationEnabled = true,
  backgroundNotifyEnabled = false,
  notifPermission = 'default',
  onToggleSound,
  onToggleVibration,
  onToggleBackgroundNotify,
  onTestAlert,
}) => {
  const [queueMode, setQueueMode] = useState<QueueBookingMode>(() => preselectedMode || 'online');
  const allQueueableServices = useMemo(
    () =>
      CIVIC_SERVICES.filter(
        (s) =>
          s.divisionId === 'registration' ||
          s.divisionId === 'licensing' ||
          s.divisionId === 'damrongdhama'
      ),
    []
  );

  const [queueDivision, setQueueDivision] = useState<QueueDivisionMode>(() => {
    const matched = allQueueableServices.find((s) => s.id === preselectedServiceId);
    return toQueueDivisionMode(matched?.divisionId);
  });

  const availableServices = useMemo(
    () => allQueueableServices.filter((s) => s.divisionId === queueDivision),
    [allQueueableServices, queueDivision]
  );

  const [selectedServiceId, setSelectedServiceId] = useState<string>(() => {
    const matched = allQueueableServices.find((s) => s.id === preselectedServiceId);
    if (matched) return matched.id;
    return (
      allQueueableServices.find((s) => s.divisionId === 'registration')?.id ||
      allQueueableServices[0].id
    );
  });

  const selectedService = useMemo(() => {
    return (
      availableServices.find((s) => s.id === selectedServiceId) || availableServices[0]
    );
  }, [selectedServiceId, availableServices]);

  const isIdCardService = selectedService.subGroup === ID_CARD_SUBGROUP;
  const isLicensingService = selectedService.divisionId === 'licensing';
  const isDamrongService = selectedService.divisionId === 'damrongdhama';
  const isDistrictOfficeOnly =
    isIdCardService ||
    isLicensingService ||
    isDamrongService ||
    Boolean(selectedService.districtOfficeOnly);

  const [branch, setBranch] = useState<SmartQueueRecord['branch']>('district_office');
  const [selectedCounter, setSelectedCounter] = useState<string>(() => {
    const initialSvc =
      allQueueableServices.find((s) => s.id === preselectedServiceId) ||
      allQueueableServices.find((s) => s.divisionId === 'registration') ||
      allQueueableServices[0];
    if (initialSvc.subGroup === ID_CARD_SUBGROUP) {
      return ID_CARD_COUNTERS[0];
    }
    if (initialSvc.divisionId === 'licensing') {
      return LICENSING_COUNTERS[0];
    }
    if (initialSvc.divisionId === 'damrongdhama') {
      return DAMRONG_COUNTERS[0];
    }
    const initialBranch = BRANCH_OPTIONS[0];
    const counters = initialBranch.allowedCounters;
    if (!counters || counters.length === 0) return '';
    const count = queues.filter(
      (q) => q.branch === initialBranch.id && q.status !== 'cancelled'
    ).length;
    return counters[count % counters.length];
  });

  const visibleBranches = useMemo(
    () =>
      isDistrictOfficeOnly
        ? BRANCH_OPTIONS.filter((b) => b.id === 'district_office')
        : BRANCH_OPTIONS,
    [isDistrictOfficeOnly]
  );

  const selectedBranch = useMemo(
    () => visibleBranches.find((b) => b.id === branch) || visibleBranches[0],
    [visibleBranches, branch]
  );

  const activeAllowedCounters = useMemo(
    () =>
      isIdCardService
        ? ID_CARD_COUNTERS
        : isLicensingService
        ? LICENSING_COUNTERS
        : isDamrongService
        ? DAMRONG_COUNTERS
        : selectedBranch.allowedCounters || [],
    [isIdCardService, isLicensingService, isDamrongService, selectedBranch]
  );

  const manualCounterSelectedRef = React.useRef(false);

  const syncServiceSelection = (nextServiceId: string) => {
    const matched =
      allQueueableServices.find((s) => s.id === nextServiceId) || allQueueableServices[0];
    const targetDivision = toQueueDivisionMode(matched.divisionId);
    setQueueDivision(targetDivision);
    setSelectedServiceId(matched.id);
    manualCounterSelectedRef.current = false;
    if (matched.subGroup === ID_CARD_SUBGROUP) {
      setBranch('district_office');
      setSelectedCounter(ID_CARD_COUNTERS[0]);
    } else if (matched.divisionId === 'licensing') {
      setBranch('district_office');
      setSelectedCounter(LICENSING_COUNTERS[0]);
    } else if (matched.divisionId === 'damrongdhama') {
      setBranch('district_office');
      setSelectedCounter(DAMRONG_COUNTERS[0]);
    } else {
      const nextBranchId = matched.districtOfficeOnly ? 'district_office' : branch;
      if (matched.districtOfficeOnly) {
        setBranch('district_office');
      }
      const target = BRANCH_OPTIONS.find((b) => b.id === nextBranchId) || BRANCH_OPTIONS[0];
      const counters = target.allowedCounters || [];
      if (counters.length > 0 && !counters.includes(selectedCounter)) {
        const count = queues.filter(
          (q) => q.branch === target.id && q.status !== 'cancelled'
        ).length;
        setSelectedCounter(counters[count % counters.length]);
      }
    }
  };

  const handleSwitchQueueDivision = (nextDiv: QueueDivisionMode) => {
    if (nextDiv === queueDivision) return;
    const firstService = allQueueableServices.find((s) => s.divisionId === nextDiv);
    if (firstService) {
      syncServiceSelection(firstService.id);
    }
  };

  useEffect(() => {
    if (preselectedMode) {
      setQueueMode(preselectedMode);
      if (preselectedMode === 'walkin') {
        setDate(getTodayLocalIso());
      } else {
        setDate((prev) => (prev <= getTodayLocalIso() ? getTomorrowLocalIso() : prev));
      }
      manualCounterSelectedRef.current = false;
    }
    if (preselectedServiceId) {
      const matched = allQueueableServices.find((s) => s.id === preselectedServiceId);
      if (matched) {
        syncServiceSelection(matched.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedServiceId, preselectedMode, preselectNonce, allQueueableServices]);

  const handleSelectBranch = (nextBranch: SmartQueueRecord['branch']) => {
    if (isDistrictOfficeOnly) {
      setBranch('district_office');
      if (isIdCardService) {
        setSelectedCounter(ID_CARD_COUNTERS[0]);
      } else if (isLicensingService) {
        setSelectedCounter(LICENSING_COUNTERS[0]);
      } else if (isDamrongService) {
        setSelectedCounter(DAMRONG_COUNTERS[0]);
      }
      return;
    }
    setBranch(nextBranch);
    manualCounterSelectedRef.current = false;
    const target = BRANCH_OPTIONS.find((b) => b.id === nextBranch);
    if (target?.allowedCounters && target.allowedCounters.length > 0) {
      const existingCount = queues.filter(
        (q) => q.branch === nextBranch && q.status !== 'cancelled'
      ).length;
      const autoCounter =
        target.allowedCounters[existingCount % target.allowedCounters.length];
      setSelectedCounter(autoCounter);
    } else {
      setSelectedCounter('');
    }
  };
  const [date, setDate] = useState<string>(() =>
    preselectedMode === 'walkin' ? getTodayLocalIso() : getTomorrowLocalIso()
  );
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[1]);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [counterLastSeq, setCounterLastSeq] = useState<Record<string, number>>({});
  const [counterSeqLoaded, setCounterSeqLoaded] = useState(false);

  const effectiveBookingDate = queueMode === 'walkin' ? getTodayLocalIso() : date;
  const effectiveTimeSlot = queueMode === 'walkin' ? WALKIN_TIME_SLOT : timeSlot;

  const handleSwitchQueueMode = (nextMode: QueueBookingMode) => {
    setQueueMode(nextMode);
    manualCounterSelectedRef.current = false;
    setErrorMsg(null);
    setFeedbackMsg(null);
    if (nextMode === 'walkin') {
      setDate(getTodayLocalIso());
    } else if (date <= getTodayLocalIso()) {
      setDate(getTomorrowLocalIso());
    }
  };

  // Rating modal/inline state
  const [ratingQueueId, setRatingQueueId] = useState<string | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  // Load current counter sequences for the selected branch & date so UI and auto-balancing stay accurate
  useEffect(() => {
    let cancelled = false;
    const effectiveBranch = isDistrictOfficeOnly ? 'district_office' : selectedBranch.id;

    if (!user || !effectiveBookingDate || activeAllowedCounters.length === 0) {
      setCounterLastSeq({});
      setCounterSeqLoaded(false);
      return;
    }

    const loadCounters = async () => {
      try {
        const entries = await Promise.all(
          activeAllowedCounters.map(async (counterLabel) => {
            const rawCode = extractCounterCode(counterLabel, selectedService.counterPrefix);
            const code = queueMode === 'walkin' ? `W${rawCode}` : rawCode;
            const key = `${effectiveBookingDate}__${effectiveBranch}__${code}`;
            const snap = await getDoc(doc(db, 'queue_counters', key));
            const seq = snap.exists() ? Number(snap.data()?.lastSeq || 0) : 0;
            return [counterLabel, Number.isFinite(seq) ? seq : 0] as const;
          })
        );
        if (cancelled) return;

        const nextMap: Record<string, number> = {};
        for (const [label, seq] of entries) {
          nextMap[label] = seq;
        }
        setCounterLastSeq(nextMap);
        setCounterSeqLoaded(true);

        if (!manualCounterSelectedRef.current && activeAllowedCounters.length > 1) {
          const leastBusy = activeAllowedCounters.reduce((best, candidate) =>
            (nextMap[candidate] ?? 0) < (nextMap[best] ?? 0) ? candidate : best
          );
          setSelectedCounter(leastBusy);
        }
      } catch (err) {
        if (!cancelled) {
          setCounterSeqLoaded(false);
          console.warn('Could not load queue counter preview:', err);
        }
      }
    };

    void loadCounters();
    return () => {
      cancelled = true;
    };
  }, [
    user,
    effectiveBookingDate,
    queueMode,
    isDistrictOfficeOnly,
    selectedBranch.id,
    activeAllowedCounters,
    selectedService.counterPrefix,
  ]);

  const handleBookQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequestSignIn();
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const effectiveBranch = isDistrictOfficeOnly ? 'district_office' : selectedBranch.id;
    const assignedCounter =
      activeAllowedCounters.length > 0
        ? (activeAllowedCounters.includes(selectedCounter)
            ? selectedCounter
            : activeAllowedCounters[0]
          ).slice(0, 20)
        : '';

    const rawCode = extractCounterCode(
      assignedCounter || '1',
      selectedService.counterPrefix
    );
    const counterCode = queueMode === 'walkin' ? `W${rawCode}` : rawCode;
    const counterKey = `${effectiveBookingDate}__${effectiveBranch}__${counterCode}`;

    try {
      const { ticketNumber, nextSeq } = await runTransaction(db, async (tx) => {
        const counterRef = doc(db, 'queue_counters', counterKey);
        const queueRef = doc(collection(db, 'queues'));

        const counterSnap = await tx.get(counterRef);
        const prevSeq = counterSnap.exists()
          ? Number(counterSnap.data()?.lastSeq || 0)
          : 0;
        const issuedSeq = prevSeq + 1;
        const issuedTicket = formatCounterTicket(counterCode, issuedSeq);

        if (!counterSnap.exists()) {
          tx.set(counterRef, {
            branch: effectiveBranch,
            counterCode,
            date: effectiveBookingDate,
            lastSeq: 1,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(counterRef, {
            lastSeq: issuedSeq,
            updatedAt: serverTimestamp(),
          });
        }

        const payload: Record<string, unknown> = {
          userId: user.uid,
          citizenName: (
            user.displayName ||
            (!isPhoneCitizenEmail(user.email) ? user.email : '') ||
            'ผู้รับบริการ'
          ).slice(0, 120),
          ticketNumber: issuedTicket,
          divisionId: selectedService.divisionId,
          serviceId: selectedService.id,
          serviceName: selectedService.name.slice(0, 160),
          branch: effectiveBranch,
          date: effectiveBookingDate,
          timeSlot: effectiveTimeSlot,
          status: 'waiting',
          preVerifyStatus: 'pending',
          rated: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (assignedCounter) {
          payload.counterNumber = assignedCounter;
        }

        tx.set(queueRef, payload);
        return { ticketNumber: issuedTicket, nextSeq: issuedSeq };
      });

      const updatedCounts = {
        ...counterLastSeq,
        ...(assignedCounter ? { [assignedCounter]: nextSeq } : {}),
      };
      setCounterLastSeq(updatedCounts);
      setCounterSeqLoaded(true);
      manualCounterSelectedRef.current = false;

      const counterSuffix = assignedCounter ? ` · ${assignedCounter}` : '';
      const modeLabel = queueMode === 'walkin' ? 'Walk in วันนี้' : 'จองคิวออนไลน์';
      const resolvedBranchName = getBranchDisplayName(
        selectedBranch.id,
        selectedService.divisionId
      );
      setFeedbackMsg(
        `${modeLabel}สำเร็จ! หมายเลขคิวของคุณคือ ${ticketNumber} (${resolvedBranchName}${counterSuffix})`
      );
      if (onSpeakText) {
        const spokenTicket = formatTicketNumberForThaiSpeech(ticketNumber);
        const spokenCounter = assignedCounter ? formatCounterForThaiSpeech(assignedCounter) : '';
        onSpeakText(
          `${modeLabel}สำเร็จ หมายเลขคิว ${spokenTicket} ${resolvedBranchName} ${spokenCounter} วันที่ ${formatIsoToDayFirst(effectiveBookingDate)}`
        );
      }
      if (activeAllowedCounters.length > 1) {
        const leastBusy = activeAllowedCounters.reduce((best, candidate) =>
          (updatedCounts[candidate] ?? 0) < (updatedCounts[best] ?? 0) ? candidate : best
        );
        setSelectedCounter(leastBusy);
      }
    } catch (err) {
      setErrorMsg('ไม่สามารถออกบัตรคิวได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.WRITE, `queues & queue_counters/${counterKey}`);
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
      setErrorMsg('ไม่สามารถยกเลิกคิวได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.UPDATE, `queues/${queue.id}`);
    }
  };

  const handleSubmitFeedback = async (queue: SmartQueueRecord) => {
    if (!user) return;
    setRatingSubmitting(true);
    setErrorMsg(null);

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
      await setDoc(doc(collection(db, 'feedback')), payload);
      await updateDoc(doc(db, 'queues', queue.id), {
        rated: true,
        updatedAt: serverTimestamp(),
      });
      setRatingQueueId(null);
      setRatingComment('');
      setFeedbackMsg(`ขอบคุณสำหรับคะแนนประเมินเคาน์เตอร์ (${ratingValue}/5 ดาว)`);
    } catch (err) {
      setErrorMsg('ไม่สามารถส่งผลประเมินได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'feedback');
    } finally {
      setRatingSubmitting(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Booking Form */}
        <form
          onSubmit={handleBookQueue}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <p className="text-xs font-medium text-blue-900">
                {queueDivision === 'damrongdhama'
                  ? 'ศูนย์ดำรงธรรมอำเภอปทุมรัตต์ (รับเรื่องร้องทุกข์ / ไกล่เกลี่ย / ปรึกษา)'
                  : queueDivision === 'licensing'
                  ? 'งานปกครองและการอนุญาตทางปกครอง (ป.3/ป.4 · โรงแรม · มูลนิธิ · เรี่ยไร)'
                  : 'งานทะเบียนและบัตรประจำตัวประชาชน'}
              </p>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-1">
                จองคิวอัจฉริยะ
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {queueDivision === 'damrongdhama'
                  ? 'จองคิวนัดหมายล่วงหน้าเพื่อยื่นเรื่องร้องเรียน-ร้องทุกข์ นัดไกล่เกลี่ยข้อพิพาท หรือขอรับคำปรึกษา ณ ที่ว่าการอำเภอปทุมรัตต์'
                  : queueDivision === 'licensing'
                  ? 'จองคิวล่วงหน้าเพื่อยื่นเอกสารตัวจริง ตรวจคุณสมบัติ และขอ/ต่ออายุใบอนุญาตทางปกครอง ณ ที่ว่าการอำเภอปทุมรัตต์'
                  : 'เฉพาะบริการงานทะเบียนราษฎร บัตรประชาชน ทะเบียนครอบครัว และคัดรับรองเอกสาร'}
              </p>
            </div>
            {onSpeakText && (
              <button
                type="button"
                onClick={() =>
                  onSpeakText(
                    `หน้าจองคิวอัจฉริยะ ${
                      queueDivision === 'damrongdhama'
                        ? 'ศูนย์ดำรงธรรมอำเภอปทุมรัตต์'
                        : queueDivision === 'licensing'
                        ? 'งานปกครองและการอนุญาตทางปกครอง'
                        : 'งานทะเบียนและบัตรประชาชน'
                    } กำลังเลือกบริการ ${selectedService.name} ใช้เวลาประมาณ ${selectedService.estimatedMinutes} นาที`
                  )
                }
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                ฟังคำแนะนำ
              </button>
            )}
          </div>

          {/* Booking Channel Selector: Separated Icons for Online Booking vs Walk-in */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-600 uppercase tracking-wide">
              เลือกรูปแบบการเข้ารับบริการ
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSwitchQueueMode('online')}
                aria-pressed={queueMode === 'online'}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                  queueMode === 'online'
                    ? 'border-rose-700 bg-rose-50/70 ring-2 ring-rose-700/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <CalendarCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">จองคิวออนไลน์</div>
                  <div className="text-[11px] text-slate-600 truncate">
                    นัดหมายวันและเวลาล่วงหน้า
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchQueueMode('walkin')}
                aria-pressed={queueMode === 'walkin'}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                  queueMode === 'walkin'
                    ? 'border-emerald-700 bg-emerald-50/70 ring-2 ring-emerald-700/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Footprints className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">Walk in</div>
                  <div className="text-[11px] text-slate-600 truncate">
                    รับบัตรคิวเข้าบริการวันนี้ทันที
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Division Switcher: Registration vs Licensing vs Damrongdhama */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => handleSwitchQueueDivision('registration')}
              aria-pressed={queueDivision === 'registration'}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                queueDivision === 'registration'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <IdCard className="w-4 h-4 shrink-0" />
              <span>งานทะเบียนและบัตรฯ</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchQueueDivision('licensing')}
              aria-pressed={queueDivision === 'licensing'}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                queueDivision === 'licensing'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <FileBadge className="w-4 h-4 shrink-0" />
              <span>ปกครองและอนุญาต</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchQueueDivision('damrongdhama')}
              aria-pressed={queueDivision === 'damrongdhama'}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                queueDivision === 'damrongdhama'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>ศูนย์ดำรงธรรมอำเภอ</span>
            </button>
          </div>

          {/* Step 1: Specific Service */}
          <div className="space-y-2">
            <label htmlFor="service-select" className="block text-sm font-medium text-slate-800">
              {queueDivision === 'damrongdhama'
                ? '1. เลือกประเภทบริการศูนย์ดำรงธรรมอำเภอ'
                : queueDivision === 'licensing'
                ? '1. เลือกประเภทบริการงานปกครองและการอนุญาต'
                : '1. เลือกประเภทบริการงานทะเบียนและบัตรฯ'}
            </label>
            <select
              id="service-select"
              value={selectedService.id}
              onChange={(e) => syncServiceSelection(e.target.value)}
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
            <div
              className={`grid gap-3 ${
                visibleBranches.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {visibleBranches.map((b) => {
                const isSelected = selectedBranch.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectBranch(b.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-blue-900 bg-blue-50/70 ring-2 ring-blue-900/20 shadow-xs'
                        : 'border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 font-semibold text-sm text-slate-900">
                        <span className="flex items-center gap-2">
                          <MapPin
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-blue-900' : 'text-slate-500'
                            }`}
                          />
                          <span>
                            {getBranchDisplayName(b.id, selectedService.divisionId)}
                          </span>
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-blue-900 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {b.address}
                      </p>
                    </div>
                    <p className="text-xs font-medium text-slate-700 mt-2 tabular-nums">
                      {b.hours}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeAllowedCounters.length > 0 && (
              <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/60 space-y-2.5">
                {activeAllowedCounters.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-blue-950">
                      ระบบเลือกช่องบริการให้อัตโนมัติ (
                      {activeAllowedCounters
                        .map((c, idx) => (idx === 0 ? c : c.replace('ช่องหมายเลข ', '')))
                        .join(' หรือ ')}
                      )
                    </span>
                    <span className="font-semibold text-blue-900 tabular-nums">
                      ช่องที่ระบบเลือก:{' '}
                      {activeAllowedCounters.includes(selectedCounter)
                        ? selectedCounter
                        : activeAllowedCounters[0]}
                    </span>
                  </div>
                )}
                <div
                  className={`grid gap-2 ${
                    activeAllowedCounters.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {activeAllowedCounters.map((counterLabel) => {
                    const currentActive = activeAllowedCounters.includes(selectedCounter)
                      ? selectedCounter
                      : activeAllowedCounters[0];
                    const activeCounter = currentActive === counterLabel;
                    const rawCode = extractCounterCode(counterLabel, selectedService.counterPrefix);
                    const code = queueMode === 'walkin' ? `W${rawCode}` : rawCode;
                    const nextTicketHint = counterSeqLoaded
                      ? `คิวถัดไป ${formatCounterTicket(code, (counterLastSeq[counterLabel] ?? 0) + 1)}`
                      : `เลขคิว ${code}-001 เป็นต้นไป`;
                    return (
                      <button
                        key={counterLabel}
                        type="button"
                        onClick={() => {
                          manualCounterSelectedRef.current = true;
                          setSelectedCounter(counterLabel);
                        }}
                        aria-pressed={activeCounter}
                        className={`min-h-[48px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                          activeCounter
                            ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {activeCounter && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          <span>{counterLabel}</span>
                        </span>
                        <span
                          className={`text-[11px] font-mono tabular-nums font-medium ${
                            activeCounter ? 'text-amber-200' : 'text-slate-500'
                          }`}
                        >
                          {nextTicketHint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Step 3 & 4: Date & Time */}
          {queueMode === 'walkin' ? (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-emerald-950 flex items-center gap-2">
                  <Footprints className="w-4 h-4 text-emerald-700" />
                  3. วันและเวลาเข้ารับบริการ Walk in
                </span>
                <span className="text-xs font-semibold text-emerald-900 tabular-nums">
                  วันนี้ ({formatIsoToDayFirst(effectiveBookingDate)})
                </span>
              </div>
              <p className="text-xs text-emerald-900/90 leading-relaxed">
                ระบบจะออกบัตรคิว Walk in สำหรับวันนี้ทันที (เวลาทำการ 08:30 - 16:30 น.) และแจ้งเตือนด้วยเสียง/ระบบสั่นเมื่อถึงคิวของคุณ
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="queue-date" className="block text-sm font-medium text-slate-800">
                  3. วันที่นัดหมาย
                </label>
                <ThaiDateField
                  id="queue-date"
                  required
                  value={date}
                  min={getTodayLocalIso()}
                  onChange={(nextDate) => {
                    manualCounterSelectedRef.current = false;
                    setDate(nextDate);
                  }}
                />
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
          )}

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
              className={`w-full py-3.5 px-6 text-white font-medium text-sm rounded-xl transition-colors disabled:opacity-60 cursor-pointer ${
                queueMode === 'walkin'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-blue-900 hover:bg-blue-800'
              }`}
            >
              {user
                ? submitting
                  ? 'กำลังออกบัตรคิว...'
                  : queueMode === 'walkin'
                  ? 'รับบัตรคิว Walk in ทันที'
                  : 'ยืนยันการจองคิวออนไลน์'
                : 'เข้าสู่ระบบ / ลงทะเบียน เพื่อจองคิว'}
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
                  แจ้งเตือนด้วยเสียงและระบบสั่นอัตโนมัติเมื่อเจ้าหน้าที่เรียกคิว
                </p>
              </div>
              <span className="text-sm font-mono tabular-nums font-semibold text-blue-900">
                {queues.filter((q) => q.status !== 'cancelled').length} รายการ
              </span>
            </div>

            {/* Sound, Vibration & Background OS Notification Controls */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {onToggleSound && (
                    <button
                      type="button"
                      onClick={onToggleSound}
                      aria-pressed={soundEnabled}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        soundEnabled
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                      <span>เสียงเรียกคิว: {soundEnabled ? 'เปิด' : 'ปิด'}</span>
                    </button>
                  )}
                  {onToggleVibration && (
                    <button
                      type="button"
                      onClick={onToggleVibration}
                      aria-pressed={vibrationEnabled}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        vibrationEnabled
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <Vibrate className="w-3.5 h-3.5" />
                      <span>ระบบสั่น: {vibrationEnabled ? 'เปิด' : 'ปิด'}</span>
                    </button>
                  )}
                  {onToggleBackgroundNotify && (
                    <button
                      type="button"
                      onClick={onToggleBackgroundNotify}
                      aria-pressed={backgroundNotifyEnabled}
                      disabled={notifPermission === 'unsupported'}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        backgroundNotifyEnabled && notifPermission === 'granted'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : notifPermission === 'denied'
                          ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {backgroundNotifyEnabled && notifPermission === 'granted' ? (
                        <Bell className="w-3.5 h-3.5" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5" />
                      )}
                      <span>
                        แจ้งเตือนเมื่อพับแอป:{' '}
                        {notifPermission === 'denied'
                          ? 'ถูกบล็อก'
                          : notifPermission === 'unsupported'
                          ? 'ไม่รองรับ'
                          : backgroundNotifyEnabled && notifPermission === 'granted'
                          ? 'เปิด'
                          : 'ปิด'}
                      </span>
                    </button>
                  )}
                </div>
                {onTestAlert && (
                  <button
                    type="button"
                    onClick={() => void onTestAlert()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>ทดสอบแจ้งเตือน</span>
                  </button>
                )}
              </div>

              {onToggleBackgroundNotify && (
                <p
                  className={`text-[11px] leading-relaxed ${
                    notifPermission === 'denied'
                      ? 'text-rose-700'
                      : backgroundNotifyEnabled && notifPermission === 'granted'
                      ? 'text-emerald-800'
                      : 'text-slate-600'
                  }`}
                >
                  {notifPermission === 'denied'
                    ? 'เบราว์เซอร์ปิดกั้นการแจ้งเตือนอยู่ กรุณาเปิดสิทธิ์ Notifications ในการตั้งค่าเว็บไซต์/เบราว์เซอร์ เพื่อให้เด้งแจ้งเตือนขณะพับแอป'
                    : notifPermission === 'unsupported'
                    ? 'อุปกรณ์/เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนนอกแอป (แนะนำติดตั้งลงหน้าจอโฮม หรือเปิดหน้านี้ค้างไว้ขณะรอคิว)'
                    : backgroundNotifyEnabled && notifPermission === 'granted'
                    ? 'พร้อมส่งการแจ้งเตือนขึ้นหน้าจอล็อก/แถบสถานะแม้พับแอปหรือสลับไปแอปอื่น (อย่าปัดปิดแอปทิ้งจาก Recent Apps)'
                    : 'กดเปิด "แจ้งเตือนเมื่อพับแอป" เพื่อรับแจ้งเตือนเด้งขึ้นหน้าจอมือถือแม้พับหน้าจอ'}
                </p>
              )}
            </div>

            {!user ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  กรุณาเข้าสู่ระบบหรือลงทะเบียนเพื่อดูบัตรคิวและการแจ้งเตือน Real-time
                </p>
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="px-4 py-2 bg-blue-900 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  เข้าสู่ระบบ / ลงทะเบียน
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
                  const isWalkIn =
                    q.timeSlot.startsWith('Walk-in') || q.ticketNumber.startsWith('W');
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
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span
                              className={`font-semibold ${
                                isWalkIn ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {isWalkIn ? 'Walk in' : 'จองคิวออนไลน์'}
                            </span>
                            <span aria-hidden="true">·</span>
                            {q.divisionId === 'damrongdhama' && (
                              <>
                                <span className="font-semibold text-amber-800">
                                  ศูนย์ดำรงธรรมอำเภอ
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {q.divisionId === 'licensing' && (
                              <>
                                <span className="font-semibold text-slate-800">
                                  ปกครองและใบอนุญาต
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="font-medium text-slate-700">
                              {getBranchDisplayName(q.branch, q.divisionId)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatIsoToDayFirst(q.date)}</span>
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

                      {/* Real-time status line */}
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
                        {q.officerNote && (
                          <p className="text-slate-700 bg-white border border-slate-200 rounded-md p-2 mt-1">
                            เจ้าหน้าที่: {q.officerNote}
                          </p>
                        )}
                      </div>

                      {/* Actions for waiting/called queues */}
                      {isCalled && onTestAlert && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onTestAlert(q)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 rounded-lg transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            ฟังเสียงเรียกคิวซ้ำ
                          </button>
                        </div>
                      )}

                      {isActive && (q.status === 'waiting' || q.status === 'pre_checked') && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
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
