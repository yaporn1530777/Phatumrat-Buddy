import React from 'react';
import { Accessibility, AlertCircle } from 'lucide-react';
import { AppLang, TRANSLATIONS } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

interface LoginScreenProps {
  onGoogleSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  lang: AppLang;
  onChangeLang: (lang: AppLang) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleSignIn,
  signingIn,
  authError,
  accessibilityMode,
  onToggleAccessibility,
  lang,
  onChangeLang,
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_rgba(166,28,70,0.06),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(22,51,96,0.06),_transparent_55%)] bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Minimal Top Bar with Eye-Friendly Language Switcher */}
      <header className="w-full max-w-lg mx-auto px-3 sm:px-6 pt-2 sm:pt-4 flex items-center justify-between gap-2">
        <LanguageSwitcher lang={lang} onChange={onChangeLang} compact />

        <button
          type="button"
          onClick={onToggleAccessibility}
          className={`min-h-[42px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            accessibilityMode
              ? 'bg-blue-900 text-white border-blue-900'
              : 'bg-white/95 text-slate-700 border-slate-200/90 hover:bg-slate-100 shadow-2xs'
          }`}
        >
          <Accessibility className="w-3.5 h-3.5 shrink-0" />
          <span>{accessibilityMode ? t.a11yShortOn : t.a11yShortOff}</span>
        </button>
      </header>

      {/* Main Centered Logo + Compact Login Card (fits 4.5" phone screen) */}
      <main className="flex-1 w-full max-w-md sm:max-w-lg mx-auto px-3 sm:px-6 py-1.5 sm:py-5 flex flex-col justify-center">
        {/* Large ~5cm Centered Brand Logo Above Login */}
        <div className="flex flex-col items-center text-center mb-2.5 sm:mb-4">
          <img
            src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
            alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
            referrerPolicy="no-referrer"
            className="w-[184px] h-[184px] sm:w-[190px] sm:h-[190px] rounded-full object-cover border-2 border-white shadow-md ring-2 ring-rose-200/80"
          />
          <p className="mt-2 font-display text-base sm:text-xl font-bold tracking-tight text-blue-950">
            {t.brand}
          </p>
        </div>

        <div className="w-full bg-white/95 border border-slate-200/90 shadow-sm rounded-2xl p-3.5 sm:p-6 space-y-3 sm:space-y-4">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-[11px] sm:text-xs font-semibold text-rose-700">
              {t.login.districtLabel}
            </p>
            <h1 className="font-display text-base sm:text-2xl font-bold text-slate-950 leading-snug [text-wrap:balance]">
              {t.login.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-snug sm:leading-relaxed">
              {t.login.subtitle}
            </p>
          </div>

          {authError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {t.login.errorPrefix} {authError}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={signingIn}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 bg-blue-900 text-white text-sm sm:text-base font-semibold rounded-xl shadow-sm shadow-blue-900/15 hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#E2E8F0"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#CBD5E1"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#F8FAFC"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{signingIn ? t.login.signingIn : t.login.googleBtn}</span>
            </button>
            <p className="text-[11px] sm:text-xs text-slate-500 text-center leading-snug sm:leading-relaxed">
              {t.login.pdpaHint}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] sm:text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>{t.login.hours}</span>
            <a
              href="tel:043587170"
              className="text-rose-700 font-semibold hover:underline tabular-nums whitespace-nowrap"
            >
              {t.login.phoneLabel}
            </a>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-lg mx-auto px-3 sm:px-6 pb-2 sm:pb-4 text-[11px] sm:text-xs text-slate-500 text-center">
        <span>{t.login.footer}</span>
      </footer>
    </div>
  );
};
