import React, { useEffect, useMemo, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  LayoutDashboard,
  CalendarCheck,
  Layers,
  Star,
  Users,
  Search,
  Download,
  ArrowLeft,
  MapPin,
  Megaphone,
  Newspaper,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { getBranchDisplayName } from '../data/amphoeCatalog';
import {
  CounterFeedbackRecord,
  DamrongdhamaRecord,
  DisasterReportRecord,
  DistrictAnnouncementRecord,
  MobileUnitRecord,
  OfficeRequestRecord,
  OfficerPermissionKey,
  PermitRecord,
  SecurityTipRecord,
  SmartQueueRecord,
  StatusRequestRecord,
  UserProfileRecord,
} from '../types';
import { formatIsoToDayFirst } from './ThaiDateField';
import { OfficerDashboard } from './OfficerDashboard';
import { NewsAnnouncementsManager } from './NewsAnnouncementsManager';
import {
  PERMISSION_DEFINITIONS,
  UserPermissionsManager,
  WORK_GROUP_DEFINITIONS,
} from './UserPermissionsManager';

interface OfficerConsoleProps {
  queues: SmartQueueRecord[];
  permits: PermitRecord[];
  damrongCases: DamrongdhamaRecord[];
  disasters: DisasterReportRecord[];
  mobileUnits: MobileUnitRecord[];
  securityTips: SecurityTipRecord[];
  officeRequests: OfficeRequestRecord[];
  statusRequests: StatusRequestRecord[];
  feedbackList: CounterFeedbackRecord[];
  announcements: DistrictAnnouncementRecord[];
  usersList: UserProfileRecord[];
  currentUserUid: string;
  currentUserEmail: string;
  isSuperAdmin?: boolean;
  currentUserProfile?: UserProfileRecord | null;
  allowedPermissions?: OfficerPermissionKey[];
  initialTab?: AdminTab;
  initialTabNonce?: number;
  onBackToHome: () => void;
  onOpenQueueCaller?: () => void;
}

export type OfficerAdminTab = 'overview' | 'queues' | 'cases' | 'news' | 'tips' | 'feedback' | 'users';
type AdminTab = OfficerAdminTab;
type CaseSourceFilter =
  | 'all'
  | 'permits'
  | 'damrongdhama'
  | 'disasters'
  | 'mobile_units'
  | 'office_requests'
  | 'status_requests';

const QUEUE_STATUS_LABELS: Record<SmartQueueRecord['status'], string> = {
  waiting: 'รอรับบริการ',
  pre_checked: 'ยืนยันคิวแล้ว',
  called: 'เรียกคิวแล้ว',
  serving: 'กำลังให้บริการ',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิกแล้ว',
};

const PERMIT_STATUS_LABELS: Record<PermitRecord['status'], string> = {
  submitted: 'ยื่นคำขอแล้ว',
  document_check: 'ตรวจเอกสาร',
  field_inspection: 'ลงพื้นที่ตรวจสอบ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
};

const DAMRONG_STATUS_LABELS: Record<DamrongdhamaRecord['status'], string> = {
  received: 'รับเรื่องแล้ว',
  investigating: 'กำลังตรวจสอบข้อเท็จจริง',
  mediation_scheduled: 'นัดหมายไกล่เกลี่ย',
  resolved: 'ยุติเรื่องแล้ว',
};

const DISASTER_STATUS_LABELS: Record<DisasterReportRecord['status'], string> = {
  reported: 'แจ้งเหตุใหม่',
  verifying: 'กำลังสำรวจความเสียหาย',
  relief_dispatched: 'ส่งมอบความช่วยเหลือแล้ว',
  completed: 'ปิดเคสแล้ว',
};

const MOBILE_STATUS_LABELS: Record<MobileUnitRecord['status'], string> = {
  requested: 'ยื่นคำขอใหม่',
  scheduled: 'นัดหมายวันออกหน่วยแล้ว',
  dispatched: 'เจ้าหน้าที่กำลังเดินทาง',
  completed: 'ให้บริการถึงบ้านแล้ว',
};

const OFFICE_STATUS_LABELS: Record<OfficeRequestRecord['status'], string> = {
  submitted: 'รับคำขอแล้ว',
  in_review: 'กำลังพิจารณา',
  approved: 'อนุมัติแล้ว',
  completed: 'ดำเนินการเสร็จสิ้น',
  rejected: 'ไม่อนุมัติ',
};

const STATUS_REQ_LABELS: Record<StatusRequestRecord['status'], string> = {
  submitted: 'ยื่นคำขอแล้ว',
  reviewing: 'กำลังตรวจสอบ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
};

const TIP_STATUS_LABELS: Record<SecurityTipRecord['status'], string> = {
  received: 'รับแจ้งเบาะแสใหม่',
  forwarded_security: 'ส่งชุดปฏิบัติการพิเศษแล้ว',
  closed: 'ปิดแฟ้มตรวจสอบแล้ว',
};

const TIP_CATEGORY_LABELS: Record<SecurityTipRecord['tipCategory'], string> = {
  narcotics: 'ยาเสพติด',
  crime: 'อาชญากรรม',
  illegal_weapon: 'อาวุธผิดกฎหมาย',
  human_trafficking: 'การค้ามนุษย์',
};

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const OfficerConsole: React.FC<OfficerConsoleProps> = ({
  queues,
  permits,
  damrongCases,
  disasters,
  mobileUnits,
  securityTips,
  officeRequests,
  statusRequests,
  feedbackList,
  announcements,
  usersList,
  currentUserUid,
  currentUserEmail,
  isSuperAdmin = false,
  currentUserProfile = null,
  allowedPermissions = [],
  initialTab,
  initialTabNonce = 0,
  onBackToHome,
  onOpenQueueCaller,
}) => {
  const permSet = useMemo(
    () => new Set<OfficerPermissionKey>(allowedPermissions),
    [allowedPermissions]
  );
  const canOverview = isSuperAdmin || permSet.has('dashboard_view');
  const canQueues =
    isSuperAdmin || permSet.has('queue_caller') || permSet.has('pre_verify');
  const canCallQueue = isSuperAdmin || permSet.has('queue_caller');
  const canPreVerify = isSuperAdmin || permSet.has('pre_verify');
  const canCases = isSuperAdmin || permSet.has('case_management');
  const canNews =
    isSuperAdmin ||
    permSet.has('news_management') ||
    (currentUserProfile?.assignedDivisions || []).includes('district_office');
  const canTips = isSuperAdmin || permSet.has('security_tips');
  const canFeedback = isSuperAdmin || permSet.has('dashboard_view');
  const canUsers = isSuperAdmin;

  const [tab, setTab] = useState<AdminTab>(() =>
    initialTab &&
    ((initialTab === 'news' && canNews) ||
      (initialTab === 'queues' && canQueues) ||
      (initialTab === 'cases' && canCases) ||
      (initialTab === 'tips' && canTips) ||
      (initialTab === 'feedback' && canFeedback) ||
      (initialTab === 'users' && canUsers) ||
      (initialTab === 'overview' && canOverview))
      ? initialTab
      : canOverview
      ? 'overview'
      : canQueues
      ? 'queues'
      : canCases
      ? 'cases'
      : canNews
      ? 'news'
      : canTips
      ? 'tips'
      : canFeedback
      ? 'feedback'
      : 'users'
  );

  useEffect(() => {
    if (!initialTab || initialTabNonce <= 0) return;
    if (
      (initialTab === 'news' && canNews) ||
      (initialTab === 'queues' && canQueues) ||
      (initialTab === 'cases' && canCases) ||
      (initialTab === 'tips' && canTips) ||
      (initialTab === 'feedback' && canFeedback) ||
      (initialTab === 'users' && canUsers) ||
      (initialTab === 'overview' && canOverview)
    ) {
      setTab(initialTab);
    }
  }, [
    initialTab,
    initialTabNonce,
    canOverview,
    canQueues,
    canCases,
    canNews,
    canTips,
    canFeedback,
    canUsers,
  ]);
  const [searchTerm, setSearchTerm] = useState('');
  const [queueFilter, setQueueFilter] = useState<'all' | SmartQueueRecord['status']>('all');
  const [caseFilter, setCaseFilter] = useState<CaseSourceFilter>('all');
  const [tipFilter, setTipFilter] = useState<'all' | SecurityTipRecord['status']>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [counterDrafts, setCounterDrafts] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
  };

  const updateQueue = async (
    q: SmartQueueRecord,
    updates: Partial<Pick<SmartQueueRecord, 'status' | 'counterNumber' | 'officerNote'>>
  ) => {
    setUpdatingId(q.id);
    try {
      await updateDoc(doc(db, 'queues', q.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      showSuccess(`อัปเดตคิว ${q.ticketNumber} (${QUEUE_STATUS_LABELS[updates.status ?? q.status]}) เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMessage('ไม่สามารถอัปเดตคิวได้ กรุณาตรวจสอบสิทธิ์ผู้ดูแลระบบ');
      handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const updateCollectionStatus = async (
    collectionName: string,
    id: string,
    status: string,
    statusLabel: string,
    noteField?: { key: string; value: string }
  ) => {
    setUpdatingId(id);
    try {
      const payload: Record<string, unknown> = {
        status,
      };
      if (noteField && noteField.value.trim()) {
        payload[noteField.key] = noteField.value.trim().slice(0, 500);
      }
      await updateDoc(doc(db, collectionName, id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      showSuccess(`บันทึกสถานะ "${statusLabel}" เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMessage('ไม่สามารถอัปเดตสถานะรายการได้');
      handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingQueuesCount = useMemo(
    () => queues.filter((q) => ['waiting', 'pre_checked', 'called', 'serving'].includes(q.status)).length,
    [queues]
  );

  const pendingCasesCount = useMemo(() => {
    const p = permits.filter((x) => !['approved', 'rejected'].includes(x.status)).length;
    const d = damrongCases.filter((x) => x.status !== 'resolved').length;
    const dis = disasters.filter((x) => x.status !== 'completed').length;
    const m = mobileUnits.filter((x) => x.status !== 'completed').length;
    const o = officeRequests.filter((x) => !['completed', 'rejected'].includes(x.status)).length;
    const s = statusRequests.filter((x) => !['approved', 'rejected'].includes(x.status)).length;
    return p + d + dis + m + o + s;
  }, [permits, damrongCases, disasters, mobileUnits, officeRequests, statusRequests]);

  const totalCasesCount =
    permits.length +
    damrongCases.length +
    disasters.length +
    mobileUnits.length +
    officeRequests.length +
    statusRequests.length;

  const avgRating = useMemo(() => {
    if (feedbackList.length === 0) return null;
    const sum = feedbackList.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    return (sum / feedbackList.length).toFixed(2);
  }, [feedbackList]);

  const visibleTabs = useMemo(() => {
    const items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];
    if (canOverview) {
      items.push({ id: 'overview', label: 'Dashboard', icon: LayoutDashboard });
    }
    if (canQueues) {
      items.push({ id: 'queues', label: `คิว (${queues.length})`, icon: CalendarCheck });
    }
    if (canCases) {
      items.push({ id: 'cases', label: `คำขอ 5 กลุ่มงาน (${totalCasesCount})`, icon: Layers });
    }
    if (canNews) {
      items.push({ id: 'news', label: `ข่าวประชาสัมพันธ์ (${announcements.length})`, icon: Newspaper });
    }
    if (canTips) {
      items.push({ id: 'tips', label: `เบาะแส (${securityTips.length})`, icon: AlertCircle });
    }
    if (canFeedback) {
      items.push({ id: 'feedback', label: `ผลประเมิน (${feedbackList.length})`, icon: Star });
    }
    if (canUsers) {
      items.push({ id: 'users', label: `ผู้ใช้งาน (${usersList.length})`, icon: Users });
    }
    return items;
  }, [
    canOverview,
    canQueues,
    canCases,
    canNews,
    canTips,
    canFeedback,
    canUsers,
    queues.length,
    totalCasesCount,
    announcements.length,
    securityTips.length,
    feedbackList.length,
    usersList.length,
  ]);

  useEffect(() => {
    if (visibleTabs.length === 0) return;
    if (!visibleTabs.some((item) => item.id === tab)) {
      setTab(visibleTabs[0].id);
    }
  }, [visibleTabs, tab]);

  const officerRoleBadge = isSuperAdmin
    ? 'ผู้ดูแลระบบหลัก (Super Admin)'
    : currentUserProfile?.officerTier === 'lead'
    ? 'เจ้าหน้าที่ดูแลหลัก'
    : 'เจ้าหน้าที่ประจำงาน';

  const assignedDivisionLabels = useMemo(() => {
    const divs = currentUserProfile?.assignedDivisions || [];
    return divs
      .map((key) => WORK_GROUP_DEFINITIONS.find((g) => g.key === key)?.shortTitle || key)
      .filter(Boolean);
  }, [currentUserProfile]);

  const grantedPermLabels = useMemo(() => {
    if (isSuperAdmin) return ['ทุกสิทธิ์การจัดการระบบ'];
    return allowedPermissions.map(
      (key) => PERMISSION_DEFINITIONS.find((p) => p.key === key)?.label || key
    );
  }, [isSuperAdmin, allowedPermissions]);

  const counterStats = useMemo(() => {
    const grouped: Record<string, { count: number; sum: number }> = {};
    feedbackList.forEach((f) => {
      const key = f.counterNumber || 'ไม่ระบุเคาน์เตอร์';
      if (!grouped[key]) grouped[key] = { count: 0, sum: 0 };
      grouped[key].count += 1;
      grouped[key].sum += Number(f.rating) || 0;
    });
    return Object.entries(grouped).map(([counter, stat]) => ({
      counter,
      count: stat.count,
      avg: (stat.sum / stat.count).toFixed(2),
    }));
  }, [feedbackList]);

  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredQueues = useMemo(() => {
    return queues.filter((q) => {
      if (queueFilter !== 'all' && q.status !== queueFilter) return false;
      if (!normalizedQuery) return true;
      const branchName = getBranchDisplayName(q.branch, q.divisionId);
      return [q.ticketNumber, q.citizenName, q.serviceName, branchName, q.date, q.timeSlot]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [queues, queueFilter, normalizedQuery]);

  const filteredTips = useMemo(() => {
    return securityTips.filter((tip) => {
      if (tipFilter !== 'all' && tip.status !== tipFilter) return false;
      if (!normalizedQuery) return true;
      return [tip.trackingCode, tip.subdistrict, tip.locationDetail, tip.description]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [securityTips, tipFilter, normalizedQuery]);

  const filteredPermits = useMemo(
    () =>
      permits.filter(
        (p) =>
          (caseFilter === 'all' || caseFilter === 'permits') &&
          (!normalizedQuery ||
            [p.subjectTitle, p.applicantName, p.details].join(' ').toLowerCase().includes(normalizedQuery))
      ),
    [permits, caseFilter, normalizedQuery]
  );

  const filteredDamrong = useMemo(
    () =>
      damrongCases.filter(
        (c) =>
          (caseFilter === 'all' || caseFilter === 'damrongdhama') &&
          (!normalizedQuery ||
            [c.topic, c.reporterName, c.category, c.description]
              .join(' ')
              .toLowerCase()
              .includes(normalizedQuery))
      ),
    [damrongCases, caseFilter, normalizedQuery]
  );

  const filteredDisasters = useMemo(
    () =>
      disasters.filter(
        (d) =>
          (caseFilter === 'all' || caseFilter === 'disasters') &&
          (!normalizedQuery ||
            [d.subdistrict, d.villageNo, d.reporterName, d.description]
              .join(' ')
              .toLowerCase()
              .includes(normalizedQuery))
      ),
    [disasters, caseFilter, normalizedQuery]
  );

  const filteredMobileUnits = useMemo(
    () =>
      mobileUnits.filter(
        (m) =>
          (caseFilter === 'all' || caseFilter === 'mobile_units') &&
          (!normalizedQuery ||
            [m.patientName, m.subdistrict, m.serviceNeeded, m.phone]
              .join(' ')
              .toLowerCase()
              .includes(normalizedQuery))
      ),
    [mobileUnits, caseFilter, normalizedQuery]
  );

  const filteredOfficeRequests = useMemo(
    () =>
      officeRequests.filter(
        (o) =>
          (caseFilter === 'all' || caseFilter === 'office_requests') &&
          (!normalizedQuery ||
            [o.subject, o.applicantName, o.organizationName || '', o.details]
              .join(' ')
              .toLowerCase()
              .includes(normalizedQuery))
      ),
    [officeRequests, caseFilter, normalizedQuery]
  );

  const filteredStatusRequests = useMemo(
    () =>
      statusRequests.filter(
        (s) =>
          (caseFilter === 'all' || caseFilter === 'status_requests') &&
          (!normalizedQuery ||
            [s.applicantName, s.referenceNo || '', s.destinationProvince || '', s.reason]
              .join(' ')
              .toLowerCase()
              .includes(normalizedQuery))
      ),
    [statusRequests, caseFilter, normalizedQuery]
  );

  const handleExportQueuesCsv = () => {
    downloadCsv(
      `phatumrat-queues-${new Date().toISOString().slice(0, 10)}.csv`,
      ['เลขคิว', 'ชื่อผู้รับบริการ', 'บริการ', 'สถานที่ให้บริการ', 'วันที่', 'ช่วงเวลา', 'สถานะคิว', 'เคาน์เตอร์', 'หมายเหตุเจ้าหน้าที่'],
      filteredQueues.map((q) => [
        q.ticketNumber,
        q.citizenName,
        q.serviceName,
        getBranchDisplayName(q.branch, q.divisionId),
        q.date,
        q.timeSlot,
        QUEUE_STATUS_LABELS[q.status],
        q.counterNumber || '-',
        q.officerNote || '-',
      ])
    );
  };

  const handleExportCasesCsv = () => {
    const rows: Array<Array<unknown>> = [
      ...filteredPermits.map((p) => ['คำขออนุญาต', p.subjectTitle, p.applicantName, PERMIT_STATUS_LABELS[p.status], p.officerNote || '-']),
      ...filteredDamrong.map((c) => ['ศูนย์ดำรงธรรม', c.topic, c.reporterName, DAMRONG_STATUS_LABELS[c.status], c.timelineNote || '-']),
      ...filteredDisasters.map((d) => ['สาธารณภัย', `${d.subdistrict} ${d.villageNo}`, d.reporterName, DISASTER_STATUS_LABELS[d.status], d.officerNote || '-']),
      ...filteredMobileUnits.map((m) => ['หน่วยเคลื่อนที่', `${m.serviceNeeded} (${m.subdistrict})`, m.patientName, MOBILE_STATUS_LABELS[m.status], m.officerNote || '-']),
      ...filteredOfficeRequests.map((o) => ['สำนักงานอำเภอ', o.subject, o.applicantName, OFFICE_STATUS_LABELS[o.status], o.officerNote || '-']),
      ...filteredStatusRequests.map((s) => ['สถานะบุคคล', s.requestType, s.applicantName, STATUS_REQ_LABELS[s.status], s.officerNote || '-']),
    ];
    downloadCsv(
      `phatumrat-cases-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ประเภทงาน', 'หัวข้อ/พื้นที่', 'ผู้ยื่นเรื่อง', 'สถานะ', 'หมายเหตุเจ้าหน้าที่'],
      rows
    );
  };

  return (
    <section className="space-y-6">
      {/* Top Admin Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-950">{officerRoleBadge}</span>
              {currentUserProfile?.officerPosition && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">
                    {currentUserProfile.officerPosition}
                  </span>
                </>
              )}
              {currentUserProfile?.displayName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-800 truncate max-w-[200px]">
                    {currentUserProfile.displayName}
                  </span>
                </>
              )}
              {currentUserEmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{currentUserEmail}</span>
                </>
              )}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-blue-900 shrink-0" />
              <span>ระบบหลังบ้านอำเภอปทุมรัตต์ (Back-Office)</span>
            </h1>
            {!isSuperAdmin && (
              <p className="text-xs text-slate-600">
                {assignedDivisionLabels.length > 0 && (
                  <span>งานรับผิดชอบ: {assignedDivisionLabels.join(', ')} · </span>
                )}
                สิทธิ์ที่ได้รับ: {grantedPermLabels.join(', ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenQueueCaller && (
              <button
                type="button"
                onClick={onOpenQueueCaller}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>เปิดระบบเรียกคิวแยก</span>
              </button>
            )}
            {((tab === 'queues' && canQueues) || (tab === 'cases' && canCases)) && (
              <button
                type="button"
                onClick={tab === 'queues' ? handleExportQueuesCsv : handleExportCasesCsv}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ส่งออก CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้าประชาชน</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip (shown on management sub-tabs; Dashboard tab renders full analytics) */}
        {tab !== 'overview' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {canQueues && (
              <button
                type="button"
                onClick={() => setTab('queues')}
                className="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">คิวรอ/กำลังดำเนินการ</p>
                <p className="font-mono text-2xl font-bold text-blue-950 tabular-nums mt-1">
                  {pendingQueuesCount}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    / {queues.length}
                  </span>
                </p>
              </button>
            )}

            {canCases && (
              <button
                type="button"
                onClick={() => setTab('cases')}
                className="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">คำขอ 5 กลุ่มงานค้างตรวจ</p>
                <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
                  {pendingCasesCount}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    / {totalCasesCount}
                  </span>
                </p>
              </button>
            )}

            {canNews && (
              <button
                type="button"
                onClick={() => setTab('news')}
                className="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">ข่าวประชาสัมพันธ์</p>
                <p className="font-mono text-2xl font-bold text-cyan-800 tabular-nums mt-1">
                  {announcements.filter((a) => a.status === 'published').length}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    / {announcements.length}
                  </span>
                </p>
              </button>
            )}

            {canTips && (
              <button
                type="button"
                onClick={() => setTab('tips')}
                className="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">เบาะแสความมั่นคง</p>
                <p className="font-mono text-2xl font-bold text-red-700 tabular-nums mt-1">
                  {securityTips.filter((t) => t.status !== 'closed').length}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    / {securityTips.length}
                  </span>
                </p>
              </button>
            )}

            {canFeedback && (
              <button
                type="button"
                onClick={() => setTab('feedback')}
                className="text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">คะแนนพึงพอใจเฉลี่ย</p>
                <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                  {avgRating ?? '-'}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    ({feedbackList.length} รีวิว)
                  </span>
                </p>
              </button>
            )}

            {canUsers && (
              <button
                type="button"
                onClick={() => setTab('users')}
                className="col-span-2 sm:col-span-1 text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500">บัญชีผู้ใช้งาน</p>
                <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {usersList.length}
                  <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                    (เจ้าหน้าที่ {usersList.filter((u) => u.role === 'officer').length})
                  </span>
                </p>
              </button>
            )}
          </div>
        )}

        {/* Navigation Tabs + Global Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="เมนูระบบหลังบ้าน">
            {visibleTabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {tab !== 'overview' && tab !== 'feedback' && (
            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาชื่อ, ตำแหน่ง, กลุ่มงาน, เลขคิว, หัวข้อ..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: Executive Dashboard */}
      {tab === 'overview' && canOverview && (
        <OfficerDashboard
          queues={queues}
          permits={permits}
          damrongCases={damrongCases}
          disasters={disasters}
          mobileUnits={mobileUnits}
          securityTips={securityTips}
          officeRequests={officeRequests}
          statusRequests={statusRequests}
          feedbackList={feedbackList}
          usersList={usersList}
          onNavigateTab={(nextTab, nextCaseFilter) => {
            if (!visibleTabs.some((t) => t.id === nextTab)) return;
            if (nextCaseFilter) {
              setCaseFilter(nextCaseFilter);
            } else if (nextTab === 'cases') {
              setCaseFilter('all');
            }
            setTab(nextTab);
          }}
        />
      )}

      {/* TAB 2: Queues */}
      {tab === 'queues' && canQueues && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['waiting', 'รอรับบริการ'],
                ['called', 'เรียกคิวแล้ว'],
                ['completed', 'เสร็จสิ้น'],
                ['cancelled', 'ยกเลิก'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQueueFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  queueFilter === key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredQueues.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">ไม่พบรายการคิวตามเงื่อนไขที่เลือก</p>
          ) : (
            <div className="space-y-4">
              {filteredQueues.map((q) => {
                const isIdCardQueue =
                  q.serviceId?.startsWith('id_') ||
                  q.serviceName.includes('บัตรประชาชน') ||
                  q.serviceName.includes('บัตรประจำตัวประชาชน');
                const isLicensingQueue = q.divisionId === 'licensing';
                const isDamrongQueue = q.divisionId === 'damrongdhama';
                const isWalkInQueue =
                  q.timeSlot.startsWith('Walk-in') || q.ticketNumber.startsWith('W');
                const defaultCounter =
                  q.branch === 'municipality_pathumrat'
                    ? 'ช่องหมายเลข 5'
                    : isIdCardQueue
                    ? 'ช่องหมายเลข 1'
                    : isDamrongQueue
                    ? 'ช่องหมายเลข 2'
                    : isLicensingQueue
                    ? 'ช่องหมายเลข 7'
                    : 'ช่องหมายเลข 3';

                return (
                <div
                  key={q.id}
                  className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono font-bold text-blue-900 text-sm">
                          {q.ticketNumber}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={`font-semibold ${
                            isWalkInQueue ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isWalkInQueue ? 'Walk in' : 'จองคิวออนไลน์'}
                        </span>
                        {isDamrongQueue && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-semibold text-amber-800">ศูนย์ดำรงธรรม</span>
                          </>
                        )}
                        {isLicensingQueue && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-semibold text-slate-700">ปกครองและใบอนุญาต</span>
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        <span className="font-medium text-slate-800">{q.citizenName}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">
                          {formatIsoToDayFirst(q.date)} {q.timeSlot}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1">{q.serviceName}</h3>
                      <p className="text-xs text-blue-900 font-medium mt-0.5">
                        สถานที่: {getBranchDisplayName(q.branch, q.divisionId)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-xs space-y-0.5">
                      <p className="font-semibold text-slate-900">
                        สถานะ: {QUEUE_STATUS_LABELS[q.status]}
                      </p>
                      {q.counterNumber && (
                        <p className="text-blue-900 font-medium">{q.counterNumber}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={
                        counterDrafts[q.id] ??
                        q.counterNumber ??
                        defaultCounter
                      }
                      onChange={(e) =>
                        setCounterDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder={
                        q.branch === 'municipality_pathumrat'
                          ? 'ระบุช่องบริการ (เช่น ช่องหมายเลข 5 หรือ 6)'
                          : isIdCardQueue
                          ? 'ระบุช่องบริการ (ช่องหมายเลข 1)'
                          : isDamrongQueue
                          ? 'ระบุช่องบริการ (ช่องหมายเลข 2)'
                          : isLicensingQueue
                          ? 'ระบุช่องบริการ (ช่องหมายเลข 7)'
                          : 'ระบุช่องบริการ (เช่น ช่องหมายเลข 3 หรือ 4)'
                      }
                      className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="text"
                      value={noteDrafts[q.id] ?? q.officerNote ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="หมายเหตุถึงประชาชน..."
                      className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canCallQueue && (
                      <>
                        <button
                          type="button"
                          disabled={updatingId === q.id}
                          onClick={() =>
                            updateQueue(q, {
                              status: 'called',
                              counterNumber:
                                counterDrafts[q.id] ||
                                q.counterNumber ||
                                defaultCounter,
                            })
                          }
                          className="px-3 py-2 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          เรียกคิวเข้าเคาน์เตอร์
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === q.id}
                          onClick={() =>
                            updateQueue(q, {
                              status: 'completed',
                              counterNumber:
                                counterDrafts[q.id] ||
                                q.counterNumber ||
                                defaultCounter,
                            })
                          }
                          className="px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          ปิดงาน (ปลดล็อกประเมิน)
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === q.id}
                          onClick={() =>
                            updateQueue(q, {
                              status: 'cancelled',
                              officerNote: noteDrafts[q.id] || 'ยกเลิกโดยเจ้าหน้าที่',
                            })
                          }
                          className="px-3 py-2 bg-white border border-red-200 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          ยกเลิกคิว
                        </button>
                      </>
                    )}
                    {canPreVerify && (q.docPreviewDataUrl || q.uploadedDocSummary) && (
                      <>
                        <button
                          type="button"
                          disabled={updatingId === q.id}
                          onClick={async () => {
                            setUpdatingId(q.id);
                            try {
                              await updateDoc(doc(db, 'queues', q.id), {
                                preVerifyStatus: 'approved',
                                ...(noteDrafts[q.id]?.trim()
                                  ? { officerNote: noteDrafts[q.id].trim().slice(0, 500) }
                                  : {}),
                                updatedAt: serverTimestamp(),
                              });
                              showSuccess(`ตรวจเอกสารคิว ${q.ticketNumber} ผ่านแล้ว`);
                            } catch (err) {
                              setErrorMessage('ไม่สามารถบันทึกผลตรวจเอกสารได้');
                              handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
                            } finally {
                              setUpdatingId(null);
                            }
                          }}
                          className="px-3 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          ตรวจเอกสารผ่าน
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === q.id}
                          onClick={async () => {
                            setUpdatingId(q.id);
                            try {
                              await updateDoc(doc(db, 'queues', q.id), {
                                preVerifyStatus: 'needs_fix',
                                officerNote: (
                                  noteDrafts[q.id]?.trim() || 'กรุณาตรวจสอบหรืออัปโหลดเอกสารเพิ่มเติม'
                                ).slice(0, 500),
                                updatedAt: serverTimestamp(),
                              });
                              showSuccess(`แจ้งแก้ไขเอกสารคิว ${q.ticketNumber} แล้ว`);
                            } catch (err) {
                              setErrorMessage('ไม่สามารถบันทึกผลตรวจเอกสารได้');
                              handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
                            } finally {
                              setUpdatingId(null);
                            }
                          }}
                          className="px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium rounded-lg hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          แจ้งแก้ไขเอกสาร
                        </button>
                      </>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: All 5 Divisions & Citizen Requests */}
      {tab === 'cases' && canCases && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `ทั้งหมด (${totalCasesCount})`],
                ['permits', `ใบอนุญาต (${permits.length})`],
                ['damrongdhama', `ศูนย์ดำรงธรรม (${damrongCases.length})`],
                ['disasters', `สาธารณภัย (${disasters.length})`],
                ['mobile_units', `หน่วยเคลื่อนที่ (${mobileUnits.length})`],
                ['office_requests', `สำนักงานอำเภอ (${officeRequests.length})`],
                ['status_requests', `สถานะบุคคล (${statusRequests.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCaseFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  caseFilter === key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredPermits.length +
            filteredDamrong.length +
            filteredDisasters.length +
            filteredMobileUnits.length +
            filteredOfficeRequests.length +
            filteredStatusRequests.length ===
          0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              ยังไม่มีคำร้องในหมวดหมู่หรือคำค้นหาที่เลือก
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredPermits.map((p) => (
                <div key={p.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-blue-900">ใบอนุญาตทางปกครอง</span>
                    <span className="font-semibold text-slate-800">
                      {PERMIT_STATUS_LABELS[p.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{p.subjectTitle}</p>
                  <p className="text-slate-600">
                    ผู้ยื่น: {p.applicantName} · ประเภท: {p.requestType === 'new' ? 'ขอใหม่' : 'ต่ออายุ'}
                  </p>
                  <p className="text-slate-700 leading-relaxed">{p.details}</p>
                  <input
                    type="text"
                    value={noteDrafts[p.id] ?? p.officerNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="หมายเหตุเจ้าหน้าที่ถึงผู้ยื่นคำขอ..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['document_check', 'field_inspection', 'approved', 'rejected'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updatingId === p.id}
                          onClick={() =>
                            updateCollectionStatus(
                              'permits',
                              p.id,
                              st,
                              PERMIT_STATUS_LABELS[st],
                              noteDrafts[p.id] ? { key: 'officerNote', value: noteDrafts[p.id] } : undefined
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                            p.status === st
                              ? 'bg-blue-900 text-white border-blue-900'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {PERMIT_STATUS_LABELS[st]}
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}

              {filteredDamrong.map((c) => (
                <div key={c.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-amber-800">
                      ศูนย์ดำรงธรรม ({c.caseType === 'mediation' ? 'ไกล่เกลี่ย' : 'ร้องเรียน'})
                    </span>
                    <span className="font-semibold text-slate-800">
                      {DAMRONG_STATUS_LABELS[c.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{c.topic}</p>
                  <p className="text-slate-600">
                    ผู้แจ้ง: {c.reporterName} · หมวด: {c.category}
                  </p>
                  <p className="text-slate-700 leading-relaxed">{c.description}</p>
                  {typeof c.gpsLat === 'number' && typeof c.gpsLng === 'number' && (
                    <a
                      href={`https://maps.google.com/?q=${c.gpsLat},${c.gpsLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-900 font-medium hover:underline tabular-nums"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>
                        เปิดพิกัด GPS ({c.gpsLat.toFixed(5)}, {c.gpsLng.toFixed(5)})
                      </span>
                    </a>
                  )}
                  <input
                    type="text"
                    value={noteDrafts[c.id] ?? c.timelineNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="บันทึกความคืบหน้า / วันนัดไกล่เกลี่ย..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['investigating', 'mediation_scheduled', 'resolved'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === c.id}
                        onClick={() =>
                          updateCollectionStatus('damrongdhama', c.id, st, DAMRONG_STATUS_LABELS[st], {
                            key: 'timelineNote',
                            value:
                              noteDrafts[c.id] ||
                              `อัปเดตสถานะเป็น "${DAMRONG_STATUS_LABELS[st]}" โดยเจ้าหน้าที่อำเภอ`,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                          c.status === st
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {DAMRONG_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {filteredDisasters.map((d) => (
                <div key={d.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-rose-700">รายงานสาธารณภัย ({d.disasterType})</span>
                    <span className="font-semibold text-slate-800">
                      {DISASTER_STATUS_LABELS[d.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {d.subdistrict} {d.villageNo} · ผู้ประสบภัย {d.affectedMembers} คน
                  </p>
                  <p className="text-slate-600">ผู้แจ้ง: {d.reporterName}</p>
                  <p className="text-slate-700 leading-relaxed">{d.description}</p>
                  <input
                    type="text"
                    value={noteDrafts[d.id] ?? d.officerNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    placeholder="บันทึกการลงพื้นที่ / การส่งมอบถุงยังชีพ..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['verifying', 'relief_dispatched', 'completed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === d.id}
                        onClick={() =>
                          updateCollectionStatus(
                            'disasters',
                            d.id,
                            st,
                            DISASTER_STATUS_LABELS[st],
                            noteDrafts[d.id] ? { key: 'officerNote', value: noteDrafts[d.id] } : undefined
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                          d.status === st
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {DISASTER_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {filteredMobileUnits.map((m) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-teal-800">หน่วยบริการเคลื่อนที่ถึงบ้าน</span>
                    <span className="font-semibold text-slate-800">
                      {MOBILE_STATUS_LABELS[m.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {m.patientName} ({m.subdistrict})
                  </p>
                  <p className="text-slate-600 tabular-nums">
                    บริการ: {m.serviceNeeded} · นัดวันที่ {formatIsoToDayFirst(m.preferredDate)} · โทร {m.phone}
                  </p>
                  <p className="text-slate-700">{m.address}</p>
                  <input
                    type="text"
                    value={noteDrafts[m.id] ?? m.officerNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    placeholder="บันทึกวัน-เวลาออกหน่วย / เจ้าหน้าที่ผู้รับผิดชอบ..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['scheduled', 'dispatched', 'completed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === m.id}
                        onClick={() =>
                          updateCollectionStatus(
                            'mobile_units',
                            m.id,
                            st,
                            MOBILE_STATUS_LABELS[st],
                            noteDrafts[m.id] ? { key: 'officerNote', value: noteDrafts[m.id] } : undefined
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                          m.status === st
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {MOBILE_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {filteredOfficeRequests.map((req) => (
                <div key={req.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-violet-800">งานสำนักงานอำเภอ</span>
                    <span className="font-semibold text-slate-800">
                      {OFFICE_STATUS_LABELS[req.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{req.subject}</p>
                  <p className="text-slate-600 tabular-nums">
                    ผู้ยื่น: {req.applicantName}
                    {req.organizationName ? ` · ${req.organizationName}` : ''}
                    {req.targetDate ? ` · วันที่ ${formatIsoToDayFirst(req.targetDate)}` : ''}
                  </p>
                  <p className="text-slate-700 leading-relaxed">{req.details}</p>
                  <input
                    type="text"
                    value={noteDrafts[req.id] ?? req.officerNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))}
                    placeholder="บันทึกผลการพิจารณา / เลขหนังสือรับ..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['in_review', 'approved', 'completed', 'rejected'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === req.id}
                        onClick={() =>
                          updateCollectionStatus(
                            'office_requests',
                            req.id,
                            st,
                            OFFICE_STATUS_LABELS[st],
                            noteDrafts[req.id] ? { key: 'officerNote', value: noteDrafts[req.id] } : undefined
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                          req.status === st
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {OFFICE_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {filteredStatusRequests.map((sr) => (
                <div key={sr.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sky-800">งานสถานะบุคคล/ต่างด้าว</span>
                    <span className="font-semibold text-slate-800">
                      {STATUS_REQ_LABELS[sr.status]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{sr.applicantName}</p>
                  <p className="text-slate-600 tabular-nums">
                    ประเภท: {sr.requestType}
                    {sr.referenceNo ? ` · อ้างอิง ${sr.referenceNo}` : ''}
                    {sr.destinationProvince ? ` · ปลายทาง ${sr.destinationProvince}` : ''}
                  </p>
                  <p className="text-slate-700 leading-relaxed">{sr.reason}</p>
                  <input
                    type="text"
                    value={noteDrafts[sr.id] ?? sr.officerNote ?? ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [sr.id]: e.target.value }))}
                    placeholder="บันทึกเจ้าหน้าที่งานทะเบียนราษฎร..."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(['reviewing', 'approved', 'rejected'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingId === sr.id}
                        onClick={() =>
                          updateCollectionStatus(
                            'status_requests',
                            sr.id,
                            st,
                            STATUS_REQ_LABELS[st],
                            noteDrafts[sr.id] ? { key: 'officerNote', value: noteDrafts[sr.id] } : undefined
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer ${
                          sr.status === st
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {STATUS_REQ_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Security Tips */}
      {tab === 'tips' && canTips && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['received', 'รับแจ้งใหม่'],
                ['forwarded_security', 'ส่งชุดปฏิบัติการพิเศษแล้ว'],
                ['closed', 'ปิดแฟ้มแล้ว'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTipFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  tipFilter === key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredTips.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">ยังไม่มีเบาะแสเข้ามาในระบบ</p>
          ) : (
            <div className="space-y-3">
              {filteredTips.map((tip) => (
                <div
                  key={tip.id}
                  className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-red-800 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {tip.trackingCode} · {TIP_CATEGORY_LABELS[tip.tipCategory]} · {tip.subdistrict}
                      </span>
                    </span>
                    <span className="font-semibold text-slate-800">
                      {TIP_STATUS_LABELS[tip.status]}
                    </span>
                  </div>
                  <p className="text-slate-900 font-medium">จุดเกิดเหตุ: {tip.locationDetail}</p>
                  <p className="text-slate-700 leading-relaxed">{tip.description}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={updatingId === tip.id}
                      onClick={() =>
                        updateCollectionStatus(
                          'security_tips',
                          tip.id,
                          'forwarded_security',
                          TIP_STATUS_LABELS.forwarded_security
                        )
                      }
                      className="px-3 py-1.5 bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      ส่งชุดปฏิบัติการพิเศษ
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === tip.id}
                      onClick={() =>
                        updateCollectionStatus(
                          'security_tips',
                          tip.id,
                          'closed',
                          TIP_STATUS_LABELS.closed
                        )
                      }
                      className="px-3 py-1.5 bg-white border border-slate-300 text-slate-800 font-medium rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                    >
                      ปิดแฟ้มตรวจสอบแล้ว
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Counter Satisfaction Feedback */}
      {tab === 'feedback' && canFeedback && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                ผลประเมินความพึงพอใจรายเคาน์เตอร์บริการ
              </h2>
              <p className="text-xs text-slate-500">
                ข้อมูลจริงจากประชาชนผู้เข้ารับบริการหลังปิดงานคิว
              </p>
            </div>
          </div>

          {counterStats.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {counterStats.map((st) => (
                <div key={st.counter} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
                  <p className="text-xs text-slate-600">{st.counter}</p>
                  <p className="font-mono text-xl font-bold text-blue-950 tabular-nums mt-1">
                    {st.avg} / 5
                    <span className="text-xs font-sans font-normal text-slate-500 ml-2">
                      ({st.count} ครั้ง)
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}

          {feedbackList.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              ยังไม่มีการประเมินความพึงพอใจในระบบ
            </p>
          ) : (
            <div className="space-y-3">
              {feedbackList.map((fb) => (
                <div
                  key={fb.id}
                  className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">
                      {fb.counterNumber} · {fb.serviceName}
                    </p>
                    <p className="text-slate-700">
                      {fb.comment ? fb.comment : 'ไม่ได้ระบุข้อความเพิ่มเติม'}
                    </p>
                  </div>
                  <div className="font-mono text-sm font-bold text-amber-600 tabular-nums shrink-0">
                    {fb.rating} / 5 ดาว
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5.5: District News & Public Announcements */}
      {tab === 'news' && canNews && (
        <NewsAnnouncementsManager
          announcements={announcements}
          searchQuery={searchTerm}
          currentUserUid={currentUserUid}
          currentUserName={currentUserProfile?.displayName || currentUserEmail || 'เจ้าหน้าที่อำเภอ'}
          updatingId={updatingId}
          setUpdatingId={setUpdatingId}
          onSuccess={showSuccess}
          onError={(msg) => setErrorMessage(msg)}
        />
      )}

      {/* TAB 6: User Directory, Duty Roster & Role Permissions */}
      {tab === 'users' && canUsers && (
        <UserPermissionsManager
          usersList={usersList}
          searchQuery={searchTerm}
          currentUserUid={currentUserUid}
          currentUserEmail={currentUserEmail}
          updatingId={updatingId}
          setUpdatingId={setUpdatingId}
          onSuccess={showSuccess}
          onError={(msg) => setErrorMessage(msg)}
          onExportCsv={downloadCsv}
        />
      )}
    </section>
  );
};
