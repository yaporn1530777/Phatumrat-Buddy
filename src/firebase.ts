import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, User } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'yaporn1530777@gmail.com';
export const BOOTSTRAPPED_ADMIN_UIDS = ['tQlX67HvNnR5Jj2dEOAgMM7tEtt1'] as const;

export const PHONE_CITIZEN_EMAIL_DOMAIN = 'citizen.phatumrat.local';

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function phoneToCitizenEmail(phone: string): string {
  const digits = normalizePhoneDigits(phone);
  return `tel_${digits}@${PHONE_CITIZEN_EMAIL_DOMAIN}`;
}

export function isPhoneCitizenEmail(email?: string | null): boolean {
  return /^tel_\d{9,10}@citizen\.phatumrat\.local$/i.test(email || '');
}

export function isAuthorizedFirebaseUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified || isPhoneCitizenEmail(user.email));
}

export function isBootstrappedAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified) return false;
  const email = (user.email || '').trim().toLowerCase();
  return (
    BOOTSTRAPPED_ADMIN_UIDS.includes(user.uid as (typeof BOOTSTRAPPED_ADMIN_UIDS)[number]) ||
    email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
