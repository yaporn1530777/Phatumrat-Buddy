import React, { useState } from 'react';
import {
  Accessibility,
  Mic,
  Volume2,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileText,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { SUBDISTRICTS } from '../data/amphoeCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MobileUnitRecord } from '../types';
import { ThaiDateField, formatIsoToDayFirst } from './ThaiDateField';

interface RemindersAndAccessibilityProps {
  user: User | null;
  mobileUnits: MobileUnitRecord[];
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  onRequestSignIn: () => void;
  onVoiceNavigate: (spokenCommand: string) => void;
  onSpeakText: (text: string) => void;
}

const MOBILE_STATUS_LABEL: Record<MobileUnitRecord['status'], string> = {
  requested: 'ส่งคำขอนัดหมายแล้ว',
  scheduled: 'เจ้าหน้าที่นัดวันลงพื้นที่แล้ว',
  dispatched: 'หน่วยเคลื่อนที่กำลังเดินทาง',
  completed: 'ให้บริการถึงบ้านเสร็จสิ้น',
};

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const RemindersAndAccessibility: React.FC<RemindersAndAccessibilityProps> = ({
  user,
  mobileUnits,
  accessibilityMode,
  onToggleAccessibility,
  onRequestSignIn,
  onVoiceNavigate,
  onSpeakText,
}) => {
  // Mobile Unit form
  const [patientName, setPatientName] = useState('');
  const [conditionType, setConditionType] =
    useState<MobileUnitRecord['conditionType']>('bedridden');
  const [serviceNeeded, setServiceNeeded] = useState('ทำบัตรประจำตัวประชาชนผู้ป่วยติดเตียงถึงบ้าน');
  const [subdistrict, setSubdistrict] = useState(SUBDISTRICTS[0]);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState(() => getLocalIsoDate(3));

  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleBookMobileUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequestSignIn();
    setNotice(null);
    setErrMsg(null);
    if (phone.trim().length < 6) {
      setErrMsg('กรุณากรอกเบอร์โทรศัพท์ผู้ติดต่ออย่างน้อย 6 หลัก');
      return;
    }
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
                ตัวอย่างคำสั่งเสียง: &ldquo;จองคิว&rdquo;, &ldquo;ผู้ช่วย AI&rdquo;, &ldquo;ศูนย์ดำรงธรรม&rdquo;, &ldquo;หน่วยเคลื่อนที่&rdquo;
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

          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  แบบรับคำร้องขอทำบัตรนอกสถานที่ (กรณีผู้ป่วยติดเตียง คนชรา และผู้พิการ)
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  เอกสาร PDF 2 หน้า (แบบคำร้อง และใบแนบภาพถ่ายผู้ป่วย / ผังแผนที่บ้าน)
                </p>
              </div>
            </div>
            <a
              href="/assets/aistudio/__________________________________________80fa43a7.pdf"
              download="แบบฟอร์มถ่ายบัตรประจำตัวประชาชนเคลื่อนที่.pdf"
              className="px-4 py-2.5 rounded-xl bg-blue-900 text-white hover:bg-blue-800 text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลดแบบฟอร์ม PDF</span>
            </a>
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
                  min={getLocalIsoDate(0)}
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
    </section>
  );
};
