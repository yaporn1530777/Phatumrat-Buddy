import React, { useMemo, useState } from 'react';
import { deleteField, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Building2,
  CalendarCheck,
  CheckCircle2,
  Crown,
  Download,
  FileCheck2,
  HeartHandshake,
  Layers,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { PATHUM_RAT_DISTRICT_INFO } from '../data/amphoeCatalog';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_ADMIN_UIDS,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  OfficerPermissionKey,
  OfficerTier,
  UserProfileRecord,
  WorkGroupKey,
} from '../types';

export interface WorkGroupDefinition {
  key: WorkGroupKey;
  title: string;
  shortTitle: string;
  description: string;
  officialLeads: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

export const WORK_GROUP_DEFINITIONS: WorkGroupDefinition[] = [
  {
    key: 'registration_queue',
    title: 'กลุ่มงานทะเบียนและบัตรฯ & เรียกคิว',
    shortTitle: 'ทะเบียนและบัตรฯ / คิว',
    description: 'งานทะเบียนราษฎร บัตรประชาชน งานสัญชาติ และระบบเรียกคิวหน้าเคาน์เตอร์',
    officialLeads: 'นายชัชพงษ์ สร้อยศิลา (ปลัดอำเภอหัวหน้า), นางสาวเพ็ญนภา พยังเค (ปลัดอำเภอ)',
    icon: CalendarCheck,
    accentClass: 'text-sky-800 bg-sky-50 border-sky-200',
  },
  {
    key: 'licensing',
    title: 'กลุ่มงานปกครองและการอนุญาต',
    shortTitle: 'ปกครองและใบอนุญาต',
    description: 'พิจารณาใบอนุญาต ป.3/ป.4 โรงแรม สถานบริการ มูลนิธิ และปกครองท้องที่ 8 ตำบล',
    officialLeads: 'นายอนุชา กิจพฤกษ์ (ปลัดอำเภอหัวหน้า), นายธนชาติ พรมสอน (ปลัดอำเภอ)',
    icon: Layers,
    accentClass: 'text-slate-800 bg-slate-100 border-slate-300',
  },
  {
    key: 'damrongdhama',
    title: 'ศูนย์ดำรงธรรม & อำนวยความเป็นธรรม',
    shortTitle: 'ศูนย์ดำรงธรรม',
    description: 'รับเรื่องร้องเรียน ร้องทุกข์ ตรวจสอบข้อเท็จจริง และไกล่เกลี่ยข้อพิพาท',
    officialLeads: 'นางปุญญาภา วรโชติชัยเดช (ปลัดอำเภอ)',
    icon: Scale,
    accentClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  {
    key: 'local_admin',
    title: 'งานความมั่นคง & สาธารณภัย',
    shortTitle: 'ความมั่นคง / สาธารณภัย',
    description: 'รักษาความสงบเรียบร้อย จัดการเบาะแสยาเสพติด-อาชญากรรม และบรรเทาสาธารณภัย',
    officialLeads: 'นายวศินรัตน์ ชารีวัน (ปลัดอำเภอ)',
    icon: ShieldAlert,
    accentClass: 'text-rose-800 bg-rose-50 border-rose-200',
  },
  {
    key: 'district_office',
    title: 'งานสำนักงานอำเภอ & เสมียนตรา',
    shortTitle: 'สำนักงานอำเภอ / การเงิน',
    description: 'งานสารบรรณกลาง ขอใช้หอประชุม ข้อมูลข่าวสาร พ.ร.บ. 2540 และการเงินพัสดุ',
    officialLeads: 'นายสรวิชญ์ ชนะพันธ์ (ปลัดอำเภอ), นางสาวพสิกา เวชกามา (เสมียนตราอำเภอ)',
    icon: Building2,
    accentClass: 'text-violet-800 bg-violet-50 border-violet-200',
  },
  {
    key: 'mobile_unit',
    title: 'หน่วยบริการเคลื่อนที่ถึงบ้าน',
    shortTitle: 'หน่วยเคลื่อนที่ถึงบ้าน',
    description: 'ออกหน่วยทำบัตรและบริการถึงบ้านสำหรับผู้ป่วยติดเตียง ผู้สูงอายุ 80+ และผู้พิการ',
    officialLeads: 'ชุดปฏิบัติการเคลื่อนที่ กลุ่มงานทะเบียนและบัตรฯ อ.ปทุมรัตต์',
    icon: Truck,
    accentClass: 'text-teal-800 bg-teal-50 border-teal-200',
  },
];

export const PERMISSION_DEFINITIONS: Array<{
  key: OfficerPermissionKey;
  label: string;
  detail: string;
}> = [
  {
    key: 'queue_caller',
    label: 'เรียกคิวเคาน์เตอร์',
    detail: 'เรียกคิว ข้ามคิว และปิดงานบริการรายช่อง',
  },
  {
    key: 'pre_verify',
    label: 'ตรวจเอกสารล่วงหน้า',
    detail: 'อนุมัติหรือแจ้งแก้ไขเอกสารที่ประชาชนอัปโหลดก่อนวันนัด',
  },
  {
    key: 'case_management',
    label: 'จัดการคำร้อง 5 กลุ่มงาน',
    detail: 'อัปเดตสถานะใบอนุญาต ศูนย์ดำรงธรรม สาธารณภัย สำนักงานอำเภอ และหน่วยเคลื่อนที่',
  },
  {
    key: 'security_tips',
    label: 'จัดการเบาะแสความมั่นคง',
    detail: 'รับเรื่องและส่งต่อเบาะแสยาเสพติด/อาชญากรรม',
  },
  {
    key: 'dashboard_view',
    label: 'ดู Dashboard สถิติ',
    detail: 'เข้าดูสรุปสถิติ ปริมาณงาน และผลประเมินความพึงพอใจ',
  },
  {
    key: 'news_management',
    label: 'จัดการข่าวประชาสัมพันธ์',
    detail: 'เขียน แก้ไข ปักหมุด และเผยแพร่ข่าวประชาสัมพันธ์ขึ้นหน้าหลัก',
  },
];

const QUICK_POSITION_SUGGESTIONS = [
  'ปลัดอำเภอหัวหน้ากลุ่มงาน',
  'ปลัดอำเภอประจำงาน',
  'เสมียนตราอำเภอ',
  'เจ้าหน้าที่ปกครอง',
  'เจ้าหน้าที่หน้าเคาน์เตอร์',
  'เจ้าหน้าที่ศูนย์ดำรงธรรม',
];

const WORK_GROUP_MAP = Object.fromEntries(
  WORK_GROUP_DEFINITIONS.map((g) => [g.key, g])
) as Record<WorkGroupKey, WorkGroupDefinition>;

const PERMISSION_MAP = Object.fromEntries(
  PERMISSION_DEFINITIONS.map((p) => [p.key, p])
) as Record<OfficerPermissionKey, { key: OfficerPermissionKey; label: string; detail: string }>;

interface UserPermissionsManagerProps {
  usersList: UserProfileRecord[];
  searchQuery: string;
  currentUserUid: string;
  currentUserEmail: string;
  updatingId: string | null;
  setUpdatingId: React.Dispatch<React.SetStateAction<string | null>>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onExportCsv: (filename: string, headers: string[], rows: Array<Array<unknown>>) => void;
}

type RoleFilter = 'all' | 'leads' | 'staff' | 'citizens';

function isBootAdminProfile(
  u: UserProfileRecord,
  currentUserUid: string,
  currentUserEmail: string
): boolean {
  return (
    BOOTSTRAPPED_ADMIN_UIDS.includes(u.uid as (typeof BOOTSTRAPPED_ADMIN_UIDS)[number]) ||
    (u.uid === currentUserUid &&
      currentUserEmail.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase())
  );
}

export const UserPermissionsManager: React.FC<UserPermissionsManagerProps> = ({
  usersList,
  searchQuery,
  currentUserUid,
  currentUserEmail,
  updatingId,
  setUpdatingId,
  onSuccess,
  onError,
  onExportCsv,
}) => {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [workGroupFilter, setWorkGroupFilter] = useState<'all' | WorkGroupKey>('all');
  const [showOfficialOrgRef, setShowOfficialOrgRef] = useState(false);

  // Modal state for editing user permissions & division assignments
  const [editingUser, setEditingUser] = useState<UserProfileRecord | null>(null);
  const [draftRole, setDraftRole] = useState<'citizen' | 'officer'>('citizen');
  const [draftTier, setDraftTier] = useState<OfficerTier>('staff');
  const [draftPosition, setDraftPosition] = useState('');
  const [draftDivisions, setDraftDivisions] = useState<WorkGroupKey[]>([]);
  const [draftPermissions, setDraftPermissions] = useState<OfficerPermissionKey[]>([]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const stats = useMemo(() => {
    let bootAdminCount = 0;
    let leadCount = 0;
    let staffCount = 0;
    let citizenCount = 0;
    const coveredGroups = new Set<WorkGroupKey>();

    usersList.forEach((u) => {
      const boot = isBootAdminProfile(u, currentUserUid, currentUserEmail);
      if (boot) {
        bootAdminCount += 1;
        WORK_GROUP_DEFINITIONS.forEach((g) => coveredGroups.add(g.key));
        return;
      }
      if (u.role === 'officer') {
        if (u.officerTier === 'lead') {
          leadCount += 1;
        } else {
          staffCount += 1;
        }
        (u.assignedDivisions || []).forEach((g) => coveredGroups.add(g));
      } else {
        citizenCount += 1;
      }
    });

    return {
      total: usersList.length,
      bootAdminCount,
      leadCount,
      staffCount,
      officerTotal: bootAdminCount + leadCount + staffCount,
      citizenCount,
      coveredGroupsCount: coveredGroups.size,
    };
  }, [usersList, currentUserUid, currentUserEmail]);

  const leadOfficers = useMemo(() => {
    return usersList.filter((u) => {
      if (isBootAdminProfile(u, currentUserUid, currentUserEmail)) return true;
      return u.role === 'officer' && u.officerTier === 'lead';
    });
  }, [usersList, currentUserUid, currentUserEmail]);

  const officersByGroup = useMemo(() => {
    const grouped: Record<WorkGroupKey, UserProfileRecord[]> = {
      registration_queue: [],
      licensing: [],
      damrongdhama: [],
      local_admin: [],
      district_office: [],
      mobile_unit: [],
    };

    usersList.forEach((u) => {
      if (u.role !== 'officer' && !isBootAdminProfile(u, currentUserUid, currentUserEmail)) {
        return;
      }
      const divisions = u.assignedDivisions || [];
      divisions.forEach((div) => {
        if (grouped[div]) {
          grouped[div].push(u);
        }
      });
    });

    return grouped;
  }, [usersList, currentUserUid, currentUserEmail]);

  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      const boot = isBootAdminProfile(u, currentUserUid, currentUserEmail);
      const effectiveOfficer = boot || u.role === 'officer';
      const isLead = boot || (effectiveOfficer && u.officerTier === 'lead');

      if (roleFilter === 'leads' && !isLead) return false;
      if (roleFilter === 'staff' && (!effectiveOfficer || isLead)) return false;
      if (roleFilter === 'citizens' && effectiveOfficer) return false;

      if (workGroupFilter !== 'all') {
        if (!effectiveOfficer) return false;
        const divs = u.assignedDivisions || [];
        if (!boot && !divs.includes(workGroupFilter)) return false;
      }

      if (!normalizedQuery) return true;
      const divisionNames = (u.assignedDivisions || [])
        .map((d) => WORK_GROUP_MAP[d]?.shortTitle || d)
        .join(' ');
      return [
        u.displayName,
        u.phone || '',
        u.uid,
        u.role,
        u.officerPosition || '',
        divisionNames,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [
    usersList,
    roleFilter,
    workGroupFilter,
    normalizedQuery,
    currentUserUid,
    currentUserEmail,
  ]);

  const openEditor = (u: UserProfileRecord, presetGroup?: WorkGroupKey) => {
    const boot = isBootAdminProfile(u, currentUserUid, currentUserEmail);
    setEditingUser(u);
    setDraftRole(boot ? 'officer' : u.role);
    setDraftTier(boot ? 'lead' : u.officerTier || 'staff');
    setDraftPosition(
      u.officerPosition ||
        (boot ? 'ผู้ดูแลระบบหลัก (Bootstrapped Admin)' : '')
    );
    const baseDivs = u.assignedDivisions ? [...u.assignedDivisions] : [];
    if (presetGroup && !baseDivs.includes(presetGroup)) {
      baseDivs.push(presetGroup);
    }
    setDraftDivisions(baseDivs);
    const basePerms: OfficerPermissionKey[] = boot
      ? [
          'queue_caller',
          'pre_verify',
          'case_management',
          'security_tips',
          'dashboard_view',
          'news_management',
        ]
      : u.officerPermissions
      ? [...u.officerPermissions]
      : ['queue_caller', 'pre_verify', 'case_management'];
    if (
      (presetGroup === 'registration_queue' || baseDivs.includes('registration_queue')) &&
      !basePerms.includes('queue_caller')
    ) {
      basePerms.push('queue_caller');
    }
    if (
      (presetGroup === 'district_office' || baseDivs.includes('district_office')) &&
      !basePerms.includes('news_management')
    ) {
      basePerms.push('news_management');
    }
    setDraftPermissions(basePerms);
  };

  const toggleDraftDivision = (key: WorkGroupKey) => {
    setDraftDivisions((prev) => {
      const exists = prev.includes(key);
      if (!exists && key === 'registration_queue') {
        setDraftPermissions((perms) =>
          perms.includes('queue_caller') ? perms : [...perms, 'queue_caller']
        );
      }
      if (!exists && key === 'district_office') {
        setDraftPermissions((perms) =>
          perms.includes('news_management') ? perms : [...perms, 'news_management']
        );
      }
      return exists ? prev.filter((item) => item !== key) : [...prev, key];
    });
  };

  const toggleDraftPermission = (key: OfficerPermissionKey) => {
    setDraftPermissions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const boot = isBootAdminProfile(editingUser, currentUserUid, currentUserEmail);

    setUpdatingId(editingUser.uid);
    try {
      const cleanPosition = draftPosition.trim().slice(0, 120);
      const nextRole = boot ? 'officer' : draftRole;

      const payload: Record<string, unknown> = {
        role: nextRole,
        updatedAt: serverTimestamp(),
      };

      if (nextRole === 'officer') {
        payload.officerTier = boot ? 'lead' : draftTier;
        payload.assignedDivisions = draftDivisions.slice(0, 6);
        payload.officerPermissions = (
          boot
            ? [
                'queue_caller',
                'pre_verify',
                'case_management',
                'security_tips',
                'dashboard_view',
                'news_management',
              ]
            : draftPermissions
        ).slice(0, 6);
        payload.officerPosition = cleanPosition || deleteField();
      } else {
        payload.officerTier = deleteField();
        payload.assignedDivisions = deleteField();
        payload.officerPosition = deleteField();
        payload.officerPermissions = deleteField();
      }

      await updateDoc(doc(db, 'users', editingUser.uid), payload);

      onSuccess(
        nextRole === 'officer'
          ? `บันทึกสิทธิ์และงานรับผิดชอบของ "${editingUser.displayName}" เรียบร้อยแล้ว`
          : `ปรับบัญชี "${editingUser.displayName}" เป็นประชาชนทั่วไปเรียบร้อยแล้ว`
      );
      setEditingUser(null);
    } catch (err) {
      onError('ไม่สามารถบันทึกสิทธิ์ผู้ใช้งานได้ กรุณาตรวจสอบสิทธิ์ผู้ดูแลระบบ');
      handleFirestoreError(err, OperationType.UPDATE, `users/${editingUser.uid}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleQuickToggleRole = async (targetUser: UserProfileRecord) => {
    if (isBootAdminProfile(targetUser, currentUserUid, currentUserEmail)) return;
    if (targetUser.role === 'citizen') {
      // Open editor with officer defaults so admin can choose tier and assigned work groups cleanly
      setEditingUser(targetUser);
      setDraftRole('officer');
      setDraftTier('staff');
      setDraftPosition(targetUser.officerPosition || 'เจ้าหน้าที่ประจำงาน');
      setDraftDivisions(targetUser.assignedDivisions || ['registration_queue']);
      setDraftPermissions(
        targetUser.officerPermissions || ['queue_caller', 'pre_verify', 'case_management']
      );
      return;
    }

    setUpdatingId(targetUser.uid);
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: 'citizen',
        officerTier: deleteField(),
        assignedDivisions: deleteField(),
        officerPosition: deleteField(),
        officerPermissions: deleteField(),
        updatedAt: serverTimestamp(),
      });
      onSuccess(`ลดสิทธิ์บัญชี "${targetUser.displayName}" เป็นประชาชนทั่วไปเรียบร้อยแล้ว`);
    } catch (err) {
      onError('ไม่สามารถเปลี่ยนสิทธิ์ผู้ใช้งานได้');
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportRosterCsv = () => {
    const officersOnly = usersList.filter(
      (u) => u.role === 'officer' || isBootAdminProfile(u, currentUserUid, currentUserEmail)
    );
    onExportCsv(
      `phatumrat-officers-roster-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ชื่อเจ้าหน้าที่',
        'เบอร์โทร',
        'ระดับหน้าที่',
        'ตำแหน่ง',
        'งานที่รับผิดชอบ',
        'สิทธิ์การใช้งาน',
        'Firebase UID',
      ],
      officersOnly.map((u) => {
        const boot = isBootAdminProfile(u, currentUserUid, currentUserEmail);
        const tierLabel = boot
          ? 'ผู้ดูแลระบบหลักสูงสุด (Super Admin)'
          : u.officerTier === 'lead'
          ? 'เจ้าหน้าที่ดูแลหลัก'
          : 'เจ้าหน้าที่ประจำงาน';
        const divLabels = boot
          ? 'ทุกกลุ่มงาน (ผู้ดูแลระบบหลัก)'
          : (u.assignedDivisions || []).map((d) => WORK_GROUP_MAP[d]?.title || d).join(' | ') ||
            'ยังไม่ระบุกลุ่มงาน';
        const permLabels = boot
          ? 'เต็มสิทธิ์ทุกโมดูล'
          : (u.officerPermissions || []).map((p) => PERMISSION_MAP[p]?.label || p).join(' | ') ||
            '-';
        return [
          u.displayName,
          u.phone || '-',
          tierLabel,
          u.officerPosition || '-',
          divLabels,
          permLabels,
          u.uid,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ผู้ดูแลหลัก (Super Admin / Lead)</span>
            <Crown className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-blue-950 tabular-nums">
            {stats.bootAdminCount + stats.leadCount}
          </p>
          <p className="text-[11px] text-slate-500">
            Super Admin {stats.bootAdminCount} · หัวหน้างาน {stats.leadCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>เจ้าหน้าที่ประจำงาน</span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="font-mono text-2xl font-bold text-emerald-800 tabular-nums">
            {stats.staffCount}
          </p>
          <p className="text-[11px] text-slate-500">รวมบุคลากรทั้งหมด {stats.officerTotal} บัญชี</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ความครอบคลุมรายกลุ่มงาน</span>
            <Layers className="w-4 h-4 text-blue-900" />
          </div>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.coveredGroupsCount} / {WORK_GROUP_DEFINITIONS.length}
          </p>
          <p className="text-[11px] text-slate-500">งานบริการและภารกิจอำเภอ</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>บัญชีประชาชน</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.citizenCount}
          </p>
          <p className="text-[11px] text-slate-500">รวมทุกบัญชีในระบบ {stats.total} บัญชี</p>
        </div>
      </div>

      {/* Section 1: Structured Roster of Lead Caretakers & Officers by Work Group */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-semibold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0" />
              <span>ทำเนียบเจ้าหน้าที่ผู้ดูแลหลัก และเจ้าหน้าที่ประจำแต่ละงาน</span>
            </h2>
            <p className="text-xs text-slate-600">
              สรุปรายชื่อผู้ดูแลระบบหลักและเจ้าหน้าที่ที่ได้รับมอบหมายรับผิดชอบในแต่ละกลุ่มงานของอำเภอปทุมรัตต์
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOfficialOrgRef((prev) => !prev)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-blue-900" />
              <span>
                {showOfficialOrgRef ? 'ซ่อนผังโครงสร้างอำเภอ' : 'ดูรายชื่อตามโครงสร้างอำเภอ'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportRosterCsv}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ส่งออกทำเนียบเจ้าหน้าที่ (CSV)</span>
            </button>
          </div>
        </div>

        {/* Optional District Organization Reference Drawer */}
        {showOfficialOrgRef && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-blue-950">
                โครงสร้างบุคลากรที่ทำการปกครองอำเภอปทุมรัตต์ ({PATHUM_RAT_DISTRICT_INFO.personnelOrg.asOfDate})
              </p>
              <span className="text-[11px] text-slate-500">
                ใช้อ้างอิงเมื่อมอบหมายสิทธิ์ให้บัญชีเจ้าหน้าที่ที่ลงทะเบียนแล้ว
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <p className="font-semibold text-slate-900">
                  {PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.name}
                </p>
                <p className="text-slate-600">
                  {PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.position} · โทร.{' '}
                  <span className="font-mono tabular-nums">
                    {PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.phone}
                  </span>
                </p>
              </div>
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <p className="font-semibold text-slate-900">
                  {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.name}
                </p>
                <p className="text-slate-600">
                  {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.position} (
                  {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.unitLabel}) · โทร.{' '}
                  <span className="font-mono tabular-nums">
                    {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.phone}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Lead Caretakers Highlight Box */}
        <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-950/[0.03] via-slate-50 to-amber-50/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-600 shrink-0" />
              <span>เจ้าหน้าที่ที่ดูแลหลัก (ผู้ดูแลระบบหลัก & หัวหน้ากลุ่มงาน)</span>
            </h3>
            <span className="text-xs font-mono tabular-nums text-blue-900 font-semibold">
              {leadOfficers.length} คน
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {leadOfficers.map((lead) => {
              const boot = isBootAdminProfile(lead, currentUserUid, currentUserEmail);
              const divisions = lead.assignedDivisions || [];
              return (
                <div
                  key={lead.uid}
                  className="bg-white border border-blue-200/80 rounded-xl p-3.5 flex items-start justify-between gap-3 shadow-2xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-950 truncate">
                        {lead.displayName}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                          boot
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-amber-50 text-amber-900 border-amber-300'
                        }`}
                      >
                        {boot ? 'ผู้ดูแลระบบหลัก (Super Admin)' : 'เจ้าหน้าที่ดูแลหลัก'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      {lead.officerPosition ||
                        (boot
                          ? 'ผู้ควบคุมระบบหลังบ้านและสิทธิ์ผู้ใช้งานทั้งหมด'
                          : 'หัวหน้าผู้ประสานงานกลุ่มงาน')}
                    </p>
                    <div className="text-[11px] text-slate-500 space-y-0.5">
                      {boot && (
                        <p className="font-mono truncate">
                          อีเมลดูแลระบบ: {BOOTSTRAPPED_ADMIN_EMAIL}
                        </p>
                      )}
                      {lead.phone && (
                        <p className="font-mono tabular-nums">โทร. {lead.phone}</p>
                      )}
                      <p className="text-blue-900 font-medium">
                        {boot
                          ? 'ดูแลภาพรวม: ทุกกลุ่มงาน (6 งาน) และจัดการสิทธิ์ผู้ใช้งาน'
                          : divisions.length > 0
                          ? `ดูแลงาน: ${divisions
                              .map((d) => WORK_GROUP_MAP[d]?.shortTitle || d)
                              .join(', ')}`
                          : 'ยังไม่ได้ระบุกลุ่มงานเฉพาะ'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditor(lead)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-800 cursor-pointer"
                  >
                    แก้ไขข้อมูล
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6 Work Groups Grid: Officers Assigned to Each Task */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              รายชื่อเจ้าหน้าที่ประจำแต่ละกลุ่มงาน (6 ภารกิจหลัก)
            </h3>
            <span className="text-[11px] text-slate-500">
              คลิก “+ มอบหมายเพิ่ม” ในการ์ดงาน หรือเลือกจากรายชื่อด้านล่างเพื่อจัดคนลงแต่ละงาน
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {WORK_GROUP_DEFINITIONS.map((group) => {
              const Icon = group.icon;
              const assigned = officersByGroup[group.key] || [];
              const leadsInGroup = assigned.filter(
                (u) =>
                  u.officerTier === 'lead' ||
                  isBootAdminProfile(u, currentUserUid, currentUserEmail)
              );
              const staffInGroup = assigned.filter(
                (u) =>
                  u.officerTier !== 'lead' &&
                  !isBootAdminProfile(u, currentUserUid, currentUserEmail)
              );

              return (
                <div
                  key={group.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${group.accentClass}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-950 leading-snug">
                            {group.title}
                          </h4>
                          <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                            {group.description}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-blue-900 tabular-nums shrink-0">
                        {assigned.length} คน
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 bg-white border border-slate-200/80 rounded-lg px-2.5 py-2">
                      <span className="font-semibold text-slate-700">ผู้รับผิดชอบตามโครงสร้าง: </span>
                      <span>{group.officialLeads}</span>
                    </div>

                    {assigned.length === 0 ? (
                      <div className="py-3 px-3 rounded-lg border border-dashed border-slate-300 bg-white/80 text-center space-y-1">
                        <p className="text-xs text-slate-500">
                          ยังไม่ได้ผูกบัญชีเจ้าหน้าที่ในระบบกับงานนี้
                        </p>
                        <p className="text-[11px] text-slate-400">
                          (ผู้ดูแลระบบหลักสามารถจัดการงานนี้ได้โดยอัตโนมัติ)
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {leadsInGroup.map((u) => (
                          <div
                            key={`${group.key}-lead-${u.uid}`}
                            className="p-2.5 rounded-lg bg-white border border-amber-300/80 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {u.displayName}
                              </p>
                              <p className="text-[11px] text-amber-800 font-medium truncate">
                                ดูแลหลัก · {u.officerPosition || 'หัวหน้าผู้รับผิดชอบ'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditor(u)}
                              className="shrink-0 text-[11px] text-blue-900 font-medium hover:underline cursor-pointer"
                            >
                              ปรับสิทธิ์
                            </button>
                          </div>
                        ))}
                        {staffInGroup.map((u) => (
                          <div
                            key={`${group.key}-staff-${u.uid}`}
                            className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {u.displayName}
                              </p>
                              <p className="text-[11px] text-slate-600 truncate">
                                เจ้าหน้าที่ประจำงาน · {u.officerPosition || 'ผู้ปฏิบัติงาน'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditor(u)}
                              className="shrink-0 text-[11px] text-blue-900 font-medium hover:underline cursor-pointer"
                            >
                              ปรับสิทธิ์
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-1 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setRoleFilter('all');
                        setWorkGroupFilter(group.key);
                      }}
                      className="text-slate-600 hover:text-blue-900 font-medium cursor-pointer"
                    >
                      กรองเฉพาะงานนี้ในตาราง
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const firstCandidate =
                          usersList.find(
                            (u) =>
                              u.role === 'officer' &&
                              !(u.assignedDivisions || []).includes(group.key)
                          ) ||
                          usersList.find(
                            (u) => !isBootAdminProfile(u, currentUserUid, currentUserEmail)
                          );
                        if (firstCandidate) {
                          openEditor(firstCandidate, group.key);
                        }
                      }}
                      className="text-blue-900 font-semibold hover:underline cursor-pointer"
                    >
                      + มอบหมายเพิ่ม
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 2: All Registered User Accounts & Role Assignment Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-950 flex items-center gap-2">
              <UserCog className="w-5 h-5 text-blue-900" />
              <span>ตารางผู้ใช้งานและกำหนดสิทธิ์รายบุคคล</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ผู้ดูแลระบบหลักสามารถกำหนดบทบาท ระดับผู้ดูแลหลัก/เจ้าหน้าที่ประจำงาน และขอบเขตงานของแต่ละบัญชีได้ทันที
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `ทั้งหมด (${stats.total})`],
                ['leads', `ผู้ดูแลหลัก (${stats.bootAdminCount + stats.leadCount})`],
                ['staff', `เจ้าหน้าที่งาน (${stats.staffCount})`],
                ['citizens', `ประชาชน (${stats.citizenCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  roleFilter === key
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}

            <select
              aria-label="กรองตามกลุ่มงาน"
              value={workGroupFilter}
              onChange={(e) => setWorkGroupFilter(e.target.value as 'all' | WorkGroupKey)}
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              <option value="all">ทุกกลุ่มงาน</option>
              {WORK_GROUP_DEFINITIONS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.shortTitle}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950 flex items-start gap-2">
          <Lock className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>นโยบายความปลอดภัย:</strong> บัญชีที่ได้รับสิทธิ์เป็น <em>เจ้าหน้าที่ดูแลหลัก</em> หรือ <em>เจ้าหน้าที่ประจำแต่ละงาน</em> จะเห็นปุ่มเข้าสู่ <strong>ระบบหลังบ้าน</strong> และ <strong>ระบบเรียกคิว</strong> บนแอปหลักทันทีตามขอบเขตโมดูลที่กำหนด ส่วนหน้า <strong>จัดการผู้ใช้งานและกำหนดสิทธิ์</strong> ยังคงสงวนไว้เฉพาะผู้ดูแลระบบหลัก (
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) เท่านั้น
          </p>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="text-sm text-slate-500 py-10 text-center">
            ไม่พบบัญชีผู้ใช้งานตามเงื่อนไขที่เลือก
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">ชื่อผู้ใช้งาน / ตำแหน่ง</th>
                  <th className="py-2.5 px-3 font-medium">ระดับสิทธิ์</th>
                  <th className="py-2.5 px-3 font-medium">งานที่รับผิดชอบ</th>
                  <th className="py-2.5 px-3 font-medium">สิทธิ์โมดูล</th>
                  <th className="py-2.5 pl-3 text-right font-medium">จัดการสิทธิ์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const boot = isBootAdminProfile(u, currentUserUid, currentUserEmail);
                  const isOfficer = boot || u.role === 'officer';
                  const isLead = boot || (isOfficer && u.officerTier === 'lead');
                  const divisions = u.assignedDivisions || [];
                  const perms = u.officerPermissions || [];

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900">{u.displayName}</div>
                        {u.officerPosition && isOfficer && (
                          <div className="text-[11px] text-blue-900 font-medium mt-0.5">
                            {u.officerPosition}
                          </div>
                        )}
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                          {u.phone ? `โทร. ${u.phone} · ` : ''}
                          UID: {u.uid.slice(0, 12)}...
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {boot ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-900 text-white font-semibold text-[11px]">
                            <Crown className="w-3 h-3" />
                            ผู้ดูแลระบบหลัก (Admin)
                          </span>
                        ) : isLead ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-semibold text-[11px]">
                            <Crown className="w-3 h-3 text-amber-600" />
                            เจ้าหน้าที่ดูแลหลัก
                          </span>
                        ) : isOfficer ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-[11px]">
                            <UserCheck className="w-3 h-3" />
                            เจ้าหน้าที่ประจำงาน
                          </span>
                        ) : (
                          <span className="text-slate-600 font-medium">ประชาชนทั่วไป</span>
                        )}
                      </td>

                      <td className="py-3 px-3 min-w-[180px]">
                        {boot ? (
                          <span className="text-slate-700 font-medium">
                            ดูแลภาพรวมทุกกลุ่มงาน (ทั้ง 6 งาน)
                          </span>
                        ) : isOfficer ? (
                          divisions.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {divisions.map((divKey) => (
                                <span
                                  key={divKey}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-800"
                                >
                                  {WORK_GROUP_MAP[divKey]?.shortTitle || divKey}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-amber-700">ยังไม่ได้ระบุกลุ่มงาน</span>
                          )
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      <td className="py-3 px-3 min-w-[180px]">
                        {boot ? (
                          <span className="text-blue-900 font-medium">
                            เข้าถึงเต็มสิทธิ์ทุกโมดูล + จัดการผู้ใช้งาน
                          </span>
                        ) : isOfficer ? (
                          perms.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {perms.map((pKey) => (
                                <span
                                  key={pKey}
                                  className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] text-blue-900"
                                >
                                  {PERMISSION_MAP[pKey]?.label || pKey}
                                </span>
                              ))}
                            </div>
                          ) : divisions.includes('registration_queue') ||
                            divisions.includes('district_office') ? (
                            <div className="flex flex-wrap gap-1">
                              {divisions.includes('registration_queue') && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 inline-block">
                                  ระบบเรียกคิว (กลุ่มงานทะเบียนฯ)
                                </span>
                              )}
                              {divisions.includes('district_office') && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[11px] text-sky-900 inline-block">
                                  จัดการข่าวประชาสัมพันธ์ (สำนักงานอำเภอ)
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-amber-700 font-medium">
                              ยังไม่ได้เลือกสิทธิ์โมดูล (ยังไม่เห็นเมนูหลังบ้าน/เรียกคิว)
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">ใช้งานฝั่งประชาชน</span>
                        )}
                      </td>

                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={updatingId === u.uid}
                            onClick={() => openEditor(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-900 bg-blue-900 text-white font-medium hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>{boot ? 'ดู/แก้ไขตำแหน่ง' : 'กำหนดสิทธิ์ / งาน'}</span>
                          </button>

                          {!boot && (
                            <button
                              type="button"
                              disabled={updatingId === u.uid}
                              onClick={() => void handleQuickToggleRole(u)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                            >
                              {u.role === 'officer' ? 'ลดเป็นประชาชน' : 'ตั้งเป็นเจ้าหน้าที่'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Permission & Work-Group Assignment Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-permissions-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSavePermissions}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-5 my-8 relative"
          >
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              aria-label="ปิดหน้าต่าง"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 pr-10 border-b border-slate-100 pb-3">
              <h3
                id="edit-permissions-title"
                className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2"
              >
                <FileCheck2 className="w-5 h-5 text-blue-900" />
                <span>กำหนดสิทธิ์และงานรับผิดชอบ</span>
              </h3>
              <p className="text-xs text-slate-600">
                บัญชี: <strong className="text-slate-900">{editingUser.displayName}</strong>{' '}
                {editingUser.phone ? `· โทร. ${editingUser.phone}` : ''}
              </p>
            </div>

            {(() => {
              const boot = isBootAdminProfile(editingUser, currentUserUid, currentUserEmail);
              return (
                <>
                  {/* Step 1: Role */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-800">
                      1. บทบาทบัญชีผู้ใช้งาน
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={boot}
                        onClick={() => setDraftRole('officer')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-80 ${
                          draftRole === 'officer'
                            ? 'bg-blue-950 text-white border-blue-950'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold">เจ้าหน้าที่อำเภอ (Officer)</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            draftRole === 'officer' ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          กำหนดระดับผู้ดูแลหลัก/เจ้าหน้าที่งานและกลุ่มงานที่รับผิดชอบ
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={boot}
                        onClick={() => setDraftRole('citizen')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                          draftRole === 'citizen'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold">ประชาชนทั่วไป (Citizen)</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            draftRole === 'citizen' ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          {boot
                            ? 'บัญชีผู้ดูแลระบบหลักถาวรไม่สามารถลดสิทธิ์ได้'
                            : 'ใช้งานจองคิว ยื่นคำร้อง และติดตามสถานะฝั่งประชาชน'}
                        </p>
                      </button>
                    </div>
                  </div>

                  {draftRole === 'officer' && (
                    <>
                      {/* Step 2: Officer Tier */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-800">
                          2. ระดับหน้าที่การดูแล
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={boot}
                            onClick={() => setDraftTier('lead')}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              draftTier === 'lead'
                                ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400 text-amber-950'
                                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-xs font-bold flex items-center gap-1.5">
                              <Crown className="w-3.5 h-3.5 text-amber-600" />
                              <span>เจ้าหน้าที่ดูแลหลัก (หัวหน้างาน)</span>
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              กำกับดูแลและประสานงานหลักในงานที่ได้รับมอบหมาย
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={boot}
                            onClick={() => setDraftTier('staff')}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 ${
                              draftTier === 'staff'
                                ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-500 text-emerald-950'
                                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-xs font-bold flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                              <span>เจ้าหน้าที่ประจำงาน</span>
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              ปฏิบัติงานประจำเคาน์เตอร์หรือรับผิดชอบงานรายด้าน
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Step 3: Position Title */}
                      <div className="space-y-2">
                        <label
                          htmlFor="officer-position-input"
                          className="block text-xs font-semibold text-slate-800"
                        >
                          3. ตำแหน่ง / หน้าที่รับผิดชอบ
                        </label>
                        <input
                          id="officer-position-input"
                          type="text"
                          maxLength={120}
                          value={draftPosition}
                          onChange={(e) => setDraftPosition(e.target.value)}
                          placeholder="เช่น ปลัดอำเภอหัวหน้ากลุ่มงานทะเบียน, เจ้าหน้าที่หน้าเคาน์เตอร์ ช่อง 1..."
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_POSITION_SUGGESTIONS.map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setDraftPosition(pos)}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] text-slate-700 cursor-pointer"
                            >
                              + {pos}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Step 4: Assigned Divisions / Work Groups */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-800">
                          4. กลุ่มงานที่รับผิดชอบ (เลือกได้มากกว่า 1 งาน)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {WORK_GROUP_DEFINITIONS.map((group) => {
                            const checked = boot || draftDivisions.includes(group.key);
                            return (
                              <label
                                key={group.key}
                                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-blue-50/80 border-blue-400 text-blue-950'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={boot}
                                  checked={checked}
                                  onChange={() => toggleDraftDivision(group.key)}
                                  className="mt-0.5 accent-blue-900"
                                />
                                <span className="min-w-0">
                                  <span className="block font-semibold leading-snug">
                                    {group.title}
                                  </span>
                                  <span className="block text-[11px] text-slate-500 mt-0.5">
                                    {group.shortTitle}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 5: Module Permissions */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-800">
                          5. ขอบเขตสิทธิ์การใช้งานในระบบ
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PERMISSION_DEFINITIONS.map((perm) => {
                            const checked = boot || draftPermissions.includes(perm.key);
                            return (
                              <label
                                key={perm.key}
                                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-emerald-50/70 border-emerald-400 text-emerald-950'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={boot}
                                  checked={checked}
                                  onChange={() => toggleDraftPermission(perm.key)}
                                  className="mt-0.5 accent-emerald-700"
                                />
                                <span className="min-w-0">
                                  <span className="block font-semibold">{perm.label}</span>
                                  <span className="block text-[11px] text-slate-500 mt-0.5">
                                    {perm.detail}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        {!boot &&
                          draftPermissions.length === 0 &&
                          !draftDivisions.includes('registration_queue') &&
                          !draftDivisions.includes('district_office') && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                              คำแนะนำ: กรุณาเลือกสิทธิ์อย่างน้อย 1 โมดูล (เช่น <strong>ระบบเรียกคิว</strong> หรือ <strong>จัดการข่าวประชาสัมพันธ์</strong>) เพื่อให้บัญชีเจ้าหน้าที่มองเห็นเมนูใช้งานบนแอปได้ทันที
                            </p>
                          )}
                      </div>
                    </>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={updatingId === editingUser.uid}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {updatingId === editingUser.uid ? 'กำลังบันทึก...' : 'บันทึกสิทธิ์และหน้าที่'}
                      </span>
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        </div>
      )}
    </div>
  );
};
