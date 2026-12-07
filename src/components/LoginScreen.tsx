import React, { useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  ArrowLeft,
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Newspaper,
  Phone,
  Pin,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { AppLang, TRANSLATIONS } from '../i18n';
import { DistrictAnnouncementRecord } from '../types';
import { ANNOUNCEMENT_CATEGORY_META } from './NewsAnnouncementsManager';
import { formatIsoToDayFirst } from './ThaiDateField';
import { LanguageSwitcher } from './LanguageSwitcher';

export interface RegistrationDetails {
  fullName: string;
  phone: string;
  password: string;
}

export interface CitizenLoginDetails {
  phone: string;
  password: string;
}

interface LoginScreenProps {
  onCitizenSignIn: (details: CitizenLoginDetails) => void;
  onGoogleSignIn: () => void;
  onRegisterCitizen: (details: RegistrationDetails) => void;
  signingIn: boolean;
  authError: string | null;
  accessibilityMode: boolean;
  onToggleAccessibility: () => void;
  lang: AppLang;
  onChangeLang: (lang: AppLang) => void;
  announcements?: DistrictAnnouncementRecord[];
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onCitizenSignIn,
  onGoogleSignIn,
  onRegisterCitizen,
  signingIn,
  authError,
  accessibilityMode,
  onToggleAccessibility,
  lang,
  onChangeLang,
  announcements = [],
}) => {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [activeArticle, setActiveArticle] = useState<DistrictAnnouncementRecord | null>(null);
  const [showAllNews, setShowAllNews] = useState(false);

  // Login fields (phone + password)
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration fields (name + phone + password + confirmPassword)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmitLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = loginPhone.trim();
    const phoneDigits = cleanedPhone.replace(/\D/g, '');

    if (phoneDigits.length < 9 || phoneDigits.length > 10) {
      setFormError(t.login.invalidPhone);
      return;
    }
    if (loginPassword.length < 1) {
      setFormError(t.login.invalidPassword);
      return;
    }

    setFormError(null);
    onCitizenSignIn({
      phone: cleanedPhone.slice(0, 30),
      password: loginPassword,
    });
  };

  const handleSubmitRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = fullName.trim();
    const cleanedPhone = phone.trim();
    const phoneDigits = cleanedPhone.replace(/\D/g, '');

    if (cleanedName.length < 2) {
      setFormError(t.login.invalidFullName);
      return;
    }
    if (phoneDigits.length < 9 || phoneDigits.length > 10) {
      setFormError(t.login.invalidPhone);
      return;
    }
    if (password.length < 6) {
      setFormError(t.login.invalidPassword);
      return;
    }
    if (password !== confirmPassword) {
      setFormError(t.login.passwordMismatch);
      return;
    }

    setFormError(null);
    onRegisterCitizen({
      fullName: cleanedName.slice(0, 120),
      phone: cleanedPhone.slice(0, 30),
      password,
    });
  };

  const activeError = formError || authError;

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

      {/* Main Centered Logo + Compact Login / Registration Card */}
      <main className="flex-1 w-full max-w-md sm:max-w-lg mx-auto px-3 sm:px-6 py-1.5 sm:py-5 flex flex-col justify-center">
        {/* Large ~5cm Centered Brand Logo Above Login */}
        <div className="flex flex-col items-center text-center mb-2.5 sm:mb-4">
          <img
            src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
            alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
            referrerPolicy="no-referrer"
            className="w-[152px] h-[152px] sm:w-[172px] sm:h-[172px] rounded-full object-cover border-2 border-white shadow-md ring-2 ring-rose-200/80"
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
              {mode === 'register' ? t.login.registerTitle : t.login.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-snug sm:leading-relaxed">
              {mode === 'register' ? t.login.registerSubtitle : t.login.subtitle}
            </p>
          </div>

          {activeError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {formError ? formError : `${t.login.errorPrefix} ${authError}`}
              </span>
            </div>
          )}

          {mode === 'login' ? (
            <div className="space-y-3">
              <form onSubmit={handleSubmitLogin} className="space-y-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="login-phone"
                    className="block text-xs sm:text-sm font-medium text-slate-800"
                  >
                    {t.login.phoneFieldLabel}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      id="login-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      maxLength={30}
                      value={loginPhone}
                      onChange={(e) => {
                        setLoginPhone(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={t.login.phoneFieldPlaceholder}
                      className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="login-password"
                    className="block text-xs sm:text-sm font-medium text-slate-800"
                  >
                    {t.login.passwordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      maxLength={128}
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={t.login.loginPasswordPlaceholder}
                      className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={showLoginPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      className="absolute right-2.5 top-2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-900 text-white text-sm sm:text-base font-semibold rounded-xl shadow-sm shadow-blue-900/15 hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{signingIn ? t.login.signingIn : t.login.loginSubmitBtn}</span>
                </button>
              </form>

              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>{t.login.orDivider}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={signingIn}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 bg-slate-100 text-slate-900 border border-slate-300 text-xs sm:text-sm font-semibold rounded-xl hover:bg-slate-200/80 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>{t.login.googleBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setMode('register');
                  }}
                  disabled={signingIn}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 bg-rose-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-rose-900/15 hover:bg-rose-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>{t.login.registerBtn}</span>
                </button>
              </div>

              <p className="text-[11px] sm:text-xs text-slate-500 text-center leading-snug sm:leading-relaxed">
                {t.login.pdpaHint}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitRegister} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="reg-fullname"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  1. {t.login.fullNameLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.login.fullNamePlaceholder}
                    className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-phone"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  2. {t.login.phoneFieldLabel}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="reg-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.login.phoneFieldPlaceholder}
                    className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-password"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  3. {t.login.passwordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="reg-password"
                    type={showRegPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.login.passwordPlaceholder}
                    className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    aria-label={showRegPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    className="absolute right-2.5 top-2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showRegPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  4. {t.login.confirmPasswordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    id="reg-confirm-password"
                    type={showRegConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.login.confirmPasswordPlaceholder}
                    className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegConfirm((prev) => !prev)}
                    aria-label={showRegConfirm ? 'ซ่อนยืนยันรหัสผ่าน' : 'แสดงยืนยันรหัสผ่าน'}
                    className="absolute right-2.5 top-2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showRegConfirm ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setMode('login');
                  }}
                  disabled={signingIn}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{t.login.registerBackBtn}</span>
                </button>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-700 text-white text-sm sm:text-base font-semibold rounded-xl shadow-sm shadow-rose-900/15 hover:bg-rose-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>{signingIn ? t.login.registerSubmitting : t.login.registerSubmitBtn}</span>
                </button>
              </div>

              <p className="text-[11px] sm:text-xs text-slate-500 text-center leading-snug">
                {t.login.registerHint}
              </p>
            </form>
          )}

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

        {/* Public District News & Announcements Board (Accessible Before Login) */}
        <section
          aria-label={lang === 'en' ? 'District News & Announcements' : 'ข่าวประชาสัมพันธ์ อำเภอปทุมรัตต์'}
          className="mt-4 w-full bg-white/95 border border-slate-200/90 shadow-sm rounded-2xl p-3.5 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-950 flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-blue-900 shrink-0" />
              <span>
                {lang === 'en'
                  ? 'District News & Announcements'
                  : 'ข่าวประชาสัมพันธ์ อำเภอปทุมรัตต์'}
              </span>
            </h2>
            {announcements.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllNews((prev) => !prev)}
                className="text-[11px] sm:text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap cursor-pointer"
              >
                {showAllNews
                  ? lang === 'en'
                    ? 'Show less'
                    : 'ย่อรายการ'
                  : lang === 'en'
                  ? `View all (${announcements.length})`
                  : `ดูทั้งหมด (${announcements.length})`}
              </button>
            )}
          </div>

          {announcements.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 text-center">
              {lang === 'en'
                ? 'Official announcements and mobile service schedules from Pathum Rat District will appear here.'
                : 'ประกาศราชการ กำหนดการออกหน่วยเคลื่อนที่ และข่าวสารจากอำเภอปทุมรัตต์จะแสดงที่นี่'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {(showAllNews ? announcements : announcements.slice(0, 3)).map((item) => {
                const catMeta = ANNOUNCEMENT_CATEGORY_META[item.category];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveArticle(item)}
                    className={`w-full text-left rounded-xl border p-2.5 sm:p-3 transition-colors cursor-pointer flex gap-3 items-start ${
                      item.isPinned
                        ? 'bg-amber-50/55 border-amber-300 hover:bg-amber-50'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-blue-50/50 hover:border-blue-300'
                    }`}
                  >
                    {item.imageDataUrl && (
                      <img
                        src={item.imageDataUrl}
                        alt={item.title}
                        className="w-16 h-16 sm:w-20 sm:h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded border font-semibold ${catMeta.badgeClass}`}
                        >
                          {catMeta.label}
                        </span>
                        {item.isPinned && (
                          <span className="inline-flex items-center gap-0.5 text-amber-800 font-semibold">
                            <Pin className="w-3 h-3" />
                            <span>ปักหมุด</span>
                          </span>
                        )}
                        <span className="text-slate-500 tabular-nums ml-auto">
                          {formatIsoToDayFirst(item.publishedDate)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {item.title}
                      </p>
                      {(item.summary || item.content) && (
                        <p className="text-[11px] text-slate-600 line-clamp-1">
                          {item.summary || item.content}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="w-full max-w-lg mx-auto px-3 sm:px-6 pb-2 sm:pb-4 text-[11px] sm:text-xs text-slate-500 text-center">
        <span>{t.login.footer}</span>
      </footer>

      {/* Public Article Reader Modal */}
      {activeArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-news-reader-title"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-8 relative">
            <button
              type="button"
              onClick={() => setActiveArticle(null)}
              aria-label="ปิดข่าวประชาสัมพันธ์"
              className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-sm border border-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {activeArticle.imageDataUrl && (
              <div className="w-full max-h-80 bg-slate-100 border-b border-slate-200 overflow-hidden">
                <img
                  src={activeArticle.imageDataUrl}
                  alt={activeArticle.title}
                  className="w-full max-h-80 object-contain mx-auto"
                />
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs pr-8">
                <span
                  className={`px-2.5 py-0.5 rounded-md border font-semibold ${
                    ANNOUNCEMENT_CATEGORY_META[activeArticle.category].badgeClass
                  }`}
                >
                  {ANNOUNCEMENT_CATEGORY_META[activeArticle.category].label}
                </span>
                {activeArticle.isPinned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-semibold">
                    <Pin className="w-3 h-3" />
                    <span>ประกาศสำคัญ</span>
                  </span>
                )}
              </div>

              <h2
                id="public-news-reader-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-950 leading-snug"
              >
                {activeArticle.title}
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pb-3 border-b border-slate-100">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-blue-900" />
                  <span>ประกาศวันที่ {formatIsoToDayFirst(activeArticle.publishedDate)}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-blue-900" />
                  <span>{activeArticle.authorName}</span>
                </span>
              </div>

              {activeArticle.summary && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs sm:text-sm font-medium text-blue-950 leading-relaxed">
                  {activeArticle.summary}
                </div>
              )}

              <div className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>

              {activeArticle.attachmentUrl && (
                <div className="pt-2">
                  <a
                    href={activeArticle.attachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm font-semibold text-blue-900 hover:bg-blue-100 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>เปิดเอกสาร / ลิงก์รายละเอียดเพิ่มเติม</span>
                  </a>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
