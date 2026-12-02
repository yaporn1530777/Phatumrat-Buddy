import React, { useEffect, useState, useCallback, useRef } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import {
  CalendarCheck,
  Bot,
  Layers,
  BellRing,
  Home,
  LogIn,
  LogOut,
  Accessibility,
  ShieldCheck,
  IdCard,
  FileBadge,
  Scale,
  Building2,
  Users,
  Phone,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { DivisionId } from './data/amphoeCatalog';
import {
  DamrongdhamaRecord,
  DisasterReportRecord,
  MobileUnitRecord,
  OfficeRequestRecord,
  PermitRecord,
  ReminderRecord,
  SavedChecklistRecord,
  SecurityTipRecord,
  SmartQueueRecord,
} from './types';
import { SmartQueueModule } from './components/SmartQueueModule';
import { DivisionsHub } from './components/DivisionsHub';
import { SmartAssistantModule } from './components/SmartAssistantModule';
import { RemindersAndAccessibility } from './components/RemindersAndAccessibility';
import { OfficerConsole } from './components/OfficerConsole';
import { LoginScreen } from './components/LoginScreen';
import { PdpaNoticeScreen } from './components/PdpaNoticeScreen';

type AppView = 'overview' | 'queue' | 'divisions' | 'assistant' | 'reminders' | 'officer';

function sortByCreatedDesc<T extends { createdAt?: { toMillis?: () => number } }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pdpaAccepted, setPdpaAccepted] = useState(false);
  const [reviewingPdpa, setReviewingPdpa] = useState(false);
  const lastUidRef = useRef<string | null>(null);

  const [view, setView] = useState<AppView>('overview');
  const [activeDivision, setActiveDivision] = useState<DivisionId>('registration');
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);
  const [accessibilityMode, setAccessibilityMode] = useState(false);

  // User-scoped live collections
  const [queues, setQueues] = useState<SmartQueueRecord[]>([]);
  const [permits, setPermits] = useState<PermitRecord[]>([]);
  const [damrongCases, setDamrongCases] = useState<DamrongdhamaRecord[]>([]);
  const [disasters, setDisasters] = useState<DisasterReportRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [mobileUnits, setMobileUnits] = useState<MobileUnitRecord[]>([]);
  const [savedChecklists, setSavedChecklists] = useState<SavedChecklistRecord[]>([]);
  const [officeRequests, setOfficeRequests] = useState<OfficeRequestRecord[]>([]);

  // Admin/officer-scoped live collections
  const [allQueues, setAllQueues] = useState<SmartQueueRecord[]>([]);
  const [allPermits, setAllPermits] = useState<PermitRecord[]>([]);
  const [allDamrong, setAllDamrong] = useState<DamrongdhamaRecord[]>([]);
  const [allDisasters, setAllDisasters] = useState<DisasterReportRecord[]>([]);
  const [allMobileUnits, setAllMobileUnits] = useState<MobileUnitRecord[]>([]);
  const [allOfficeRequests, setAllOfficeRequests] = useState<OfficeRequestRecord[]>([]);
  const [securityTips, setSecurityTips] = useState<SecurityTipRecord[]>([]);

  const isAdmin = Boolean(
    user && user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified
  );

  // Sync Accessibility class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (accessibilityMode) {
      root.classList.add('a11y-large');
    } else {
      root.classList.remove('a11y-large');
    }
  }, [accessibilityMode]);

  const speakText = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'th-TH';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }, []);

  // Firebase Auth listener + User profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      const nextUid = currentUser?.uid ?? null;
      if (lastUidRef.current !== nextUid) {
        lastUidRef.current = nextUid;
        setPdpaAccepted(false);
        setReviewingPdpa(false);
      }

      if (currentUser && currentUser.emailVerified) {
        const userRef = doc(db, 'users', currentUser.uid);
        const contactRef = doc(db, 'users', currentUser.uid, 'private', 'contact');
        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const isBootAdmin = currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
            const profilePayload: Record<string, unknown> = {
              uid: currentUser.uid,
              displayName: (currentUser.displayName || currentUser.email || 'ผู้ใช้งาน').slice(0, 120),
              role: isBootAdmin ? 'officer' : 'citizen',
              accessibilityMode: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (currentUser.photoURL) {
              profilePayload.photoURL = currentUser.photoURL.slice(0, 500);
            }
            await setDoc(userRef, profilePayload);

            await setDoc(contactRef, {
              uid: currentUser.uid,
              email: (currentUser.email || '').slice(0, 160),
              updatedAt: serverTimestamp(),
            });
          } else {
            const data = snap.data();
            if (typeof data?.accessibilityMode === 'boolean') {
              setAccessibilityMode(data.accessibilityMode);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`);
        }
      } else {
        setQueues([]);
        setPermits([]);
        setDamrongCases([]);
        setDisasters([]);
        setReminders([]);
        setMobileUnits([]);
        setSavedChecklists([]);
        setOfficeRequests([]);
      }
    });

    return () => unsub();
  }, []);

  // Attach user-scoped real-time listeners only after authReady && user
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    const unsubs: Array<() => void> = [];

    const listenUserCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(collection(db, colName), where('userId', '==', uid));
      const u = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
          setter(sortByCreatedDesc(items as Array<T & { createdAt?: { toMillis?: () => number } }>));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colName)
      );
      unsubs.push(u);
    };

    listenUserCollection<SmartQueueRecord>('queues', setQueues);
    listenUserCollection<PermitRecord>('permits', setPermits);
    listenUserCollection<DamrongdhamaRecord>('damrongdhama', setDamrongCases);
    listenUserCollection<DisasterReportRecord>('disasters', setDisasters);
    listenUserCollection<ReminderRecord>('reminders', setReminders);
    listenUserCollection<MobileUnitRecord>('mobile_units', setMobileUnits);
    listenUserCollection<SavedChecklistRecord>('checklists', setSavedChecklists);
    listenUserCollection<OfficeRequestRecord>('office_requests', setOfficeRequests);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user]);

  // Attach admin-scoped listeners only when user is verified bootstrapped admin and viewing officer tab
  useEffect(() => {
    if (!authReady || !isAdmin || view !== 'officer') return;
    const unsubs: Array<() => void> = [];

    const listenAdmin = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const u = onSnapshot(
        collection(db, colName),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
          setter(sortByCreatedDesc(items as Array<T & { createdAt?: { toMillis?: () => number } }>));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colName)
      );
      unsubs.push(u);
    };

    listenAdmin<SmartQueueRecord>('queues', setAllQueues);
    listenAdmin<PermitRecord>('permits', setAllPermits);
    listenAdmin<DamrongdhamaRecord>('damrongdhama', setAllDamrong);
    listenAdmin<DisasterReportRecord>('disasters', setAllDisasters);
    listenAdmin<MobileUnitRecord>('mobile_units', setAllMobileUnits);
    listenAdmin<OfficeRequestRecord>('office_requests', setAllOfficeRequests);
    listenAdmin<SecurityTipRecord>('security_tips', setSecurityTips);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isAdmin, view]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    lastUidRef.current = null;
    setPdpaAccepted(false);
    setReviewingPdpa(false);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `โดเมนนี้ (${host}) ยังไม่ได้รับอนุญาตในระบบ Firebase Auth กรุณารีเฟรชหน้าเว็บแล้วลองใหม่ หรือเพิ่มโดเมนใน Firebase Console`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาต Popup สำหรับเว็บไซต์นี้แล้วลองใหม่อีกครั้ง');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('คุณปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น กรุณากดปุ่มเข้าสู่ระบบใหม่อีกครั้ง');
      } else {
        const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้';
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    lastUidRef.current = null;
    setPdpaAccepted(false);
    setReviewingPdpa(false);
    await signOut(auth);
    setView('overview');
  };

  const handleToggleAccessibility = async () => {
    const next = !accessibilityMode;
    setAccessibilityMode(next);
    if (next) {
      speakText('เปิดโหมดผู้สูงอายุและผู้พิการ ขนาดตัวอักษรใหญ่พิเศษแล้ว');
    }
    if (user && user.emailVerified) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          accessibilityMode: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const handleBookServiceQueue = (divisionId: DivisionId, serviceId: string) => {
    setActiveDivision(divisionId);
    setPreselectedServiceId(serviceId);
    setView('queue');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleVoiceNavigate = (spoken: string) => {
    const s = spoken.toLowerCase();
    if (s.includes('คิว') || s.includes('บัตร')) {
      setView('queue');
      speakText('กำลังเปิดหน้าจองคิวอัจฉริยะครับ');
    } else if (s.includes('ai') || s.includes('เอไอ') || s.includes('ถาม') || s.includes('ผู้ช่วย')) {
      setView('assistant');
      speakText('กำลังเปิดผู้ช่วยตอบคำถามราชการครับ');
    } else if (s.includes('ดำรงธรรม') || s.includes('ร้องเรียน')) {
      setActiveDivision('damrongdhama');
      setView('divisions');
      speakText('กำลังเปิดศูนย์ดำรงธรรมอำเภอครับ');
    } else if (s.includes('แจ้งเตือน') || s.includes('เคลื่อนที่') || s.includes('ผู้สูงอายุ')) {
      setView('reminders');
      speakText('กำลังเปิดหน้าแจ้งเตือนและหน่วยบริการเคลื่อนที่ถึงบ้านครับ');
    } else if (s.includes('สำนักงานอำเภอ') || s.includes('สารบรรณ') || s.includes('หอประชุม')) {
      setActiveDivision('district_office');
      setView('divisions');
      speakText('กำลังเปิดงานสำนักงานอำเภอครับ');
    } else {
      setView('divisions');
      speakText('กำลังเปิดศูนย์รวมบริการ 5 กลุ่มงานอำเภอครับ');
    }
  };

  const expiringWithin60 = reminders.filter((r) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exp = new Date(r.expiryDate + 'T00:00:00');
    const days = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return days <= 60;
  });

  const activeQueue = queues.find((q) =>
    ['waiting', 'pre_checked', 'called', 'serving'].includes(q.status)
  );

  const handleAcceptPdpa = () => {
    setPdpaAccepted(true);
    setReviewingPdpa(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-4 text-center">
        <img
          src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
          alt="โลโก้ Phatumrat Buddy"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-full object-cover border border-slate-200"
        />
        <div className="space-y-1">
          <p className="font-display text-lg font-semibold text-blue-950">Phatumrat Buddy</p>
          <p className="text-sm text-slate-500">กำลังตรวจสอบสถานะการเข้าสู่ระบบ...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
        accessibilityMode={accessibilityMode}
        onToggleAccessibility={handleToggleAccessibility}
      />
    );
  }

  if (!pdpaAccepted || reviewingPdpa) {
    return (
      <PdpaNoticeScreen
        initialAccepted={pdpaAccepted}
        onAccept={handleAcceptPdpa}
        accessibilityMode={accessibilityMode}
        onToggleAccessibility={handleToggleAccessibility}
        userLabel={user.displayName || user.email || undefined}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand logo & single-line wordmark */}
          <button
            type="button"
            onClick={() => setView('overview')}
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
              alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <span>Phatumrat Buddy</span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setView('overview')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'overview'
                  ? 'border-blue-900 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              หน้าหลัก
            </button>
            <button
              type="button"
              onClick={() => setView('queue')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'queue'
                  ? 'border-blue-900 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              จองคิวอัจฉริยะ
            </button>
            <button
              type="button"
              onClick={() => setView('divisions')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'divisions'
                  ? 'border-blue-900 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              บริการ 5 ฝ่าย
            </button>
            <button
              type="button"
              onClick={() => setView('assistant')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'assistant'
                  ? 'border-blue-900 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              ผู้ช่วย AI
            </button>
            <button
              type="button"
              onClick={() => setView('reminders')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'reminders'
                  ? 'border-blue-900 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              แจ้งเตือน & ผู้สูงอายุ
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[130px] truncate">
                  {user.displayName || user.email}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-600" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                เข้าสู่ระบบ Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-3 sm:py-6 space-y-4 sm:space-y-6">
        {/* Compact Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-medium text-slate-800 truncate max-w-[200px] sm:max-w-none">
              สวัสดี, {user.displayName || user.email}
            </span>
            {expiringWithin60.length > 0 && (
              <button
                type="button"
                onClick={() => setView('reminders')}
                className="font-semibold text-amber-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                · หมดอายุ {expiringWithin60.length} รายการ
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleAccessibility}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                accessibilityMode
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Accessibility className="w-3.5 h-3.5" />
              <span>{accessibilityMode ? 'ตัวใหญ่: เปิด' : 'ตัวอักษรใหญ่'}</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setView(view === 'officer' ? 'overview' : 'officer')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'officer'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{view === 'officer' ? 'หน้าหลัก' : 'เจ้าหน้าที่'}</span>
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
            ไม่สามารถเข้าสู่ระบบ Google ได้: {authError}
          </div>
        )}

        {/* Active Live Queue Banner */}
        {activeQueue && view !== 'queue' && (
          <div className="bg-white border border-blue-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                คิว <span className="font-mono tabular-nums text-blue-900">{activeQueue.ticketNumber}</span> · {activeQueue.serviceName}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {activeQueue.date} · {activeQueue.timeSlot}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('queue')}
              className="px-3 py-1.5 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              ดูคิว
            </button>
          </div>
        )}

        {/* Views */}
        {view === 'overview' && (
          <div className="space-y-4 sm:space-y-6 max-w-4xl mx-auto">
            {/* Compact Mobile-Friendly District Banner */}
            <section className="bg-blue-950 text-white rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-xl font-bold leading-snug truncate">
                  อำเภอปทุมรัตต์ จ.ร้อยเอ็ด
                </h1>
                <p className="text-xs text-blue-200 tabular-nums">
                  เปิด จ.-ศ. 08:30–16:30 น.
                </p>
              </div>
              <a
                href="tel:043587170"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-900 border border-blue-800 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 tabular-nums"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>0-4358-7170</span>
              </a>
            </section>

            {/* Smartphone Home-Screen App Icon Grid */}
            <section aria-label="เมนูบริการอำเภอ" className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-3 gap-y-5 sm:gap-6">
                {[
                  {
                    id: 'app-queue',
                    label: 'จองคิวทำบัตร',
                    icon: CalendarCheck,
                    bgClass: 'bg-blue-900 text-white',
                    onClick: () => setView('queue'),
                  },
                  {
                    id: 'app-ai',
                    label: 'ผู้ช่วย AI',
                    icon: Bot,
                    bgClass: 'bg-indigo-600 text-white',
                    onClick: () => setView('assistant'),
                  },
                  {
                    id: 'app-reg',
                    label: 'ทะเบียน-บัตรฯ',
                    icon: IdCard,
                    bgClass: 'bg-sky-600 text-white',
                    onClick: () => {
                      setActiveDivision('registration');
                      setView('divisions');
                    },
                  },
                  {
                    id: 'app-lic',
                    label: 'ใบอนุญาต',
                    icon: FileBadge,
                    bgClass: 'bg-slate-700 text-white',
                    onClick: () => {
                      setActiveDivision('licensing');
                      setView('divisions');
                    },
                  },
                  {
                    id: 'app-damrong',
                    label: 'ศูนย์ดำรงธรรม',
                    icon: Scale,
                    bgClass: 'bg-amber-600 text-white',
                    onClick: () => {
                      setActiveDivision('damrongdhama');
                      setView('divisions');
                    },
                  },
                  {
                    id: 'app-security',
                    label: 'ปกครอง-มั่นคง',
                    icon: ShieldCheck,
                    bgClass: 'bg-emerald-600 text-white',
                    onClick: () => {
                      setActiveDivision('local_admin');
                      setView('divisions');
                    },
                  },
                  {
                    id: 'app-office',
                    label: 'สำนักงานอำเภอ',
                    icon: Building2,
                    bgClass: 'bg-violet-600 text-white',
                    onClick: () => {
                      setActiveDivision('district_office');
                      setView('divisions');
                    },
                  },
                  {
                    id: 'app-staff',
                    label: 'ผังบุคลากร',
                    icon: Users,
                    bgClass: 'bg-teal-600 text-white',
                    onClick: () => {
                      setActiveDivision('local_admin');
                      setView('divisions');
                      window.setTimeout(() => {
                        document
                          .getElementById('personnel-org')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    },
                  },
                  {
                    id: 'app-reminders',
                    label: 'แจ้งเตือน/ถึงบ้าน',
                    icon: BellRing,
                    bgClass: 'bg-rose-600 text-white',
                    onClick: () => setView('reminders'),
                  },
                ].map((app) => {
                  const AppIcon = app.icon;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={app.onClick}
                      className="min-h-[44px] flex flex-col items-center justify-start gap-2 text-center cursor-pointer group focus-visible:rounded-xl"
                    >
                      <span
                        className={`w-15 h-15 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:-translate-y-0.5 group-active:scale-95 ${app.bgClass}`}
                      >
                        <AppIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                      </span>
                      <span className="text-xs font-medium text-slate-800 leading-tight max-w-[92px]">
                        {app.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Compact Mobile PDPA Link */}
            <div className="md:hidden text-center text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => setReviewingPdpa(true)}
                className="text-blue-900 font-medium hover:underline cursor-pointer"
              >
                นโยบายความเป็นส่วนตัว (PDPA)
              </button>
            </div>
          </div>
        )}

        {view === 'queue' && (
          <SmartQueueModule
            user={user}
            queues={queues}
            preselectedServiceId={preselectedServiceId}
            onRequestSignIn={handleGoogleSignIn}
            onSpeakText={speakText}
          />
        )}

        {view === 'divisions' && (
          <DivisionsHub
            user={user}
            activeDivision={activeDivision}
            onChangeDivision={setActiveDivision}
            onBookServiceQueue={handleBookServiceQueue}
            onRequestSignIn={handleGoogleSignIn}
            permits={permits}
            damrongCases={damrongCases}
            disasters={disasters}
            officeRequests={officeRequests}
          />
        )}

        {view === 'assistant' && (
          <SmartAssistantModule
            user={user}
            savedChecklists={savedChecklists}
            onRequestSignIn={handleGoogleSignIn}
            onNavigateToDivision={(divId) => {
              const normalized: DivisionId =
                (divId as string) === 'security_status' ? 'local_admin' : divId;
              setActiveDivision(normalized);
              setView('divisions');
            }}
            onSpeakText={speakText}
          />
        )}

        {view === 'reminders' && (
          <RemindersAndAccessibility
            user={user}
            reminders={reminders}
            mobileUnits={mobileUnits}
            accessibilityMode={accessibilityMode}
            onToggleAccessibility={handleToggleAccessibility}
            onBookRenewal={handleBookServiceQueue}
            onRequestSignIn={handleGoogleSignIn}
            onVoiceNavigate={handleVoiceNavigate}
            onSpeakText={speakText}
          />
        )}

        {view === 'officer' && isAdmin && (
          <OfficerConsole
            queues={allQueues}
            permits={allPermits}
            damrongCases={allDamrong}
            disasters={allDisasters}
            mobileUnits={allMobileUnits}
            securityTips={securityTips}
            officeRequests={allOfficeRequests}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="hidden md:block border-t border-slate-200 bg-white py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-2">
            <img
              src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
              alt="โลโก้ Phatumrat Buddy"
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-full object-cover border border-slate-200"
            />
            <span>Phatumrat Buddy · แพลตฟอร์มบริการประชาชนอำเภอปทุมรัตต์</span>
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setReviewingPdpa(true)}
              className="text-blue-900 hover:underline cursor-pointer"
            >
              นโยบายความเป็นส่วนตัว (PDPA)
            </button>
            <span aria-hidden="true">·</span>
            <span>ศูนย์บริการเบ็ดเสร็จ ที่ว่าการอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (<= 15% mobile height, >= 44px touch targets) */}
      <nav
        aria-label="เมนูหลักมือถือ"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-14"
      >
        {[
          { id: 'overview', label: 'หน้าหลัก', icon: Home },
          { id: 'queue', label: 'จองคิว', icon: CalendarCheck },
          { id: 'divisions', label: '5 กลุ่มงาน', icon: Layers },
          { id: 'assistant', label: 'ผู้ช่วย AI', icon: Bot },
          { id: 'reminders', label: 'แจ้งเตือน', icon: BellRing },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id as AppView)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-blue-900 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
