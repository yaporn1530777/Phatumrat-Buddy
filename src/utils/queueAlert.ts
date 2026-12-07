let sharedAudioCtx: AudioContext | null = null;

const THAI_LETTER_MAP: Record<string, string> = {
  A: 'เอ',
  B: 'บี',
  C: 'ซี',
  D: 'ดี',
  E: 'อี',
  F: 'เอฟ',
  G: 'จี',
  H: 'เอช',
  I: 'ไอ',
  J: 'เจ',
  K: 'เค',
  L: 'แอล',
  M: 'เอ็ม',
  N: 'เอ็น',
  O: 'โอ',
  P: 'พี',
  Q: 'คิว',
  R: 'อาร์',
  S: 'เอส',
  T: 'ที',
  U: 'ยู',
  V: 'วี',
  W: 'ดับเบิลยู',
  X: 'เอ็กซ์',
  Y: 'วาย',
  Z: 'แซด',
};

const THAI_DIGIT_MAP: Record<string, string> = {
  '0': 'ศูนย์',
  '1': 'หนึ่ง',
  '2': 'สอง',
  '3': 'สาม',
  '4': 'สี่',
  '5': 'ห้า',
  '6': 'หก',
  '7': 'เจ็ด',
  '8': 'แปด',
  '9': 'เก้า',
};

/**
 * Formats a queue ticket like "A101" into clear Thai speech: "เอ หนึ่ง ศูนย์ หนึ่ง".
 */
export function formatTicketNumberForThaiSpeech(ticketNumber: string): string {
  const cleaned = ticketNumber.trim().toUpperCase();
  if (!cleaned) return '';
  const parts: string[] = [];
  for (const ch of cleaned) {
    if (THAI_LETTER_MAP[ch]) {
      parts.push(THAI_LETTER_MAP[ch]);
    } else if (THAI_DIGIT_MAP[ch]) {
      parts.push(THAI_DIGIT_MAP[ch]);
    } else if (ch !== '-' && ch !== ' ') {
      parts.push(ch);
    }
  }
  return parts.join(' ');
}

/**
 * Formats counter labels like "ช่องหมายเลข 3" -> "ช่องหมายเลข สาม" for clear Thai TTS.
 */
export function formatCounterForThaiSpeech(counterNumber?: string): string {
  const raw = (counterNumber || '').trim();
  if (!raw) return 'เคาน์เตอร์บริการ';
  return raw.replace(/\d/g, (d) => THAI_DIGIT_MAP[d] ?? d);
}

/**
 * Speaks a Thai sentence using an available th-TH voice when present.
 */
export function speakThaiText(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'th-TH';
  utterance.rate = 0.88;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const thaiVoice =
    voices.find((v) => v.lang.toLowerCase() === 'th-th') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('th'));
  if (thaiVoice) {
    utterance.voice = thaiVoice;
  }

  window.speechSynthesis.speak(utterance);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio API and preloads TTS voice list on first user gesture
 * so subsequent Firestore real-time queue-call alerts play reliably.
 */
export async function unlockQueueAudio(): Promise<boolean> {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
  }
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/**
 * Plays a pleasant 3-tone Thai service-counter chime (repeated twice for clarity).
 */
export async function playQueueCallChime(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const now = ctx.currentTime;
    const notes: Array<{ freq: number; start: number; duration: number; gain: number }> = [
      { freq: 659.25, start: 0.0, duration: 0.22, gain: 0.24 },
      { freq: 830.61, start: 0.18, duration: 0.22, gain: 0.24 },
      { freq: 987.77, start: 0.36, duration: 0.42, gain: 0.28 },
      { freq: 659.25, start: 0.85, duration: 0.22, gain: 0.22 },
      { freq: 830.61, start: 1.03, duration: 0.22, gain: 0.22 },
      { freq: 1318.51, start: 1.21, duration: 0.55, gain: 0.26 },
    ];

    notes.forEach(({ freq, start, duration, gain }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);

      gainNode.gain.setValueAtTime(0.0001, now + start);
      gainNode.gain.exponentialRampToValueAtTime(gain, now + start + 0.025);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers device vibration pattern on supported mobile browsers.
 */
export function vibrateQueueCall(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate([320, 140, 320, 140, 520]);
  } catch {
    return false;
  }
}

export type NotificationPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported';

export function getQueueNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestQueueNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export interface SystemQueueNotificationParams {
  ticketNumber: string;
  counterNumber?: string;
  branchName?: string;
  serviceName?: string;
  lang?: 'th' | 'en';
}

/**
 * Displays a persistent OS/lock-screen notification using the active PWA Service Worker
 * so citizens are alerted even when the browser or app is minimized.
 */
export async function showSystemQueueNotification({
  ticketNumber,
  counterNumber,
  branchName,
  serviceName,
  lang = 'th',
}: SystemQueueNotificationParams): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  const counterLabel = counterNumber?.trim() || (lang === 'en' ? 'Service Counter' : 'เคาน์เตอร์บริการ');
  const placeLabel = branchName?.trim() || (lang === 'en' ? 'Pathum Rat District' : 'ที่ว่าการอำเภอปทุมรัตต์');
  const title =
    lang === 'en'
      ? `Your Queue Is Called! (${ticketNumber})`
      : `ถึงคิวของคุณแล้ว! หมายเลข ${ticketNumber}`;
  const body =
    lang === 'en'
      ? `Proceed to ${counterLabel} · ${placeLabel}${serviceName ? ` (${serviceName})` : ''}`
      : `เชิญที่ ${counterLabel} · ${placeLabel}${serviceName ? ` (${serviceName})` : ''}`;

  const swOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `phatumrat-queue-${ticketNumber}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [320, 140, 320, 140, 520],
    data: { url: '/', ticketNumber },
  };

  if ('serviceWorker' in navigator) {
    try {
      const existingReg = await navigator.serviceWorker.getRegistration();
      const readyReg =
        existingReg ||
        (await Promise.race<ServiceWorkerRegistration | null>([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ]));
      if (readyReg && typeof readyReg.showNotification === 'function') {
        await readyReg.showNotification(title, swOptions);
        return true;
      }
    } catch {
      // Fallback to standard Notification API below
    }
  }

  try {
    const notif = new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: `phatumrat-queue-${ticketNumber}`,
      requireInteraction: true,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors inside restricted frames
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

let keepAliveOsc: OscillatorNode | null = null;
let keepAliveGain: GainNode | null = null;
let wakeLockSentinel: { release: () => Promise<void>; released?: boolean } | null = null;

/**
 * Keeps an ultra-low silent audio graph & optional WakeLock active while waiting for an active queue
 * so mobile browsers keep the real-time Firestore listener alive when the app is minimized.
 */
export async function startBackgroundKeepAlive(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running' && !keepAliveOsc) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1, ctx.currentTime);
        gain.gain.setValueAtTime(0.00001, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        keepAliveOsc = osc;
        keepAliveGain = gain;
      }
    } catch {
      // Ignore autoplay errors until next user gesture
    }
  }

  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && !wakeLockSentinel) {
    try {
      const wakeLockApi = (
        navigator as unknown as {
          wakeLock?: {
            request: (type: 'screen') => Promise<{
              release: () => Promise<void>;
              released?: boolean;
            }>;
          };
        }
      ).wakeLock;
      if (wakeLockApi) {
        wakeLockSentinel = await wakeLockApi.request('screen');
      }
    } catch {
      // WakeLock may fail when battery saver is on or document is hidden
    }
  }
}

export function stopBackgroundKeepAlive(): void {
  if (keepAliveOsc) {
    try {
      keepAliveOsc.stop();
      keepAliveOsc.disconnect();
    } catch {
      // Ignore stop errors
    }
    keepAliveOsc = null;
  }
  if (keepAliveGain) {
    try {
      keepAliveGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    keepAliveGain = null;
  }
  if (wakeLockSentinel) {
    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    if (!sentinel.released) {
      void sentinel.release().catch(() => undefined);
    }
  }
}

export interface QueueAlertOptions {
  ticketNumber: string;
  counterNumber?: string;
  branchName?: string;
  serviceName?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  systemNotificationEnabled?: boolean;
  lang?: 'th' | 'en';
  onSpeak?: (text: string) => void;
}

export function buildThaiQueueCallAnnouncement(
  ticketNumber: string,
  counterNumber?: string,
  branchName?: string
): string {
  const spokenTicket = formatTicketNumberForThaiSpeech(ticketNumber) || ticketNumber;
  const spokenCounter = formatCounterForThaiSpeech(counterNumber);
  const branchPart = branchName ? ` ณ ${branchName}` : '';
  return `ขอเชิญหมายเลขคิว ${spokenTicket} เข้ารับบริการที่ ${spokenCounter}${branchPart} ค่ะ`;
}

export async function triggerQueueCallAlert({
  ticketNumber,
  counterNumber,
  branchName,
  serviceName,
  soundEnabled,
  vibrationEnabled,
  systemNotificationEnabled = true,
  lang = 'th',
}: QueueAlertOptions): Promise<void> {
  if (systemNotificationEnabled) {
    void showSystemQueueNotification({
      ticketNumber,
      counterNumber,
      branchName,
      serviceName,
      lang,
    });
  }

  if (vibrationEnabled) {
    vibrateQueueCall();
  }

  let chimePlayed = false;
  if (soundEnabled) {
    chimePlayed = await playQueueCallChime();
    const speech = buildThaiQueueCallAnnouncement(ticketNumber, counterNumber, branchName);
    window.setTimeout(() => {
      speakThaiText(speech);
    }, chimePlayed ? 1450 : 100);
  }
}
