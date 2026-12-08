import React, { useMemo, useState } from 'react';
import {
  BriefcaseBusiness,
  CheckCircle2,
  ExternalLink,
  Globe,
  Phone,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  AMPHOE_ESERVICES_PORTAL_URL,
  DISTRICT_ESERVICES,
  DivisionId,
  ESERVICE_CATEGORIES,
  EServiceCategoryId,
} from '../data/amphoeCatalog';

interface EServicesCenterViewProps {
  onNavigateToDivision?: (divisionId: DivisionId) => void;
}

export const EServicesCenterView: React.FC<EServicesCenterViewProps> = ({
  onNavigateToDivision,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | EServiceCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const laborServices = useMemo(
    () => DISTRICT_ESERVICES.filter((item) => item.category === 'labor'),
    []
  );

  const filteredServices = useMemo(() => {
    return DISTRICT_ESERVICES.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!normalizedQuery) return true;
      return [
        item.title,
        item.agencyName,
        item.description,
        item.highlights.join(' '),
        item.hotline || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [categoryFilter, normalizedQuery]);

  const categoryLabelMap = useMemo(() => {
    const map: Record<EServiceCategoryId, string> = {
      labor: 'แรงงานและส่งเสริมการมีงานทำ',
      registration: 'ทะเบียนราษฎร & อำเภอ (DOPA)',
      welfare: 'สวัสดิการ ภาษี และออมเงิน',
      justice_civic: 'ร้องเรียน ที่ดิน และสาธารณูปโภค',
    };
    return map;
  }, []);

  return (
    <section className="space-y-5 max-w-5xl mx-auto">
      {/* Header Banner adapted from amphoe.com e-Services Center (catm=45030000) */}
      <div className="bg-gradient-to-r from-[#0f2344] via-[#13426e] to-[#0f6b70] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold flex items-center gap-2.5">
            <Globe className="w-6 h-6 text-amber-300 shrink-0" />
            <span>e-Services Center อำเภอปทุมรัตต์</span>
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/95 leading-relaxed">
            ศูนย์รวมบริการอิเล็กทรอนิกส์ภาครัฐ ประจำอำเภอปทุมรัตต์ (รหัสสำนักทะเบียน 45030000) ปรับเชื่อมโยงบริการแรงงาน ส่งเสริมการมีงานทำ และบริการออนไลน์สำคัญจาก amphoe.com
          </p>
        </div>
        <a
          href={AMPHOE_ESERVICES_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-4 h-4" />
          <span>เปิดหน้า amphoe.com</span>
        </a>
      </div>

      {/* Featured Section: Labor & Employment Promotion Services */}
      {categoryFilter === 'all' && !normalizedQuery && (
        <div className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-900">
                <BriefcaseBusiness className="w-5 h-5 text-emerald-700 shrink-0" />
                <h2 className="font-display text-base sm:text-lg font-bold">
                  งานบริการแรงงาน ส่งเสริมการมีงานทำ
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                บริการหางาน สมัครงาน แนะแนวอาชีพ ฝึกทักษะอาชีพ และสิทธิประโยชน์ประกันสังคม กระทรวงแรงงาน · สายด่วน 1506
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCategoryFilter('labor')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ดูบริการแรงงาน ({laborServices.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {laborServices.slice(0, 3).map((service) => (
              <a
                key={service.id}
                href={service.url}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-emerald-200/90 hover:border-emerald-500 rounded-xl p-4 flex flex-col justify-between gap-3 transition-all shadow-2xs hover:shadow-sm group"
              >
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    {service.agencyName}
                  </p>
                  <h3 className="text-sm font-bold text-slate-950 leading-snug group-hover:text-emerald-900">
                    {service.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {service.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800">
                  <span className="tabular-nums">
                    {service.hotline ? `สายด่วน ${service.hotline}` : 'บริการออนไลน์'}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span>เข้าใช้บริการ</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              ทั้งหมด ({DISTRICT_ESERVICES.length})
            </button>
            {ESERVICE_CATEGORIES.map((cat) => {
              const count = DISTRICT_ESERVICES.filter((s) => s.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาบริการ เช่น หางาน, ประกันสังคม..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>
        </div>
      </div>

      {/* Directory Grid */}
      {filteredServices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Globe className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            ไม่พบบริการ e-Services ที่ตรงกับคำค้นหา
          </p>
          <p className="text-xs text-slate-500">
            ลองเลือกหมวดหมู่ทั้งหมด หรือเปิดหน้าศูนย์บริการ amphoe.com โดยตรง
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredServices.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-blue-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                  <span
                    className={
                      item.category === 'labor' ? 'text-emerald-800' : 'text-blue-900'
                    }
                  >
                    {categoryLabelMap[item.category]}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600 font-medium">{item.agencyName}</span>
                </div>

                <h2 className="text-base font-bold text-slate-950 leading-snug">
                  {item.title}
                </h2>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {item.description}
                </p>

                <ul className="space-y-1 pt-1">
                  {item.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-start gap-2 text-xs text-slate-600 leading-snug"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-600 font-medium tabular-nums inline-flex items-center gap-1.5">
                  {item.hotline ? (
                    <>
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>สายด่วน {item.hotline}</span>
                    </>
                  ) : (
                    <span>บริการออนไลน์ 24 ชม.</span>
                  )}
                </span>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    item.category === 'labor'
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'bg-blue-900 hover:bg-blue-800 text-white'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>เปิดระบบบริการ</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Local Coordination Box inside District Office */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-bold text-slate-900">
            ต้องการความช่วยเหลือหรือติดต่อประสานงาน ณ ที่ว่าการอำเภอปทุมรัตต์?
          </p>
          <p className="text-xs text-slate-600">
            ประชาชนสามารถยื่นคำร้องขอรับคำปรึกษาหรือประสานงานหน่วยงานระดับอำเภอผ่านศูนย์ดำรงธรรมหรือสำนักงานอำเภอได้โดยตรง
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToDivision && (
            <button
              type="button"
              onClick={() => onNavigateToDivision('damrongdhama')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
            >
              ศูนย์ดำรงธรรมอำเภอ
            </button>
          )}
          <a
            href={AMPHOE_ESERVICES_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 text-xs font-semibold text-blue-900 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>ลิงก์ต้นฉบับ amphoe.com (45030000)</span>
          </a>
        </div>
      </div>
    </section>
  );
};
