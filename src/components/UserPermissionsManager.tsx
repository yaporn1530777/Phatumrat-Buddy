import React, { useMemo, useState } from 'react';
import { deleteField, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Building2,
  CalendarCheck,
  CheckCircle2,
  Crown,
  Download,
  Layers,
  Lock,
  Newspaper,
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

const WORK_GROUP_MAP = new Map<WorkGroupKey, WorkGroupDefinition>(
  WORK_GROUP_DEFINITIONS.map((g) => [g.key, g])
);

const PERMISSION_MAP = new Map(PERMISSION_DEFINITIONS.map((p) => [p.key, p]));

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

type DirectorySubTab = 'roster' | 'directory';
type RoleFilter = 'all' | 'officer' | 'lead' | 'staff' | 'citizen';

function isBootstrappedAdminRecord(
  user: UserProfileRecord,
  currentUserUid: string,
  currentUserEmail: string
): boolean {
  if (BOOTSTRAPPED_ADMIN_UIDS.includes(user.uid as (typeof BOOTSTRAPPED_ADMIN_UIDS)[number])) {
    return true;
  }
  if (
    user.uid === currentUserUid &&
    currentUserEmail.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  return false;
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
  const [subTab, setSubTab] = useState<DirectorySubTab>('roster');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [editingUser, setEditingUser] = useState<UserProfileRecord | null>(null);
  const [confirmDemoteUid, setConfirmDemoteUid] = useState<string | null>(null);

  // Modal form state
  const [draftRole, setDraftRole] = useState<'citizen' | 'officer'>('officer');
  const [draftTier, setDraftTier] = useState<OfficerTier>('staff');
  const [draftPosition, setDraftPosition] = useState('');
  const [draftDivisions, setDraftDivisions] = useState<WorkGroupKey[]>([]);
  const [draftPermissions, setDraftPermissions] = useState<OfficerPermissionKey[]>([]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const stats = useMemo(() => {
    let leadCount = 0;
    let staffCount = 0;
    let citizenCount = 0;
    const coveredGroups = new Set<WorkGroupKey>();

    usersList.forEach((u) => {
      const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
      if (isBoot) {
        leadCount += 1;
        WORK_GROUP_DEFINITIONS.forEach((g) => coveredGroups.add(g.key));
        return;
      }
      if (u.role === 'officer') {
        if (u.officerTier === 'lead') {
          leadCount += 1;
        } else {
          staffCount += 1;
        }
        (u.assignedDivisions || []).forEach((div) => coveredGroups.add(div));
      } else {
        citizenCount += 1;
      }
    });

    return {
      total: usersList.length,
      officers: leadCount + staffCount,
      leadCount,
      staffCount,
      citizenCount,
      coveredGroupsCount: coveredGroups.size,
    };
  }, [usersList, currentUserUid, currentUserEmail]);

  const matchesSearch = (u: UserProfileRecord): boolean => {
    if (!normalizedQuery) return true;
    const divLabels = (u.assignedDivisions || [])
      .map((k) => WORK_GROUP_MAP.get(k)?.title || k)
      .join(' ');
    const permLabels = (u.officerPermissions || [])
      .map((k) => PERMISSION_MAP.get(k)?.label || k)
      .join(' ');
    return [
      u.displayName,
      u.phone || '',
      u.uid,
      u.officerPosition || '',
      u.role === 'officer' ? 'เจ้าหน้าที่ officer' : 'ประชาชน citizen',
      u.officerTier === 'lead' ? 'เจ้าหน้าที่ดูแลหลัก หัวหน้า' : 'เจ้าหน้าที่ประจำงาน',
      divLabels,
      permLabels,
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  };

  const filteredDirectory = useMemo(() => {
    return usersList.filter((u) => {
      const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
      if (roleFilter === 'officer' && u.role !== 'officer' && !isBoot) return false;
      if (roleFilter === 'lead' && !isBoot && !(u.role === 'officer' && u.officerTier === 'lead')) {
        return false;
      }
      if (
        roleFilter === 'staff' &&
        (isBoot || u.role !== 'officer' || u.officerTier === 'lead')
      ) {
        return false;
      }
      if (roleFilter === 'citizen' && (u.role !== 'citizen' || isBoot)) return false;
      return matchesSearch(u);
    });
  }, [usersList, roleFilter, normalizedQuery, currentUserUid, currentUserEmail]);

  const officersByGroup = useMemo(() => {
    const map = new Map<
      WorkGroupKey,
      { leads: UserProfileRecord[]; staffs: UserProfileRecord[] }
    >();
    WORK_GROUP_DEFINITIONS.forEach((g) => {
      map.set(g.key, { leads: [], staffs: [] });
    });

    usersList.forEach((u) => {
      const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
      if (u.role !== 'officer' && !isBoot) return;
      if (!matchesSearch(u)) return;

      const divs: WorkGroupKey[] =
        Array.isArray(u.assignedDivisions) && u.assignedDivisions.length > 0
          ? u.assignedDivisions
          : isBoot
          ? ['district_office']
          : [];

      divs.forEach((divKey) => {
        const bucket = map.get(divKey);
        if (!bucket) return;
        if (isBoot || u.officerTier === 'lead') {
          bucket.leads.push(u);
        } else {
          bucket.staffs.push(u);
        }
      });
    });

    return map;
  }, [usersList, normalizedQuery, currentUserUid, currentUserEmail]);

  const unassignedOfficers = useMemo(() => {
    return usersList.filter((u) => {
      const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
      if (isBoot || u.role !== 'officer') return false;
      const hasDivs = Array.isArray(u.assignedDivisions) && u.assignedDivisions.length > 0;
      return !hasDivs && matchesSearch(u);
    });
  }, [usersList, normalizedQuery, currentUserUid, currentUserEmail]);

  const openEditor = (
    targetUser: UserProfileRecord,
    preset?: { role?: 'citizen' | 'officer'; tier?: OfficerTier; division?: WorkGroupKey }
  ) => {
    const isBoot = isBootstrappedAdminRecord(targetUser, currentUserUid, currentUserEmail);
    const nextRole = preset?.role ?? (isBoot ? 'officer' : targetUser.role);
    const nextTier = preset?.tier ?? targetUser.officerTier ?? (isBoot ? 'lead' : 'staff');
    const existingDivs = Array.isArray(targetUser.assignedDivisions)
      ? [...targetUser.assignedDivisions]
      : [];
    if (preset?.division && !existingDivs.includes(preset.division)) {
      existingDivs.push(preset.division);
    }

    const existingPerms: OfficerPermissionKey[] = Array.isArray(targetUser.officerPermissions)
      ? [...targetUser.officerPermissions]
      : targetUser.role === 'officer'
      ? ['queue_caller', 'pre_verify', 'case_management', 'dashboard_view', 'news_management']
      : ['queue_caller', 'pre_verify'];

    if (existingDivs.includes('registration_queue') && !existingPerms.includes('queue_caller')) {
      existingPerms.push('queue_caller');
    }
    if (existingDivs.includes('district_office') && !existingPerms.includes('news_management')) {
      existingPerms.push('news_management');
    }

    setEditingUser(targetUser);
    setDraftRole(nextRole);
    setDraftTier(nextTier);
    setDraftPosition(targetUser.officerPosition || '');
    setDraftDivisions(existingDivs);
    setDraftPermissions(existingPerms);
  };

  const toggleDivision = (key: WorkGroupKey) => {
    setDraftDivisions((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((item) => item !== key) : [...prev, key];
      if (!exists) {
        if (key === 'registration_queue') {
          setDraftPermissions((perms) =>
            perms.includes('queue_caller') ? perms : [...perms, 'queue_caller']
          );
        }
        if (key === 'district_office') {
          setDraftPermissions((perms) =>
            perms.includes('news_management') ? perms : [...perms, 'news_management']
          );
        }
      }
      return next;
    });
  };

  const togglePermission = (key: OfficerPermissionKey) => {
    setDraftPermissions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSaveUserPermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const isBoot = isBootstrappedAdminRecord(editingUser, currentUserUid, currentUserEmail);
    const finalRole: 'citizen' | 'officer' = isBoot ? 'officer' : draftRole;

    setUpdatingId(editingUser.uid);
    try {
      if (finalRole === 'citizen') {
        await updateDoc(doc(db, 'users', editingUser.uid), {
          role: 'citizen',
          officerTier: deleteField(),
          officerPosition: deleteField(),
          assignedDivisions: deleteField(),
          officerPermissions: deleteField(),
          updatedAt: serverTimestamp(),
        });
        onSuccess(`เปลี่ยนบัญชี "${editingUser.displayName}" เป็นประชาชนทั่วไปแล้ว`);
      } else {
        const cleanPosition = draftPosition.trim().slice(0, 120);
        const finalDivisions = draftDivisions.slice(0, 6);
        const permsSet = new Set<OfficerPermissionKey>(draftPermissions);
        if (finalDivisions.includes('registration_queue')) {
          permsSet.add('queue_caller');
        }
        if (finalDivisions.includes('district_office')) {
          permsSet.add('news_management');
        }
        const finalPermissions = Array.from(permsSet).slice(0, 6);

        const payload: Record<string, unknown> = {
          role: 'officer',
          officerTier: isBoot ? 'lead' : draftTier,
          assignedDivisions: finalDivisions,
          officerPermissions: finalPermissions,
          updatedAt: serverTimestamp(),
        };
        if (cleanPosition) {
          payload.officerPosition = cleanPosition;
        } else {
          payload.officerPosition = deleteField();
        }

        await updateDoc(doc(db, 'users', editingUser.uid), payload);
        onSuccess(
          `บันทึกข้อมูลสิทธิ์ของ "${editingUser.displayName}" (${
            (isBoot ? 'lead' : draftTier) === 'lead' ? 'เจ้าหน้าที่ดูแลหลัก' : 'เจ้าหน้าที่ประจำงาน'
          }) เรียบร้อยแล้ว`
        );
      }

      setEditingUser(null);
    } catch (err) {
      onError('ไม่สามารถบันทึกสิทธิ์ผู้ใช้งานได้ กรุณาตรวจสอบสิทธิ์ผู้ดูแลระบบ');
      handleFirestoreError(err, OperationType.UPDATE, `users/${editingUser.uid}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDemoteToCitizen = async (targetUser: UserProfileRecord) => {
    setUpdatingId(targetUser.uid);
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: 'citizen',
        officerTier: deleteField(),
        officerPosition: deleteField(),
        assignedDivisions: deleteField(),
        officerPermissions: deleteField(),
        updatedAt: serverTimestamp(),
      });
      setConfirmDemoteUid(null);
      onSuccess(`ยกเลิกสิทธิ์เจ้าหน้าที่ของ "${targetUser.displayName}" แล้ว`);
    } catch (err) {
      onError('ไม่สามารถปรับสิทธิ์ผู้ใช้งานได้');
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportOfficersCsv = () => {
    const officers = usersList.filter(
      (u) => u.role === 'officer' || isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail)
    );
    onExportCsv(
      `phatumrat-officers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ชื่อ-สกุล', 'เบอร์โทร', 'บทบาท', 'ระดับหน้าที่', 'ตำแหน่ง', 'กลุ่มงานที่รับผิดชอบ', 'สิทธิ์ในระบบหลังบ้าน'],
      officers.map((u) => {
        const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
        return [
          u.displayName,
          u.phone || '-',
          isBoot ? 'ผู้ดูแลระบบหลัก (Super Admin)' : 'เจ้าหน้าที่',
          isBoot || u.officerTier === 'lead' ? 'เจ้าหน้าที่ดูแลหลัก' : 'เจ้าหน้าที่ประจำงาน',
          u.officerPosition || '-',
          (u.assignedDivisions || []).map((k) => WORK_GROUP_MAP.get(k)?.shortTitle || k).join(' / ') || '-',
          (u.officerPermissions || []).map((k) => PERMISSION_MAP.get(k)?.label || k).join(' / ') || '-',
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* Summary Header & KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2">
              <UserCog className="w-5 h-5 text-blue-900 shrink-0" />
              <span>จัดการผู้ใช้งานและกำหนดสิทธิ์เจ้าหน้าที่</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              กำหนดเจ้าหน้าที่ที่ดูแลหลัก (Lead) และเจ้าหน้าที่ประจำแต่ละงาน พร้อมสิทธิ์เข้าใช้งานระบบหลังบ้านและเรียกคิวแบบเรียลไทม์
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportOfficersCsv}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ส่งออกรายชื่อเจ้าหน้าที่ CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60">
            <p className="text-xs text-amber-900 font-medium flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-700" />
              <span>เจ้าหน้าที่ที่ดูแลหลัก</span>
            </p>
            <p className="font-mono text-2xl font-bold text-amber-950 tabular-nums mt-1">
              {stats.leadCount}
              <span className="text-xs font-sans font-normal text-amber-800 ml-1.5">คน</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/60">
            <p className="text-xs text-blue-900 font-medium flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-blue-800" />
              <span>เจ้าหน้าที่ประจำแต่ละงาน</span>
            </p>
            <p className="font-mono text-2xl font-bold text-blue-950 tabular-nums mt-1">
              {stats.staffCount}
              <span className="text-xs font-sans font-normal text-blue-800 ml-1.5">คน</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
            <p className="text-xs text-emerald-900 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>ความครอบคลุมกลุ่มงาน</span>
            </p>
            <p className="font-mono text-2xl font-bold text-emerald-950 tabular-nums mt-1">
              {stats.coveredGroupsCount} / {WORK_GROUP_DEFINITIONS.length}
              <span className="text-xs font-sans font-normal text-emerald-800 ml-1.5">งาน</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <p className="text-xs text-slate-600 font-medium flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-600" />
              <span>บัญชีทั้งหมดในระบบ</span>
            </p>
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {stats.total}
              <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">
                (ประชาชน {stats.citizenCount})
              </span>
            </p>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1">
            <button
              type="button"
              onClick={() => setSubTab('roster')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                subTab === 'roster'
                  ? 'bg-blue-900 text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              ทำเนียบเจ้าหน้าที่ดูแลหลัก &amp; ประจำงาน
            </button>
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                subTab === 'directory'
                  ? 'bg-blue-900 text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              บัญชีผู้ใช้งานทั้งหมด &amp; กำหนดสิทธิ์ ({usersList.length})
            </button>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: Duty Roster Grouped by Work Group */}
      {subTab === 'roster' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {WORK_GROUP_DEFINITIONS.map((group) => {
              const Icon = group.icon;
              const bucket = officersByGroup.get(group.key) || { leads: [], staffs: [] };
              const totalAssigned = bucket.leads.length + bucket.staffs.length;

              return (
                <div
                  key={group.key}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${group.accentClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-950 leading-snug">
                          {group.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {group.description}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold tabular-nums shrink-0">
                      {totalAssigned} คน
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">หัวหน้า/ปลัดฯ ประจำงาน: </span>
                    <span>{group.officialLeads}</span>
                  </div>

                  {/* Lead Officers */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      <span>เจ้าหน้าที่ที่ดูแลหลัก ({bucket.leads.length})</span>
                    </p>
                    {bucket.leads.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic pl-4">
                        ยังไม่ได้ระบุผู้ดูแลหลักจากบัญชีผู้ใช้
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {bucket.leads.map((u) => {
                          const isBoot = isBootstrappedAdminRecord(
                            u,
                            currentUserUid,
                            currentUserEmail
                          );
                          return (
                            <div
                              key={u.uid}
                              className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/45 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-950 truncate">
                                  {u.displayName}
                                  {isBoot && (
                                    <span className="ml-1.5 text-[10px] font-bold text-rose-700">
                                      (Super Admin)
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-600 truncate">
                                  {u.officerPosition || 'เจ้าหน้าที่ดูแลหลัก'}
                                  {u.phone ? ` · โทร ${u.phone}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openEditor(u)}
                                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-[11px] font-semibold text-amber-950 hover:bg-amber-100 shrink-0 cursor-pointer"
                              >
                                แก้ไขสิทธิ์
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Staff Officers */}
                  <div className="space-y-1.5 flex-1">
                    <p className="text-[11px] font-bold text-blue-900 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-blue-700" />
                      <span>เจ้าหน้าที่ประจำงาน ({bucket.staffs.length})</span>
                    </p>
                    {bucket.staffs.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic pl-4">
                        ยังไม่มีเจ้าหน้าที่ประจำงานนี้
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {bucket.staffs.map((u) => (
                          <div
                            key={u.uid}
                            className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{u.displayName}</p>
                              <p className="text-[11px] text-slate-600 truncate">
                                {u.officerPosition || 'เจ้าหน้าที่ประจำงาน'}
                                {u.phone ? ` · โทร ${u.phone}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditor(u)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 hover:bg-slate-100 shrink-0 cursor-pointer"
                            >
                              แก้ไขสิทธิ์
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSubTab('directory')}
                      className="text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                    >
                      + เพิ่มเจ้าหน้าที่จากรายชื่อผู้ใช้ทั้งหมด
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {unassignedOfficers.length > 0 && (
            <div className="bg-white border border-amber-300 rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-bold text-amber-950">
                เจ้าหน้าที่ที่ยังไม่ได้ระบุกลุ่มงาน ({unassignedOfficers.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {unassignedOfficers.map((u) => (
                  <div
                    key={u.uid}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{u.displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {u.officerPosition || 'ยังไม่ได้กำหนดกลุ่มงาน'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditor(u)}
                      className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 shrink-0 cursor-pointer"
                    >
                      ระบุงานและสิทธิ์
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: Full User Directory & Permissions */}
      {subTab === 'directory' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `ทั้งหมด (${usersList.length})`],
                ['officer', `เจ้าหน้าที่ทั้งหมด (${stats.officers})`],
                ['lead', `ดูแลหลัก (${stats.leadCount})`],
                ['staff', `ประจำงาน (${stats.staffCount})`],
                ['citizen', `ประชาชน (${stats.citizenCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  roleFilter === key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredDirectory.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              ไม่พบบัญชีผู้ใช้งานตามเงื่อนไขหรือคำค้นหาที่เลือก
            </p>
          ) : (
            <div className="space-y-3">
              {filteredDirectory.map((u) => {
                const isBoot = isBootstrappedAdminRecord(u, currentUserUid, currentUserEmail);
                const isOfficer = isBoot || u.role === 'officer';
                const isBusy = updatingId === u.uid;

                return (
                  <div
                    key={u.uid}
                    className={`p-4 rounded-xl border transition-colors ${
                      isBoot
                        ? 'border-rose-200 bg-rose-50/35'
                        : isOfficer
                        ? 'border-blue-200 bg-blue-50/25'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-950 truncate">
                            {u.displayName}
                          </span>

                          {isBoot ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-bold">
                              <Lock className="w-3 h-3" />
                              <span>Super Admin (ล็อกสิทธิ์หลัก)</span>
                            </span>
                          ) : isOfficer ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                u.officerTier === 'lead'
                                  ? 'bg-amber-100 border-amber-300 text-amber-950'
                                  : 'bg-blue-100 border-blue-300 text-blue-950'
                              }`}
                            >
                              {u.officerTier === 'lead' ? (
                                <>
                                  <Crown className="w-3 h-3" />
                                  <span>เจ้าหน้าที่ดูแลหลัก</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3" />
                                  <span>เจ้าหน้าที่ประจำงาน</span>
                                </>
                              )}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium">
                              ประชาชนผู้รับบริการ
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          {u.phone && <span className="tabular-nums">โทร: {u.phone}</span>}
                          {u.officerPosition && (
                            <span className="font-medium text-slate-800">
                              ตำแหน่ง: {u.officerPosition}
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-slate-400">
                            UID: {u.uid.slice(0, 12)}...
                          </span>
                        </div>

                        {isOfficer && (
                          <div className="pt-1 space-y-1.5">
                            {Array.isArray(u.assignedDivisions) && u.assignedDivisions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-slate-500 font-medium">กลุ่มงาน:</span>
                                {u.assignedDivisions.map((divKey) => (
                                  <span
                                    key={divKey}
                                    className="px-2 py-0.5 rounded-md border border-slate-200 bg-white text-slate-800 font-medium"
                                  >
                                    {WORK_GROUP_MAP.get(divKey)?.shortTitle || divKey}
                                  </span>
                                ))}
                              </div>
                            )}

                            {Array.isArray(u.officerPermissions) && u.officerPermissions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-slate-500 font-medium">สิทธิ์ระบบ:</span>
                                {u.officerPermissions.map((permKey) => (
                                  <span
                                    key={permKey}
                                    className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-medium"
                                  >
                                    {PERMISSION_MAP.get(permKey)?.label || permKey}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditor(u)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>{isOfficer ? 'แก้ไขสิทธิ์ / กลุ่มงาน' : 'แต่งตั้งเป็นเจ้าหน้าที่'}</span>
                        </button>

                        {isOfficer && !isBoot && (
                          confirmDemoteUid === u.uid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDemoteToCitizen(u)}
                                className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                              >
                                ยืนยันปลดสิทธิ์
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDemoteUid(null)}
                                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDemoteUid(u.uid)}
                              className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                            >
                              ปลดสิทธิ์เจ้าหน้าที่
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Role & Permissions Editor Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-perm-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveUserPermissions}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 my-8 relative"
          >
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              aria-label="ปิดหน้าต่าง"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="border-b border-slate-100 pb-3 pr-10">
              <h3
                id="user-perm-modal-title"
                className="text-base sm:text-lg font-bold text-slate-950 flex items-center gap-2"
              >
                <SlidersHorizontal className="w-5 h-5 text-blue-900" />
                <span>กำหนดบทบาทและสิทธิ์: {editingUser.displayName}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {editingUser.phone ? `โทร ${editingUser.phone} · ` : ''}
                UID: {editingUser.uid}
              </p>
            </div>

            {(() => {
              const isBoot = isBootstrappedAdminRecord(
                editingUser,
                currentUserUid,
                currentUserEmail
              );
              return (
                <div className="space-y-4">
                  {/* Role Toggle */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      ประเภทบัญชีผู้ใช้งาน
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isBoot}
                        onClick={() => setDraftRole('officer')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          draftRole === 'officer' || isBoot
                            ? 'border-blue-900 bg-blue-50 text-blue-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold">เจ้าหน้าที่ระบบหลังบ้าน (Officer)</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          เข้าใช้งานระบบหลังบ้าน และ/หรือ ระบบเรียกคิวตามสิทธิ์ที่เลือก
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={isBoot}
                        onClick={() => setDraftRole('citizen')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                          draftRole === 'citizen' && !isBoot
                            ? 'border-slate-900 bg-slate-100 text-slate-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold">ประชาชนทั่วไป (Citizen)</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {isBoot
                            ? 'ผู้ดูแลระบบหลักไม่สามารถลดสิทธิ์ตัวเองได้'
                            : 'ใช้งานเฉพาะบริการฝั่งประชาชน ไม่มีระบบหลังบ้าน'}
                        </p>
                      </button>
                    </div>
                  </div>

                  {(draftRole === 'officer' || isBoot) && (
                    <>
                      {/* Officer Tier */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-800">
                          ระดับความรับผิดชอบ
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setDraftTier('lead')}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              draftTier === 'lead' || isBoot
                                ? 'border-amber-500 bg-amber-50 text-amber-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-xs font-bold flex items-center gap-1.5">
                              <Crown className="w-3.5 h-3.5 text-amber-600" />
                              <span>เจ้าหน้าที่ที่ดูแลหลัก (Lead)</span>
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              ปลัดอำเภอหัวหน้ากลุ่มงาน / หัวหน้าฝ่ายผู้กำกับดูแลงาน
                            </p>
                          </button>

                          <button
                            type="button"
                            disabled={isBoot}
                            onClick={() => setDraftTier('staff')}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                              draftTier === 'staff' && !isBoot
                                ? 'border-blue-900 bg-blue-50 text-blue-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-xs font-bold flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                              <span>เจ้าหน้าที่ประจำงาน (Staff)</span>
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              เจ้าหน้าที่ผู้ปฏิบัติงานหน้าเคาน์เตอร์หรือประจำฝ่ายต่าง ๆ
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Position */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="officer-position-input"
                          className="block text-xs font-semibold text-slate-800"
                        >
                          ตำแหน่ง / หน้าที่ (ไม่บังคับ)
                        </label>
                        <input
                          id="officer-position-input"
                          type="text"
                          maxLength={120}
                          value={draftPosition}
                          onChange={(e) => setDraftPosition(e.target.value)}
                          placeholder="เช่น ปลัดอำเภอหัวหน้ากลุ่มงานทะเบียน, เจ้าหน้าที่หน้าเคาน์เตอร์"
                          className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_POSITION_SUGGESTIONS.map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setDraftPosition(pos)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] text-slate-700 cursor-pointer"
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Assigned Divisions */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-800">
                          กลุ่มงานที่รับผิดชอบ (เลือกได้หลายงาน)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {WORK_GROUP_DEFINITIONS.map((group) => {
                            const checked = draftDivisions.includes(group.key);
                            return (
                              <label
                                key={group.key}
                                className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-blue-900 bg-blue-50/70 text-blue-950'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleDivision(group.key)}
                                  className="mt-0.5 accent-blue-900"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold leading-snug">{group.shortTitle}</p>
                                  <p className="text-[11px] text-slate-500 leading-snug">
                                    {group.title}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Officer Permissions */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-xs font-semibold text-slate-800">
                            สิทธิ์การเข้าใช้งานระบบหลังบ้าน (เลือกอย่างน้อย 1 สิทธิ์)
                          </label>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftPermissions(PERMISSION_DEFINITIONS.map((p) => p.key))
                              }
                              className="text-blue-900 font-semibold hover:underline cursor-pointer"
                            >
                              เลือกทุกสิทธิ์
                            </button>
                            <span aria-hidden="true" className="text-slate-300">
                              |
                            </span>
                            <button
                              type="button"
                              onClick={() => setDraftPermissions([])}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              ล้างสิทธิ์ทั้งหมด
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PERMISSION_DEFINITIONS.map((perm) => {
                            const checked = draftPermissions.includes(perm.key);
                            return (
                              <label
                                key={perm.key}
                                className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePermission(perm.key)}
                                  className="mt-0.5 accent-emerald-700"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold leading-snug flex items-center gap-1">
                                    {perm.key === 'news_management' && (
                                      <Newspaper className="w-3 h-3 text-cyan-700 shrink-0" />
                                    )}
                                    <span>{perm.label}</span>
                                  </p>
                                  <p className="text-[11px] text-slate-500 leading-snug">
                                    {perm.detail}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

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
                disabled={Boolean(updatingId)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>บันทึกการกำหนดสิทธิ์</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
