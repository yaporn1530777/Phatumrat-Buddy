import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Load public Firebase Web API key from project config for server-side ID token verification
let FIREBASE_WEB_API_KEY = '';
try {
  const fbCfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const fbCfg = JSON.parse(fbCfgRaw) as { apiKey?: unknown };
  if (typeof fbCfg.apiKey === 'string') {
    FIREBASE_WEB_API_KEY = fbCfg.apiKey;
  }
} catch {
  FIREBASE_WEB_API_KEY = '';
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'yaporn1530777@gmail.com';
const BOOTSTRAPPED_ADMIN_UIDS = new Set(['tQlX67HvNnR5Jj2dEOAgMM7tEtt1']);

// ---------------------------------------------------------------------------
// File-backed persistence store for Name+Phone registered citizens
// ---------------------------------------------------------------------------
const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'citizen_portal_store.json');

interface ServerCitizenProfile {
  uid: string;
  displayName: string;
  phone: string;
  phoneDigits: string;
  passwordHash?: string;
  role: 'citizen';
  accessibilityMode: boolean;
  pdpaAccepted: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

interface ServerSession {
  uid: string;
  createdAtMs: number;
  expiresAtMs: number;
}

type RecordCollectionName =
  | 'queues'
  | 'permits'
  | 'damrongdhama'
  | 'disasters'
  | 'reminders'
  | 'mobile_units'
  | 'checklists'
  | 'office_requests'
  | 'security_tips'
  | 'feedback'
  | 'status_requests';

interface CitizenPortalStore {
  citizens: Record<string, ServerCitizenProfile>;
  sessions: Record<string, ServerSession>;
  collections: Record<RecordCollectionName, Array<Record<string, unknown>>>;
}

function createEmptyStore(): CitizenPortalStore {
  return {
    citizens: {},
    sessions: {},
    collections: {
      queues: [],
      permits: [],
      damrongdhama: [],
      disasters: [],
      reminders: [],
      mobile_units: [],
      checklists: [],
      office_requests: [],
      security_tips: [],
      feedback: [],
      status_requests: [],
    },
  };
}

function loadStore(): CitizenPortalStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return createEmptyStore();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CitizenPortalStore>;
    const base = createEmptyStore();
    if (parsed.citizens && typeof parsed.citizens === 'object') {
      base.citizens = parsed.citizens;
    }
    if (parsed.sessions && typeof parsed.sessions === 'object') {
      base.sessions = parsed.sessions;
    }
    if (parsed.collections && typeof parsed.collections === 'object') {
      for (const key of Object.keys(base.collections) as RecordCollectionName[]) {
        const arr = parsed.collections[key];
        if (Array.isArray(arr)) {
          base.collections[key] = arr;
        }
      }
    }
    return base;
  } catch {
    return createEmptyStore();
  }
}

let store: CitizenPortalStore = loadStore();

function persistStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const now = Date.now();
  for (const [tok, sess] of Object.entries(store.sessions)) {
    if (!sess || sess.expiresAtMs <= now) {
      delete store.sessions[tok];
    }
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeRecordInput(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (BLOCKED_KEYS.has(k) || k === 'id' || k === 'userId' || k === 'createdAt' || k === 'updatedAt') {
      continue;
    }
    if (typeof v === 'string') {
      out[k] = v.slice(0, 4000);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
    } else if (typeof v === 'boolean') {
      out[k] = v;
    } else if (Array.isArray(v)) {
      out[k] = v.slice(0, 30);
    }
  }
  return out;
}

function getBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

interface AuthenticatedCitizenRequest extends express.Request {
  citizen?: ServerCitizenProfile;
  citizenToken?: string;
}

function requireCitizenSession(
  req: AuthenticatedCitizenRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const token = getBearerToken(req);
  if (!token || token.length < 24 || token.length > 256) {
    res.status(401).json({ error: 'กรุณาลงทะเบียนหรือเข้าสู่ระบบใหม่อีกครั้ง' });
    return;
  }
  const session = Object.prototype.hasOwnProperty.call(store.sessions, token)
    ? store.sessions[token]
    : undefined;
  if (!session || session.expiresAtMs <= Date.now()) {
    if (session) {
      delete store.sessions[token];
      persistStore();
    }
    res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาลงทะเบียนใหม่อีกครั้ง' });
    return;
  }
  const citizen = Object.prototype.hasOwnProperty.call(store.citizens, session.uid)
    ? store.citizens[session.uid]
    : undefined;
  if (!citizen) {
    res.status(401).json({ error: 'ไม่พบข้อมูลผู้ใช้งาน กรุณาลงทะเบียนใหม่' });
    return;
  }
  req.citizen = citizen;
  req.citizenToken = token;
  next();
}

async function requireFirebaseAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const idToken = getBearerToken(req);
  if (!idToken || !FIREBASE_WEB_API_KEY) {
    res.status(401).json({ error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลเจ้าหน้าที่' });
    return;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'ไม่สามารถยืนยันตัวตนผู้ดูแลระบบได้' });
      return;
    }
    const verifyJson = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const fbUser = verifyJson.users?.[0];
    if (!fbUser || fbUser.emailVerified !== true) {
      res.status(403).json({ error: 'บัญชีนี้ยังไม่ยืนยันอีเมลสำหรับสิทธิ์เจ้าหน้าที่' });
      return;
    }
    const isAdmin =
      (typeof fbUser.localId === 'string' && BOOTSTRAPPED_ADMIN_UIDS.has(fbUser.localId)) ||
      fbUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
    if (!isAdmin) {
      res.status(403).json({ error: 'จำกัดเฉพาะผู้ดูแลระบบหลักเท่านั้น' });
      return;
    }
    next();
  } catch {
    res.status(503).json({ error: 'ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนเจ้าหน้าที่ได้ชั่วคราว' });
  }
}

const CITIZEN_CREATE_COLLECTIONS = new Set<RecordCollectionName>([
  'queues',
  'permits',
  'damrongdhama',
  'disasters',
  'reminders',
  'mobile_units',
  'checklists',
  'office_requests',
  'security_tips',
  'feedback',
]);

const OFFICER_UPDATE_COLLECTIONS = new Set<RecordCollectionName>([
  'queues',
  'permits',
  'damrongdhama',
  'disasters',
  'mobile_units',
  'office_requests',
  'security_tips',
  'status_requests',
]);

const ALLOWED_STATUS_BY_COLLECTION: Record<string, Set<string>> = {
  queues: new Set(['waiting', 'pre_checked', 'called', 'serving', 'completed', 'cancelled']),
  permits: new Set(['submitted', 'document_check', 'field_inspection', 'approved', 'rejected']),
  damrongdhama: new Set(['received', 'investigating', 'mediation_scheduled', 'resolved']),
  disasters: new Set(['reported', 'verifying', 'relief_dispatched', 'completed']),
  mobile_units: new Set(['requested', 'scheduled', 'dispatched', 'completed']),
  office_requests: new Set(['submitted', 'in_review', 'approved', 'completed', 'rejected']),
  security_tips: new Set(['received', 'forwarded_security', 'closed']),
  status_requests: new Set(['submitted', 'reviewing', 'approved', 'rejected']),
};

// Citizen Name + Phone + Password Registration (no Google verification required)
app.post('/api/citizen/register', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const phoneRaw = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phoneDigits = phoneRaw.replace(/\D/g, '');

  if (fullName.length < 2 || fullName.length > 120) {
    res.status(400).json({ error: 'กรุณากรอกชื่อ - สกุล จริง (2–120 ตัวอักษร)' });
    return;
  }
  if (phoneDigits.length < 9 || phoneDigits.length > 10) {
    res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'กรุณาตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร' });
    return;
  }

  const uid = `loc_tel_${phoneDigits}`;
  const now = Date.now();
  const existing = Object.prototype.hasOwnProperty.call(store.citizens, uid)
    ? store.citizens[uid]
    : undefined;

  if (existing && existing.passwordHash) {
    res.status(409).json({
      error: 'เบอร์โทรศัพท์นี้ลงทะเบียนไว้แล้ว กรุณาเข้าสู่ระบบด้วยเบอร์โทรศัพท์และรหัสผ่าน',
    });
    return;
  }

  const passwordHash = hashPasswordScrypt(password);
  const citizen: ServerCitizenProfile = existing
    ? {
        ...existing,
        displayName: fullName.slice(0, 120),
        phone: phoneRaw.slice(0, 30),
        passwordHash,
        updatedAtMs: now,
      }
    : {
        uid,
        displayName: fullName.slice(0, 120),
        phone: phoneRaw.slice(0, 30),
        phoneDigits,
        passwordHash,
        role: 'citizen',
        accessibilityMode: false,
        pdpaAccepted: false,
        createdAtMs: now,
        updatedAtMs: now,
      };

  store.citizens[uid] = citizen;

  const token = crypto.randomBytes(32).toString('hex');
  store.sessions[token] = {
    uid,
    createdAtMs: now,
    expiresAtMs: now + 7 * 24 * 60 * 60 * 1000,
  };
  persistStore();

  res.json({
    session: {
      uid: citizen.uid,
      displayName: citizen.displayName,
      phone: citizen.phone,
      accessibilityMode: citizen.accessibilityMode,
      pdpaAccepted: citizen.pdpaAccepted,
      token,
      mode: 'citizen_local',
    },
  });
});

// Citizen Phone + Password Sign-In
app.post('/api/citizen/login', (req, res) => {
  const phoneRaw = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phoneDigits = phoneRaw.replace(/\D/g, '');

  if (phoneDigits.length < 9 || phoneDigits.length > 10) {
    res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง' });
    return;
  }
  if (!password || password.length > 128) {
    res.status(400).json({ error: 'กรุณากรอกรหัสผ่าน' });
    return;
  }

  const uid = `loc_tel_${phoneDigits}`;
  const citizen = Object.prototype.hasOwnProperty.call(store.citizens, uid)
    ? store.citizens[uid]
    : undefined;

  if (!citizen || !citizen.passwordHash || !verifyPasswordScrypt(password, citizen.passwordHash)) {
    res.status(401).json({ error: 'เบอร์โทรศัพท์หรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  store.sessions[token] = {
    uid: citizen.uid,
    createdAtMs: now,
    expiresAtMs: now + 7 * 24 * 60 * 60 * 1000,
  };
  persistStore();

  res.json({
    session: {
      uid: citizen.uid,
      displayName: citizen.displayName,
      phone: citizen.phone,
      accessibilityMode: citizen.accessibilityMode,
      pdpaAccepted: citizen.pdpaAccepted,
      token,
      mode: 'citizen_local',
    },
  });
});

app.post('/api/citizen/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token && Object.prototype.hasOwnProperty.call(store.sessions, token)) {
    delete store.sessions[token];
    persistStore();
  }
  res.json({ ok: true });
});

app.get('/api/citizen/state', requireCitizenSession, (req: AuthenticatedCitizenRequest, res) => {
  const citizen = req.citizen!;
  const uid = citizen.uid;

  const filterOwn = (col: RecordCollectionName) =>
    store.collections[col].filter((item) => item.userId === uid);

  res.json({
    citizen: {
      uid: citizen.uid,
      displayName: citizen.displayName,
      phone: citizen.phone,
      accessibilityMode: citizen.accessibilityMode,
      pdpaAccepted: citizen.pdpaAccepted,
    },
    collections: {
      queues: filterOwn('queues'),
      permits: filterOwn('permits'),
      damrongdhama: filterOwn('damrongdhama'),
      disasters: filterOwn('disasters'),
      reminders: filterOwn('reminders'),
      mobile_units: filterOwn('mobile_units'),
      checklists: filterOwn('checklists'),
      office_requests: filterOwn('office_requests'),
    },
  });
});

app.patch('/api/citizen/profile', requireCitizenSession, (req: AuthenticatedCitizenRequest, res) => {
  const citizen = req.citizen!;
  const updates: Partial<ServerCitizenProfile> = { updatedAtMs: Date.now() };
  if (typeof req.body?.accessibilityMode === 'boolean') {
    updates.accessibilityMode = req.body.accessibilityMode;
  }
  if (typeof req.body?.pdpaAccepted === 'boolean') {
    updates.pdpaAccepted = req.body.pdpaAccepted;
  }
  const updated: ServerCitizenProfile = { ...citizen, ...updates };
  store.citizens[citizen.uid] = updated;
  persistStore();
  res.json({
    citizen: {
      uid: updated.uid,
      displayName: updated.displayName,
      phone: updated.phone,
      accessibilityMode: updated.accessibilityMode,
      pdpaAccepted: updated.pdpaAccepted,
    },
  });
});

app.post('/api/citizen/records/:collection', requireCitizenSession, (req: AuthenticatedCitizenRequest, res) => {
  const collectionName = req.params.collection as RecordCollectionName;
  if (!CITIZEN_CREATE_COLLECTIONS.has(collectionName)) {
    res.status(400).json({ error: 'ประเภทข้อมูลไม่ถูกต้อง' });
    return;
  }

  const citizen = req.citizen!;
  const clean = sanitizeRecordInput(req.body);
  const now = Date.now();
  const id = `loc_${crypto.randomUUID()}`;

  const record: Record<string, unknown> = {
    ...clean,
    id,
    source: 'local_citizen',
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (collectionName === 'security_tips') {
    record.isAnonymous = true;
    record.status = 'received';
    delete record.userId;
  } else {
    record.userId = citizen.uid;
    if (collectionName === 'queues') {
      record.status = 'waiting';
      record.rated = false;
    }
  }

  store.collections[collectionName].unshift(record);
  persistStore();

  res.status(201).json({ record });
});

app.patch('/api/citizen/records/:collection/:id', requireCitizenSession, (req: AuthenticatedCitizenRequest, res) => {
  const collectionName = req.params.collection as RecordCollectionName;
  const { id } = req.params;
  if (collectionName !== 'queues' && collectionName !== 'checklists') {
    res.status(400).json({ error: 'ไม่อนุญาตให้แก้ไขข้อมูลประเภทนี้' });
    return;
  }

  const citizen = req.citizen!;
  const list = store.collections[collectionName];
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบรายการที่ต้องการอัปเดต' });
    return;
  }

  const existing = list[idx];
  if (existing.userId !== citizen.uid) {
    res.status(403).json({ error: 'ไม่มีสิทธิ์แก้ไขรายการของผู้อื่น' });
    return;
  }

  const updated: Record<string, unknown> = { ...existing, updatedAtMs: Date.now() };
  if (collectionName === 'queues') {
    if (req.body?.status === 'cancelled') {
      updated.status = 'cancelled';
    }
    if (typeof req.body?.rated === 'boolean') {
      updated.rated = req.body.rated;
    }
  } else if (collectionName === 'checklists') {
    if (Array.isArray(req.body?.items)) {
      updated.items = req.body.items.slice(0, 30).map((it: unknown, i: number) => {
        const obj = typeof it === 'object' && it !== null ? (it as Record<string, unknown>) : {};
        return {
          id: typeof obj.id === 'string' ? obj.id.slice(0, 40) : `item-${i + 1}`,
          label: typeof obj.label === 'string' ? obj.label.slice(0, 180) : '',
          note: typeof obj.note === 'string' ? obj.note.slice(0, 220) : '',
          checked: Boolean(obj.checked),
        };
      });
    }
  }

  list[idx] = updated;
  persistStore();
  res.json({ record: updated });
});

app.delete('/api/citizen/records/:collection/:id', requireCitizenSession, (req: AuthenticatedCitizenRequest, res) => {
  const collectionName = req.params.collection as RecordCollectionName;
  const { id } = req.params;
  if (collectionName !== 'reminders' && collectionName !== 'checklists') {
    res.status(400).json({ error: 'ไม่อนุญาตให้ลบข้อมูลประเภทนี้' });
    return;
  }

  const citizen = req.citizen!;
  const list = store.collections[collectionName];
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบรายการที่ต้องการลบ' });
    return;
  }
  if (list[idx].userId !== citizen.uid) {
    res.status(403).json({ error: 'ไม่มีสิทธิ์ลบรายการของผู้อื่น' });
    return;
  }

  list.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

// Officer Endpoints (protected by verified Firebase Admin ID token)
app.get('/api/officer/state', requireFirebaseAdmin, (_req, res) => {
  const users = Object.values(store.citizens).map((c) => ({
    uid: c.uid,
    displayName: c.displayName,
    phone: c.phone,
    role: c.role,
    accessibilityMode: c.accessibilityMode,
    createdAtMs: c.createdAtMs,
    updatedAtMs: c.updatedAtMs,
  }));

  res.json({
    collections: {
      queues: store.collections.queues,
      permits: store.collections.permits,
      damrongdhama: store.collections.damrongdhama,
      disasters: store.collections.disasters,
      mobile_units: store.collections.mobile_units,
      office_requests: store.collections.office_requests,
      status_requests: store.collections.status_requests,
      feedback: store.collections.feedback,
      security_tips: store.collections.security_tips,
    },
    users,
  });
});

app.patch('/api/officer/records/:collection/:id', requireFirebaseAdmin, (req, res) => {
  const collectionName = req.params.collection as RecordCollectionName;
  const { id } = req.params;
  if (!OFFICER_UPDATE_COLLECTIONS.has(collectionName)) {
    res.status(400).json({ error: 'ประเภทข้อมูลไม่รองรับการอัปเดต' });
    return;
  }

  const list = store.collections[collectionName];
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบรายการที่ต้องการอัปเดต' });
    return;
  }

  const updated: Record<string, unknown> = { ...list[idx], updatedAtMs: Date.now() };
  const allowedStatuses = ALLOWED_STATUS_BY_COLLECTION[collectionName];
  if (typeof req.body?.status === 'string') {
    if (!allowedStatuses?.has(req.body.status)) {
      res.status(400).json({ error: 'สถานะที่ระบุไม่ถูกต้อง' });
      return;
    }
    updated.status = req.body.status;
  }
  if (collectionName === 'queues' && typeof req.body?.counterNumber === 'string') {
    updated.counterNumber = req.body.counterNumber.trim().slice(0, 30);
  }
  if (typeof req.body?.officerNote === 'string') {
    updated.officerNote = req.body.officerNote.trim().slice(0, 500);
  }
  if (collectionName === 'damrongdhama' && typeof req.body?.timelineNote === 'string') {
    updated.timelineNote = req.body.timelineNote.trim().slice(0, 500);
  }

  list[idx] = updated;
  persistStore();
  res.json({ record: updated });
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'amphoe-buddy-api' });
});

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function extractGeminiErrorInfo(err: unknown): { code?: number; status?: string; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const statusProp =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed && typeof parsed === 'object' && parsed.error) {
      return {
        code: typeof parsed.error.code === 'number' ? parsed.error.code : statusProp,
        status: typeof parsed.error.status === 'string' ? parsed.error.status : undefined,
        message: typeof parsed.error.message === 'string' ? parsed.error.message : rawMessage,
      };
    }
  } catch {
    // Not a JSON error string
  }

  return {
    code: Number.isFinite(statusProp) ? statusProp : undefined,
    message: rawMessage,
  };
}

function isRetryableGeminiError(info: { code?: number; status?: string; message: string }): boolean {
  if (info.code === 503 || info.code === 500 || info.code === 429) return true;
  if (info.status === 'UNAVAILABLE' || info.status === 'RESOURCE_EXHAUSTED') return true;
  const lower = info.message.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('503 Request timed out'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

app.post('/api/assistant', async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 1000) {
      res.status(400).json({ error: 'กรุณาระบุคำถามที่ต้องการปรึกษา (ไม่เกิน 1,000 ตัวอักษร)' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบเซิร์ฟเวอร์' });
      return;
    }

    const systemInstruction = `คุณคือ "ผู้ช่วยราชการอัจฉริยะ Phatumrat Buddy" ประจำที่ว่าการอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด
หน้าที่ของคุณคือวิเคราะห์เคสของประชาชนอย่างละเอียด ถูกต้องตามระเบียบคู่มือบริการประชาชน กรมการปกครอง (สายด่วน 1548) ทั้ง 4 ด้านงานทะเบียน (งานทะเบียนราษฎร งานทะเบียนทั่วไป งานบัตรประจำตัวประชาชน งานสัญชาติ) รวมถึงการอนุญาตทางปกครอง (ป.3/ป.4, โรงแรม, สถานบริการ, มูลนิธิ/สมาคม, เรี่ยไร) ศูนย์ดำรงธรรม งานป้องกันและบรรเทาสาธารณภัย ทำเนียบผู้นำชุมชน งานความมั่นคง/แจ้งเบาะแส และงานสำนักงานอำเภอ (สารบรรณกลาง ขอใช้หอประชุม/สถานที่ ข้อมูลข่าวสาร พ.ร.บ. 2540 การเงิน/เสมียนตราอำเภอ)
หลักเกณฑ์สำคัญงานทะเบียน (อ้างอิง Call Center 1548 กรมการปกครอง):
- บัตรประชาชน: สัญชาติไทยอายุ 7–70 ปีบริบูรณ์ ยื่นคำขอภายใน 60 วัน (พ้นกำหนดปรับเป็นพินัยไม่เกิน 100 บาท) บัตรมีอายุ 8 ปี อายุ 70 ปีขึ้นไปใช้ได้ตลอดชีวิต · ครั้งแรก/หมดอายุ ฟรี · บัตรหาย/ชำรุด/เปลี่ยนชื่อ/เปลี่ยนบัตรย้ายที่อยู่ 100 บาท · คัดสำเนารายการบัตร 10 บาท
- ทะเบียนราษฎร: แจ้งเกิดภายใน 15 วัน (เกินกำหนดปรับไม่เกิน 1,000 บาท + ค่าธรรมเนียม 30–500 บาท) แจ้งตายภายใน 24 ชม. แจ้งย้ายเข้าภายใน 15 วัน · คัดสำเนา ม.6 ฉบับละ 10 บาท · ทะเบียนประวัติ ม.14(1)/แจ้งเกิดตายต่างท้องที่/ย้ายปลายทาง 20 บาท · สมุดทะเบียนบ้านชำรุด/สูญหาย 30 บาท
- ทะเบียนทั่วไป: สมรส/หย่า/บันทึกฐานะครอบครัวต่างประเทศ (คร.22 ต้องรับรองนิติกรณ์กรมการกงสุล กต.) ในสำนักทะเบียน ฟรี (นอกสถานที่ 200 บาท + ค่าพาหนะ) · เปลี่ยนชื่อตัว/ชื่อรอง 50 บาท ตั้ง/ร่วมชื่อสกุล 100 บาท · พินัยกรรมฝ่ายเมืองในอำเภอ 50 บาท
ตอบเป็นภาษาไทยที่สุภาพ ชัดเจน เข้าใจง่าย พร้อมระบุกรณีพิเศษ (เช่น หนังสือมอบอำนาจผ่านสถานทูต/กงสุลไทย กรณีเจ้าบ้านอยู่ต่างประเทศ หรือเงื่อนไขค่าธรรมเนียมและระยะเวลาโดยประมาณ)
เลือกกลุ่มงาน recommendedDivision ให้ตรงกับหัวข้อมากที่สุดจาก 5 ตัวเลือก:
- registration (งานทะเบียนและบัตรฯ)
- licensing (งานการอนุญาตทางปกครอง)
- damrongdhama (ศูนย์ดำรงธรรมอำเภอ)
- local_admin (งานปกครองท้องที่และความมั่นคง: สาธารณภัย ผู้นำชุมชน แจ้งเบาะแส)
- district_office (งานสำนักงานอำเภอ: สารบรรณ ขอใช้หอประชุม ข้อมูลข่าวสาร เสมียนตราและการเงิน)
และสร้าง checklist เอกสารและขั้นตอนที่ประชาชนต้องเตรียมให้ครบถ้วนเป็นรายข้อ (4-8 ข้อ)`;

    const requestConfig = {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'ชื่อหัวข้อสรุปสั้นๆ สำหรับ Checklist ส่วนตัว เช่น เตรียมเอกสารย้ายเข้าทะเบียนบ้าน (เจ้าบ้านอยู่ต่างประเทศ)',
          },
          answer: {
            type: Type.STRING,
            description: 'คำอธิบายขั้นตอนทางกฎหมาย ระเบียบอำเภอ และข้อควรระวังอย่างละเอียดเป็นภาษาไทย',
          },
          recommendedDivision: {
            type: Type.STRING,
            description: 'หนึ่งใน: registration, licensing, damrongdhama, local_admin, district_office',
          },
          recommendedServiceName: {
            type: Type.STRING,
            description: 'ชื่อบริการที่แนะนำให้จองคิวหรือยื่นคำขอ',
          },
          estimatedDuration: {
            type: Type.STRING,
            description: 'ระยะเวลาดำเนินการโดยประมาณ เช่น 15-30 นาที หรือ 7-15 วันทำการ',
          },
          checklist: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING, description: 'ชื่อเอกสารหรือขั้นตอนที่ต้องเตรียม' },
                note: { type: Type.STRING, description: 'คำแนะนำเพิ่มเติม เช่น ตัวจริงพร้อมสำเนา 1 ฉบับ หรือรับรองจากสถานทูต' },
                required: { type: Type.BOOLEAN },
              },
              required: ['id', 'label', 'note', 'required'],
            },
          },
        },
        required: [
          'title',
          'answer',
          'recommendedDivision',
          'recommendedServiceName',
          'estimatedDuration',
          'checklist',
        ],
      },
    };

    const attempts: Array<{ model: string; delayMs: number }> = [
      { model: PRIMARY_MODEL, delayMs: 0 },
      { model: FALLBACK_MODEL, delayMs: 250 },
      { model: FALLBACK_MODEL, delayMs: 700 },
    ];

    let lastErr: unknown = null;
    let rawText = '';

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await sleep(attempt.delayMs);
      }
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: attempt.model,
            contents: question,
            config: requestConfig,
          }),
          14000
        );
        rawText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err: unknown) {
        lastErr = err;
        const info = extractGeminiErrorInfo(err);
        if (!isRetryableGeminiError(info)) {
          throw err;
        }
        console.warn(`Gemini transient error on ${attempt.model} (code=${info.code ?? 'unknown'}): retrying...`);
      }
    }

    if (lastErr) {
      throw lastErr;
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleanedJson);
    res.json(parsed);
  } catch (err: unknown) {
    console.error('Gemini assistant error:', err);
    const info = extractGeminiErrorInfo(err);

    if (info.code === 503 || info.status === 'UNAVAILABLE' || info.message.toLowerCase().includes('high demand')) {
      res.status(503).json({
        error: 'ระบบผู้ช่วย AI มีผู้ใช้งานหนาแน่นชั่วคราว กรุณากด "ลองใหม่อีกครั้ง" ในอีกสักครู่ครับ',
        code: 503,
        retryable: true,
      });
      return;
    }

    if (info.code === 429 || info.status === 'RESOURCE_EXHAUSTED') {
      res.status(429).json({
        error: 'มีการเรียกใช้งานระบบผู้ช่วย AI เกินโควต้าชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
        code: 429,
        retryable: true,
      });
      return;
    }

    if (info.code === 400 || info.code === 403 || info.status === 'PERMISSION_DENIED') {
      res.status(info.code || 403).json({
        error: 'ไม่สามารถยืนยันสิทธิ์ API Key ของระบบผู้ช่วย AI ได้ กรุณาตรวจสอบ GEMINI_API_KEY ใน Settings > Secrets',
        code: info.code || 403,
      });
      return;
    }

    res.status(500).json({
      error: 'ไม่สามารถเชื่อมต่อผู้ช่วย AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
      retryable: true,
    });
  }
});

// Ensure unknown /api/* paths always return JSON instead of SPA HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'ไม่พบ API ปลายทางที่ร้องขอ' });
});

// Ensure Express middleware errors (e.g., malformed JSON body) return JSON instead of default HTML
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (req.path.startsWith('/api/')) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status) || 500
          : 500;
      res.status(status).json({
        error: 'คำขอไม่ถูกต้องหรือระบบเซิร์ฟเวอร์ขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง',
        retryable: status >= 500,
      });
      return;
    }
    next(err);
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Phatumrat Buddy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
