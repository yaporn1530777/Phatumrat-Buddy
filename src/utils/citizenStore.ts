import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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
} from '../types';

export interface LocalCitizenSession {
  uid: string;
  displayName: string;
  phone: string;
  accessibilityMode: boolean;
  pdpaAccepted: boolean;
  token: string;
  mode: 'citizen_local';
}

const syncListeners = new Set<() => void>();

export function subscribeLocalStoreChanged(listener: () => void): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

export function notifyLocalStoreChanged() {
  syncListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore listener errors
    }
  });
}

function makeCompatTimestamp(ms?: unknown): Timestamp | undefined {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return undefined;
  return {
    toMillis: () => ms,
  } as unknown as Timestamp;
}

export function hydrateServerList<T extends { id?: string; createdAtMs?: unknown; updatedAtMs?: unknown }>(
  items: unknown
): T[] {
  if (!Array.isArray(items)) return [];
  return items.map((raw) => {
    const obj = raw as Record<string, unknown>;
    const hydrated: Record<string, unknown> = { ...obj };
    if (typeof obj.createdAtMs === 'number') {
      hydrated.createdAt = makeCompatTimestamp(obj.createdAtMs);
    }
    if (typeof obj.updatedAtMs === 'number') {
      hydrated.updatedAt = makeCompatTimestamp(obj.updatedAtMs);
    }
    return hydrated as T;
  });
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    throw new Error('ระบบเซิร์ฟเวอร์ตอบกลับผิดรูปแบบชั่วคราว กรุณาลองใหม่อีกครั้ง');
  }
  if (!res.ok || !parsed) {
    const msg =
      typeof parsed?.error === 'string' && parsed.error
        ? parsed.error
        : 'ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้';
    throw new Error(msg);
  }
  return parsed as T;
}

export async function registerCitizenSession(details: {
  fullName: string;
  phone: string;
  password: string;
}): Promise<LocalCitizenSession> {
  const res = await fetch('/api/citizen/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(details),
  });
  const data = await parseJsonResponse<{ session: LocalCitizenSession }>(res);
  return data.session;
}

export async function loginCitizenSession(details: {
  phone: string;
  password: string;
}): Promise<LocalCitizenSession> {
  const res = await fetch('/api/citizen/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(details),
  });
  const data = await parseJsonResponse<{ session: LocalCitizenSession }>(res);
  return data.session;
}

export async function logoutCitizenSession(token: string): Promise<void> {
  try {
    await fetch('/api/citizen/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
  } catch {
    // Non-fatal on sign-out
  }
}

export interface CitizenStatePayload {
  citizen: {
    uid: string;
    displayName: string;
    phone: string;
    accessibilityMode: boolean;
    pdpaAccepted: boolean;
  };
  collections: {
    queues: SmartQueueRecord[];
    permits: PermitRecord[];
    damrongdhama: DamrongdhamaRecord[];
    disasters: DisasterReportRecord[];
    reminders: ReminderRecord[];
    mobile_units: MobileUnitRecord[];
    checklists: SavedChecklistRecord[];
    office_requests: OfficeRequestRecord[];
  };
}

export async function fetchCitizenState(token: string): Promise<CitizenStatePayload> {
  const res = await fetch('/api/citizen/state', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  const data = await parseJsonResponse<{
    citizen: CitizenStatePayload['citizen'];
    collections: Record<string, unknown>;
  }>(res);
  return {
    citizen: data.citizen,
    collections: {
      queues: hydrateServerList<SmartQueueRecord>(data.collections?.queues),
      permits: hydrateServerList<PermitRecord>(data.collections?.permits),
      damrongdhama: hydrateServerList<DamrongdhamaRecord>(data.collections?.damrongdhama),
      disasters: hydrateServerList<DisasterReportRecord>(data.collections?.disasters),
      reminders: hydrateServerList<ReminderRecord>(data.collections?.reminders),
      mobile_units: hydrateServerList<MobileUnitRecord>(data.collections?.mobile_units),
      checklists: hydrateServerList<SavedChecklistRecord>(data.collections?.checklists),
      office_requests: hydrateServerList<OfficeRequestRecord>(data.collections?.office_requests),
    },
  };
}

export async function updateCitizenProfile(
  token: string,
  patch: { accessibilityMode?: boolean; pdpaAccepted?: boolean }
): Promise<void> {
  const res = await fetch('/api/citizen/profile', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(patch),
  });
  await parseJsonResponse(res);
}

export async function createAppRecord(
  user: AppUser,
  collectionName: string,
  payload: Record<string, unknown>
): Promise<string> {
  if (user.mode === 'citizen_local') {
    if (!user.token) {
      throw new Error('เซสชันการลงทะเบียนไม่ถูกต้อง กรุณาลงทะเบียนใหม่');
    }
    const res = await fetch(`/api/citizen/records/${encodeURIComponent(collectionName)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${user.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ record: { id: string } }>(res);
    notifyLocalStoreChanged();
    return data.record.id;
  }

  const ref = doc(collection(db, collectionName));
  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${collectionName}/${ref.id}`);
  }
}

export async function updateAppRecord(
  user: AppUser,
  collectionName: string,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (user.mode === 'citizen_local') {
    if (!user.token) {
      throw new Error('เซสชันการลงทะเบียนไม่ถูกต้อง กรุณาลงทะเบียนใหม่');
    }
    const res = await fetch(
      `/api/citizen/records/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${user.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
    await parseJsonResponse(res);
    notifyLocalStoreChanged();
    return;
  }

  try {
    await updateDoc(doc(db, collectionName, id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${id}`);
  }
}

export async function deleteAppRecord(
  user: AppUser,
  collectionName: string,
  id: string
): Promise<void> {
  if (user.mode === 'citizen_local') {
    if (!user.token) {
      throw new Error('เซสชันการลงทะเบียนไม่ถูกต้อง กรุณาลงทะเบียนใหม่');
    }
    const res = await fetch(
      `/api/citizen/records/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${user.token}`,
          Accept: 'application/json',
        },
      }
    );
    await parseJsonResponse(res);
    notifyLocalStoreChanged();
    return;
  }

  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export interface OfficerLocalStatePayload {
  collections: {
    queues: SmartQueueRecord[];
    permits: PermitRecord[];
    damrongdhama: DamrongdhamaRecord[];
    disasters: DisasterReportRecord[];
    mobile_units: MobileUnitRecord[];
    office_requests: OfficeRequestRecord[];
    status_requests: StatusRequestRecord[];
    feedback: CounterFeedbackRecord[];
    security_tips: SecurityTipRecord[];
  };
  users: UserProfileRecord[];
}

export async function fetchOfficerLocalState(idToken: string): Promise<OfficerLocalStatePayload> {
  const res = await fetch('/api/officer/state', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  const data = await parseJsonResponse<{
    collections: Record<string, unknown>;
    users: unknown[];
  }>(res);
  const rawUsers = Array.isArray(data.users) ? data.users : [];
  const hydratedUsers = rawUsers.map((u) => {
    const obj = u as Record<string, unknown>;
    return {
      ...obj,
      source: 'local_citizen' as const,
      createdAt: makeCompatTimestamp(obj.createdAtMs),
      updatedAt: makeCompatTimestamp(obj.updatedAtMs),
    } as UserProfileRecord;
  });

  return {
    collections: {
      queues: hydrateServerList<SmartQueueRecord>(data.collections?.queues),
      permits: hydrateServerList<PermitRecord>(data.collections?.permits),
      damrongdhama: hydrateServerList<DamrongdhamaRecord>(data.collections?.damrongdhama),
      disasters: hydrateServerList<DisasterReportRecord>(data.collections?.disasters),
      mobile_units: hydrateServerList<MobileUnitRecord>(data.collections?.mobile_units),
      office_requests: hydrateServerList<OfficeRequestRecord>(data.collections?.office_requests),
      status_requests: hydrateServerList<StatusRequestRecord>(data.collections?.status_requests),
      feedback: hydrateServerList<CounterFeedbackRecord>(data.collections?.feedback),
      security_tips: hydrateServerList<SecurityTipRecord>(data.collections?.security_tips),
    },
    users: hydratedUsers,
  };
}

export async function updateOfficerLocalRecord(
  idToken: string,
  collectionName: string,
  id: string,
  body: Record<string, unknown>
): Promise<void> {
  const res = await fetch(
    `/api/officer/records/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  await parseJsonResponse(res);
}
