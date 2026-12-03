import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const WEEKDAYS_TH = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export function formatIsoToDayFirst(isoDate?: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, yyyy, mm, dd] = match;
  return `${dd}/${mm}/${yyyy}`;
}

export function parseDayFirstToIso(raw: string): string | null {
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year >= 2400) {
    year -= 543;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2200) {
    return null;
  }
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

interface ThaiDateFieldProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  min?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export const ThaiDateField: React.FC<ThaiDateFieldProps> = ({
  id,
  value,
  onChange,
  min,
  required = false,
  placeholder = 'วว/ดด/ปปปป',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [textValue, setTextValue] = useState<string>(() => formatIsoToDayFirst(value));
  const [open, setOpen] = useState(false);

  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const [viewYear, setViewYear] = useState<number>(() => {
    const base = value || min || todayIso;
    const y = Number(base.slice(0, 4));
    return Number.isFinite(y) && y > 1900 ? y : new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState<number>(() => {
    const base = value || min || todayIso;
    const m = Number(base.slice(5, 7)) - 1;
    return Number.isFinite(m) && m >= 0 && m <= 11 ? m : new Date().getMonth();
  });

  useEffect(() => {
    setTextValue(formatIsoToDayFirst(value));
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setViewYear(Number(value.slice(0, 4)));
      setViewMonth(Number(value.slice(5, 7)) - 1);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso?: string; disabled?: boolean }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const disabled = Boolean(min && iso < min);
      cells.push({ day: d, iso, disabled });
    }
    return cells;
  }, [viewYear, viewMonth, min]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRaw = e.target.value;
    setTextValue(nextRaw);

    if (!nextRaw.trim() && !required) {
      onChange('');
      return;
    }

    const parsed = parseDayFirstToIso(nextRaw);
    if (parsed) {
      if (!min || parsed >= min) {
        onChange(parsed);
      }
    }
  };

  const handleBlur = () => {
    if (!textValue.trim() && !required) {
      onChange('');
      return;
    }
    const parsed = parseDayFirstToIso(textValue);
    if (parsed && (!min || parsed >= min)) {
      setTextValue(formatIsoToDayFirst(parsed));
      onChange(parsed);
    } else {
      setTextValue(formatIsoToDayFirst(value));
    }
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectIso = (iso: string) => {
    if (min && iso < min) return;
    onChange(iso);
    setTextValue(formatIsoToDayFirst(iso));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="เปิดปฏิทินเลือกวันที่"
          className="absolute left-1.5 w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:text-blue-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Calendar className="w-4 h-4" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          required={required}
          value={textValue}
          onChange={handleTextChange}
          onBlur={handleBlur}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label="วันที่รูปแบบ วัน/เดือน/ปี (DD/MM/YYYY)"
          className={`w-full pl-10 pr-14 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900 ${className}`}
        />
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="absolute right-2 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-blue-900 rounded cursor-pointer whitespace-nowrap"
        >
          ว/ด/ป
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="ปฏิทินเลือกวันที่"
          className="absolute left-0 right-0 sm:right-auto sm:w-72 mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="เดือนก่อนหน้า"
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-slate-900 tabular-nums text-center">
              {THAI_MONTHS[viewMonth]} {viewYear + 543}{' '}
              <span className="text-xs font-normal text-slate-500">({viewYear})</span>
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="เดือนถัดไป"
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">
            {WEEKDAYS_TH.map((dayName) => (
              <div key={dayName} className="py-1">
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.disabled}
                  onClick={() => selectIso(cell.iso!)}
                  className={`h-8 w-full rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    cell.disabled
                      ? 'text-slate-300 cursor-not-allowed'
                      : isSelected
                      ? 'bg-blue-900 text-white font-semibold cursor-pointer'
                      : isToday
                      ? 'border border-blue-900 text-blue-900 hover:bg-blue-50 cursor-pointer'
                      : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              disabled={Boolean(min && todayIso < min)}
              onClick={() => selectIso(todayIso)}
              className="px-2.5 py-1 rounded-md text-blue-900 font-medium hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
            >
              วันนี้ ({formatIsoToDayFirst(todayIso)})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              ปิด
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
