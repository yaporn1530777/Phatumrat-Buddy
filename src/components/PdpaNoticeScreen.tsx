import React, { useState } from 'react';
import { Accessibility, ArrowRight, CheckCircle2, FileText, Lock, LogOut, ShieldCheck } from 'lucide-react';

interface PdpaNoticeScreenProps {
  initialAccepted?: boolean;
  onAccept: () => void;
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  userLabel?: string;
  onSignOut?: () => void;
}

export const PdpaNoticeScreen: React.FC<PdpaNoticeScreenProps> = ({
  initialAccepted = false,
  onAccept,
  accessibilityMode,
  onToggleAccessibility,
  userLabel,
  onSignOut,
}) => {
  const [checked, setChecked] = useState(initialAccepted);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-3">
          <img
            src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
            alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-blue-950 whitespace-nowrap">
            Phatumrat Buddy
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleAccessibility}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              accessibilityMode
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Accessibility className="w-3.5 h-3.5" />
            <span>{accessibilityMode ? 'โหมดตัวอักษรใหญ่: เปิดอยู่' : 'ตัวอักษรใหญ่ / ผู้สูงอายุ'}</span>
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          )}
        </div>
      </header>

      {/* Centered PDPA Policy Document Card */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex items-center">
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="border-b border-slate-100 pb-5 space-y-2">
            <p className="text-xs sm:text-sm font-medium text-blue-900">
              เข้าสู่ระบบสำเร็จ · กรุณาอ่านนโยบายความเป็นส่วนตัว (PDPA) ก่อนเข้าสู่หน้าหลัก
              {userLabel ? ` · บัญชี ${userLabel}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 leading-tight [text-wrap:balance]">
              นโยบายความเป็นส่วนตัว (Privacy Notice)
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              ที่ทำการปกครองอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของประชาชนผู้ขอรับบริการผ่านระบบ{' '}
              <span className="font-semibold text-slate-800">Phatumrat Buddy</span>{' '}
              โปรดอ่านและให้ความยินยอมก่อนเข้าสู่หน้าหลักเพื่อใช้งานบริการ
            </p>
          </div>

          {/* Policy Summary Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-700 leading-relaxed">
            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                <span>1. ข้อมูลส่วนบุคคลที่เก็บรวบรวม</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                ชื่อ-นามสกุล อีเมลจากบัญชี Google เบอร์โทรศัพท์ติดต่อ ที่อยู่ พิกัดสถานที่ (เฉพาะเมื่อท่านกดแนบพิกัด GPS) รวมถึงรูปถ่ายเอกสารหรือรายละเอียดคำขอที่ท่านยื่นผ่านระบบ
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-900 shrink-0" />
                <span>2. วัตถุประสงค์ในการใช้ข้อมูล</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                เพื่อยืนยันตัวตน จองคิวงานทะเบียนและบัตรฯ ตรวจเอกสารล่วงหน้า ดำเนินการคำขอทั้ง 5 กลุ่มงาน แจ้งเตือนวันหมดอายุเอกสารล่วงหน้า 60 วัน และนัดหน่วยบริการเคลื่อนที่ถึงบ้าน
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-900 shrink-0" />
                <span>3. การคุ้มครองข้อมูลและการแจ้งเบาะแส</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                ข้อมูลคำขอของท่านเข้าถึงได้เฉพาะตัวท่านและเจ้าหน้าที่ที่ได้รับมอบหมายเท่านั้น สำหรับการแจ้งเบาะแสยาเสพติดและอาชญากรรม ระบบจะไม่บันทึกชื่อหรืออีเมลของท่านลงในแฟ้มเบาะแส
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                <span>4. สิทธิของเจ้าของข้อมูลและช่องทางติดต่อ</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                ท่านมีสิทธิขอเข้าถึง แก้ไข หรือขอลบข้อมูลส่วนบุคคลได้ตามกฎหมาย ติดต่อที่ทำการปกครองอำเภอปทุมรัตต์ บ้านตลาด หมู่ที่ 9 ต.บัวแดง อ.ปทุมรัตต์ จ.ร้อยเอ็ด 45190 โทร.{' '}
                <a href="tel:043587170" className="text-blue-900 font-medium hover:underline tabular-nums">
                  0-4358-7170
                </a>
              </p>
            </div>
          </div>

          {/* Consent Checkbox & Action */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <label className="flex items-start gap-3 cursor-pointer select-none p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 transition-colors">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-0.5 w-5 h-5 rounded border-slate-300 text-blue-900 accent-blue-900 shrink-0 cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                ข้าพเจ้าได้อ่านและเข้าใจนโยบายความเป็นส่วนตัว (PDPA) ของที่ทำการปกครองอำเภอปทุมรัตต์แล้ว และยินยอมให้เก็บรวบรวม ใช้ และเปิดเผยข้อมูลเท่าที่จำเป็นเพื่อการให้บริการราชการตามวัตถุประสงค์ข้างต้น
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                การให้ความยินยอมนี้จำเป็นสำหรับการยืนยันตัวตนและบันทึกคิว/คำขอออนไลน์
              </p>
              <button
                type="button"
                disabled={!checked}
                onClick={onAccept}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-900 text-white text-sm sm:text-base font-semibold rounded-xl hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ยอมรับและเข้าสู่หน้าหลัก</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto px-4 sm:px-6 pb-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>Phatumrat Buddy · นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)</span>
        <span>ที่ทำการปกครองอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด</span>
      </footer>
    </div>
  );
};
