import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  CheckCircle2,
  TrendingUp,
  MapPin,
  Download,
  ArrowRight,
  Users,
  Star,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { getBranchDisplayName, SUBDISTRICTS } from '../data/amphoeCatalog';
import {
  CounterFeedbackRecord,
  DamrongdhamaRecord,
  DisasterReportRecord,
  MobileUnitRecord,
  OfficeRequestRecord,
  PermitRecord,
  SecurityTipRecord,
  SmartQueueRecord,
  StatusRequestRecord,
  UserProfileRecord,
} from '../types';
import { formatIsoToDayFirst } from './ThaiDateField';

export type DashboardTargetTab = 'queues' | 'cases' | 'tips' | 'feedback' | 'users';
export type DashboardCaseFilter =
  | 'all'
  | 'permits'
  | 'damrongdhama'
  | 'disasters'
  | 'mobile_units'
  | 'office_requests'
  | 'status_requests';

type TimeRangeFilter = 'all' | 'today' | '7d' | '30d';

interface OfficerDashboardProps {
  queues: SmartQueueRecord[];
  permits: PermitRecord[];
  damrongCases: DamrongdhamaRecord[];
  disasters: DisasterReportRecord[];
  mobileUnits: MobileUnitRecord[];
  securityTips: SecurityTipRecord[];
  officeRequests: OfficeRequestRecord[];
  statusRequests: StatusRequestRecord[];
  feedbackList: CounterFeedbackRecord[];
  usersList: UserProfileRecord[];
  onNavigateTab: (tab: DashboardTargetTab, caseFilter?: DashboardCaseFilter) => void;
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRecordDateKey(ts?: Timestamp, fallbackIso?: string): string | null {
  if (ts && typeof ts.toDate === 'function') {
    return toLocalIsoDate(ts.toDate());
  }
  if (fallbackIso && /^\d{4}-\d{2}-\d{2}$/.test(fallbackIso)) {
    return fallbackIso;
  }
  return null;
}

function isWithinTimeRange(
  range: TimeRangeFilter,
  ts?: Timestamp,
  fallbackIso?: string
): boolean {
  if (range === 'all') return true;
  const key = getRecordDateKey(ts, fallbackIso);
  if (!key) return false;
  const todayStr = toLocalIsoDate(new Date());
  if (range === 'today') return key === todayStr;

  const daysBack = range === '7d' ? 6 : 29;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysBack);
  const cutoffStr = toLocalIsoDate(cutoff);
  return key >= cutoffStr && key <= todayStr;
}

function formatShortThaiDay(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

function downloadDashboardCsv(
  rows: Array<{ label: string; total: number; pending: number; done: number; other: number }>
) {
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['หมวดงานบริการ', 'ทั้งหมด', 'รอดำเนินการ', 'เสร็จสิ้น', 'ยกเลิก/ไม่ผ่าน'];
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => [r.label, r.total, r.pending, r.done, r.other].map(escape).join(',')),
  ].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `phatumrat-dashboard-summary-${toLocalIsoDate(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const OfficerDashboard: React.FC<OfficerDashboardProps> = ({
  queues,
  permits,
  damrongCases,
  disasters,
  mobileUnits,
  securityTips,
  officeRequests,
  statusRequests,
  feedbackList,
  usersList,
  onNavigateTab,
}) => {
  const [range, setRange] = useState<TimeRangeFilter>('all');

  const scoped = useMemo(() => {
    const q = queues.filter((item) => isWithinTimeRange(range, item.createdAt, item.date));
    const p = permits.filter((item) => isWithinTimeRange(range, item.createdAt));
    const d = damrongCases.filter((item) => isWithinTimeRange(range, item.createdAt));
    const dis = disasters.filter((item) => isWithinTimeRange(range, item.createdAt));
    const m = mobileUnits.filter((item) =>
      isWithinTimeRange(range, item.createdAt, item.preferredDate)
    );
    const off = officeRequests.filter((item) =>
      isWithinTimeRange(range, item.createdAt, item.targetDate)
    );
    const st = statusRequests.filter((item) => isWithinTimeRange(range, item.createdAt));
    const tips = securityTips.filter((item) => isWithinTimeRange(range, item.createdAt));
    const fb = feedbackList.filter((item) => isWithinTimeRange(range, item.createdAt));
    return { q, p, d, dis, m, off, st, tips, fb };
  }, [
    range,
    queues,
    permits,
    damrongCases,
    disasters,
    mobileUnits,
    officeRequests,
    statusRequests,
    securityTips,
    feedbackList,
  ]);

  const metrics = useMemo(() => {
    const queuePending = scoped.q.filter((x) =>
      ['waiting', 'pre_checked', 'called', 'serving'].includes(x.status)
    ).length;
    const queueDone = scoped.q.filter((x) => x.status === 'completed').length;
    const queueCancelled = scoped.q.filter((x) => x.status === 'cancelled').length;

    const permitPending = scoped.p.filter((x) => !['approved', 'rejected'].includes(x.status)).length;
    const permitDone = scoped.p.filter((x) => x.status === 'approved').length;
    const permitRejected = scoped.p.filter((x) => x.status === 'rejected').length;

    const damrongPending = scoped.d.filter((x) => x.status !== 'resolved').length;
    const damrongDone = scoped.d.filter((x) => x.status === 'resolved').length;

    const disasterPending = scoped.dis.filter((x) => x.status !== 'completed').length;
    const disasterDone = scoped.dis.filter((x) => x.status === 'completed').length;

    const mobilePending = scoped.m.filter((x) => x.status !== 'completed').length;
    const mobileDone = scoped.m.filter((x) => x.status === 'completed').length;

    const officePending = scoped.off.filter(
      (x) => !['completed', 'rejected'].includes(x.status)
    ).length;
    const officeDone = scoped.off.filter((x) => x.status === 'completed').length;
    const officeRejected = scoped.off.filter((x) => x.status === 'rejected').length;

    const statusPending = scoped.st.filter(
      (x) => !['approved', 'rejected'].includes(x.status)
    ).length;
    const statusDone = scoped.st.filter((x) => x.status === 'approved').length;
    const statusRejected = scoped.st.filter((x) => x.status === 'rejected').length;

    const tipPending = scoped.tips.filter((x) => x.status !== 'closed').length;
    const tipDone = scoped.tips.filter((x) => x.status === 'closed').length;

    const totalAll =
      scoped.q.length +
      scoped.p.length +
      scoped.d.length +
      scoped.dis.length +
      scoped.m.length +
      scoped.off.length +
      scoped.st.length +
      scoped.tips.length;

    const totalPending =
      queuePending +
      permitPending +
      damrongPending +
      disasterPending +
      mobilePending +
      officePending +
      statusPending +
      tipPending;

    const totalDone =
      queueDone +
      permitDone +
      damrongDone +
      disasterDone +
      mobileDone +
      officeDone +
      statusDone +
      tipDone;

    const completionRate = totalAll > 0 ? Math.round((totalDone / totalAll) * 100) : 0;

    const walkInCount = scoped.q.filter(
      (q) => q.timeSlot.startsWith('Walk-in') || q.ticketNumber.startsWith('W')
    ).length;
    const onlineCount = scoped.q.length - walkInCount;

    const avgRating =
      scoped.fb.length > 0
        ? (
            scoped.fb.reduce((acc, f) => acc + (Number(f.rating) || 0), 0) / scoped.fb.length
          ).toFixed(2)
        : null;

    const moduleRows: Array<{
      label: string;
      total: number;
      pending: number;
      done: number;
      other: number;
      targetTab: DashboardTargetTab;
      caseFilter?: DashboardCaseFilter;
    }> = [
      {
        label: 'คิวบริการ (ทะเบียน/บัตรฯ/ศูนย์ดำรงธรรม/ปกครอง)',
        total: scoped.q.length,
        pending: queuePending,
        done: queueDone,
        other: queueCancelled,
        targetTab: 'queues',
      },
      {
        label: 'คำขออนุญาตทางปกครอง (ป.3/ป.4/โรงแรม)',
        total: scoped.p.length,
        pending: permitPending,
        done: permitDone,
        other: permitRejected,
        targetTab: 'cases',
        caseFilter: 'permits',
      },
      {
        label: 'ศูนย์ดำรงธรรม (ร้องเรียน / ไกล่เกลี่ย)',
        total: scoped.d.length,
        pending: damrongPending,
        done: damrongDone,
        other: 0,
        targetTab: 'cases',
        caseFilter: 'damrongdhama',
      },
      {
        label: 'รายงานสาธารณภัย & บรรเทาทุกข์',
        total: scoped.dis.length,
        pending: disasterPending,
        done: disasterDone,
        other: 0,
        targetTab: 'cases',
        caseFilter: 'disasters',
      },
      {
        label: 'หน่วยบริการเคลื่อนที่ถึงบ้าน (ผู้ป่วยติดเตียง)',
        total: scoped.m.length,
        pending: mobilePending,
        done: mobileDone,
        other: 0,
        targetTab: 'cases',
        caseFilter: 'mobile_units',
      },
      {
        label: 'งานสำนักงานอำเภอ & จองหอประชุม',
        total: scoped.off.length,
        pending: officePending,
        done: officeDone,
        other: officeRejected,
        targetTab: 'cases',
        caseFilter: 'office_requests',
      },
      {
        label: 'งานสถานะบุคคล & บัตรประจำตัว',
        total: scoped.st.length,
        pending: statusPending,
        done: statusDone,
        other: statusRejected,
        targetTab: 'cases',
        caseFilter: 'status_requests',
      },
      {
        label: 'แจ้งเบาะแสความมั่นคง (ไม่ระบุตัวตน)',
        total: scoped.tips.length,
        pending: tipPending,
        done: tipDone,
        other: 0,
        targetTab: 'tips',
      },
    ];

    return {
      totalAll,
      totalPending,
      totalDone,
      completionRate,
      walkInCount,
      onlineCount,
      avgRating,
      moduleRows,
    };
  }, [scoped]);

  // 7-day trend chart (always last 7 calendar days up to today)
  const sevenDayTrend = useMemo(() => {
    const days: Array<{ iso: string; label: string; queues: number; cases: number }> = [];
    const map: Record<string, { queues: number; cases: number }> = {};

    for (let i = 6; i >= 0; i -= 1) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const iso = toLocalIsoDate(dt);
      map[iso] = { queues: 0, cases: 0 };
      days.push({ iso, label: formatShortThaiDay(iso), queues: 0, cases: 0 });
    }

    queues.forEach((q) => {
      const key = getRecordDateKey(q.createdAt, q.date);
      if (key && map[key]) map[key].queues += 1;
    });

    const allCasesDates: Array<string | null> = [
      ...permits.map((x) => getRecordDateKey(x.createdAt)),
      ...damrongCases.map((x) => getRecordDateKey(x.createdAt)),
      ...disasters.map((x) => getRecordDateKey(x.createdAt)),
      ...mobileUnits.map((x) => getRecordDateKey(x.createdAt, x.preferredDate)),
      ...officeRequests.map((x) => getRecordDateKey(x.createdAt, x.targetDate)),
      ...statusRequests.map((x) => getRecordDateKey(x.createdAt)),
      ...securityTips.map((x) => getRecordDateKey(x.createdAt)),
    ];

    allCasesDates.forEach((key) => {
      if (key && map[key]) map[key].cases += 1;
    });

    return days.map((d) => ({
      ...d,
      queues: map[d.iso].queues,
      cases: map[d.iso].cases,
      total: map[d.iso].queues + map[d.iso].cases,
    }));
  }, [
    queues,
    permits,
    damrongCases,
    disasters,
    mobileUnits,
    officeRequests,
    statusRequests,
    securityTips,
  ]);

  const maxDailyTotal = Math.max(1, ...sevenDayTrend.map((d) => d.total));

  // Branch & Pre-verify queue breakdown
  const branchBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; pending: number }>();
    scoped.q.forEach((q) => {
      const label = getBranchDisplayName(q.branch, q.divisionId);
      const existing = map.get(label) || { name: label, total: 0, pending: 0 };
      existing.total += 1;
      if (['waiting', 'pre_checked', 'called', 'serving'].includes(q.status)) {
        existing.pending += 1;
      }
      map.set(label, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [scoped.q]);

  const preVerifyStats = useMemo(() => {
    return {
      uploaded: scoped.q.filter((q) => q.preVerifyStatus === 'uploaded').length,
      approved: scoped.q.filter((q) => q.preVerifyStatus === 'approved').length,
      needsFix: scoped.q.filter((q) => q.preVerifyStatus === 'needs_fix').length,
    };
  }, [scoped.q]);

  // Subdistrict hotspots from disasters, mobileUnits, and securityTips
  const subdistrictHotspots = useMemo(() => {
    const counts: Record<string, number> = {};
    SUBDISTRICTS.forEach((s) => {
      counts[s] = 0;
    });
    const addSub = (sub?: string) => {
      if (!sub) return;
      counts[sub] = (counts[sub] || 0) + 1;
    };
    scoped.dis.forEach((d) => addSub(d.subdistrict));
    scoped.m.forEach((m) => addSub(m.subdistrict));
    scoped.tips.forEach((t) => addSub(t.subdistrict));

    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [scoped.dis, scoped.m, scoped.tips]);

  const maxHotspotCount = Math.max(1, ...subdistrictHotspots.map(([, c]) => c));

  // Urgent pending actions preview (top 5)
  const urgentPendingList = useMemo(() => {
    const items: Array<{
      id: string;
      category: string;
      title: string;
      subtitle: string;
      targetTab: DashboardTargetTab;
      caseFilter?: DashboardCaseFilter;
    }> = [];

    scoped.q
      .filter((q) => ['waiting', 'pre_checked', 'called'].includes(q.status))
      .slice(0, 2)
      .forEach((q) => {
        items.push({
          id: `q-${q.id}`,
          category: 'คิวรอรับบริการ',
          title: `${q.ticketNumber} · ${q.serviceName}`,
          subtitle: `${q.citizenName} (${formatIsoToDayFirst(q.date)} ${q.timeSlot})`,
          targetTab: 'queues',
        });
      });

    scoped.dis
      .filter((d) => d.status !== 'completed')
      .slice(0, 2)
      .forEach((d) => {
        items.push({
          id: `dis-${d.id}`,
          category: 'สาธารณภัย',
          title: `${d.subdistrict} ${d.villageNo}`,
          subtitle: `${d.reporterName} · ผู้ประสบภัย ${d.affectedMembers} คน`,
          targetTab: 'cases',
          caseFilter: 'disasters',
        });
      });

    scoped.m
      .filter((m) => m.status !== 'completed')
      .slice(0, 2)
      .forEach((m) => {
        items.push({
          id: `m-${m.id}`,
          category: 'หน่วยเคลื่อนที่',
          title: `${m.patientName} (${m.subdistrict})`,
          subtitle: `วันนัด ${formatIsoToDayFirst(m.preferredDate)} · ${m.serviceNeeded}`,
          targetTab: 'cases',
          caseFilter: 'mobile_units',
        });
      });

    scoped.d
      .filter((c) => c.status !== 'resolved')
      .slice(0, 2)
      .forEach((c) => {
        items.push({
          id: `dam-${c.id}`,
          category: 'ศูนย์ดำรงธรรม',
          title: c.topic,
          subtitle: `ผู้แจ้ง: ${c.reporterName}`,
          targetTab: 'cases',
          caseFilter: 'damrongdhama',
        });
      });

    return items.slice(0, 5);
  }, [scoped.q, scoped.dis, scoped.m, scoped.d]);

  const maxModuleTotal = Math.max(1, ...metrics.moduleRows.map((r) => r.total));

  return (
    <div className="space-y-6">
      {/* Dashboard Filter & Export Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-900 shrink-0" />
            <span>Dashboard วิเคราะห์ปริมาณงานและการให้บริการ</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ข้อมูลแบบเรียลไทม์จากระบบคิว คำร้อง 5 กลุ่มงาน และความพึงพอใจของประชาชน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['today', 'วันนี้'],
                ['7d', '7 วันล่าสุด'],
                ['30d', '30 วันล่าสุด'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  range === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => downloadDashboardCsv(metrics.moduleRows)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออกสรุป CSV</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ยอดรับเรื่องและจองคิว</span>
            <TrendingUp className="w-4 h-4 text-blue-900" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-950 tabular-nums">
            {metrics.totalAll}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">รายการ</span>
          </p>
          <p className="text-xs text-slate-600 tabular-nums">
            ดำเนินการแล้วเสร็จ {metrics.totalDone} รายการ ({metrics.completionRate}%)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>งานค้างรอดำเนินการ</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums">
            {metrics.totalPending}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">รายการ</span>
          </p>
          <p className="text-xs text-slate-600 tabular-nums">
            เอกสารรอตรวจล่วงหน้า {preVerifyStats.uploaded} คิว
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ช่องทางคิว (ออนไลน์ / Walk-in)</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-blue-950 tabular-nums">
            {metrics.onlineCount}
            <span className="text-slate-400 mx-1">/</span>
            <span className="text-emerald-700">{metrics.walkInCount}</span>
          </p>
          <p className="text-xs text-slate-600 tabular-nums">
            ผู้ใช้งานในระบบ {usersList.length} บัญชี (เจ้าหน้าที่{' '}
            {usersList.filter((u) => u.role === 'officer').length})
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>คะแนนความพึงพอใจเฉลี่ย</span>
            <Star className="w-4 h-4 text-amber-500" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
            {metrics.avgRating ?? '-'}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">/ 5.00</span>
          </p>
          <p className="text-xs text-slate-600 tabular-nums">
            จากแบบประเมินเคาน์เตอร์ {scoped.fb.length} รายการ
          </p>
        </div>
      </div>

      {/* Row 2: Two Analytical Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 7-Day Daily Volume Trend SVG Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                แนวโน้มปริมาณงานย้อนหลัง 7 วัน
              </h3>
              <p className="text-xs text-slate-500">
                จำนวนคิวบริการและคำร้อง/เหตุแจ้งรายวัน
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-900 inline-block" />
                คิว
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                คำร้อง/แจ้งเหตุ
              </span>
            </div>
          </div>

          <div className="w-full pt-2">
            <svg
              viewBox="0 0 360 175"
              className="w-full h-44 overflow-visible"
              role="img"
              aria-label="กราฟแนวโน้มปริมาณงานย้อนหลัง 7 วัน"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 135 - ratio * 110;
                return (
                  <line
                    key={ratio}
                    x1="12"
                    y1={y}
                    x2="348"
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                );
              })}

              {sevenDayTrend.map((day, idx) => {
                const colWidth = 336 / sevenDayTrend.length;
                const xCenter = 12 + colWidth * idx + colWidth / 2;
                const barWidth = 22;
                const totalHeight = (day.total / maxDailyTotal) * 110;
                const queueHeight = (day.queues / maxDailyTotal) * 110;
                const caseHeight = totalHeight - queueHeight;
                const yQueueTop = 135 - queueHeight;
                const yCaseTop = yQueueTop - caseHeight;

                return (
                  <g key={day.iso}>
                    {day.queues > 0 && (
                      <rect
                        x={xCenter - barWidth / 2}
                        y={yQueueTop}
                        width={barWidth}
                        height={Math.max(2, queueHeight)}
                        rx={day.cases === 0 ? 4 : 0}
                        fill="#1e3a8a"
                      />
                    )}
                    {day.cases > 0 && (
                      <rect
                        x={xCenter - barWidth / 2}
                        y={yCaseTop}
                        width={barWidth}
                        height={Math.max(2, caseHeight)}
                        rx={4}
                        fill="#f59e0b"
                      />
                    )}
                    {day.total === 0 && (
                      <rect
                        x={xCenter - barWidth / 2}
                        y={133}
                        width={barWidth}
                        height={2}
                        rx={1}
                        fill="#cbd5e1"
                      />
                    )}
                    <text
                      x={xCenter}
                      y={Math.max(14, yCaseTop - 6)}
                      textAnchor="middle"
                      className="fill-slate-700 text-[10px] font-mono font-semibold"
                    >
                      {day.total > 0 ? day.total : ''}
                    </text>
                    <text
                      x={xCenter}
                      y={155}
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-mono"
                    >
                      {day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: Workload Breakdown by Service Module */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สัดส่วนปริมาณงานแยกตามหมวดบริการ
              </h3>
              <p className="text-xs text-slate-500">
                แสดงสัดส่วนงานเสร็จสิ้น / รอดำเนินการ / ยกเลิก คลิกเพื่อเปิดจัดการหมวดนั้น
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                เสร็จสิ้น
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                รอดำเนินการ
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {metrics.moduleRows.map((row) => {
              const barScale = (row.total / maxModuleTotal) * 100;
              const donePct = row.total > 0 ? (row.done / row.total) * barScale : 0;
              const pendingPct = row.total > 0 ? (row.pending / row.total) * barScale : 0;
              const otherPct = row.total > 0 ? (row.other / row.total) * barScale : 0;

              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => onNavigateTab(row.targetTab, row.caseFilter)}
                  className="w-full text-left group space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 group-hover:text-blue-900 truncate">
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 shrink-0">
                      {row.total} รายการ{' '}
                      <span className="text-amber-700 font-semibold">(รอ {row.pending})</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                    {donePct > 0 && (
                      <div
                        className="h-full bg-emerald-600"
                        style={{ width: `${donePct}%` }}
                      />
                    )}
                    {pendingPct > 0 && (
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${pendingPct}%` }}
                      />
                    )}
                    {otherPct > 0 && (
                      <div
                        className="h-full bg-slate-400"
                        style={{ width: `${otherPct}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Branch Breakdown & Urgent Pending + Subdistrict Hotspots */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Service Branches & Pre-Check Queue Health */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              จุดให้บริการ & สถานะตรวจเอกสารล่วงหน้า
            </h3>
            <p className="text-xs text-slate-500">
              แยกตามสำนักทะเบียนอำเภอ สำนักทะเบียนท้องถิ่น และที่ว่าการอำเภอ
            </p>
          </div>

          {branchBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              ยังไม่มีข้อมูลคิวในช่วงเวลาที่เลือก
            </p>
          ) : (
            <div className="space-y-2.5">
              {branchBreakdown.map((b) => (
                <div
                  key={b.name}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{b.name}</p>
                    <p className="text-slate-500 tabular-nums mt-0.5">
                      รอรับบริการ {b.pending} คิว
                    </p>
                  </div>
                  <span className="font-mono text-base font-bold text-blue-950 tabular-nums shrink-0">
                    {b.total}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100">
              <p className="text-slate-600">รอตรวจเอกสาร</p>
              <p className="font-mono text-lg font-bold text-blue-900 tabular-nums mt-0.5">
                {preVerifyStats.uploaded}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <p className="text-slate-600">เอกสารผ่าน</p>
              <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                {preVerifyStats.approved}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-100">
              <p className="text-slate-600">ให้แก้ไขเพิ่ม</p>
              <p className="font-mono text-lg font-bold text-amber-700 tabular-nums mt-0.5">
                {preVerifyStats.needsFix}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Subdistrict Hotspots & Urgent Pending Items */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Subdistrict Hotspots */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-900" />
                <span>พื้นที่ตำบลที่มีรายงาน/นัดหมาย</span>
              </h3>
              {subdistrictHotspots.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  ยังไม่มีข้อมูลรายงานเชิงพื้นที่ในช่วงเวลานี้
                </p>
              ) : (
                <div className="space-y-2.5">
                  {subdistrictHotspots.map(([sub, count]) => (
                    <div key={sub} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800">{sub}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {count} เรื่อง
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-900 rounded-full"
                          style={{ width: `${(count / maxHotspotCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Urgent Pending List */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-amber-600" />
                <span>รายการรอดำเนินการล่าสุด</span>
              </h3>
              {urgentPendingList.length === 0 ? (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  ไม่มีรายการค้างดำเนินการในช่วงเวลานี้
                </p>
              ) : (
                <div className="space-y-2">
                  {urgentPendingList.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateTab(item.targetTab, item.caseFilter)}
                      className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-blue-900">
                          {item.category}
                        </p>
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate tabular-nums">
                          {item.subtitle}
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Summary Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              ตารางสรุปปริมาณงานรายระบบ
            </h3>
            <p className="text-xs text-slate-500">
              คลิกที่ปุ่ม &ldquo;เปิดดูรายการ&rdquo; เพื่อเข้าจัดการคำขอหรืออนุมัติเอกสารได้ทันที
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-xs">
                <th className="py-2.5 pr-4 font-medium">หมวดงานบริการ</th>
                <th className="py-2.5 px-3 text-right font-medium">ทั้งหมด</th>
                <th className="py-2.5 px-3 text-right font-medium">รอดำเนินการ</th>
                <th className="py-2.5 px-3 text-right font-medium">เสร็จสิ้น</th>
                <th className="py-2.5 pl-3 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.moduleRows.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-medium text-slate-900">{row.label}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {row.total}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                    {row.pending}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {row.done}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigateTab(row.targetTab, row.caseFilter)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-blue-900 hover:bg-blue-50 whitespace-nowrap cursor-pointer"
                    >
                      เปิดดูรายการ
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
