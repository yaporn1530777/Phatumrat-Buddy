import React, { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  ExternalLink,
  Landmark,
  MapPin,
  Phone,
  Search,
} from 'lucide-react';
import {
  DISTRICT_AGENCIES,
  DISTRICT_AGENCY_CATEGORIES,
  DistrictAgencyCategoryId,
  PATHUM_RAT_DISTRICT_INFO,
} from '../data/amphoeCatalog';

export const DistrictAgenciesView: React.FC = () => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | DistrictAgencyCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAgencies = useMemo(() => {
    return DISTRICT_AGENCIES.filter((agency) => {
      if (categoryFilter !== 'all' && agency.category !== categoryFilter) return false;
      if (!normalizedQuery) return true;
      return [
        agency.name,
        agency.shortUnit,
        agency.ministryOrParent,
        agency.address,
        agency.servicesSummary,
        agency.phoneDisplay,
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [categoryFilter, normalizedQuery]);

  const categoryLabelMap = useMemo(() => {
    const map: Record<DistrictAgencyCategoryId, string> = {
      admin_security: 'ปกครองและความมั่นคง',
      agri_community: 'เกษตร/พัฒนาชุมชน/ปศุสัตว์',
      health_edu: 'สาธารณสุขและการศึกษา',
      utility_finance: 'สาธารณูปโภคและสื่อสาร',
      local_gov: 'องค์กรปกครองส่วนท้องถิ่น',
    };
    return map;
  }, []);

  return (
    <section className="space-y-5 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0f2344] via-[#1b3c6e] to-[#234d87] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-blue-900/30 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold flex items-center gap-2.5">
            <Landmark className="w-6 h-6 text-amber-300 shrink-0" />
            <span>ส่วนราชการอำเภอปทุมรัตต์</span>
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/90">
            ทำเนียบส่วนราชการประจำอำเภอ หน่วยงานรัฐวิสาหกิจ และองค์กรปกครองส่วนท้องถิ่นในเขต {PATHUM_RAT_DISTRICT_INFO.tambons.length} ตำบล จังหวัดร้อยเอ็ด
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 text-xs font-semibold tabular-nums shrink-0">
          ทั้งหมด {DISTRICT_AGENCIES.length} หน่วยงาน
        </div>
      </div>

      {/* Category Filter & Search */}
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
              ทั้งหมด ({DISTRICT_AGENCIES.length})
            </button>
            {DISTRICT_AGENCY_CATEGORIES.map((cat) => {
              const count = DISTRICT_AGENCIES.filter((a) => a.category === cat.id).length;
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
              placeholder="ค้นหาชื่อหน่วยงาน, ตำบล, บริการ..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>
        </div>
      </div>

      {/* Agency Cards */}
      {filteredAgencies.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            ไม่พบส่วนราชการที่ตรงกับคำค้นหา
          </p>
          <p className="text-xs text-slate-500">
            ลองเปลี่ยนหมวดหมู่หรือลบคำค้นหาเพื่อแสดงหน่วยงานทั้งหมดในอำเภอปทุมรัตต์
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAgencies.map((agency) => {
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              agency.mapQuery
            )}`;
            return (
              <article
                key={agency.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-blue-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-blue-900">
                    <span>{categoryLabelMap[agency.category]}</span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-600 font-medium">
                      {agency.ministryOrParent}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-950 leading-snug">
                    {agency.name}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {agency.servicesSummary}
                  </p>

                  <div className="space-y-1.5 pt-1 text-xs text-slate-600">
                    <p className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{agency.address}</span>
                    </p>
                    <p className="flex items-start gap-2 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{agency.hours}</span>
                    </p>
                    <p className="flex items-start gap-2 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-blue-800 shrink-0 mt-0.5" />
                      <span className="font-medium text-slate-800">
                        {agency.phoneDisplay}
                        {agency.hotline ? ` · สายด่วน ${agency.hotline}` : ''}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  {agency.phone && (
                    <a
                      href={`tel:${agency.phone}`}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>โทรติดต่อ</span>
                    </a>
                  )}
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5 text-rose-600" />
                    <span>แผนที่ Google Maps</span>
                  </a>
                  {agency.websiteUrl && (
                    <a
                      href={agency.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>เว็บไซต์</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
