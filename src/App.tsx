import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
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
  LayoutDashboard,
  ArrowLeft,
  Volume2,
  Vibrate,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isBootstrappedAdminUser,
  OperationType,
} from './firebase';
import { BRANCH_OPTIONS, DivisionId } from './data/amphoeCatalog';
import { triggerQueueCallAlert, unlockQueueAudio } from './utils/queueAlert';
import {
  fetchCitizenState,
  fetchOfficerLocalState,
  LocalCitizenSession,
  loginCitizenSession,
  logoutCitizenSession,
  registerCitizenSession,
  subscribeLocalStoreChanged,
  updateCitizenProfile,
} from './utils/citizenStore';
import {
  AppUser,
  CounterFeedbackRecord,
  DamrongdhamaRecord,
  DisasterReportRecord,
  MobileUnitRecord,
  OfficeRequestRecord,
  PermitRecord,
  ReminderRecord,
  SavedChecklistRecord,
  SecurityTipRecord,
  SmartQueueRecord,
  StatusRequestRecord,
  UserProfileRecord,
} from './types';
import { SmartQueueModule } from './components/SmartQueueModule';
import { DivisionsHub } from './components/DivisionsHub';
import { SmartAssistantModule } from './components/SmartAssistantModule';
import { RemindersAndAccessibility } from './components/RemindersAndAccessibility';
import { OfficerConsole } from './components/OfficerConsole';
import {
  CitizenLoginDetails,
  LoginScreen,
  RegistrationDetails,
} from './components/LoginScreen';
import { PdpaNoticeScreen } from './components/PdpaNoticeScreen';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { formatIsoToDayFirst } from './components/ThaiDateField';
import {
  AppLang,
  getInitialLang,
  LANG_STORAGE_KEY,
  TRANSLATIONS,
} from './i18n';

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
  const [localCitizenSession, setLocalCitizenSession] = useState<LocalCitizenSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pdpaAccepted, setPdpaAccepted] = useState(false);
  const [reviewingPdpa, setReviewingPdpa] = useState(false);
  const [registeredDisplayName, setRegisteredDisplayName] = useState<string | null>(null);
  const lastUidRef = useRef<string | null>(null);
  const pendingRegistrationRef = useRef<RegistrationDetails | null>(null);

  const [view, setView] = useState<AppView>('overview');
  const [activeDivision, setActiveDivision] = useState<DivisionId>('registration');
  const [navHistory, setNavHistory] = useState<Array<{ view: AppView; division: DivisionId }>>([]);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);
  const [accessibilityMode, setAccessibilityMode] = useState(false);
  const [lang, setLang] = useState<AppLang>(getInitialLang);
  const t = TRANSLATIONS[lang];

  // User-scoped live collections
  const [queues, setQueues] = useState<SmartQueueRecord[]>([]);
  const [permits, setPermits] = useState<PermitRecord[]>([]);
  const [damrongCases, setDamrongCases] = useState<DamrongdhamaRecord[]>([]);
  const [disasters, setDisasters] = useState<DisasterReportRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [mobileUnits, setMobileUnits] = useState<MobileUnitRecord[]>([]);
  const [savedChecklists, setSavedChecklists] = useState<SavedChecklistRecord[]>([]);
  const [officeRequests, setOfficeRequests] = useState<OfficeRequestRecord[]>([]);

  // Admin/officer-scoped live collections (Firestore + server-persisted citizen records)
  const [allQueues, setAllQueues] = useState<SmartQueueRecord[]>([]);
  const [allPermits, setAllPermits] = useState<PermitRecord[]>([]);
  const [allDamrong, setAllDamrong] = useState<DamrongdhamaRecord[]>([]);
  const [allDisasters, setAllDisasters] = useState<DisasterReportRecord[]>([]);
  const [allMobileUnits, setAllMobileUnits] = useState<MobileUnitRecord[]>([]);
  const [allOfficeRequests, setAllOfficeRequests] = useState<OfficeRequestRecord[]>([]);
  const [allStatusRequests, setAllStatusRequests] = useState<StatusRequestRecord[]>([]);
  const [allFeedback, setAllFeedback] = useState<CounterFeedbackRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [securityTips, setSecurityTips] = useState<SecurityTipRecord[]>([]);

  const [officerLocalQueues, setOfficerLocalQueues] = useState<SmartQueueRecord[]>([]);
  const [officerLocalPermits, setOfficerLocalPermits] = useState<PermitRecord[]>([]);
  const [officerLocalDamrong, setOfficerLocalDamrong] = useState<DamrongdhamaRecord[]>([]);
  const [officerLocalDisasters, setOfficerLocalDisasters] = useState<DisasterReportRecord[]>([]);
  const [officerLocalMobileUnits, setOfficerLocalMobileUnits] = useState<MobileUnitRecord[]>([]);
  const [officerLocalOfficeRequests, setOfficerLocalOfficeRequests] = useState<OfficeRequestRecord[]>([]);
  const [officerLocalStatusRequests, setOfficerLocalStatusRequests] = useState<StatusRequestRecord[]>([]);
  const [officerLocalFeedback, setOfficerLocalFeedback] = useState<CounterFeedbackRecord[]>([]);
  const [officerLocalUsers, setOfficerLocalUsers] = useState<UserProfileRecord[]>([]);
  const [officerLocalTips, setOfficerLocalTips] = useState<SecurityTipRecord[]>([]);

  // Real-time queue call sound & vibration alerts
  const [queueSoundEnabled, setQueueSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('phatumrat_queue_sound');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [queueVibrationEnabled, setQueueVibrationEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('phatumrat_queue_vibrate');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [calledAlertQueue, setCalledAlertQueue] = useState<SmartQueueRecord | null>(null);
  const prevQueueSigRef = useRef<Record<string, string>>({});
  const queuesInitializedRef = useRef(false);
  const alertedCallKeysRef = useRef<Set<string>>(new Set());

  const isAdmin = isBootstrappedAdminUser(user);

  const appUser: AppUser | null =
    user && user.emailVerified
      ? {
          uid: user.uid,
          displayName: registeredDisplayName || user.displayName || user.email || 'ผู้ใช้งาน',
          email: user.email,
          mode: 'firebase',
          emailVerified: user.emailVerified,
        }
      : localCitizenSession
      ? {
          uid: localCitizenSession.uid,
          displayName: localCitizenSession.displayName,
          phone: localCitizenSession.phone,
          mode: 'citizen_local',
          token: localCitizenSession.token,
        }
      : null;

  // Sync Accessibility class & language on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (accessibilityMode) {
      root.classList.add('a11y-large');
    } else {
      root.classList.remove('a11y-large');
    }
  }, [accessibilityMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [lang]);

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const hasThaiChars = /[\u0E00-\u0E7F]/.test(text);
      const targetLang = hasThaiChars || lang !== 'en' ? 'th-TH' : 'en-US';
      utterance.lang = targetLang;
      utterance.rate = targetLang === 'th-TH' ? 0.9 : 0.95;

      const voices = window.speechSynthesis.getVoices();
      const prefix = targetLang.slice(0, 2);
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      window.speechSynthesis.speak(utterance);
    },
    [lang]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('phatumrat_queue_sound', String(queueSoundEnabled));
    } catch {
      // Ignore storage failures
    }
  }, [queueSoundEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem('phatumrat_queue_vibrate', String(queueVibrationEnabled));
    } catch {
      // Ignore storage failures
    }
  }, [queueVibrationEnabled]);

  // Unlock Web Audio on first user interaction so background Firestore queue calls can chime
  useEffect(() => {
    const unlock = () => {
      void unlockQueueAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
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
        const pendingReg = pendingRegistrationRef.current;
        pendingRegistrationRef.current = null;

        const userRef = doc(db, 'users', currentUser.uid);
        const contactRef = doc(db, 'users', currentUser.uid, 'private', 'contact');
        try {
          if (pendingReg?.fullName) {
            try {
              await updateProfile(currentUser, {
                displayName: pendingReg.fullName.slice(0, 120),
              });
            } catch {
              // Non-fatal if Auth profile displayName update is skipped
            }
          }

          const snap = await getDoc(userRef);
          const isBootAdmin = isBootstrappedAdminUser(currentUser);
          const resolvedDisplayName = (
            pendingReg?.fullName ||
            (snap.exists() ? (snap.data()?.displayName as string | undefined) : undefined) ||
            currentUser.displayName ||
            currentUser.email ||
            'ผู้ใช้งาน'
          ).slice(0, 120);

          setRegisteredDisplayName(resolvedDisplayName);

          if (!snap.exists()) {
            const profilePayload: Record<string, unknown> = {
              uid: currentUser.uid,
              displayName: resolvedDisplayName,
              role: isBootAdmin ? 'officer' : 'citizen',
              accessibilityMode: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (currentUser.photoURL) {
              profilePayload.photoURL = currentUser.photoURL.slice(0, 500);
            }
            await setDoc(userRef, profilePayload);

            const contactPayload: Record<string, unknown> = {
              uid: currentUser.uid,
              email: (currentUser.email || '').slice(0, 160),
              updatedAt: serverTimestamp(),
            };
            if (pendingReg?.phone) {
              contactPayload.phone = pendingReg.phone.slice(0, 30);
            }
            await setDoc(contactRef, contactPayload);
          } else {
            const data = snap.data();
            if (typeof data?.accessibilityMode === 'boolean') {
              setAccessibilityMode(data.accessibilityMode);
            }

            if (pendingReg?.fullName || (isBootAdmin && data?.role !== 'officer')) {
              const userUpdates: Record<string, unknown> = {
                updatedAt: serverTimestamp(),
              };
              if (pendingReg?.fullName) {
                userUpdates.displayName = pendingReg.fullName.slice(0, 120);
              }
              if (isBootAdmin && data?.role !== 'officer') {
                userUpdates.role = 'officer';
              }
              await updateDoc(userRef, userUpdates);
            }

            if (pendingReg?.phone) {
              const contactSnap = await getDoc(contactRef);
              if (!contactSnap.exists()) {
                await setDoc(contactRef, {
                  uid: currentUser.uid,
                  email: (currentUser.email || '').slice(0, 160),
                  phone: pendingReg.phone.slice(0, 30),
                  updatedAt: serverTimestamp(),
                });
              } else {
                await updateDoc(contactRef, {
                  email: (currentUser.email || (contactSnap.data()?.email as string) || '').slice(
                    0,
                    160
                  ),
                  phone: pendingReg.phone.slice(0, 30),
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`);
        }
      } else {
        setRegisteredDisplayName(null);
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

  // Attach user-scoped real-time listeners for Firebase users OR poll server state for local phone-registered citizens
  useEffect(() => {
    if (!authReady) return;

    if (user && user.emailVerified) {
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
    }

    if (localCitizenSession?.token) {
      let cancelled = false;
      const syncCitizen = async () => {
        try {
          const data = await fetchCitizenState(localCitizenSession.token);
          if (cancelled) return;
          setQueues(sortByCreatedDesc(data.collections.queues));
          setPermits(sortByCreatedDesc(data.collections.permits));
          setDamrongCases(sortByCreatedDesc(data.collections.damrongdhama));
          setDisasters(sortByCreatedDesc(data.collections.disasters));
          setReminders(sortByCreatedDesc(data.collections.reminders));
          setMobileUnits(sortByCreatedDesc(data.collections.mobile_units));
          setSavedChecklists(sortByCreatedDesc(data.collections.checklists));
          setOfficeRequests(sortByCreatedDesc(data.collections.office_requests));
        } catch {
          // Keep current state on transient network error
        }
      };

      void syncCitizen();
      const unsubLocal = subscribeLocalStoreChanged(() => {
        void syncCitizen();
      });
      const interval = window.setInterval(() => {
        void syncCitizen();
      }, 3000);

      return () => {
        cancelled = true;
        unsubLocal();
        window.clearInterval(interval);
      };
    }
  }, [authReady, user, localCitizenSession]);

  // Detect real-time officer queue calls (status -> 'called' or re-called) and trigger sound/vibration alert
  useEffect(() => {
    if (!appUser || (appUser.mode === 'firebase' && !appUser.emailVerified)) {
      prevQueueSigRef.current = {};
      queuesInitializedRef.current = false;
      alertedCallKeysRef.current.clear();
      setCalledAlertQueue(null);
      return;
    }
    if (!pdpaAccepted || reviewingPdpa) return;

    const nextSigs: Record<string, string> = {};
    let newlyCalled: SmartQueueRecord | null = null;

    for (const q of queues) {
      const updatedMs =
        typeof (q.updatedAt as { toMillis?: () => number } | undefined)?.toMillis === 'function'
          ? (q.updatedAt as { toMillis: () => number }).toMillis()
          : 0;
      const sig = `${q.status}:${q.counterNumber || ''}:${updatedMs}`;
      nextSigs[q.id] = sig;

      const prevSig = prevQueueSigRef.current[q.id];
      const prevStatus = prevSig ? prevSig.split(':')[0] : undefined;

      const isFirstLoadCall = !queuesInitializedRef.current && q.status === 'called';
      const becameCalledOrRecalled =
        queuesInitializedRef.current &&
        prevSig !== sig &&
        (q.status === 'called' || (q.status === 'serving' && prevStatus !== 'called' && prevStatus !== 'serving'));

      const dedupeKey = `${q.id}:${sig}`;
      if ((isFirstLoadCall || becameCalledOrRecalled) && !alertedCallKeysRef.current.has(dedupeKey)) {
        alertedCallKeysRef.current.add(dedupeKey);
        if (!newlyCalled) {
          newlyCalled = q;
        }
      }
    }

    prevQueueSigRef.current = nextSigs;
    queuesInitializedRef.current = true;

    if (newlyCalled) {
      setCalledAlertQueue(newlyCalled);
      const branchName =
        BRANCH_OPTIONS.find((b) => b.id === newlyCalled.branch)?.name || 'ที่ว่าการอำเภอปทุมรัตต์';
      void triggerQueueCallAlert({
        ticketNumber: newlyCalled.ticketNumber,
        counterNumber: newlyCalled.counterNumber,
        branchName,
        soundEnabled: queueSoundEnabled,
        vibrationEnabled: queueVibrationEnabled,
        lang,
        onSpeak: speakText,
      });
    }
  }, [
    queues,
    appUser,
    pdpaAccepted,
    reviewingPdpa,
    queueSoundEnabled,
    queueVibrationEnabled,
    lang,
    speakText,
  ]);

  const refreshOfficerLocalData = useCallback(async () => {
    if (!isAdmin || !auth.currentUser) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const data = await fetchOfficerLocalState(idToken);
      setOfficerLocalQueues(data.collections.queues);
      setOfficerLocalPermits(data.collections.permits);
      setOfficerLocalDamrong(data.collections.damrongdhama);
      setOfficerLocalDisasters(data.collections.disasters);
      setOfficerLocalMobileUnits(data.collections.mobile_units);
      setOfficerLocalOfficeRequests(data.collections.office_requests);
      setOfficerLocalStatusRequests(data.collections.status_requests);
      setOfficerLocalFeedback(data.collections.feedback);
      setOfficerLocalTips(data.collections.security_tips);
      setOfficerLocalUsers(data.users);
    } catch {
      // Non-fatal if server local store fetch fails temporarily
    }
  }, [isAdmin]);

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
    listenAdmin<StatusRequestRecord>('status_requests', setAllStatusRequests);
    listenAdmin<CounterFeedbackRecord>('feedback', setAllFeedback);
    listenAdmin<SecurityTipRecord>('security_tips', setSecurityTips);

    const usersUnsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const items = snap.docs.map(
          (d) => ({ ...(d.data() as UserProfileRecord), uid: d.id })
        );
        setAllUsers(sortByCreatedDesc(items));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    unsubs.push(usersUnsub);

    void refreshOfficerLocalData();
    const localTimer = window.setInterval(() => {
      void refreshOfficerLocalData();
    }, 4000);

    return () => {
      unsubs.forEach((u) => u());
      window.clearInterval(localTimer);
    };
  }, [authReady, isAdmin, view, refreshOfficerLocalData]);

  const performGoogleSignIn = async (registration?: RegistrationDetails) => {
    setAuthError(null);
    setSigningIn(true);
    lastUidRef.current = null;
    pendingRegistrationRef.current = registration ?? null;
    setPdpaAccepted(false);
    setReviewingPdpa(false);
    try {
      await signInWithPopup(auth, googleProvider);
      setLocalCitizenSession(null);
    } catch (err: unknown) {
      pendingRegistrationRef.current = null;
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          lang === 'en'
            ? `This domain (${host}) is not authorized in Firebase Auth. Please refresh and try again or authorize the domain in Firebase Console.`
            : `โดเมนนี้ (${host}) ยังไม่ได้รับอนุญาตในระบบ Firebase Auth กรุณารีเฟรชหน้าเว็บแล้วลองใหม่ หรือเพิ่มโดเมนใน Firebase Console`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          lang === 'en'
            ? 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.'
            : 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาต Popup สำหรับเว็บไซต์นี้แล้วลองใหม่อีกครั้ง'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          lang === 'en'
            ? 'You closed the sign-in window before completing authentication. Please try again.'
            : 'คุณปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น กรุณากดปุ่มเข้าสู่ระบบใหม่อีกครั้ง'
        );
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : lang === 'en'
              ? 'Unable to sign in with Google.'
              : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้';
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = () => performGoogleSignIn();

  // Phone + Password Sign-In for registered citizens
  const handleCitizenSignIn = async (details: CitizenLoginDetails) => {
    setAuthError(null);
    setSigningIn(true);
    lastUidRef.current = null;
    pendingRegistrationRef.current = null;
    try {
      const session = await loginCitizenSession(details);
      setLocalCitizenSession(session);
      setRegisteredDisplayName(session.displayName);
      setAccessibilityMode(Boolean(session.accessibilityMode));
      setPdpaAccepted(Boolean(session.pdpaAccepted));
      setReviewingPdpa(false);
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Unable to sign in with phone number and password.'
            : 'ไม่สามารถเข้าสู่ระบบด้วยเบอร์โทรศัพท์และรหัสผ่านได้'
      );
    } finally {
      setSigningIn(false);
    }
  };

  // Direct Name + Phone + Password registration -> proceeds straight to PDPA notice without Google verification
  const handleRegisterCitizen = async (details: RegistrationDetails) => {
    setAuthError(null);
    setSigningIn(true);
    lastUidRef.current = null;
    pendingRegistrationRef.current = null;
    try {
      const session = await registerCitizenSession(details);
      setLocalCitizenSession(session);
      setRegisteredDisplayName(session.displayName);
      setAccessibilityMode(Boolean(session.accessibilityMode));
      setPdpaAccepted(false);
      setReviewingPdpa(false);
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Unable to register citizen profile.'
            : 'ไม่สามารถลงทะเบียนผู้ใช้งานได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const navigateTo = useCallback(
    (nextView: AppView, nextDivision?: DivisionId) => {
      const targetDiv = nextDivision ?? activeDivision;
      if (nextView === view && targetDiv === activeDivision) return;
      setNavHistory((prev) => {
        if (nextView === 'overview') return [];
        const entry = { view, division: activeDivision };
        const last = prev[prev.length - 1];
        if (last && last.view === entry.view && last.division === entry.division) {
          return prev;
        }
        return [...prev.slice(-19), entry];
      });
      if (nextDivision !== undefined) {
        setActiveDivision(nextDivision);
      }
      setView(nextView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [view, activeDivision]
  );

  const handleGoBack = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.length === 0) {
        setView('overview');
        return [];
      }
      const previous = prev[prev.length - 1];
      setActiveDivision(previous.division);
      setView(previous.view);
      return prev.slice(0, -1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSignOut = async () => {
    lastUidRef.current = null;
    pendingRegistrationRef.current = null;
    if (localCitizenSession?.token) {
      void logoutCitizenSession(localCitizenSession.token);
      setLocalCitizenSession(null);
    }
    setRegisteredDisplayName(null);
    setPdpaAccepted(false);
    setReviewingPdpa(false);
    setNavHistory([]);
    setQueues([]);
    setPermits([]);
    setDamrongCases([]);
    setDisasters([]);
    setReminders([]);
    setMobileUnits([]);
    setSavedChecklists([]);
    setOfficeRequests([]);
    if (user) {
      await signOut(auth);
    }
    setView('overview');
  };

  const handleToggleAccessibility = async () => {
    const next = !accessibilityMode;
    setAccessibilityMode(next);
    if (next) {
      speakText(t.a11ySpoken);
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
    } else if (localCitizenSession?.token) {
      try {
        await updateCitizenProfile(localCitizenSession.token, { accessibilityMode: next });
      } catch {
        // Ignore non-fatal sync failures
      }
    }
  };

  const handleBookServiceQueue = (divisionId: DivisionId, serviceId: string) => {
    setPreselectedServiceId(serviceId);
    navigateTo('queue', divisionId);
  };

  const handleVoiceNavigate = (spoken: string) => {
    const s = spoken.toLowerCase();
    if (s.includes('คิว') || s.includes('บัตร')) {
      navigateTo('queue');
      speakText('กำลังเปิดหน้าจองคิวอัจฉริยะครับ');
    } else if (s.includes('ai') || s.includes('เอไอ') || s.includes('ถาม') || s.includes('ผู้ช่วย')) {
      navigateTo('assistant');
      speakText('กำลังเปิดผู้ช่วยตอบคำถามราชการครับ');
    } else if (s.includes('ดำรงธรรม') || s.includes('ร้องเรียน')) {
      navigateTo('divisions', 'damrongdhama');
      speakText('กำลังเปิดศูนย์ดำรงธรรมอำเภอครับ');
    } else if (s.includes('แจ้งเตือน') || s.includes('เคลื่อนที่') || s.includes('ผู้สูงอายุ')) {
      navigateTo('reminders');
      speakText('กำลังเปิดหน้าแจ้งเตือนและหน่วยบริการเคลื่อนที่ถึงบ้านครับ');
    } else if (s.includes('สำนักงานอำเภอ') || s.includes('สารบรรณ') || s.includes('หอประชุม')) {
      navigateTo('divisions', 'district_office');
      speakText('กำลังเปิดงานสำนักงานอำเภอครับ');
    } else {
      navigateTo('divisions');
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
    if (localCitizenSession?.token) {
      void updateCitizenProfile(localCitizenSession.token, { pdpaAccepted: true }).catch(() => {});
    }
  };

  if (!authReady && !localCitizenSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-4 text-center">
        <img
          src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
          alt="Phatumrat Buddy logo"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-full object-cover border border-slate-200"
        />
        <div className="space-y-1">
          <p className="font-display text-lg font-semibold text-blue-950">{t.brand}</p>
          <p className="text-sm text-slate-500">{t.loadingAuth}</p>
        </div>
      </div>
    );
  }

  if (!appUser) {
    return (
      <LoginScreen
        onCitizenSignIn={handleCitizenSignIn}
        onGoogleSignIn={handleGoogleSignIn}
        onRegisterCitizen={handleRegisterCitizen}
        signingIn={signingIn}
        authError={authError}
        accessibilityMode={accessibilityMode}
        onToggleAccessibility={handleToggleAccessibility}
        lang={lang}
        onChangeLang={setLang}
      />
    );
  }

  const effectiveDisplayName =
    registeredDisplayName || appUser.displayName || appUser.email || appUser.phone || undefined;

  if (!pdpaAccepted || reviewingPdpa) {
    return (
      <PdpaNoticeScreen
        initialAccepted={pdpaAccepted}
        onAccept={handleAcceptPdpa}
        onBack={reviewingPdpa && pdpaAccepted ? () => setReviewingPdpa(false) : undefined}
        accessibilityMode={accessibilityMode}
        onToggleAccessibility={handleToggleAccessibility}
        userLabel={effectiveDisplayName}
        onSignOut={handleSignOut}
        lang={lang}
        onChangeLang={setLang}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top_right,_rgba(166,28,70,0.045),_transparent_50%),radial-gradient(ellipse_at_top_left,_rgba(22,51,96,0.05),_transparent_55%)] bg-slate-50 text-slate-900 pb-16 md:pb-0">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand logo & single-line wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
              alt="โลโก้ Phatumrat Buddy ดอกบัวแดงและชายหญิงยืนจับมือกัน"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-white ring-1 ring-rose-200/80 shadow-2xs shrink-0"
            />
            <span>Phatumrat Buddy</span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'overview'
                  ? 'border-rose-700 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-blue-900'
              }`}
            >
              {t.nav.home}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('queue')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'queue'
                  ? 'border-rose-700 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-blue-900'
              }`}
            >
              {t.nav.queue}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('divisions')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'divisions'
                  ? 'border-rose-700 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-blue-900'
              }`}
            >
              {t.nav.divisions}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('assistant')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'assistant'
                  ? 'border-rose-700 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-blue-900'
              }`}
            >
              {t.nav.assistant}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('reminders')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === 'reminders'
                  ? 'border-rose-700 text-blue-950 font-semibold'
                  : 'border-transparent hover:text-blue-900'
              }`}
            >
              {t.nav.reminders}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {appUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100/90 border border-slate-200/70 rounded-lg hover:bg-slate-200/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[130px] truncate">
                  {effectiveDisplayName}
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
                {t.nav.signInGoogle}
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
              {t.nav.greeting} {effectiveDisplayName}
            </span>
            {expiringWithin60.length > 0 && (
              <button
                type="button"
                onClick={() => navigateTo('reminders')}
                className="font-semibold text-amber-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                {t.nav.expiringPrefix} {expiringWithin60.length} {t.nav.expiringUnit}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher lang={lang} onChange={setLang} compact />

            <button
              type="button"
              onClick={handleToggleAccessibility}
              className={`inline-flex items-center gap-1 min-h-[42px] px-3 py-1.5 rounded-xl border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                accessibilityMode
                  ? 'bg-blue-900 text-white border-blue-900 shadow-2xs'
                  : 'bg-white/95 text-slate-700 border-slate-200/90 hover:bg-slate-100 shadow-2xs'
              }`}
            >
              <Accessibility className="w-3.5 h-3.5" />
              <span>{accessibilityMode ? t.a11yShortOn : t.a11yShortOff}</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigateTo(view === 'officer' ? 'overview' : 'officer')}
                className={`inline-flex items-center gap-1 min-h-[42px] px-3 py-1.5 rounded-xl border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs ${
                  view === 'officer'
                    ? 'bg-rose-700 text-white border-rose-700 hover:bg-rose-800'
                    : 'bg-gradient-to-r from-blue-950 to-blue-900 text-white border-blue-950 hover:opacity-95'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{view === 'officer' ? t.nav.backToHome : t.nav.backOffice}</span>
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
            {t.login.errorPrefix} {authError}
          </div>
        )}

        {/* Active Live Queue Banner */}
        {activeQueue && (view !== 'queue' || activeQueue.status === 'called' || activeQueue.status === 'serving') && (
          <div
            className={`rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border shadow-2xs transition-colors ${
              activeQueue.status === 'called' || activeQueue.status === 'serving'
                ? 'bg-gradient-to-r from-amber-50 via-rose-50/70 to-amber-50 border-amber-400 ring-2 ring-amber-300/60'
                : 'bg-gradient-to-r from-white to-blue-50/75 border-blue-200/90'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {(activeQueue.status === 'called' || activeQueue.status === 'serving') && (
                <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                  <BellRing className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {activeQueue.status === 'called' || activeQueue.status === 'serving'
                    ? lang === 'en'
                      ? 'Your turn now! Queue '
                      : 'ถึงคิวของคุณแล้ว! หมายเลข '
                    : `${t.nav.queueBannerPrefix} `}
                  <span className="font-mono tabular-nums text-rose-700">
                    {activeQueue.ticketNumber}
                  </span>{' '}
                  · {activeQueue.serviceName}
                </p>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  {formatIsoToDayFirst(activeQueue.date)} · {activeQueue.timeSlot}
                  {activeQueue.counterNumber ? ` · ${activeQueue.counterNumber}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(activeQueue.status === 'called' || activeQueue.status === 'serving') && (
                <button
                  type="button"
                  onClick={() => {
                    const branchName =
                      BRANCH_OPTIONS.find((b) => b.id === activeQueue.branch)?.name ||
                      'ที่ว่าการอำเภอปทุมรัตต์';
                    void triggerQueueCallAlert({
                      ticketNumber: activeQueue.ticketNumber,
                      counterNumber: activeQueue.counterNumber,
                      branchName,
                      soundEnabled: true,
                      vibrationEnabled: queueVibrationEnabled,
                      lang,
                      onSpeak: speakText,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Replay Call' : 'ฟังเสียงเรียก'}</span>
                </button>
              )}
              {view !== 'queue' && (
                <button
                  type="button"
                  onClick={() => navigateTo('queue')}
                  className="px-3.5 py-1.5 bg-blue-900 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.nav.viewQueue}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Back Button Bar on Sub-Pages */}
        {view !== 'overview' && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleGoBack}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 hover:border-slate-400 hover:text-blue-950 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-blue-900" />
              <span>{t.nav.back}</span>
            </button>
          </div>
        )}

        {/* Views */}
        {view === 'overview' && (
          <div className="space-y-4 sm:space-y-6 max-w-4xl mx-auto">
            {/* Compact Mobile-Friendly District Banner */}
            <section className="bg-gradient-to-r from-[#0f2344] via-[#163360] to-[#7d1a3e] text-white rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4.5 shadow-sm border border-blue-900/30 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-xl font-bold leading-snug truncate">
                  {t.home.districtName}
                </h1>
                <p className="text-xs text-blue-100/90 tabular-nums">
                  {t.home.hours}
                </p>
              </div>
              <a
                href="tel:043587170"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 backdrop-blur-xs text-xs font-semibold text-white hover:bg-white/25 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-amber-200" />
                <span>0-4358-7170</span>
              </a>
            </section>

            {/* Smartphone Home-Screen App Icon Grid */}
            <section
              aria-label={lang === 'en' ? 'District service menu' : 'เมนูบริการอำเภอ'}
              className="bg-white/95 border border-slate-200/90 shadow-2xs rounded-2xl p-4 sm:p-6"
            >
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-3 gap-y-5 sm:gap-6">
                {[
                  {
                    id: 'app-queue',
                    label: t.home.apps.queue,
                    icon: CalendarCheck,
                    bgClass: 'bg-gradient-to-br from-rose-600 to-rose-700 text-white border border-rose-700/80 shadow-sm shadow-rose-900/20',
                    onClick: () => navigateTo('queue'),
                  },
                  {
                    id: 'app-ai',
                    label: t.home.apps.ai,
                    icon: Bot,
                    bgClass: 'bg-gradient-to-br from-indigo-600 to-blue-700 text-white border border-indigo-700/80 shadow-sm shadow-indigo-900/20',
                    onClick: () => navigateTo('assistant'),
                  },
                  {
                    id: 'app-reg',
                    label: t.home.apps.reg,
                    icon: IdCard,
                    bgClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white border border-sky-600/80 shadow-sm shadow-sky-900/20',
                    onClick: () => navigateTo('divisions', 'registration'),
                  },
                  {
                    id: 'app-lic',
                    label: t.home.apps.lic,
                    icon: FileBadge,
                    bgClass: 'bg-gradient-to-br from-slate-700 to-slate-800 text-white border border-slate-800 shadow-sm shadow-slate-900/20',
                    onClick: () => navigateTo('divisions', 'licensing'),
                  },
                  {
                    id: 'app-damrong',
                    label: t.home.apps.damrong,
                    icon: Scale,
                    bgClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border border-amber-600/80 shadow-sm shadow-amber-900/20',
                    onClick: () => navigateTo('divisions', 'damrongdhama'),
                  },
                  {
                    id: 'app-security',
                    label: t.home.apps.security,
                    icon: ShieldCheck,
                    bgClass: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border border-emerald-700/80 shadow-sm shadow-emerald-900/20',
                    onClick: () => navigateTo('divisions', 'local_admin'),
                  },
                  {
                    id: 'app-office',
                    label: t.home.apps.office,
                    icon: Building2,
                    bgClass: 'bg-gradient-to-br from-violet-600 to-purple-700 text-white border border-violet-700/80 shadow-sm shadow-violet-900/20',
                    onClick: () => navigateTo('divisions', 'district_office'),
                  },
                  {
                    id: 'app-staff',
                    label: t.home.apps.staff,
                    icon: Users,
                    bgClass: 'bg-gradient-to-br from-teal-500 to-cyan-700 text-white border border-teal-600/80 shadow-sm shadow-teal-900/20',
                    onClick: () => {
                      navigateTo('divisions', 'local_admin');
                      window.setTimeout(() => {
                        document
                          .getElementById('personnel-org')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    },
                  },
                  {
                    id: 'app-reminders',
                    label: t.home.apps.reminders,
                    icon: BellRing,
                    bgClass: 'bg-gradient-to-br from-orange-500 to-rose-600 text-white border border-orange-600/80 shadow-sm shadow-orange-900/20',
                    onClick: () => navigateTo('reminders'),
                  },
                  ...(isAdmin
                    ? [
                        {
                          id: 'app-backoffice',
                          label: t.home.apps.backoffice,
                          icon: LayoutDashboard,
                          bgClass: 'bg-gradient-to-br from-blue-950 to-slate-900 text-amber-300 border border-blue-950 shadow-sm shadow-blue-950/25',
                          onClick: () => navigateTo('officer'),
                        },
                      ]
                    : []),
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
                        className={`w-15 h-15 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center group-hover:shadow-md transition-all duration-150 group-hover:-translate-y-0.5 group-active:scale-95 ${app.bgClass}`}
                      >
                        <AppIcon className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.1]" />
                      </span>
                      <span className="text-xs font-semibold text-slate-800 leading-tight max-w-[92px]">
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
                className="text-rose-700 font-medium hover:underline cursor-pointer"
              >
                {t.nav.pdpaLink}
              </button>
            </div>
          </div>
        )}

        {view === 'queue' && (
          <SmartQueueModule
            user={appUser}
            queues={queues}
            preselectedServiceId={preselectedServiceId}
            onRequestSignIn={handleGoogleSignIn}
            onSpeakText={speakText}
            soundEnabled={queueSoundEnabled}
            vibrationEnabled={queueVibrationEnabled}
            onToggleSound={() => {
              void unlockQueueAudio();
              setQueueSoundEnabled((prev) => !prev);
            }}
            onToggleVibration={() => setQueueVibrationEnabled((prev) => !prev)}
            onTestAlert={(targetQueue) => {
              const target = targetQueue || activeQueue;
              const branchName = target
                ? BRANCH_OPTIONS.find((b) => b.id === target.branch)?.name ||
                  'ที่ว่าการอำเภอปทุมรัตต์'
                : 'ที่ว่าการอำเภอปทุมรัตต์';
              void unlockQueueAudio();
              void triggerQueueCallAlert({
                ticketNumber: target?.ticketNumber || 'A101',
                counterNumber: target?.counterNumber || 'ช่องหมายเลข 1',
                branchName,
                soundEnabled: true,
                vibrationEnabled: true,
                lang,
                onSpeak: speakText,
              });
            }}
          />
        )}

        {view === 'divisions' && (
          <DivisionsHub
            user={appUser}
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
            user={appUser}
            savedChecklists={savedChecklists}
            onRequestSignIn={handleGoogleSignIn}
            onNavigateToDivision={(divId) => {
              const normalized: DivisionId =
                (divId as string) === 'security_status' ? 'local_admin' : divId;
              navigateTo('divisions', normalized);
            }}
            onSpeakText={speakText}
          />
        )}

        {view === 'reminders' && (
          <RemindersAndAccessibility
            user={appUser}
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

        {view === 'officer' && isAdmin && user && (
          <OfficerConsole
            queues={sortByCreatedDesc([...allQueues, ...officerLocalQueues])}
            permits={sortByCreatedDesc([...allPermits, ...officerLocalPermits])}
            damrongCases={sortByCreatedDesc([...allDamrong, ...officerLocalDamrong])}
            disasters={sortByCreatedDesc([...allDisasters, ...officerLocalDisasters])}
            mobileUnits={sortByCreatedDesc([...allMobileUnits, ...officerLocalMobileUnits])}
            securityTips={sortByCreatedDesc([...securityTips, ...officerLocalTips])}
            officeRequests={sortByCreatedDesc([...allOfficeRequests, ...officerLocalOfficeRequests])}
            statusRequests={sortByCreatedDesc([...allStatusRequests, ...officerLocalStatusRequests])}
            feedbackList={sortByCreatedDesc([...allFeedback, ...officerLocalFeedback])}
            usersList={sortByCreatedDesc([...allUsers, ...officerLocalUsers])}
            currentUserUid={user.uid}
            currentUserEmail={user.email || ''}
            onBackToHome={() => setView('overview')}
            getAdminIdToken={async () => (auth.currentUser ? auth.currentUser.getIdToken() : null)}
            onRefreshLocalOfficerData={refreshOfficerLocalData}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="hidden md:block border-t border-slate-200/80 bg-white/90 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-2">
            <img
              src="/src/assets/images/phatumrat_pair_logo_1796186115255.jpg"
              alt="Phatumrat Buddy logo"
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-full object-cover border border-white ring-1 ring-rose-200/80"
            />
            <span>{t.nav.footerLeft}</span>
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setReviewingPdpa(true)}
              className="text-rose-700 font-medium hover:underline cursor-pointer"
            >
              {t.nav.pdpaLink}
            </button>
            <span aria-hidden="true">·</span>
            <span>{t.nav.footerRight}</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (<= 15% mobile height, >= 44px touch targets) */}
      <nav
        aria-label={lang === 'en' ? 'Mobile main navigation' : 'เมนูหลักมือถือ'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 grid grid-cols-5 h-14"
      >
        {[
          { id: 'overview', label: t.nav.home, icon: Home },
          { id: 'queue', label: t.nav.queueShort, icon: CalendarCheck },
          { id: 'divisions', label: t.nav.divisionsShort, icon: Layers },
          { id: 'assistant', label: t.nav.assistant, icon: Bot },
          { id: 'reminders', label: t.nav.remindersShort, icon: BellRing },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTo(tab.id as AppView)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                active ? 'text-rose-700 font-semibold' : 'text-slate-500 hover:text-blue-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Real-time Queue Call Alert Modal */}
      {calledAlertQueue && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="queue-call-alert-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border-2 border-amber-400 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 relative">
            <button
              type="button"
              onClick={() => setCalledAlertQueue(null)}
              aria-label={lang === 'en' ? 'Close alert' : 'ปิดหน้าต่างแจ้งเตือน'}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center space-y-3 pt-1">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-500 text-white flex items-center justify-center shadow-lg shadow-rose-900/25 animate-bounce">
                <BellRing className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <p
                  id="queue-call-alert-title"
                  className="text-lg sm:text-xl font-bold text-rose-700"
                >
                  {lang === 'en' ? 'Your Queue Is Being Called!' : 'ถึงคิวของคุณแล้ว!'}
                </p>
                <p className="text-xs text-slate-600">
                  {lang === 'en'
                    ? 'Please proceed to the designated counter immediately'
                    : 'กรุณาติดต่อเข้ารับบริการที่ช่องบริการที่กำหนด'}
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-blue-950 to-blue-900 text-white rounded-2xl p-5 text-center space-y-2">
              <p className="text-xs text-blue-200">
                {BRANCH_OPTIONS.find((b) => b.id === calledAlertQueue.branch)?.name ||
                  'ที่ว่าการอำเภอปทุมรัตต์'}
              </p>
              <p className="font-mono text-4xl font-bold tracking-wider tabular-nums text-amber-300">
                {calledAlertQueue.ticketNumber}
              </p>
              <p className="text-base font-semibold text-white">
                {calledAlertQueue.counterNumber || 'เคาน์เตอร์บริการ'}
              </p>
              <p className="text-xs text-blue-100/90 leading-relaxed pt-1 border-t border-white/15">
                {calledAlertQueue.serviceName}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5 text-blue-900" />
                {queueSoundEnabled ? 'เสียงเตือน: เปิด' : 'เสียงเตือน: ปิด'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Vibrate className="w-3.5 h-3.5 text-blue-900" />
                {queueVibrationEnabled ? 'ระบบสั่น: เปิด' : 'ระบบสั่น: ปิด'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const branchName =
                    BRANCH_OPTIONS.find((b) => b.id === calledAlertQueue.branch)?.name ||
                    'ที่ว่าการอำเภอปทุมรัตต์';
                  void unlockQueueAudio();
                  void triggerQueueCallAlert({
                    ticketNumber: calledAlertQueue.ticketNumber,
                    counterNumber: calledAlertQueue.counterNumber,
                    branchName,
                    soundEnabled: true,
                    vibrationEnabled: true,
                    lang,
                    onSpeak: speakText,
                  });
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs sm:text-sm font-semibold hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>{lang === 'en' ? 'Ring & Vibrate Again' : 'เล่นเสียง/สั่นอีกครั้ง'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalledAlertQueue(null);
                  navigateTo('queue');
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-900 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 transition-colors cursor-pointer"
              >
                {lang === 'en' ? 'Open Queue Ticket' : 'รับทราบ / ดูบัตรคิว'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
