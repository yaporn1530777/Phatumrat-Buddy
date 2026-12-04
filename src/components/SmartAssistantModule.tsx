import React, { useState } from 'react';
import {
  Bot,
  Send,
  Mic,
  Volume2,
  BookmarkPlus,
  Trash2,
  ArrowRight,
  CheckSquare,
  Square,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { collection, deleteDoc, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { DivisionId, DIVISIONS } from '../data/amphoeCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ChecklistItem, SavedChecklistRecord } from '../types';

interface SmartAssistantResponse {
  title: string;
  answer: string;
  recommendedDivision: DivisionId;
  recommendedServiceName: string;
  estimatedDuration: string;
  checklist: Array<{
    id: string;
    label: string;
    note: string;
    required: boolean;
  }>;
}

interface SmartAssistantModuleProps {
  user: User | null;
  savedChecklists: SavedChecklistRecord[];
  onRequestSignIn: () => void;
  onNavigateToDivision: (divisionId: DivisionId) => void;
  onSpeakText?: (text: string) => void;
}

const SAMPLE_QUESTIONS = [
  'ต้องการโอนย้ายชื่อเข้าทะเบียนบ้านแต่เจ้าบ้านอยู่ต่างประเทศ ต้องใช้อะไรบ้าง?',
  'ทำบัตรประชาชนหายต่างจังหวัด ต้องเตรียมเอกสารอะไร และมีค่าธรรมเนียมเท่าไหร่?',
  'ขอจดทะเบียนสมรส หรือแจ้งเกิด-แจ้งตาย มีขั้นตอนและต้องเตรียมเอกสารใดบ้าง?',
  'ขอต่ออายุใบอนุญาตมีและใช้อาวุธปืน (ป.4) หรือโอนมรดก ต้องใช้หลักฐานใดบ้าง?',
  'ขออนุญาตเปิดโรงแรม รีสอร์ต หรือจัดงานมหรสพในพื้นที่ ต้องยื่นคำขออย่างไร?',
  'ต้องการร้องเรียนศูนย์ดำรงธรรมหรือขอไกล่เกลี่ยหนี้นอกระบบ ต้องเตรียมข้อมูลอะไรบ้าง?',
  'ต้องการขอรับความช่วยเหลือกรณีบ้านเรือนถูกน้ำท่วม และติดต่อผู้ใหญ่บ้านได้อย่างไร?',
  'ต้องการขอจองใช้หอประชุมอำเภอ หรือรับรองสำเนาเอกสารราชการ ต้องติดต่อจุดใด?',
];

export const SmartAssistantModule: React.FC<SmartAssistantModuleProps> = ({
  user,
  savedChecklists,
  onRequestSignIn,
  onNavigateToDivision,
  onSpeakText,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [result, setResult] = useState<SmartAssistantResponse | null>(null);
  const [draftChecklist, setDraftChecklist] = useState<ChecklistItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const handleAsk = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || loading) return;
    if (promptText) setQuestion(promptText);

    setLoading(true);
    setError(null);
    setCanRetry(false);
    setSaveSuccess(null);

    const callAssistantOnce = async () => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 24000);
      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ question: q }),
          signal: controller.signal,
        });

        const rawBody = await res.text();
        let data: Record<string, unknown> | null = null;
        try {
          const parsed = rawBody ? (JSON.parse(rawBody) as unknown) : null;
          data =
            parsed && typeof parsed === 'object' && !Array.isArray(parsed)
              ? (parsed as Record<string, unknown>)
              : null;
        } catch {
          return {
            ok: false as const,
            retryable: true,
            status: res.status || 502,
            errorMessage:
              'เซิร์ฟเวอร์ผู้ช่วย AI ตอบกลับผิดรูปแบบชั่วคราว (อาจอยู่ระหว่างรีเฟรชหรือหมดเวลาเชื่อมต่อ) กรุณากด "ลองใหม่อีกครั้ง" ครับ',
          };
        }

        if (!res.ok || !data) {
          const retryable = Boolean(data?.retryable) || res.status >= 500 || res.status === 429 || !data;
          const errMsg =
            typeof data?.error === 'string' && data.error
              ? data.error
              : `ไม่สามารถเชื่อมต่อผู้ช่วย AI ได้ชั่วคราว (สถานะ ${res.status || 'ว่าง'}) กรุณากด "ลองใหม่อีกครั้ง" ครับ`;
          return {
            ok: false as const,
            retryable,
            status: res.status,
            errorMessage: errMsg,
          };
        }

        return {
          ok: true as const,
          data: data as unknown as SmartAssistantResponse,
        };
      } catch (fetchErr) {
        const isAbort = fetchErr instanceof Error && fetchErr.name === 'AbortError';
        return {
          ok: false as const,
          retryable: true,
          status: isAbort ? 504 : 0,
          errorMessage: isAbort
            ? 'การวิเคราะห์เคสใช้เวลานานเกินกำหนดชั่วคราว กรุณากด "ลองใหม่อีกครั้ง" ครับ'
            : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ผู้ช่วย AI ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
        };
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    try {
      let attemptResult = await callAssistantOnce();
      if (!attemptResult.ok && attemptResult.retryable && attemptResult.status !== 429) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        attemptResult = await callAssistantOnce();
      }

      if (!attemptResult.ok) {
        setCanRetry(attemptResult.retryable);
        throw new Error(attemptResult.errorMessage);
      }

      const typedData = attemptResult.data;
      const safeTitle = String(typedData.title || 'คำแนะนำและรายการเตรียมเอกสาร');
      const safeAnswer = String(typedData.answer || '');
      if (!safeAnswer.trim()) {
        setCanRetry(true);
        throw new Error('ระบบไม่ได้รับข้อความคำตอบจาก AI กรุณากด "ลองใหม่อีกครั้ง" ครับ');
      }

      setResult({
        ...typedData,
        title: safeTitle,
        answer: safeAnswer,
        recommendedServiceName: String(
          typedData.recommendedServiceName || 'ติดต่อสอบถามเจ้าหน้าที่อำเภอปทุมรัตต์'
        ),
        estimatedDuration: String(typedData.estimatedDuration || '15-30 นาที'),
      });
      const items: ChecklistItem[] = (Array.isArray(typedData.checklist) ? typedData.checklist : [])
        .slice(0, 20)
        .map(
          (
            c: { id?: string; label?: string; note?: string },
            idx: number
          ) => ({
            id: String(c?.id || `item-${idx + 1}`).slice(0, 40),
            label: String(c?.label || `ขั้นตอนที่ ${idx + 1}`).slice(0, 180),
            note: String(c?.note || '').slice(0, 220),
            checked: false,
          })
        );
      setDraftChecklist(items);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'ไม่สามารถติดต่อผู้ช่วย AI ได้';
      if (
        raw.includes('503') ||
        raw.includes('UNAVAILABLE') ||
        raw.includes('high demand') ||
        raw.includes('<!doctype') ||
        raw.includes('Unexpected token')
      ) {
        setCanRetry(true);
        setError('ระบบผู้ช่วย AI มีผู้ใช้งานหนาแน่นหรือกำลังเชื่อมต่อใหม่ชั่วคราว กรุณากด "ลองใหม่อีกครั้ง" ครับ');
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceQuestion = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('เบราว์เซอร์นี้ไม่รองรับการสั่งงานด้วยเสียง กรุณาพิมพ์คำถามแทน');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'th-TH';
    recognition.interimResults = false;
    setListening(true);
    setError(null);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        handleAsk(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError('ไม่สามารถรับเสียงพูดได้ กรุณาลองใหม่อีกครั้ง');
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  const handleSaveChecklist = async () => {
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (!result) return;

    setSaving(true);
    try {
      await setDoc(doc(collection(db, 'checklists')), {
        userId: user.uid,
        title: result.title.slice(0, 200),
        question: question.trim().slice(0, 500),
        items: draftChecklist.map((item) => ({
          id: item.id,
          label: item.label,
          note: item.note || '',
          checked: item.checked,
        })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSaveSuccess('บันทึก Checklist ส่วนตัวเรียบร้อยแล้ว');
    } catch (err) {
      setError('ไม่สามารถบันทึก Checklist ได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.CREATE, 'checklists');
    } finally {
      setSaving(false);
    }
  };

  const toggleSavedItem = async (checklist: SavedChecklistRecord, itemId: string) => {
    if (!user) return;
    const updatedItems = checklist.items.map((item) =>
      item.id === itemId ? { ...item, checked: !item.checked } : item
    );
    try {
      await updateDoc(doc(db, 'checklists', checklist.id), {
        items: updatedItems,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError('ไม่สามารถอัปเดต Checklist ได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.UPDATE, `checklists/${checklist.id}`);
    }
  };

  const deleteSavedChecklist = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'checklists', id));
    } catch (err) {
      setError('ไม่สามารถลบ Checklist ได้ กรุณาลองใหม่อีกครั้ง');
      handleFirestoreError(err, OperationType.DELETE, `checklists/${id}`);
    }
  };

  const safeDivisionId: DivisionId =
    result && DIVISIONS.some((d) => d.id === result.recommendedDivision)
      ? result.recommendedDivision
      : 'registration';
  const divisionInfo = result
    ? DIVISIONS.find((d) => d.id === safeDivisionId) || null
    : null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: AI Consultation */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-100 pb-5">
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 flex items-center gap-2.5">
            <Bot className="w-6 h-6 text-blue-900" />
            AI ผู้ช่วยตอบคำถามราชการ (Smart Assistant)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            วิเคราะห์เคสเฉพาะทางด้านทะเบียนราษฎร ใบอนุญาต และสิทธิประชาชน พร้อมสร้าง Checklist ส่วนตัวให้อัตโนมัติ
          </p>
        </div>

        {/* Sample Prompts */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">คำถามที่พบบ่อย — คลิกเพื่อถามทันที</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUESTIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handleAsk(sample)}
                className="text-left text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:border-blue-200 transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="space-y-3"
        >
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="พิมพ์คำถามหรือสถานการณ์ของคุณ เช่น ต้องการโอนย้ายชื่อเข้าทะเบียนบ้านแต่เจ้าบ้านอยู่ต่างประเทศ..."
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleVoiceQuestion}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                listening
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Mic className="w-4 h-4" />
              {listening ? 'กำลังฟังเสียงพูดภาษาไทย...' : 'ถามด้วยเสียง (ภาษาไทย)'}
            </button>

            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-900 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {loading ? 'กำลังวิเคราะห์ข้อมูล...' : 'วิเคราะห์เคส & สร้าง Checklist'}
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            {canRetry && question.trim() && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleAsk()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-700 text-white text-xs font-medium rounded-md hover:bg-red-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ลองใหม่อีกครั้ง
              </button>
            )}
          </div>
        )}

        {/* AI Response + Generated Checklist */}
        {result && (
          <div className="pt-5 border-t border-slate-200 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {divisionInfo ? `${divisionInfo.number}. ${divisionInfo.name}` : 'คำแนะนำจาก AI'} ·{' '}
                  {result.estimatedDuration}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">{result.title}</h3>
              </div>
              {onSpeakText && (
                <button
                  type="button"
                  onClick={() => onSpeakText(`${result.title} ${result.answer}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  อ่านคำตอบให้ฟัง
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {result.answer}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Checklist เอกสารและขั้นตอนส่วนตัว
                </h4>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveChecklist}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {saving ? 'กำลังบันทึก...' : 'บันทึกเป็น Checklist ส่วนตัว'}
                </button>
              </div>

              {saveSuccess && (
                <p className="text-xs text-emerald-700 font-medium">{saveSuccess}</p>
              )}

              <div className="space-y-2">
                {draftChecklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setDraftChecklist((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, checked: !x.checked } : x
                        )
                      )
                    }
                    className="w-full text-left flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    {item.checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          item.checked ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {item.label}
                      </p>
                      {item.note && (
                        <p className="text-xs text-slate-500 mt-0.5">{item.note}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigateToDivision(safeDivisionId)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>ไปที่บริการ: {result.recommendedServiceName}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Saved Personal Checklists */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="text-lg font-semibold text-slate-900">Checklist ส่วนตัวของคุณ</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            เช็กรายการเอกสารที่เตรียมไว้แล้วก่อนเดินทางมาอำเภอ
          </p>
        </div>

        {!user ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              เข้าสู่ระบบหรือลงทะเบียน เพื่อบันทึกและซิงค์รายการเตรียมเอกสารของคุณ
            </p>
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-4 py-2 bg-blue-900 text-white text-sm font-medium rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              เข้าสู่ระบบ / ลงทะเบียน
            </button>
          </div>
        ) : savedChecklists.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            ยังไม่มี Checklist ที่บันทึกไว้ — ลองถาม AI ผู้ช่วยแล้วกดบันทึกได้เลย
          </p>
        ) : (
          <div className="space-y-4">
            {savedChecklists.map((list) => {
              const doneCount = list.items.filter((i) => i.checked).length;
              return (
                <div
                  key={list.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{list.title}</h4>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        เตรียมแล้ว {doneCount}/{list.items.length} รายการ
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSavedChecklist(list.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="ลบ Checklist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {list.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleSavedItem(list, item.id)}
                        className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg bg-white border border-slate-200/80 hover:border-slate-300 cursor-pointer"
                      >
                        {item.checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        )}
                        <span
                          className={`text-xs leading-relaxed ${
                            item.checked ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
