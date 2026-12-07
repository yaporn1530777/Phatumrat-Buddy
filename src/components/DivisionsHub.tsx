import React, { useState, useMemo } from 'react';
import {
  FileText,
  ShieldAlert,
  Scale,
  CloudRain,
  Users,
  Lock,
  MapPin,
  Upload,
  CheckCircle2,
  AlertCircle,
  Phone,
  ArrowRight,
  Crosshair,
  Building2,
  Compass,
  Briefcase,
  IdCard,
  FileBadge,
  ShieldCheck,
  ChevronDown,
  BookOpen,
  ExternalLink,
  Globe,
  Ticket,
  CalendarClock,
  CalendarCheck,
  Footprints,
} from 'lucide-react';
import {
  BORA_MANUAL_URL,
  BORA_REGISTRATION_MANUAL,
  BoraManualCategoryId,
  CIVIC_SERVICES,
  DISTRICT_OFFICE_CATEGORIES,
  DISTRICT_OFFICE_DESKS,
  DIVISIONS,
  DivisionId,
  PATHUM_RAT_DISTRICT_INFO,
  PERMIT_CATEGORIES,
  SUBDISTRICTS,
} from '../data/amphoeCatalog';
import { User } from 'firebase/auth';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import {
  DamrongdhamaRecord,
  DisasterReportRecord,
  OfficeRequestRecord,
  PermitRecord,
} from '../types';
import { db, handleFirestoreError, isPhoneCitizenEmail, OperationType } from '../firebase';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { ThaiDateField, formatIsoToDayFirst } from './ThaiDateField';

interface DivisionsHubProps {
  user: User | null;
  activeDivision: DivisionId;
  onChangeDivision: (div: DivisionId) => void;
  onBookServiceQueue: (
    divisionId: DivisionId,
    serviceId: string,
    mode?: 'online' | 'walkin'
  ) => void;
  onRequestSignIn: () => void;
  permits: PermitRecord[];
  damrongCases: DamrongdhamaRecord[];
  disasters: DisasterReportRecord[];
  officeRequests: OfficeRequestRecord[];
}

const PERMIT_STATUS_LABEL: Record<PermitRecord['status'], string> = {
  submitted: 'ยื่นคำขอแล้ว',
  document_check: 'กำลังตรวจเอกสาร',
  field_inspection: 'ตรวจสถานที่/คุณสมบัติ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่ผ่านการพิจารณา',
};

const CASE_STATUS_LABEL: Record<DamrongdhamaRecord['status'], string> = {
  received: 'รับเรื่องเข้าระบบ',
  investigating: 'อยู่ระหว่างตรวจสอบข้อเท็จจริง',
  mediation_scheduled: 'นัดหมายไกล่เกลี่ย',
  resolved: 'ยุติเรื่อง / ดำเนินการเสร็จสิ้น',
};

const DISASTER_STATUS_LABEL: Record<DisasterReportRecord['status'], string> = {
  reported: 'แจ้งเหตุแล้ว',
  verifying: 'กำนัน/ผู้ใหญ่บ้านกำลังสำรวจ',
  relief_dispatched: 'จัดส่งถุงยังชีพ/อนุมัติเยียวยา',
  completed: 'ช่วยเหลือเสร็จสิ้น',
};

const OFFICE_STATUS_LABEL: Record<OfficeRequestRecord['status'], string> = {
  submitted: 'ลงรับเรื่องสารบรรณแล้ว',
  in_review: 'อยู่ระหว่างเสนอพิจารณา/ดำเนินการ',
  approved: 'อนุมัติคำขอแล้ว',
  completed: 'ดำเนินการเสร็จสิ้น',
  rejected: 'ไม่ผ่านการพิจารณา / ส่งคืนแก้ไข',
};

const DIVISION_LAUNCHER_META: Record<
  DivisionId,
  {
    shortMobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    bgClass: string;
  }
> = {
  registration: {
    shortMobileLabel: 'ทะเบียนฯ',
    icon: IdCard,
    bgClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white border border-sky-600/80 shadow-sm shadow-sky-900/20',
  },
  licensing: {
    shortMobileLabel: 'ปกครอง-อนุญาต',
    icon: FileBadge,
    bgClass: 'bg-gradient-to-br from-slate-700 to-slate-800 text-white border border-slate-800 shadow-sm shadow-slate-900/20',
  },
  damrongdhama: {
    shortMobileLabel: 'ดำรงธรรม',
    icon: Scale,
    bgClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border border-amber-600/80 shadow-sm shadow-amber-900/20',
  },
  local_admin: {
    shortMobileLabel: 'ความมั่นคง',
    icon: ShieldCheck,
    bgClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border border-emerald-700/80 shadow-sm shadow-emerald-900/20',
  },
  district_office: {
    shortMobileLabel: 'สำนักงาน',
    icon: Building2,
    bgClass: 'bg-gradient-to-br from-violet-600 to-purple-700 text-white border border-violet-700/80 shadow-sm shadow-violet-900/20',
  },
};

const MANUAL_CATEGORY_META: Record<
  BoraManualCategoryId,
  {
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    bgClass: string;
  }
> = {
  civil: {
    shortLabel: 'ทะเบียนราษฎร',
    icon: Users,
    bgClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white border border-sky-600/80 shadow-sm shadow-sky-900/20',
  },
  general: {
    shortLabel: 'ทะเบียนทั่วไป',
    icon: FileText,
    bgClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border border-amber-600/80 shadow-sm shadow-amber-900/20',
  },
  idcard: {
    shortLabel: 'บัตรประชาชน',
    icon: IdCard,
    bgClass: 'bg-gradient-to-br from-rose-600 to-rose-700 text-white border border-rose-700/80 shadow-sm shadow-rose-900/20',
  },
  nationality: {
    shortLabel: 'งานสัญชาติ',
    icon: Globe,
    bgClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border border-emerald-700/80 shadow-sm shadow-emerald-900/20',
  },
};

export const DivisionsHub: React.FC<DivisionsHubProps> = ({
  user,
  activeDivision,
  onChangeDivision,
  onBookServiceQueue,
  onRequestSignIn,
  permits,
  damrongCases,
  disasters,
  officeRequests,
}) => {
  // Licensing state
  const [permitCategory, setPermitCategory] =
    useState<PermitRecord['permitCategory']>('firearm_p3_p4');
  const [permitReqType, setPermitReqType] = useState<'new' | 'renew'>('new');
  const [permitTitle, setPermitTitle] = useState('');
  const [permitDetails, setPermitDetails] = useState('');

  // Damrongdhama state
  const [caseType, setCaseType] = useState<'complaint' | 'mediation'>('complaint');
  const [caseCategory, setCaseCategory] = useState('ปัญหาที่ดินทำกิน');
  const [caseTopic, setCaseTopic] = useState('');
  const [caseDesc, setCaseDesc] = useState('');
  const [caseLocationText, setCaseLocationText] = useState('');
  const [caseGps, setCaseGps] = useState<{ lat: number; lng: number } | null>(null);
  const [caseEvidenceUrl, setCaseEvidenceUrl] = useState('');

  // Local Admin: Disaster + Directory
  const [disasterType, setDisasterType] = useState<DisasterReportRecord['disasterType']>('flood');
  const [disasterSubdistrict, setDisasterSubdistrict] = useState(SUBDISTRICTS[0]);
  const [disasterVillageNo, setDisasterVillageNo] = useState('หมู่ที่ 1');
  const [affectedMembers, setAffectedMembers] = useState(3);
  const [assistanceNeeded, setAssistanceNeeded] =
    useState<DisasterReportRecord['assistanceNeeded']>('both');
  const [disasterDesc, setDisasterDesc] = useState('');
  const [disasterGps, setDisasterGps] = useState<{ lat: number; lng: number } | null>(null);

  // Anonymous Tip
  const [tipCategory, setTipCategory] = useState<'narcotics' | 'crime' | 'illegal_weapon' | 'human_trafficking'>('narcotics');
  const [tipSubdistrict, setTipSubdistrict] = useState(SUBDISTRICTS[0]);
  const [tipLocation, setTipLocation] = useState('');
  const [tipDesc, setTipDesc] = useState('');
  const [tipTrackingReceipt, setTipTrackingReceipt] = useState<string | null>(null);

  // District Office (Division 05) state
  const [officeCategory, setOfficeCategory] =
    useState<OfficeRequestRecord['requestCategory']>('official_letter');
  const [officeOrg, setOfficeOrg] = useState('');
  const [officeSubject, setOfficeSubject] = useState('');
  const [officeTargetDate, setOfficeTargetDate] = useState('');
  const [officePhone, setOfficePhone] = useState('');
  const [officeDetails, setOfficeDetails] = useState('');

  // Registration & BORA 1548 Manual state
  const [regGroupFilter, setRegGroupFilter] = useState<
    | 'ทั้งหมด'
    | 'บัตรประจำตัวประชาชน'
    | 'ทะเบียนราษฎร'
    | 'ทะเบียนทั่วไป'
    | 'งานสัญชาติ'
    | 'เรื่องอื่น ๆ'
  >('ทั้งหมด');
  const [activeManualCat, setActiveManualCat] = useState<BoraManualCategoryId | null>(null);
  const [expandedManualTopicId, setExpandedManualTopicId] = useState<string | null>(null);

  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const registrationServices = useMemo(() => {
    const base = CIVIC_SERVICES.filter((s) => s.divisionId === 'registration');
    if (regGroupFilter === 'ทั้งหมด') return base;
    return base.filter((s) => s.subGroup === regGroupFilter);
  }, [regGroupFilter]);

  const activeManualCategory = useMemo(
    () =>
      activeManualCat
        ? BORA_REGISTRATION_MANUAL.find((c) => c.id === activeManualCat) || null
        : null,
    [activeManualCat]
  );

  const captureGps = (target: 'damrong' | 'disaster') => {
    setErrMsg(null);
    if (!navigator.geolocation) {
      setErrMsg('อุปกรณ์นี้ไม่รองรับการระบุพิกัด GPS กรุณาระบุชื่อสถานที่แทน');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        if (target === 'damrong') {
          setCaseGps(coords);
          if (!caseLocationText) {
            setCaseLocationText(`พิกัด GPS ${coords.lat}, ${coords.lng}`);
          }
        } else {
          setDisasterGps(coords);
        }
        setNotice(`ดึงพิกัด GPS สำเร็จ (${coords.lat}, ${coords.lng})`);
      },
      () => {
        setErrMsg('ไม่สามารถดึงพิกัด GPS ได้ กรุณาอนุญาตการเข้าถึงตำแหน่งหรือกรอกชื่อสถานที่');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitPermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setSubmitting(true);
    setNotice(null);
    setErrMsg(null);
    const citizenDisplayName = (
      user.displayName ||
      (!isPhoneCitizenEmail(user.email) ? user.email : '') ||
      'ผู้ยื่นคำขอ'
    ).slice(0, 120);
    try {
      await setDoc(doc(collection(db, 'permits')), {
        userId: user.uid,
        applicantName: citizenDisplayName,
        permitCategory,
        requestType: permitReqType,
        subjectTitle: permitTitle.trim().slice(0, 160),
        details: permitDetails.trim().slice(0, 1500),
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPermitTitle('');
      setPermitDetails('');
      setNotice('ยื่นคำขออนุญาตทางปกครองเรียบร้อยแล้ว สามารถติดตามสถานะได้ทันที');
    } catch (err) {
      setErrMsg('ไม่สามารถยื่นคำขอได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'permits');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDamrong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setSubmitting(true);
    setNotice(null);
    setErrMsg(null);
    const citizenDisplayName = (
      user.displayName ||
      (!isPhoneCitizenEmail(user.email) ? user.email : '') ||
      'ผู้ร้องเรียน'
    ).slice(0, 120);
    const payload: Record<string, unknown> = {
      userId: user.uid,
      reporterName: citizenDisplayName,
      caseType,
      category: caseCategory.slice(0, 80),
      topic: caseTopic.trim().slice(0, 160),
      description: caseDesc.trim().slice(0, 2000),
      status: 'received',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (caseGps) {
      payload.gpsLat = caseGps.lat;
      payload.gpsLng = caseGps.lng;
    }
    if (caseLocationText.trim()) {
      payload.locationText = caseLocationText.trim().slice(0, 250);
    }
    if (caseEvidenceUrl) {
      payload.evidenceDataUrl = caseEvidenceUrl;
    }

    try {
      await setDoc(doc(collection(db, 'damrongdhama')), payload);
      setCaseTopic('');
      setCaseDesc('');
      setCaseLocationText('');
      setCaseGps(null);
      setCaseEvidenceUrl('');
      setNotice('ส่งเรื่องถึงศูนย์ดำรงธรรมอำเภอเรียบร้อยแล้ว เจ้าหน้าที่จะดำเนินการตรวจสอบและแจ้งความคืบหน้า');
    } catch (err) {
      setErrMsg('ไม่สามารถส่งเรื่องได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'damrongdhama');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDisaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setSubmitting(true);
    setNotice(null);
    setErrMsg(null);
    const citizenDisplayName = (
      user.displayName ||
      (!isPhoneCitizenEmail(user.email) ? user.email : '') ||
      'ผู้แจ้งเหตุ'
    ).slice(0, 120);
    const payload: Record<string, unknown> = {
      userId: user.uid,
      reporterName: citizenDisplayName,
      disasterType,
      subdistrict: disasterSubdistrict,
      villageNo: disasterVillageNo.trim().slice(0, 30),
      affectedMembers: Math.max(1, Math.min(1000, Number(affectedMembers) || 1)),
      assistanceNeeded,
      description: disasterDesc.trim().slice(0, 1500),
      status: 'reported',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (disasterGps) {
      payload.gpsLat = disasterGps.lat;
      payload.gpsLng = disasterGps.lng;
    }

    try {
      await setDoc(doc(collection(db, 'disasters')), payload);
      setDisasterDesc('');
      setDisasterGps(null);
      setNotice('แจ้งเหตุสาธารณภัยและคำขอรับความช่วยเหลือเรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg('ไม่สามารถแจ้งเหตุสาธารณภัยได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'disasters');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAnonymousTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setSubmitting(true);
    setNotice(null);
    setErrMsg(null);
    const trackingCode = `TIP-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      await setDoc(doc(collection(db, 'security_tips')), {
        trackingCode,
        tipCategory,
        subdistrict: tipSubdistrict,
        locationDetail: tipLocation.trim().slice(0, 250),
        description: tipDesc.trim().slice(0, 2000),
        isAnonymous: true,
        status: 'received',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTipLocation('');
      setTipDesc('');
      setTipTrackingReceipt(trackingCode);
      setNotice(
        `ส่งเบาะแสแบบปกปิดตัวตนสำเร็จ รหัสอ้างอิง ${trackingCode} (ระบบไม่บันทึกชื่อหรืออีเมลของคุณลงในแฟ้มเบาะแส)`
      );
    } catch (err) {
      setErrMsg('ไม่สามารถส่งเบาะแสได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'security_tips');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOfficeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setSubmitting(true);
    setNotice(null);
    setErrMsg(null);

    const citizenDisplayName = (
      user.displayName ||
      (!isPhoneCitizenEmail(user.email) ? user.email : '') ||
      'ผู้ยื่นเรื่อง'
    ).slice(0, 120);

    const payload: Record<string, unknown> = {
      userId: user.uid,
      applicantName: citizenDisplayName,
      requestCategory: officeCategory,
      subject: officeSubject.trim().slice(0, 160),
      details: officeDetails.trim().slice(0, 1500),
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (officeOrg.trim()) {
      payload.organizationName = officeOrg.trim().slice(0, 160);
    }
    if (officeTargetDate.trim()) {
      payload.targetDate = officeTargetDate.trim();
    }
    if (officePhone.trim()) {
      payload.phone = officePhone.trim().slice(0, 30);
    }

    try {
      await setDoc(doc(collection(db, 'office_requests')), payload);
      setOfficeOrg('');
      setOfficeSubject('');
      setOfficeTargetDate('');
      setOfficePhone('');
      setOfficeDetails('');
      setNotice('ส่งเรื่องเข้างานสำนักงานอำเภอ (สารบรรณกลาง) เรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg('ไม่สามารถส่งเรื่องได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'office_requests');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 sm:space-y-6">
      {/* Large 5-Icon Division Launcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-5">
          {DIVISIONS.map((div) => {
            const meta = DIVISION_LAUNCHER_META[div.id];
            const DivIcon = meta.icon;
            const active = activeDivision === div.id;
            return (
              <button
                key={div.id}
                type="button"
                onClick={() => {
                  onChangeDivision(div.id);
                  setNotice(null);
                  setErrMsg(null);
                }}
                aria-pressed={active}
                className="min-h-[44px] flex flex-col items-center justify-start gap-2 py-1 rounded-2xl transition-opacity cursor-pointer group"
              >
                <span
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center transition-all duration-150 ${
                    meta.bgClass
                  } ${
                    active
                      ? 'ring-3 ring-blue-950 ring-offset-2 shadow-md scale-105'
                      : 'opacity-95 group-hover:opacity-100 group-hover:shadow-md group-hover:-translate-y-0.5'
                  }`}
                >
                  <DivIcon className="w-8 h-8 sm:w-9 sm:h-9 stroke-[2.1]" />
                </span>
                <span
                  className={`text-xs sm:text-sm leading-tight text-center ${
                    active ? 'font-bold text-blue-950' : 'font-semibold text-slate-700'
                  }`}
                >
                  {meta.shortMobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {errMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Registration & Civil ID + BORA 1548 Manual */}
      {activeDivision === 'registration' && (
        <div className="space-y-6">
          {/* Separated Queue Icons: Online Booking vs Walk-in */}
          <div className="bg-gradient-to-br from-sky-50 to-blue-50/70 border border-sky-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
                <Ticket className="w-5 h-5 text-blue-900 shrink-0" />
                <span>ระบบจองคิวงานทะเบียนและบัตรประจำตัวประชาชน</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                เลือกช่องทางเข้ารับบริการที่สะดวก: จองคิวออนไลน์ล่วงหน้า หรือรับบัตรคิว Walk in เพื่อเข้าใช้บริการวันนี้ทันที
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() =>
                  onBookServiceQueue('registration', 'id_new_renew_lost', 'online')
                }
                className="min-h-[76px] p-4 rounded-2xl bg-white border border-rose-200 hover:border-rose-400 hover:shadow-sm transition-all flex items-center gap-4 text-left cursor-pointer group"
              >
                <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 to-rose-700 text-white border border-rose-700/80 shadow-sm shadow-rose-900/20 flex items-center justify-center shrink-0 group-hover:-translate-y-0.5 transition-transform">
                  <CalendarCheck className="w-7 h-7 stroke-[2.1]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-bold text-slate-900">
                    จองคิวออนไลน์
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    เลือกวัน ช่วงเวลา และจุดบริการล่วงหน้า (เลขคิว 1-001, 3-001...)
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-rose-700 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onBookServiceQueue('registration', 'id_new_renew_lost', 'walkin')
                }
                className="min-h-[76px] p-4 rounded-2xl bg-white border border-emerald-200 hover:border-emerald-400 hover:shadow-sm transition-all flex items-center gap-4 text-left cursor-pointer group"
              >
                <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white border border-emerald-600/80 shadow-sm shadow-emerald-900/20 flex items-center justify-center shrink-0 group-hover:-translate-y-0.5 transition-transform">
                  <Footprints className="w-7 h-7 stroke-[2.1]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-bold text-slate-900">Walk in</div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    รับบัตรคิวหน้าเคาน์เตอร์สำหรับเข้ารับบริการวันนี้ทันที (เลขคิว W1-001...)
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-700 shrink-0" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 space-y-3">
              <div>
                <h2 className="text-base sm:text-xl font-semibold text-slate-900">
                  รายการบริการงานทะเบียนและบัตรประจำตัวประชาชน
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  เลือกบริการเพื่อดูรายการเอกสารที่ต้องเตรียมตามคู่มือกรมการปกครอง (สายด่วน 1548) และเลือกจองคิวออนไลน์หรือ Walk in
                </p>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {(
                  [
                    'ทั้งหมด',
                    'บัตรประจำตัวประชาชน',
                    'ทะเบียนราษฎร',
                    'ทะเบียนทั่วไป',
                    'งานสัญชาติ',
                    'เรื่องอื่น ๆ',
                  ] as const
                ).map((group) => {
                  const isActive = regGroupFilter === group;
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => setRegGroupFilter(group)}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100 hover:border-slate-400'
                      }`}
                    >
                      {group}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {registrationServices.map((service) => {
                const isExpanded = expandedServiceId === service.id;
                return (
                  <div
                    key={service.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-medium text-blue-900">{service.subGroup}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">~{service.estimatedMinutes} นาที</span>
                        <span aria-hidden="true">·</span>
                        <span>{service.feeText}</span>
                      </div>
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                        {service.name}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {service.description}
                      </p>
                      {isExpanded && (
                        <ul className="text-xs text-slate-600 space-y-1.5 pt-2.5 border-t border-slate-200/70">
                          {service.requiredDocs.map((d) => (
                            <li key={d} className="leading-relaxed">
                              • {d}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onBookServiceQueue('registration', service.id, 'online')
                        }
                        className="flex-1 min-w-[116px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-700 text-white text-xs font-semibold rounded-lg hover:bg-rose-800 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>จองคิวออนไลน์</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onBookServiceQueue('registration', service.id, 'walkin')
                        }
                        className="flex-1 min-w-[92px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Footprints className="w-3.5 h-3.5 shrink-0" />
                        <span>Walk in</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedServiceId(isExpanded ? null : service.id)
                        }
                        className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-100 hover:border-slate-400 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{isExpanded ? 'ซ่อนเอกสาร' : 'ดูเอกสาร'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Official BORA Call Center 1548 Citizen Manual — Icon Button Grid */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-900 shrink-0" />
                <span>คู่มือปฏิบัติงานและบริการประชาชน (กรมการปกครอง สายด่วน 1548)</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                แตะปุ่มไอคอนเพื่อดูหลักเกณฑ์ เอกสาร ขั้นตอน และค่าธรรมเนียมกลาง หรือเปิดคู่มือต้นฉบับ
              </p>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-5">
              {BORA_REGISTRATION_MANUAL.map((cat) => {
                const meta = MANUAL_CATEGORY_META[cat.id];
                const CatIcon = meta.icon;
                const isActive = activeManualCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        setActiveManualCat(null);
                        setExpandedManualTopicId(null);
                      } else {
                        setActiveManualCat(cat.id);
                        setExpandedManualTopicId(cat.topics[0]?.id ?? null);
                      }
                    }}
                    aria-pressed={isActive}
                    className="min-h-[44px] flex flex-col items-center justify-start gap-2 py-1 rounded-2xl transition-opacity cursor-pointer group"
                  >
                    <span
                      className={`w-15 h-15 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center transition-all duration-150 ${
                        meta.bgClass
                      } ${
                        isActive
                          ? 'ring-3 ring-blue-950 ring-offset-2 shadow-md scale-105'
                          : 'opacity-95 group-hover:opacity-100 group-hover:shadow-md group-hover:-translate-y-0.5'
                      }`}
                    >
                      <CatIcon className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.1]" />
                    </span>
                    <span
                      className={`text-xs sm:text-sm leading-tight text-center ${
                        isActive ? 'font-bold text-blue-950' : 'font-semibold text-slate-800'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}

              <a
                href={BORA_MANUAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex flex-col items-center justify-start gap-2 py-1 rounded-2xl transition-opacity cursor-pointer group"
              >
                <span className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center bg-gradient-to-br from-blue-900 to-slate-900 text-amber-300 border border-blue-950 shadow-sm shadow-blue-950/25 transition-all duration-150 opacity-95 group-hover:opacity-100 group-hover:shadow-md group-hover:-translate-y-0.5">
                  <ExternalLink className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.1]" />
                </span>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-tight text-center">
                  เว็บ 1548
                </span>
              </a>
            </div>

            {activeManualCategory && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm sm:text-base font-semibold text-blue-950">
                    {activeManualCategory.title}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveManualCat(null);
                      setExpandedManualTopicId(null);
                    }}
                    className="min-h-[44px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ปิดคู่มือ
                  </button>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {activeManualCategory.topics.map((topic) => {
                const open = expandedManualTopicId === topic.id;
                return (
                  <div key={topic.id} className="bg-white">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedManualTopicId(open ? null : topic.id)
                      }
                      aria-expanded={open}
                      className="w-full min-h-[44px] px-4 py-3.5 flex items-start justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <div className="space-y-1">
                        <div className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                          {topic.title}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {topic.feeSummary}
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 mt-1 transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {open && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/40 space-y-3 text-xs sm:text-sm">
                        <div>
                          <div className="font-semibold text-slate-800 mb-1">
                            หลักเกณฑ์และระยะเวลาตามกฎหมาย
                          </div>
                          <p className="text-slate-600 leading-relaxed">
                            {topic.ruleSummary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                          <div>
                            <div className="font-semibold text-slate-800 mb-1.5">
                              เอกสารและหลักฐานที่ใช้
                            </div>
                            <ul className="space-y-1 text-slate-600">
                              {topic.docs.map((docItem) => (
                                <li key={docItem} className="leading-relaxed">
                                  • {docItem}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-800 mb-1.5">
                              ขั้นตอนการติดต่อและค่าธรรมเนียม
                            </div>
                            <ol className="space-y-1 text-slate-600 list-decimal list-inside">
                              {topic.steps.map((step) => (
                                <li key={step} className="leading-relaxed">
                                  {step}
                                </li>
                              ))}
                            </ol>
                            <p className="text-xs font-medium text-blue-900 mt-2 tabular-nums">
                              ค่าธรรมเนียม: {topic.feeSummary}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onBookServiceQueue('registration', topic.linkedServiceId, 'online')
                            }
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-rose-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-rose-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <CalendarCheck className="w-3.5 h-3.5" />
                            <span>จองคิวออนไลน์</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onBookServiceQueue('registration', topic.linkedServiceId, 'walkin')
                            }
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Footprints className="w-3.5 h-3.5" />
                            <span>Walk in</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Division 2: Local Administration & Administrative Licensing */}
      {activeDivision === 'licensing' && (
        <div className="space-y-8">
          {/* Admin & Permits Smart Queue Banner */}
          <div className="bg-gradient-to-br from-slate-50 to-blue-50/60 border border-slate-300 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-slate-800" />
                  ระบบจองคิวงานปกครองและใบอนุญาต (ล่วงหน้า)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  นัดหมายยื่นเอกสารตัวจริง ตรวจคุณสมบัติ หรือสอบถามงานปกครอง ณ ที่ว่าการอำเภอปทุมรัตต์ (ช่องหมายเลข 7 · ออกบัตรคิว 7-001 เป็นต้นไป)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onBookServiceQueue('licensing', 'lic_firearm_p3_p4')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 text-white text-sm font-semibold rounded-xl hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarClock className="w-4 h-4" />
                <span>จองคิวงานปกครอง</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CIVIC_SERVICES.filter((s) => s.divisionId === 'licensing').map((svc) => (
                <div
                  key={svc.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{svc.name}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{svc.description}</p>
                    <p className="text-[11px] font-medium text-slate-500 mt-2 tabular-nums">
                      เวลา ~{svc.estimatedMinutes} นาที · {svc.feeText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookServiceQueue('licensing', svc.id)}
                    className="w-full py-2 px-3 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>จองคิวบริการนี้</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSubmitPermit}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-900" />
                  งานปกครองและการอนุญาตทางปกครองออนไลน์
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  ยื่นคำขอใหม่หรือต่ออายุใบอนุญาตทางปกครองทั้ง 5 ประเภท พร้อมติดตามผลพิจารณาทุกขั้นตอน
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    ประเภทใบอนุญาต
                  </label>
                  <select
                    value={permitCategory}
                    onChange={(e) =>
                      setPermitCategory(e.target.value as PermitRecord['permitCategory'])
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                  >
                    {PERMIT_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    ลักษณะคำขอ
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPermitReqType('new')}
                      className={`py-2.5 px-3 rounded-lg text-sm font-medium border cursor-pointer ${
                        permitReqType === 'new'
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      ยื่นคำขอใหม่
                    </button>
                    <button
                      type="button"
                      onClick={() => setPermitReqType('renew')}
                      className={`py-2.5 px-3 rounded-lg text-sm font-medium border cursor-pointer ${
                        permitReqType === 'renew'
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      ต่ออายุใบอนุญาต
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  ชื่อกิจการ / อาวุธปืน / มูลนิธิ หรือหัวข้อคำขอ
                </label>
                <input
                  type="text"
                  required
                  value={permitTitle}
                  onChange={(e) => setPermitTitle(e.target.value)}
                  placeholder="เช่น ขออนุญาต ป.3 ขนาด 9 มม. เพื่อป้องกันชีวิตและทรัพย์สิน หรือ ต่ออายุโรงแรม..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  รายละเอียดประกอบคำขอ / สถานที่ตั้ง / เลขที่ใบอนุญาตเดิม
                </label>
                <textarea
                  rows={3}
                  required
                  value={permitDetails}
                  onChange={(e) => setPermitDetails(e.target.value)}
                  placeholder="ระบุเหตุผลความจำเป็น ที่ตั้งสถานประกอบการ หรือเลขที่ใบอนุญาตเดิม"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-blue-900 text-white text-sm font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  {user ? (submitting ? 'กำลังส่งคำขอ...' : 'ยื่นคำขออนุญาตออนไลน์') : 'เข้าสู่ระบบ Google เพื่อยื่นคำขอ'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3">
                ติดตามสถานะคำขอใบอนุญาตของคุณ
              </h3>
              {!user ? (
                <p className="text-sm text-slate-500 py-6">
                  กรุณาเข้าสู่ระบบด้วย Google เพื่อติดตามผลพิจารณาใบอนุญาต
                </p>
              ) : permits.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">ยังไม่มีคำขอใบอนุญาตในระบบ</p>
              ) : (
                <div className="space-y-3">
                  {permits.map((p) => {
                    const catName =
                      PERMIT_CATEGORIES.find((c) => c.id === p.permitCategory)?.name || p.permitCategory;
                    return (
                      <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                        <div className="text-xs text-slate-500">
                          <span>{catName}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{p.requestType === 'new' ? 'ขอใหม่' : 'ต่ออายุ'}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">{p.subjectTitle}</h4>
                        <p className="text-xs text-slate-600">{p.details}</p>
                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                          <span className="text-slate-500">สถานะพิจารณา:</span>
                          <span
                            className={`font-semibold ${
                              p.status === 'approved'
                                ? 'text-emerald-700'
                                : p.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-blue-900'
                            }`}
                          >
                            {PERMIT_STATUS_LABEL[p.status]}
                          </span>
                        </div>
                        {p.officerNote && (
                          <p className="text-xs text-slate-700 bg-white p-2 rounded border border-slate-200">
                            เจ้าหน้าที่: {p.officerNote}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Local Administration: Pathum Rat District Administrative Office Profile & 8 Subdistricts */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="text-xs font-medium text-blue-900">
                  งานปกครองท้องที่ · {PATHUM_RAT_DISTRICT_INFO.sourceLabel}
                </p>
                <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 flex items-center gap-2 mt-1">
                  <Building2 className="w-5 h-5 text-blue-900 shrink-0" />
                  <span>{PATHUM_RAT_DISTRICT_INFO.officeName}</span>
                </h2>
                <p className="text-sm text-slate-600 mt-1 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>{PATHUM_RAT_DISTRICT_INFO.address}</span>
                </p>
              </div>
              <a
                href={`tel:${PATHUM_RAT_DISTRICT_INFO.phone.replace(/-/g, '')}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <Phone className="w-4 h-4" />
                โทร / แฟกซ์ {PATHUM_RAT_DISTRICT_INFO.phone}
              </a>
            </div>

            {/* Key Stats & Motto */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    คำขวัญอำเภอปทุมรัตต์
                  </h3>
                  <p className="text-sm font-medium text-slate-900 mt-1 leading-relaxed">
                    “{PATHUM_RAT_DISTRICT_INFO.motto}”
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500">พื้นที่อำเภอ</div>
                    <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      {PATHUM_RAT_DISTRICT_INFO.areaSqKm}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">การปกครองท้องที่</div>
                    <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      {PATHUM_RAT_DISTRICT_INFO.totalTambons} ตำบล · {PATHUM_RAT_DISTRICT_INFO.totalVillages} หมู่บ้าน
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">องค์กรปกครองท้องถิ่น</div>
                    <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      9 แห่ง
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-500">ประวัติการจัดตั้งอำเภอ</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {PATHUM_RAT_DISTRICT_INFO.historySummary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-blue-900" />
                    อาณาเขตติดต่อ
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    {PATHUM_RAT_DISTRICT_INFO.borders.map((b) => (
                      <div key={b.direction} className="text-slate-700">
                        <span className="font-semibold text-slate-900">{b.direction}:</span>{' '}
                        {b.neighbor}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 8 Subdistricts Table */}
              <div className="lg:col-span-7">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    เขตการปกครองส่วนภูมิภาคและท้องถิ่น (8 ตำบล · {PATHUM_RAT_DISTRICT_INFO.localOrgSummary})
                  </h3>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">ตำบล</th>
                        <th className="py-2.5 px-3 font-semibold whitespace-nowrap">จำนวนหมู่บ้าน</th>
                        <th className="py-2.5 px-3 font-semibold">องค์กรปกครองส่วนท้องถิ่น</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {PATHUM_RAT_DISTRICT_INFO.tambons.map((t) => (
                        <tr
                          key={t.name}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                            {t.name}
                            {t.note && (
                              <span className="block text-[11px] font-normal text-blue-900">
                                {t.note}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                            {t.villagesCount} หมู่บ้าน
                          </td>
                          <td className="py-2.5 px-3">{t.localAuthorities}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Division 3: Damrongdhama Center & Dispute Mediation */}
      {activeDivision === 'damrongdhama' && (
        <div className="space-y-6">
          {/* Damrongdhama Smart Queue Banner */}
          <div className="bg-gradient-to-br from-amber-50 to-orange-50/60 border border-amber-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-amber-700" />
                  ระบบจองคิวศูนย์ดำรงธรรมอำเภอ (ล่วงหน้า)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  นัดหมายเข้าพบเจ้าหน้าที่ ณ ที่ว่าการอำเภอปทุมรัตต์ (ช่องหมายเลข 2 · ออกบัตรคิว 2-001 เป็นต้นไป) พร้อมเสียงเรียกคิวอัตโนมัติ
                </p>
              </div>
              <button
                type="button"
                onClick={() => onBookServiceQueue('damrongdhama', 'damrong_complaint')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 text-white text-sm font-semibold rounded-xl hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarClock className="w-4 h-4" />
                <span>จองคิวศูนย์ดำรงธรรม</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CIVIC_SERVICES.filter((s) => s.divisionId === 'damrongdhama').map((svc) => (
                <div
                  key={svc.id}
                  className="bg-white border border-amber-200/80 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{svc.name}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{svc.description}</p>
                    <p className="text-[11px] font-medium text-slate-500 mt-2 tabular-nums">
                      เวลาโดยประมาณ ~{svc.estimatedMinutes} นาที · {svc.feeText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookServiceQueue('damrongdhama', svc.id)}
                    className="w-full py-2 px-3 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>จองคิวบริการนี้</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSubmitDamrong}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
            >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                <Scale className="w-5 h-5 text-blue-900" />
                ศูนย์ดำรงธรรมอำเภอ & อำนวยความเป็นธรรม
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                แจ้งเรื่องร้องเรียน-ร้องทุกข์ พร้อมแนบภาพถ่ายและพิกัด GPS หรือขอนัดไกล่เกลี่ยข้อพิพาททางแพ่ง/อาญา
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setCaseType('complaint');
                  setCaseCategory('ปัญหาที่ดินทำกิน');
                }}
                className={`py-2.5 px-4 rounded-xl text-sm font-medium border cursor-pointer ${
                  caseType === 'complaint'
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                แจ้งเรื่องร้องเรียน - ร้องทุกข์
              </button>
              <button
                type="button"
                onClick={() => {
                  setCaseType('mediation');
                  setCaseCategory('ไกล่เกลี่ยข้อพิพาททางแพ่ง');
                }}
                className={`py-2.5 px-4 rounded-xl text-sm font-medium border cursor-pointer ${
                  caseType === 'mediation'
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                ขอรับการไกล่เกลี่ยข้อพิพาท
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  หมวดหมู่เรื่อง
                </label>
                <select
                  value={caseCategory}
                  onChange={(e) => setCaseCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  {caseType === 'complaint' ? (
                    <>
                      <option value="ปัญหาที่ดินทำกิน">ปัญหาที่ดินทำกิน / รุกล้ำเขต</option>
                      <option value="หนี้นอกระบบ">ปัญหาหนี้นอกระบบ / ดอกเบี้ยเกินกฎหมาย</option>
                      <option value="เสียงรบกวนและมลพิษ">เหตุเดือดร้อนรำคาญ / เสียงรบกวน</option>
                      <option value="สาธารณูปโภคและบริการรัฐ">ปัญหาสาธารณูปโภค / ร้องเรียนบริการ</option>
                      <option value="เรื่องอื่น ๆ">เรื่องอื่น ๆ</option>
                    </>
                  ) : (
                    <>
                      <option value="ไกล่เกลี่ยข้อพิพาททางแพ่ง">ไกล่เกลี่ยข้อพิพาททางแพ่ง (หนี้สิน/สัญญา/ที่ดิน)</option>
                      <option value="ไกล่เกลี่ยข้อพิพาททางอาญา">ไกล่เกลี่ยข้อพิพาททางอาญาอันยอมความได้</option>
                      <option value="ข้อพิพาทในชุมชน/ครอบครัว">ข้อพิพาทในครอบครัวและเพื่อนบ้าน</option>
                      <option value="เรื่องอื่น ๆ">เรื่องอื่น ๆ</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  หัวข้อเรื่อง
                </label>
                <input
                  type="text"
                  required
                  value={caseTopic}
                  onChange={(e) => setCaseTopic(e.target.value)}
                  placeholder="สรุปประเด็นปัญหาหรือข้อพิพาทสั้นๆ"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                รายละเอียดเหตุการณ์ / ข้อเรียกร้อง
              </label>
              <textarea
                rows={3}
                required
                value={caseDesc}
                onChange={(e) => setCaseDesc(e.target.value)}
                placeholder="อธิบายข้อเท็จจริง วันเวลาที่เกิดเหตุ และความต้องการให้ศูนย์ดำรงธรรมช่วยเหลือ"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  สถานที่เกิดเหตุ / พิกัด GPS
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={caseLocationText}
                    onChange={(e) => setCaseLocationText(e.target.value)}
                    placeholder="ระบุสถานที่ หรือกดปุ่มดึงพิกัด"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => captureGps('damrong')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 shrink-0 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    ดึง GPS
                  </button>
                </div>
                {caseGps && (
                  <p className="text-xs text-emerald-700 font-mono tabular-nums mt-1">
                    พิกัด: {caseGps.lat}, {caseGps.lng}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  แนบภาพถ่ายหลักฐาน
                </label>
                <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4 text-blue-900" />
                  <span>{caseEvidenceUrl ? 'แนบภาพแล้ว (คลิกเปลี่ยน)' : 'เลือกภาพหลักฐาน'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const url = await compressImageToDataUrl(file);
                        setCaseEvidenceUrl(url);
                      } catch (err) {
                        setErrMsg(err instanceof Error ? err.message : 'อัปโหลดภาพไม่สำเร็จ');
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 cursor-pointer"
            >
              {user ? (submitting ? 'กำลังส่งเรื่อง...' : 'ยื่นเรื่องต่อศูนย์ดำรงธรรมอำเภอ') : 'เข้าสู่ระบบ Google เพื่อส่งเรื่อง'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3">
              ติดตามสถานะเรื่องร้องเรียนและไกล่เกลี่ย
            </h3>
            {!user ? (
              <p className="text-sm text-slate-500 py-6">
                กรุณาเข้าสู่ระบบด้วย Google เพื่อติดตามความคืบหน้าเรื่องของคุณ
              </p>
            ) : damrongCases.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">ยังไม่มีเรื่องร้องเรียนหรือคำขอไกล่เกลี่ย</p>
            ) : (
              <div className="space-y-3">
                {damrongCases.map((c) => (
                  <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                    <div className="text-xs text-slate-500">
                      <span>{c.caseType === 'complaint' ? 'ร้องเรียน-ร้องทุกข์' : 'ไกล่เกลี่ยข้อพิพาท'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{c.category}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900">{c.topic}</h4>
                    <p className="text-xs text-slate-600">{c.description}</p>
                    {c.locationText && (
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{c.locationText}</span>
                      </p>
                    )}
                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                      <span className="text-slate-500">ความคืบหน้า:</span>
                      <span
                        className={`font-semibold ${
                          c.status === 'resolved' ? 'text-emerald-700' : 'text-blue-900'
                        }`}
                      >
                        {CASE_STATUS_LABEL[c.status]}
                      </span>
                    </div>
                    {c.timelineNote && (
                      <p className="text-xs text-slate-700 bg-white p-2 rounded border border-slate-200">
                        บันทึกเจ้าหน้าที่: {c.timelineNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Division 4: Security & Public Order (Separated from Local Admin) */}
      {activeDivision === 'local_admin' && (
        <div className="space-y-8">
          {/* Security Operations Overview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  งานความมั่นคงและการรักษาความสงบเรียบร้อย
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  กลุ่ม/ฝ่ายความมั่นคง ที่ว่าการอำเภอปทุมรัตต์ ดูแลการป้องกันและปราบปรามยาเสพติด จัดระเบียบสังคม และชุดปฏิบัติการพิเศษฝ่ายปกครอง (อส.)
                </p>
              </div>
              <a
                href={`tel:${PATHUM_RAT_DISTRICT_INFO.phone.replace(/-/g, '')}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <Phone className="w-4 h-4" />
                ศูนย์ประสานงาน {PATHUM_RAT_DISTRICT_INFO.phone}
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  ป้องกันและปราบปรามยาเสพติด
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  ศูนย์ปฏิบัติการป้องกันและปราบปรามยาเสพติดอำเภอ (ศป.ปส.อ.) รับแจ้งเบาะแสผู้ค้า-ผู้เสพ และประสานส่งต่อเข้าสู่กระบวนการบำบัดฟื้นฟู
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  จัดระเบียบสังคมและความสงบเรียบร้อย
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  ตรวจสอบสถานบริการ การพนัน อาวุธปืนผิดกฎหมาย และการค้ามนุษย์ ร่วมกับกองร้อยอาสารักษาดินแดน (อส.) และตำรวจในพื้นที่
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  สายด่วนความมั่นคงและเหตุฉุกเฉิน
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                  ศูนย์ดำรงธรรม 1567 · แจ้งเหตุด่วน 191 · แจ้งเบาะแสยาเสพติด ป.ป.ส. 1386 · อำเภอปทุมรัตต์ {PATHUM_RAT_DISTRICT_INFO.phone}
                </p>
              </div>
            </div>
          </div>

          {/* Disaster Relief (Security & Public Safety Division) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSubmitDisaster}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <CloudRain className="w-5 h-5 text-blue-900" />
                  แจ้งเหตุสาธารณภัยและขอรับความช่วยเหลือ
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  แจ้งภัยพิบัติน้ำท่วม ไฟไหม้ ภัยแล้ง หรือวาตภัย เพื่อประสานสำรวจความเสียหายและขอรับถุงยังชีพ-เงินเยียวยา
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'flood', label: 'อุทกภัย (น้ำท่วม)' },
                  { id: 'fire', label: 'อัคคีภัย (ไฟไหม้)' },
                  { id: 'drought', label: 'ภัยแล้ง' },
                  { id: 'storm', label: 'วาตภัย (พายุ)' },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setDisasterType(d.id as DisasterReportRecord['disasterType'])
                    }
                    className={`py-2.5 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                      disasterType === d.id
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">ตำบล</label>
                  <select
                    value={disasterSubdistrict}
                    onChange={(e) => setDisasterSubdistrict(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {SUBDISTRICTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    หมู่ที่ / ชุมชน
                  </label>
                  <input
                    type="text"
                    required
                    value={disasterVillageNo}
                    onChange={(e) => setDisasterVillageNo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    ผู้ประสบภัย (คน)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={affectedMembers}
                    onChange={(e) => setAffectedMembers(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    ความช่วยเหลือที่ต้องการ
                  </label>
                  <select
                    value={assistanceNeeded}
                    onChange={(e) =>
                      setAssistanceNeeded(
                        e.target.value as DisasterReportRecord['assistanceNeeded']
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="both">ขอรับทั้งถุงยังชีพและเงินเยียวยา</option>
                    <option value="relief_bag">ขอรับถุงยังชีพเร่งด่วน</option>
                    <option value="compensation">ขอรับเงินเยียวยาความเสียหาย</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => captureGps('disaster')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <Crosshair className="w-4 h-4" />
                  {disasterGps
                    ? `แนบพิกัดแล้ว (${disasterGps.lat}, ${disasterGps.lng})`
                    : 'แนบพิกัด GPS จุดประสบภัย'}
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  รายละเอียดความเสียหาย
                </label>
                <textarea
                  rows={3}
                  required
                  value={disasterDesc}
                  onChange={(e) => setDisasterDesc(e.target.value)}
                  placeholder="ระบุระดับน้ำ ความเสียหายของบ้านเรือนหรือพื้นที่เกษตรกรรม"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 cursor-pointer"
              >
                {user ? (submitting ? 'กำลังส่งข้อมูล...' : 'ส่งคำขอรับการช่วยเหลือสาธารณภัย') : 'เข้าสู่ระบบ Google เพื่อแจ้งเหตุ'}
              </button>
            </form>

            {/* Disaster Reports List */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3">
                รายการแจ้งเหตุสาธารณภัยของคุณ
              </h3>
              {!user ? (
                <p className="text-sm text-slate-500 py-6">
                  กรุณาเข้าสู่ระบบเพื่อดูสถานะการจัดส่งความช่วยเหลือ
                </p>
              ) : disasters.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">ยังไม่มีรายการแจ้งเหตุสาธารณภัย</p>
              ) : (
                <div className="space-y-3">
                  {disasters.map((d) => (
                    <div key={d.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                      <div className="text-xs text-slate-500">
                        <span>{d.subdistrict}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{d.villageNo}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{d.affectedMembers} คน</span>
                      </div>
                      <p className="text-sm font-medium text-slate-900">{d.description}</p>
                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                        <span className="text-slate-500">สถานะช่วยเหลือ:</span>
                        <span className="font-semibold text-blue-900">
                          {DISASTER_STATUS_LABEL[d.status]}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Anonymous Narcotics & Crime Tip */}
          <form
            onSubmit={handleSubmitAnonymousTip}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-700" />
                งานความมั่นคง: แจ้งเบาะแสยาเสพติดและอาชญากรรม (ปกปิดตัวตน)
              </h3>
              <p className="text-sm text-slate-600 mt-1 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  โหมดปกปิดตัวตนผู้แจ้ง 100% ระบบไม่บันทึกชื่อ อีเมล หรือข้อมูลส่วนบุคคลลงในแฟ้มเบาะแส ส่งตรงถึงฝ่ายความมั่นคงอำเภอ
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  ประเภทเบาะแส
                </label>
                <select
                  value={tipCategory}
                  onChange={(e) =>
                    setTipCategory(
                      e.target.value as
                        | 'narcotics'
                        | 'crime'
                        | 'illegal_weapon'
                        | 'human_trafficking'
                    )
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="narcotics">การค้า / แพร่ระบาดยาเสพติด</option>
                  <option value="crime">อาชญากรรม / ผู้มีอิทธิพล / บ่อนการพนัน</option>
                  <option value="illegal_weapon">อาวุธปืนและวัตถุระเบิดผิดกฎหมาย</option>
                  <option value="human_trafficking">การค้ามนุษย์ / แรงงานผิดกฎหมาย</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  พื้นที่ตำบล
                </label>
                <select
                  value={tipSubdistrict}
                  onChange={(e) => setTipSubdistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  {SUBDISTRICTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  จุดสังเกต / พิกัดสถานที่ต้องสงสัย
                </label>
                <input
                  type="text"
                  required
                  value={tipLocation}
                  onChange={(e) => setTipLocation(e.target.value)}
                  placeholder="เช่น ซอยข้างวัด... บ้านร้างท้ายหมู่บ้าน..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                รายละเอียดพฤติการณ์ที่พบเห็น
              </label>
              <textarea
                rows={3}
                required
                value={tipDesc}
                onChange={(e) => setTipDesc(e.target.value)}
                placeholder="ระบุลักษณะบุคคล ยานพาหนะ หรือพฤติการณ์ที่ต้องการให้ชุดปฏิบัติการพิเศษอำเภอตรวจสอบ"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            {tipTrackingReceipt && (
              <div className="p-4 rounded-xl bg-slate-900 text-white text-sm space-y-1">
                <p className="font-semibold">ส่งเบาะแสถึงฝ่ายความมั่นคงอำเภอเรียบร้อยแล้ว</p>
                <p className="text-xs text-slate-300 font-mono tabular-nums">
                  รหัสอ้างอิงเบาะแส: {tipTrackingReceipt} (ไม่มีการเก็บข้อมูลผู้แจ้งในเอกสาร)
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-red-700 text-white text-sm font-medium rounded-xl hover:bg-red-800 transition-colors cursor-pointer"
            >
              {user
                ? submitting
                  ? 'กำลังเข้ารหัสส่งข้อมูล...'
                  : 'ส่งเบาะแสแบบปกปิดตัวตนถึงฝ่ายความมั่นคง'
                : 'ยืนยันตัวตนเพื่อป้องกันสแปมและส่งเบาะแสแบบปกปิดตัวตน'}
            </button>
          </form>
        </div>
      )}

      {/* Division 5: District Office (General Administration, Secretariat, Finance, Hall Booking & Public Information) */}
      {activeDivision === 'district_office' && (
        <div className="space-y-8">
          {/* Office Desks Overview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-blue-900" />
                  งานสำนักงานอำเภอ (บริหารงานทั่วไป สารบรรณ และการเงิน)
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  ฝ่ายอำนวยการ ที่ว่าการอำเภอปทุมรัตต์ ให้บริการงานสารบรรณกลาง ขอใช้หอประชุมอำเภอ ศูนย์ข้อมูลข่าวสาร พ.ร.บ. 2540 และงานการเงิน/เสมียนตราอำเภอ
                </p>
              </div>
              <a
                href={`tel:${PATHUM_RAT_DISTRICT_INFO.phone.replace(/-/g, '')}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <Phone className="w-4 h-4" />
                สายตรงสำนักงานอำเภอ {PATHUM_RAT_DISTRICT_INFO.phone}
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {DISTRICT_OFFICE_DESKS.map((desk) => (
                <div
                  key={desk.title}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                >
                  <h3 className="text-sm font-semibold text-slate-900">{desk.title}</h3>
                  <p className="text-xs font-medium text-blue-900">{desk.lead}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{desk.detail}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums pt-1 border-t border-slate-200/70">
                    เวลาทำการ: {desk.hours}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Personnel & Organization Chart of Pathum Rat District Administrative Office */}
          <div
            id="personnel-org"
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 scroll-mt-20"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-900 shrink-0" />
                  <span>ข้อมูลผู้บริหารตามโครงสร้างของที่ทำการปกครองอำเภอปทุมรัตต์</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  จังหวัดร้อยเอ็ด · {PATHUM_RAT_DISTRICT_INFO.personnelOrg.asOfDate}
                </p>
              </div>
              <a
                href={PATHUM_RAT_DISTRICT_INFO.personnelOrg.pdfPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-blue-900 hover:bg-slate-100 transition-colors self-start sm:self-auto whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>ดูเอกสารผังบุคลากร (PDF)</span>
              </a>
            </div>

            {/* Tier 1: District Chief */}
            <div className="flex flex-col items-center">
              <div className="w-full max-w-md rounded-xl border border-blue-900 bg-blue-950 text-white px-5 py-4 flex flex-col items-center text-center gap-2.5">
                <img
                  src={PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.photoUrl}
                  alt={PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.name}
                  className="w-24 h-28 object-cover object-top rounded-lg border-2 border-blue-200/80 bg-blue-900 shadow-sm"
                />
                <div className="space-y-1">
                  <div className="text-base font-semibold">
                    ({PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.name})
                  </div>
                  <div className="text-xs font-medium text-blue-200">
                    {PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.position}
                  </div>
                  <a
                    href={`tel:${PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 text-xs text-blue-100 hover:text-white tabular-nums pt-0.5"
                  >
                    <Phone className="w-3 h-3" />
                    <span>โทร. {PATHUM_RAT_DISTRICT_INFO.personnelOrg.districtChief.phone}</span>
                  </a>
                </div>
              </div>

              {/* Vertical connector */}
              <div className="w-px h-5 bg-slate-300" aria-hidden="true" />

              {/* Tier 2: Head of Administration Group */}
              <div className="w-full max-w-md rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4 flex flex-col items-center text-center gap-2.5">
                <img
                  src={PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.photoUrl}
                  alt={PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.name}
                  className="w-20 h-24 object-cover object-top rounded-lg border border-blue-300 bg-white shadow-sm"
                />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    ({PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.name})
                  </div>
                  <div className="text-xs font-medium text-blue-900">
                    {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.position}{' '}
                    {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.unitLabel}
                  </div>
                  <a
                    href={`tel:${PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 text-xs text-slate-700 hover:text-blue-900 tabular-nums pt-0.5"
                  >
                    <Phone className="w-3 h-3 text-blue-900" />
                    <span>โทร. {PATHUM_RAT_DISTRICT_INFO.personnelOrg.headOfAdminGroup.phone}</span>
                  </a>
                </div>
              </div>

              {/* Branch connector */}
              <div className="w-px h-5 bg-slate-300" aria-hidden="true" />
              <div className="hidden lg:block w-3/4 h-px bg-slate-300" aria-hidden="true" />
            </div>

            {/* Tier 3: 6 Operational Groups */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {PATHUM_RAT_DISTRICT_INFO.personnelOrg.units.map((unit) => (
                <div
                  key={unit.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1 border-b border-slate-200/80 pb-2.5">
                    <h4 className="text-sm font-semibold text-blue-950">{unit.unitName}</h4>
                    <p className="text-xs text-slate-500 leading-relaxed">{unit.scope}</p>
                  </div>
                  <div className="space-y-3">
                    {unit.members.map((m, idx) => (
                      <div
                        key={`${unit.id}-${m.name}-${idx}`}
                        className={`flex items-start gap-3 text-xs ${
                          idx > 0 ? 'pt-3 border-t border-slate-200/70' : ''
                        }`}
                      >
                        <img
                          src={m.photoUrl}
                          alt={m.name}
                          className="w-16 h-20 object-cover object-top rounded-lg border border-slate-300 bg-white shrink-0 shadow-xs"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-slate-900 leading-snug">
                            ({m.name})
                          </div>
                          <div className="text-slate-700 leading-snug">
                            {m.position}
                            {m.unitLabel ? ` · ${m.unitLabel}` : ''}
                          </div>
                          <a
                            href={`tel:${m.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1 text-blue-900 hover:underline tabular-nums pt-1"
                          >
                            <Phone className="w-3 h-3 shrink-0" />
                            <span>โทร. {m.phone}</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Form */}
            <form
              onSubmit={handleSubmitOfficeRequest}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-lg font-semibold text-slate-900">
                  ยื่นหนังสือ / คำขอรับบริการงานสำนักงานอำเภอออนไลน์
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  ส่งหนังสือประสานงาน จองใช้หอประชุมอำเภอ ขอข้อมูลข่าวสาร หรือติดต่อเสมียนตราอำเภอ พร้อมติดตามผลรับเรื่อง
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    ประเภทงานสำนักงานอำเภอ
                  </label>
                  <select
                    value={officeCategory}
                    onChange={(e) =>
                      setOfficeCategory(e.target.value as OfficeRequestRecord['requestCategory'])
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                  >
                    {DISTRICT_OFFICE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    หน่วยงาน / องค์กร / ตำบล (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={officeOrg}
                    onChange={(e) => setOfficeOrg(e.target.value)}
                    placeholder="เช่น อบต.บัวแดง, โรงเรียน, หรือประชาชนทั่วไป"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  เรื่อง / หัวข้อคำขอ
                </label>
                <input
                  type="text"
                  required
                  value={officeSubject}
                  onChange={(e) => setOfficeSubject(e.target.value)}
                  placeholder="เช่น ขออนุญาตใช้หอประชุมอำเภอปทุมรัตต์ เพื่อจัดประชุม..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    วันที่ต้องการใช้สถานที่ / นัดหมาย (ถ้ามี)
                  </label>
                  <ThaiDateField
                    value={officeTargetDate}
                    onChange={setOfficeTargetDate}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    เบอร์โทรศัพท์ติดต่อกลับ
                  </label>
                  <input
                    type="tel"
                    value={officePhone}
                    onChange={(e) => setOfficePhone(e.target.value)}
                    placeholder="เช่น 08x-xxx-xxxx"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  รายละเอียด / เลขที่หนังสืออ้างอิง
                </label>
                <textarea
                  rows={3}
                  required
                  value={officeDetails}
                  onChange={(e) => setOfficeDetails(e.target.value)}
                  placeholder="ระบุรายละเอียด จำนวนผู้เข้าร่วม เวลาที่ต้องการใช้สถานที่ หรือเอกสารที่ต้องการขอรับข้อมูล"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 cursor-pointer"
              >
                {user
                  ? submitting
                    ? 'กำลังส่งเรื่องเข้าสารบรรณ...'
                    : 'ส่งคำขอเข้างานสำนักงานอำเภอ'
                  : 'เข้าสู่ระบบ Google เพื่อยื่นเรื่อง'}
              </button>
            </form>

            {/* Status Tracking List */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3">
                รายการงานสำนักงานอำเภอของคุณ
              </h3>
              {!user ? (
                <p className="text-sm text-slate-500 py-6">
                  กรุณาเข้าสู่ระบบด้วย Google เพื่อติดตามเลขรับเรื่องและการพิจารณา
                </p>
              ) : officeRequests.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">ยังไม่มีคำขอในหมวดงานสำนักงานอำเภอ</p>
              ) : (
                <div className="space-y-3">
                  {officeRequests.map((req) => {
                    const catName =
                      DISTRICT_OFFICE_CATEGORIES.find((c) => c.id === req.requestCategory)?.name ||
                      req.requestCategory;
                    return (
                      <div
                        key={req.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                      >
                        <div className="text-xs text-slate-500">
                          <span>{catName}</span>
                          {req.targetDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="tabular-nums">วันที่ {formatIsoToDayFirst(req.targetDate)}</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">{req.subject}</h4>
                        <p className="text-xs text-slate-600">{req.details}</p>
                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs">
                          <span className="text-slate-500">สถานะ:</span>
                          <span
                            className={`font-semibold ${
                              req.status === 'approved' || req.status === 'completed'
                                ? 'text-emerald-700'
                                : req.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-blue-900'
                            }`}
                          >
                            {OFFICE_STATUS_LABEL[req.status]}
                          </span>
                        </div>
                        {req.officerNote && (
                          <p className="text-xs text-slate-700 bg-white p-2 rounded border border-slate-200">
                            หมายเหตุสำนักงานอำเภอ: {req.officerNote}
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
      )}
    </section>
  );
};
