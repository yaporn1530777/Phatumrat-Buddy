import React, { useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ShieldCheck, CheckCircle2, FileSearch, AlertCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DamrongdhamaRecord,
  DisasterReportRecord,
  MobileUnitRecord,
  OfficeRequestRecord,
  PermitRecord,
  SecurityTipRecord,
  SmartQueueRecord,
} from '../types';

interface OfficerConsoleProps {
  queues: SmartQueueRecord[];
  permits: PermitRecord[];
  damrongCases: DamrongdhamaRecord[];
  disasters: DisasterReportRecord[];
  mobileUnits: MobileUnitRecord[];
  securityTips: SecurityTipRecord[];
  officeRequests: OfficeRequestRecord[];
}

export const OfficerConsole: React.FC<OfficerConsoleProps> = ({
  queues,
  permits,
  damrongCases,
  disasters,
  mobileUnits,
  securityTips,
  officeRequests,
}) => {
  const [tab, setTab] = useState<'queues' | 'cases' | 'tips'>('queues');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [counterDrafts, setCounterDrafts] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const updateQueue = async (
    q: SmartQueueRecord,
    updates: Partial<Pick<SmartQueueRecord, 'status' | 'preVerifyStatus' | 'counterNumber' | 'officerNote'>>
  ) => {
    try {
      await updateDoc(doc(db, 'queues', q.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      setStatusMessage(`อัปเดตคิว ${q.ticketNumber} เรียบร้อยแล้ว`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `queues/${q.id}`);
    }
  };

  const updateCollectionStatus = async (
    collectionName: string,
    id: string,
    status: string,
    noteField?: { key: string; value: string }
  ) => {
    try {
      const payload: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (noteField && noteField.value.trim()) {
        payload[noteField.key] = noteField.value.trim().slice(0, 500);
      }
      await updateDoc(doc(db, collectionName, id), payload);
      setStatusMessage(`บันทึกสถานะในระบบ ${collectionName} เรียบร้อยแล้ว`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${id}`);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-blue-900" />
            ระบบปฏิบัติการเจ้าหน้าที่อำเภอ (Officer Workbench)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            ตรวจเอกสารล่วงหน้า เรียกคิวหน้าเคาน์เตอร์ อัปเดตคำขอใบอนุญาต ศูนย์ดำรงธรรม และรับเบาะแสความมั่นคง
          </p>
        </div>
        <div className="flex gap-2">
          {[
            { id: 'queues', label: `คิว & ตรวจเอกสาร (${queues.length})` },
            {
              id: 'cases',
              label: `คำขอ & เรื่องร้องเรียน (${
                permits.length +
                damrongCases.length +
                disasters.length +
                mobileUnits.length +
                officeRequests.length
              })`,
            },
            { id: 'tips', label: `เบาะแสความมั่นคง (${securityTips.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {tab === 'queues' && (
        <div className="space-y-4">
          {queues.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">ยังไม่มีรายการคิวในระบบ</p>
          ) : (
            queues.map((q) => (
              <div
                key={q.id}
                className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-bold text-blue-900 text-sm">
                        {q.ticketNumber}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{q.citizenName}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">
                        {q.date} {q.timeSlot}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-1">{q.serviceName}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      เอกสารแนบ: {q.uploadedDocSummary || 'ยังไม่ระบุ'}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-medium text-slate-800">สถานะ: {q.status}</p>
                    <p className="text-slate-500">ตรวจเอกสาร: {q.preVerifyStatus}</p>
                  </div>
                </div>

                {q.docPreviewDataUrl && (
                  <div className="max-w-xs border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <img
                      src={q.docPreviewDataUrl}
                      alt="เอกสารที่ประชาชนแนบมา"
                      className="w-full h-36 object-cover"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={counterDrafts[q.id] ?? q.counterNumber ?? 'เคาน์เตอร์ 2'}
                    onChange={(e) =>
                      setCounterDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="ระบุเคาน์เตอร์ เช่น เคาน์เตอร์ 2"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  />
                  <input
                    type="text"
                    value={noteDrafts[q.id] ?? q.officerNote ?? ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="บันทึกผลการตรวจเอกสารถึงประชาชน..."
                    className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateQueue(q, {
                        preVerifyStatus: 'approved',
                        status: q.status === 'waiting' ? 'pre_checked' : q.status,
                        officerNote: noteDrafts[q.id] || 'เอกสารเบื้องต้นครบถ้วน นำตัวจริงมายื่นได้ทันที',
                      })
                    }
                    className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 cursor-pointer"
                  >
                    อนุมัติตรวจเอกสารล่วงหน้า
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateQueue(q, {
                        preVerifyStatus: 'needs_fix',
                        officerNote: noteDrafts[q.id] || 'กรุณาอัปโหลดภาพถ่ายเอกสารให้ชัดเจนขึ้น',
                      })
                    }
                    className="px-3 py-1.5 bg-amber-700 text-white text-xs font-medium rounded-lg hover:bg-amber-800 cursor-pointer"
                  >
                    แจ้งแก้ไขเอกสาร
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateQueue(q, {
                        status: 'called',
                        counterNumber: counterDrafts[q.id] || 'เคาน์เตอร์ 2',
                      })
                    }
                    className="px-3 py-1.5 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    เรียกคิวเข้าเคาน์เตอร์
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateQueue(q, {
                        status: 'completed',
                        counterNumber: counterDrafts[q.id] || 'เคาน์เตอร์ 2',
                      })
                    }
                    className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    ปิดงาน (ปลดล็อกประเมินเคาน์เตอร์)
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'cases' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Permits */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <FileSearch className="w-4 h-4 text-blue-900" />
              คำขออนุญาตทางปกครอง ({permits.length})
            </h3>
            {permits.map((p) => (
              <div key={p.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">{p.subjectTitle}</p>
                <p className="text-slate-600">ผู้ยื่น: {p.applicantName} · สถานะ: {p.status}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(['document_check', 'field_inspection', 'approved', 'rejected'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateCollectionStatus('permits', p.id, st)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Damrongdhama & Disasters & Mobile Units */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              ศูนย์ดำรงธรรม / สาธารณภัย / หน่วยเคลื่อนที่
            </h3>
            {damrongCases.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">[ศูนย์ดำรงธรรม] {c.topic}</p>
                <p className="text-slate-600">สถานะ: {c.status}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['investigating', 'mediation_scheduled', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        updateCollectionStatus('damrongdhama', c.id, st, {
                          key: 'timelineNote',
                          value: `อัปเดตสถานะเป็น ${st} โดยเจ้าหน้าที่อำเภอ`,
                        })
                      }
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {disasters.map((d) => (
              <div key={d.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">
                  [สาธารณภัย] {d.subdistrict} {d.villageNo}
                </p>
                <p className="text-slate-600">สถานะ: {d.status}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['verifying', 'relief_dispatched', 'completed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateCollectionStatus('disasters', d.id, st)}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {mobileUnits.map((m) => (
              <div key={m.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">
                  [หน่วยเคลื่อนที่] {m.patientName} ({m.subdistrict})
                </p>
                <p className="text-slate-600">สถานะ: {m.status}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['scheduled', 'dispatched', 'completed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateCollectionStatus('mobile_units', m.id, st)}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {officeRequests.map((req) => (
              <div key={req.id} className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">
                  [สำนักงานอำเภอ] {req.subject}
                </p>
                <p className="text-slate-600">
                  ผู้ยื่น: {req.applicantName} · สถานะ: {req.status}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(['in_review', 'approved', 'completed', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateCollectionStatus('office_requests', req.id, st)}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tips' && (
        <div className="space-y-3">
          {securityTips.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">ยังไม่มีเบาะแสเข้ามาในระบบ</p>
          ) : (
            securityTips.map((tip) => (
              <div
                key={tip.id}
                className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-red-800 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    {tip.trackingCode} · {tip.tipCategory} · {tip.subdistrict}
                  </span>
                  <span className="font-semibold text-slate-800">{tip.status}</span>
                </div>
                <p className="text-slate-900 font-medium">จุดเกิดเหตุ: {tip.locationDetail}</p>
                <p className="text-slate-700">{tip.description}</p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateCollectionStatus('security_tips', tip.id, 'forwarded_security')
                    }
                    className="px-3 py-1 bg-slate-900 text-white rounded cursor-pointer"
                  >
                    ส่งชุดปฏิบัติการพิเศษ
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCollectionStatus('security_tips', tip.id, 'closed')}
                    className="px-3 py-1 bg-white border border-slate-300 rounded cursor-pointer"
                  >
                    ปิดแฟ้มตรวจสอบแล้ว
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
