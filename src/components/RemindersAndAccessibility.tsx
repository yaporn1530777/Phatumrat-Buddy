import React, { useState } from 'react';
import {
  BellRing,
  Accessibility,
  Mic,
  Volume2,
  Truck,
  Trash2,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { collection, deleteDoc, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { DivisionId, SUBDISTRICTS } from '../data/amphoeCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MobileUnitRecord, ReminderRecord } from '../types';
import { ThaiDateField, formatIsoToDayFirst } from './ThaiDateField';

interface RemindersAndAccessibilityProps {
  user: User | null;
  reminders: ReminderRecord[];
  mobileUnits: MobileUnitRecord[];
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  onBookRenewal: (divisionId: DivisionId, serviceId: string) => void;
  onRequestSignIn: () => void;
  onVoiceNavigate: (spokenCommand: string) => void;
  onSpeakText: (text: string) => void;
}

const DOC_TYPE_LABEL: Record<ReminderRecord['docType'], string> = {
  national_id: 'บัตรประจำตัวประชาชน',
  firearm_license: 'ใบอนุญาตอาวุธปืน (ป.4)',
  business_license: 'ใบอนุญาตประกอบกิจการ (โรงแรม/สถานบริการ/ค้าของเก่า)',
  other_permit: 'เอกสารหรือใบอนุญาตอื่น ๆ',
};

const MOBILE_STATUS_LABEL: Record<MobileUnitRecord['status'], string> = {
  requested: 'ส่งคำขอนัดหมายแล้ว',
  scheduled: 'เจ้าหน้าที่นัดวันลงพื้นที่แล้ว',
  dispatched: 'หน่วยเคลื่อนที่กำลังเดินทาง',
  completed: 'ให้บริการถึงบ้านเสร็จสิ้น',
};

function getDaysRemaining(expiryDateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDateStr + 'T00:00:00');
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const RemindersAndAccessibility: React.FC<RemindersAndAccessibilityProps> = ({
  user,
  reminders,
  mobileUnits,
  accessibilityMode,
  onToggleAccessibility,
  onBookRenewal,
  onRequestSignIn,
  onVoiceNavigate,
  onSpeakText,
}) => {
  // Reminder form
  const [docType, setDocType] = useState<ReminderRecord['docType']>('national_id');
  const [remTitle, setRemTitle] = useState('');
  const [remRefNo, setRemRefNo] = useState('');
  const [expiryDate, setExpiryDate] = useState(() => {
    const in45Days = new Date(Date.now() + 45 * 86400000);
    return in45Days.toISOString().slice(0, 10);
  });

  // Mobile Unit form
  const [patientName, setPatientName] = useState('');
  const [conditionType, setConditionType] =
    useState<MobileUnitRecord['conditionType']>('bedridden');
  const [serviceNeeded, setServiceNeeded] = useState('ทำบัตรประจำตัวประชาชนผู้ป่วยติดเตียงถึงบ้าน');
  const [subdistrict, setSubdistrict] = useState(SUBDISTRICTS[0]);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState(() => {
    const in3Days = new Date(Date.now() + 3 * 86400000);
    return in3Days.toISOString().slice(0, 10);
  });

  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setNotice(null);
    setErrMsg(null);
    const payload: Record<string, unknown> = {
      userId: user.uid,
      docType,
      title: (remTitle.trim() || DOC_TYPE_LABEL[docType]).slice(0, 160),
      expiryDate,
      notifyBeforeDays: 60,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (remRefNo.trim()) {
      payload.referenceNo = remRefNo.trim().slice(0, 60);
    }

    try {
      await setDoc(doc(collection(db, 'reminders')), payload);
      setRemTitle('');
      setRemRefNo('');
      setNotice('เพิ่มรายการแจ้งเตือนวันหมดอายุล่วงหน้า 60 วันเรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg('ไม่สามารถเพิ่มรายการแจ้งเตือนได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'reminders');
    }
  };

  const handleDeleteReminder = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'reminders', id));
    } catch (err) {
      setErrMsg('ไม่สามารถลบรายการแจ้งเตือนได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.DELETE, `reminders/${id}`);
    }
  };

  const handleBookMobileUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setNotice(null);
    setErrMsg(null);
    try {
      await setDoc(doc(collection(db, 'mobile_units')), {
        userId: user.uid,
        patientName: patientName.trim().slice(0, 120),
        conditionType,
        serviceNeeded: serviceNeeded.trim().slice(0, 160),
        subdistrict,
        address: address.trim().slice(0, 300),
        phone: phone.trim().slice(0, 30),
        preferredDate,
        status: 'requested',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPatientName('');
      setAddress('');
      setPhone('');
      setNotice('ส่งคำขอนัดหมายหน่วยบริการเคลื่อนที่ถึงบ้านเรียบร้อยแล้ว เจ้าหน้าที่จะติดต่อนัดเวลาอีกครั้ง');
      onSpeakText('ส่งคำขอนัดหมายหน่วยบริการเคลื่อนที่ถึงบ้านเรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg('ไม่สามารถส่งคำขอนัดหมายได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'mobile_units');
    }
  };

  const startVoiceCommand = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrMsg('เบราว์เซอร์นี้ไม่รองรับคำสั่งเสียง กรุณาใช้ปุ่มขนาดใหญ่บนหน้าจอ');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'th-TH';
    recognition.interimResults = false;
    setListening(true);
    setErrMsg(null);
    recognition.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        onVoiceNavigate(spoken);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setErrMsg('ไม่สามารถจับเสียงพูดได้ กรุณาลองพูดใหม่อีกครั้ง');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const expiringSoonCount = reminders.filter((r) => getDaysRemaining(r.expiryDate) <= 60).length;

  return (
    <section className="space-y-8">
      {errMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Part 1: Accessibility Mode & Home-bound Mobile Unit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
            <img
              src="/src/assets/images/mobile_unit_service_1796114260393.jpg"
              alt="หน่วยบริการเคลื่อนที่อำเภอให้บริการผู้สูงอายุถึงบ้าน"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-5">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                <Accessibility className="w-5 h-5 text-blue-900" />
                โหมดผู้สูงอายุและผู้พิการ
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                ขยายขนาดตัวอักษรใหญ่พิเศษ เพิ่มขนาดปุ่มกด สั่งงานด้วยเสียงภาษาไทย และอ่านข้อความออกเสียงอัตโนมัติ
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onToggleAccessibility}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  accessibilityMode
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-slate-50 text-slate-900 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {accessibilityMode
                  ? 'ปิดโหมดตัวอักษรใหญ่พิเศษ (กำลังเปิดใช้งาน)'
                  : 'เปิดโหมดตัวอักษรใหญ่พิเศษสำหรับผู้สูงอายุ'}
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={startVoiceCommand}
                  className={`py-3 px-4 rounded-xl text-sm font-medium border flex items-center justify-center gap-2 cursor-pointer ${
                    listening
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  {listening ? 'กำลังฟังคำสั่ง...' : 'สั่งงานด้วยเสียง'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSpeakText(
                      'สวัสดีครับ ยินดีต้อนรับสู่ แอปพลิเคชัน อำเภอบัดดี้ ท่านสามารถสั่งงานด้วยเสียง เช่น จองคิวบัตรประชาชน ถามผู้ช่วยเอไอ หรือขอนัดหน่วยบริการเคลื่อนที่ถึงบ้านได้ทันที'
                    )
                  }
                  className="py-3 px-4 rounded-xl text-sm font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-blue-900" />
                  อ่านแนะนำการใช้งาน
                </button>
              </div>
              <p className="text-xs text-slate-500">
                ตัวอย่างคำสั่งเสียง: &ldquo;จองคิว&rdquo;, &ldquo;ผู้ช่วย AI&rdquo;, &ldquo;ศูนย์ดำรงธรรม&rdquo;, &ldquo;แจ้งเตือน&rdquo;
              </p>
            </div>
          </div>
        </div>

        {/* Home-bound Mobile Unit Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
              <Truck className="w-5 h-5 text-blue-900" />
              ขอนัดหมายหน่วยบริการเคลื่อนที่ถึงบ้าน (ผู้ป่วยติดเตียง / ผู้สูงอายุ)
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              จัดส่งชุดถ่ายบัตรประจำตัวประชาชนและงานทะเบียนเคลื่อนที่ให้บริการถึงบ้านโดยไม่มีค่าใช้จ่ายเพิ่ม
            </p>
          </div>

          <form onSubmit={handleBookMobileUnit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  ชื่อ-นามสกุล ผู้รับบริการ (ผู้ป่วย/ผู้สูงอายุ)
                </label>
                <input
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="ระบุชื่อ-นามสกุล"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  กลุ่มเป้าหมาย
                </label>
                <select
                  value={conditionType}
                  onChange={(e) =>
                    setConditionType(e.target.value as MobileUnitRecord['conditionType'])
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="bedridden">ผู้ป่วยติดเตียง</option>
                  <option value="elderly_80plus">ผู้สูงอายุ 80 ปีขึ้นไป เดินทางลำบาก</option>
                  <option value="disability">ผู้พิการที่ต้องการความช่วยเหลือพิเศษ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  บริการที่ต้องการ
                </label>
                <input
                  type="text"
                  required
                  value={serviceNeeded}
                  onChange={(e) => setServiceNeeded(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">
                  วันที่สะดวกให้หน่วยเคลื่อนที่เข้าพบ
                </label>
                <ThaiDateField
                  required
                  min={new Date().toISOString().slice(0, 10)}
                  value={preferredDate}
                  onChange={setPreferredDate}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1.5">ตำบล</label>
                <select
                  value={subdistrict}
                  onChange={(e) => setSubdistrict(e.target.value)}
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
                  เบอร์โทรศัพท์ผู้ติดต่อ/ญาติ
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08x-xxx-xxxx"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                บ้านเลขที่ และจุดสังเกตในการเดินทาง
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="เช่น 45/2 หมู่ 3 ซอยตรงข้ามโรงเรียน..."
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-6 bg-blue-900 text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors cursor-pointer"
            >
              {user
                ? 'ขอนัดหมายหน่วยบริการเคลื่อนที่ถึงบ้าน'
                : 'เข้าสู่ระบบ Google เพื่อขอนัดหมายหน่วยเคลื่อนที่'}
            </button>
          </form>

          {user && mobileUnits.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-900">รายการนัดหมายหน่วยเคลื่อนที่</h4>
              {mobileUnits.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {m.patientName} · {m.serviceNeeded}
                    </p>
                    <p className="text-slate-500 mt-0.5 tabular-nums">
                      {m.subdistrict} · วันที่ขอรับบริการ {formatIsoToDayFirst(m.preferredDate)}
                    </p>
                  </div>
                  <span className="font-semibold text-blue-900">
                    {MOBILE_STATUS_LABEL[m.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Part 2: 60-Day Expiry Smart Reminder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleAddReminder}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <BellRing className="w-5 h-5 text-blue-900" />
              ระบบแจ้งเตือนวันหมดอายุล่วงหน้า 60 วัน
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              บันทึกวันหมดอายุบัตรประชาชน ใบอนุญาตปืน หรือใบอนุญาตประกอบกิจการ เพื่อเตือนก่อนครบกำหนด 60 วัน
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">ประเภทเอกสาร</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as ReminderRecord['docType'])}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
            >
              <option value="national_id">บัตรประจำตัวประชาชน</option>
              <option value="firearm_license">ใบอนุญาตอาวุธปืน (ป.4)</option>
              <option value="business_license">ใบอนุญาตประกอบกิจการ (โรงแรม/สถานบริการ/ค้าของเก่า)</option>
              <option value="other_permit">เอกสารสำคัญอื่น ๆ</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              ชื่อเรียกเอกสาร
            </label>
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder={`เช่น ${DOC_TYPE_LABEL[docType]} ของฉัน`}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                วันหมดอายุ
              </label>
              <ThaiDateField
                required
                value={expiryDate}
                onChange={setExpiryDate}
                className="py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                เลขที่อ้างอิง (ถ้ามี)
              </label>
              <input
                type="text"
                value={remRefNo}
                onChange={(e) => setRemRefNo(e.target.value)}
                placeholder="เช่น ป.4-123/67"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-blue-900 text-white text-sm font-medium rounded-xl hover:bg-blue-800 cursor-pointer"
          >
            {user ? 'บันทึกวันหมดอายุเข้าสู่ Smart Reminder' : 'เข้าสู่ระบบ Google เพื่อบันทึกแจ้งเตือน'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-blue-900" />
                รายการแจ้งเตือนเอกสารของคุณ
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เอกสารที่เหลืออายุไม่เกิน 60 วันจะขึ้นแจ้งเตือนให้จองคิวต่ออายุทันที
              </p>
            </div>
            {expiringSoonCount > 0 && (
              <span className="text-xs font-semibold text-amber-800 tabular-nums">
                ใกล้หมดอายุ {expiringSoonCount} รายการ
              </span>
            )}
          </div>

          {!user ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อดูและจัดการแจ้งเตือนวันหมดอายุเอกสาร
            </p>
          ) : reminders.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              ยังไม่มีรายการแจ้งเตือน — เพิ่มวันหมดอายุบัตรประชาชนหรือใบอนุญาตทางซ้ายมือ
            </p>
          ) : (
            <div className="space-y-3">
              {reminders.map((r) => {
                const daysLeft = getDaysRemaining(r.expiryDate);
                const isUrgent = daysLeft <= 60;
                const isExpired = daysLeft < 0;
                return (
                  <div
                    key={r.id}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isExpired
                        ? 'bg-red-50/70 border-red-200'
                        : isUrgent
                        ? 'bg-amber-50/70 border-amber-200'
                        : 'bg-slate-50/50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{DOC_TYPE_LABEL[r.docType]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">หมดอายุ {formatIsoToDayFirst(r.expiryDate)}</span>
                        {r.referenceNo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{r.referenceNo}</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900">{r.title}</h4>
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          isExpired
                            ? 'text-red-700'
                            : isUrgent
                            ? 'text-amber-800'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isExpired
                          ? `หมดอายุแล้ว ${Math.abs(daysLeft)} วัน`
                          : isUrgent
                          ? `แจ้งเตือนล่วงหน้า 60 วัน: เหลืออีก ${daysLeft} วัน`
                          : `สถานะปกติ (เหลืออีก ${daysLeft} วัน)`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onBookRenewal(
                            r.docType === 'national_id' ? 'registration' : 'licensing',
                            r.docType === 'national_id'
                              ? 'id_new_renew_lost'
                              : 'lic_firearm_p3_p4'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        <span>จองคิวต่ออายุ</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(r.id)}
                        className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                        aria-label="ลบแจ้งเตือน"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
