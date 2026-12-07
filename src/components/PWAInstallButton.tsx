import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppLang } from '../i18n';

interface PWAInstallButtonProps {
  lang?: AppLang;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang = 'th' }) => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void promptInstall();
          } else {
            setShowIOSGuide(true);
          }
        }}
        className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
      >
        {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>
          {lang === 'en'
            ? isIOS
              ? 'Add to Home'
              : 'Install App'
            : isIOS
            ? 'เพิ่มลงหน้าจอโฮม'
            : 'ติดตั้งแอป'}
        </span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-guide-title"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4 relative">
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              aria-label={lang === 'en' ? 'Close' : 'ปิด'}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 pr-6">
              <h3 id="ios-pwa-guide-title" className="text-base font-bold text-slate-900">
                {lang === 'en'
                  ? 'Install on iPhone / iPad'
                  : 'วิธีติดตั้งแอปบน iPhone / iPad'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {lang === 'en'
                  ? 'Installing to the Home Screen enables standalone app mode and system queue notifications.'
                  : 'ติดตั้งลงหน้าจอโฮมเพื่อให้เปิดใช้งานเต็มจอและรองรับการแจ้งเตือนคิวบนหน้าจอล็อก'}
              </p>
            </div>

            <ol className="text-xs sm:text-sm text-slate-700 space-y-2.5 list-decimal pl-5">
              <li>
                {lang === 'en'
                  ? 'Tap the Share button at the bottom bar of Safari.'
                  : 'แตะปุ่ม "แชร์" (สัญลักษณ์สี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบด้านล่างของ Safari'}
              </li>
              <li>
                {lang === 'en'
                  ? 'Scroll down and tap "Add to Home Screen".'
                  : 'เลื่อนลงแล้วเลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)'}
              </li>
              <li>
                {lang === 'en'
                  ? 'Open the app from your Home Screen and tap "Allow Notifications".'
                  : 'เปิดแอปจากไอคอนบนหน้าจอโฮม แล้วกดอนุญาตการแจ้งเตือนคิว'}
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 transition-colors cursor-pointer"
            >
              {lang === 'en' ? 'Got it' : 'เข้าใจแล้ว'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
