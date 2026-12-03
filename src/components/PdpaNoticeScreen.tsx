import React, { useState } from 'react';
import { Accessibility, ArrowLeft, ArrowRight, CheckCircle2, FileText, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { AppLang, TRANSLATIONS } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

interface PdpaNoticeScreenProps {
  initialAccepted?: boolean;
  onAccept: () => void;
  onBack?: () => void;
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  userLabel?: string;
  onSignOut?: () => void;
  lang: AppLang;
  onChangeLang: (lang: AppLang) => void;
}

export const PdpaNoticeScreen: React.FC<PdpaNoticeScreenProps> = ({
  initialAccepted = false,
  onAccept,
  onBack,
  accessibilityMode,
  onToggleAccessibility,
  userLabel,
  onSignOut,
  lang,
  onChangeLang,
}) => {
  const [checked, setChecked] = useState(initialAccepted);
  const t = TRANSLATIONS[lang];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(166,28,70,0.05),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(22,51,96,0.05),_transparent_55%)] bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-3">
          <img
            src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
            alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-white ring-1 ring-rose-200/80 shadow-2xs shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-blue-950 whitespace-nowrap">
            {t.brand}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200/90 bg-white/95 text-xs font-medium text-slate-700 hover:bg-slate-100 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.nav.back}</span>
            </button>
          )}
          <LanguageSwitcher lang={lang} onChange={onChangeLang} compact />

          <button
            type="button"
            onClick={onToggleAccessibility}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              accessibilityMode
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-white/95 text-slate-700 border-slate-200/90 hover:bg-slate-100 shadow-2xs'
            }`}
          >
            <Accessibility className="w-3.5 h-3.5" />
            <span>{accessibilityMode ? t.a11yLongOn : t.a11yLongOff}</span>
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200/90 bg-white/95 text-xs font-medium text-slate-700 hover:bg-slate-100 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.pdpa.signOut}</span>
            </button>
          )}
        </div>
      </header>

      {/* Centered PDPA Policy Document Card */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex items-center">
        <div className="w-full bg-white/95 border border-slate-200/90 shadow-sm rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="border-b border-slate-100 pb-5 space-y-2">
            <p className="text-xs sm:text-sm font-semibold text-rose-700">
              {t.pdpa.stepPrefix}
              {userLabel ? ` · ${t.pdpa.accountPrefix} ${userLabel}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 leading-tight [text-wrap:balance]">
              {t.pdpa.title}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t.pdpa.introPre}{' '}
              <span className="font-semibold text-slate-800">{t.brand}</span>{' '}
              {t.pdpa.introPost}
            </p>
          </div>

          {/* Policy Summary Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-700 leading-relaxed">
            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                <span>{t.pdpa.sec1Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">{t.pdpa.sec1Body}</p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-rose-700 shrink-0" />
                <span>{t.pdpa.sec2Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">{t.pdpa.sec2Body}</p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-900 shrink-0" />
                <span>{t.pdpa.sec3Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">{t.pdpa.sec3Body}</p>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-slate-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-rose-700 shrink-0" />
                <span>{t.pdpa.sec4Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {t.pdpa.sec4Body}{' '}
                <a href="tel:043587170" className="text-rose-700 font-semibold hover:underline tabular-nums">
                  0-4358-7170
                </a>
              </p>
            </div>
          </div>

          {/* Consent Checkbox & Action */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <label className="flex items-start gap-3 cursor-pointer select-none p-4 rounded-xl border border-blue-200/70 bg-blue-50/50 hover:bg-blue-50/80 transition-colors">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-0.5 w-5 h-5 rounded border-slate-300 text-blue-900 accent-blue-900 shrink-0 cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                {t.pdpa.consentLabel}
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500">{t.pdpa.consentHint}</p>
              <button
                type="button"
                disabled={!checked}
                onClick={onAccept}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-900 text-white text-sm sm:text-base font-semibold rounded-xl shadow-sm shadow-blue-900/15 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.pdpa.acceptBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto px-4 sm:px-6 pb-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>{t.pdpa.footerLeft}</span>
        <span>{t.pdpa.footerRight}</span>
      </footer>
    </div>
  );
};
