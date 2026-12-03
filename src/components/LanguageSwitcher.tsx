import React from 'react';
import { Globe } from 'lucide-react';
import { AppLang } from '../i18n';

interface LanguageSwitcherProps {
  lang: AppLang;
  onChange: (lang: AppLang) => void;
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  lang,
  onChange,
  compact = false,
}) => {
  return (
    <div
      role="group"
      aria-label={lang === 'th' ? 'เลือกภาษา (ไทย / อังกฤษ)' : 'Select language (Thai / English)'}
      className="inline-flex items-center p-1 rounded-xl bg-white/95 border border-slate-200/90 shadow-2xs shrink-0"
    >
      <Globe
        className={`${compact ? 'w-3.5 h-3.5 ml-1.5 mr-1' : 'w-4 h-4 ml-2 mr-1.5'} text-rose-700 shrink-0`}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => onChange('th')}
        aria-pressed={lang === 'th'}
        className={`${
          compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[36px] px-3 text-xs sm:text-sm'
        } rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
          lang === 'th'
            ? 'bg-blue-900 text-white shadow-xs'
            : 'text-slate-600 hover:text-blue-950 hover:bg-slate-100/80'
        }`}
      >
        ไทย
      </button>
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={lang === 'en'}
        className={`${
          compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[36px] px-3 text-xs sm:text-sm'
        } rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
          lang === 'en'
            ? 'bg-blue-900 text-white shadow-xs'
            : 'text-slate-600 hover:text-blue-950 hover:bg-slate-100/80'
        }`}
      >
        EN
      </button>
    </div>
  );
};
