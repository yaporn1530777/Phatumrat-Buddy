import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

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
หน้าที่ของคุณคือวิเคราะห์เคสของประชาชนอย่างละเอียด ถูกต้องตามระเบียบคู่มือบริการประชาชน กรมการปกครอง (สายด่วน 1548) ทั้ง 4 ด้านงานทะเบียน (งานทะเบียนราษฎร งานทะเบียนทั่วไป งานบัตรประจำตัวประชาชน งานสัญชาติ) รวมถึงงานปกครองและการอนุญาตทางปกครอง (ป.3/ป.4, โรงแรม, สถานบริการ, มูลนิธิ/สมาคม, เรี่ยไร, งานปกครองท้องที่ 8 ตำบล) ศูนย์ดำรงธรรม งานความมั่นคงและบรรเทาสาธารณภัย (แจ้งเหตุสาธารณภัย/ถุงยังชีพ/เยียวยา และแจ้งเบาะแสยาเสพติดและอาชญากรรม) และงานสำนักงานอำเภอ (สารบรรณกลาง ขอใช้หอประชุม/สถานที่ ข้อมูลข่าวสาร พ.ร.บ. 2540 การเงิน/เสมียนตราอำเภอ)
หลักเกณฑ์สำคัญงานทะเบียน (อ้างอิง Call Center 1548 กรมการปกครอง):
- บัตรประชาชน: สัญชาติไทยอายุ 7–70 ปีบริบูรณ์ ยื่นคำขอภายใน 60 วัน (พ้นกำหนดปรับเป็นพินัยไม่เกิน 100 บาท) บัตรมีอายุ 8 ปี อายุ 70 ปีขึ้นไปใช้ได้ตลอดชีวิต · ครั้งแรก/หมดอายุ ฟรี · บัตรหาย/ชำรุด/เปลี่ยนชื่อ/เปลี่ยนบัตรย้ายที่อยู่ 100 บาท · คัดสำเนารายการบัตร 10 บาท
- ทะเบียนราษฎร: แจ้งเกิดภายใน 15 วัน (เกินกำหนดปรับไม่เกิน 1,000 บาท + ค่าธรรมเนียม 30–500 บาท) แจ้งตายภายใน 24 ชม. แจ้งย้ายเข้าภายใน 15 วัน · คัดสำเนา ม.6 ฉบับละ 10 บาท · ทะเบียนประวัติ ม.14(1)/แจ้งเกิดตายต่างท้องที่/ย้ายปลายทาง 20 บาท · สมุดทะเบียนบ้านชำรุด/สูญหาย 30 บาท · เปลี่ยนชื่อตัว/ชื่อรอง (ช.3) 50 บาท ตั้ง/ร่วมชื่อสกุล (ช.2) 100 บาท (ติดต่อที่ว่าการอำเภอปทุมรัตต์)
- ทะเบียนทั่วไป: สมรส/หย่า/บันทึกฐานะครอบครัวต่างประเทศ (คร.22 ต้องรับรองนิติกรณ์กรมการกงสุล กต.) ในสำนักทะเบียน ฟรี (นอกสถานที่ 200 บาท + ค่าพาหนะ) · พินัยกรรมฝ่ายเมืองในอำเภอ 50 บาท
ตอบเป็นภาษาไทยที่สุภาพ ชัดเจน เข้าใจง่าย พร้อมระบุกรณีพิเศษ (เช่น หนังสือมอบอำนาจผ่านสถานทูต/กงสุลไทย กรณีเจ้าบ้านอยู่ต่างประเทศ หรือเงื่อนไขค่าธรรมเนียมและระยะเวลาโดยประมาณ)
เลือกกลุ่มงาน recommendedDivision ให้ตรงกับหัวข้อมากที่สุดจาก 5 ตัวเลือก:
- registration (งานทะเบียนและบัตรฯ)
- licensing (งานปกครองและการอนุญาตทางปกครอง: ป.3/ป.4, โรงแรม, มูลนิธิ, ข้อมูลเขตการปกครอง 8 ตำบล)
- damrongdhama (ศูนย์ดำรงธรรมอำเภอ)
- local_admin (งานความมั่นคงและรักษาความสงบเรียบร้อย: แจ้งเหตุสาธารณภัย/ถุงยังชีพ/เยียวยา แจ้งเบาะแสยาเสพติด อาชญากรรม อาวุธปืนผิดกฎหมาย การค้ามนุษย์)
- district_office (งานสำนักงานอำเภอ: สารบรรณ ขอใช้หอประชุม ข้อมูลข่าวสาร เสมียนตราและการเงิน)
และสร้าง checklist เอกสารและขั้นตอนที่ประชาชนต้องเตรียมให้ครบถ้วนเป็นรายข้อ (4-8 ข้อ)`;

    const requestConfigBase = {
      systemInstruction,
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

    const parseAssistantJson = (text: string) => {
      const stripped = text
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      let candidate = stripped;
      const firstBrace = stripped.indexOf('{');
      const lastBrace = stripped.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        candidate = stripped.slice(firstBrace, lastBrace + 1);
      }

      const raw = JSON.parse(candidate) as Record<string, unknown> | null;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('503 Invalid JSON object from Gemini model');
      }

      const answer = typeof raw.answer === 'string' ? raw.answer.trim() : '';
      if (!answer) {
        throw new Error('503 Empty answer field from Gemini model');
      }

      const validDivisions = new Set([
        'registration',
        'licensing',
        'damrongdhama',
        'local_admin',
        'district_office',
      ]);
      const rawDiv =
        typeof raw.recommendedDivision === 'string' ? raw.recommendedDivision.trim() : '';
      const recommendedDivision = validDivisions.has(rawDiv) ? rawDiv : 'registration';

      const checklistRaw = Array.isArray(raw.checklist) ? raw.checklist : [];
      const checklist = checklistRaw
        .slice(0, 20)
        .map((item, idx) => {
          const obj =
            item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          return {
            id: String(obj.id || `item-${idx + 1}`).slice(0, 40),
            label: String(obj.label || `ขั้นตอนที่ ${idx + 1}`).slice(0, 180),
            note: String(obj.note || '').slice(0, 220),
            required: typeof obj.required === 'boolean' ? obj.required : true,
          };
        })
        .filter((item) => item.label.trim().length > 0);

      return {
        title:
          typeof raw.title === 'string' && raw.title.trim()
            ? raw.title.trim().slice(0, 200)
            : 'คำแนะนำและรายการเตรียมเอกสาร',
        answer,
        recommendedDivision,
        recommendedServiceName:
          typeof raw.recommendedServiceName === 'string' && raw.recommendedServiceName.trim()
            ? raw.recommendedServiceName.trim().slice(0, 160)
            : 'ติดต่อสอบถามเจ้าหน้าที่อำเภอปทุมรัตต์',
        estimatedDuration:
          typeof raw.estimatedDuration === 'string' && raw.estimatedDuration.trim()
            ? raw.estimatedDuration.trim().slice(0, 80)
            : '15-30 นาที',
        checklist,
      };
    };

    const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number; timeoutMs: number }> = [
      { model: PRIMARY_MODEL, thinkingLevel: ThinkingLevel.LOW, delayMs: 0, timeoutMs: 10000 },
      { model: FALLBACK_MODEL, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 300, timeoutMs: 8500 },
      { model: FALLBACK_MODEL, thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 500, timeoutMs: 8500 },
    ];

    let lastErr: unknown = null;
    let parsedResult: ReturnType<typeof parseAssistantJson> | null = null;

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        const jitter = Math.floor(Math.random() * 150);
        await sleep(attempt.delayMs + jitter);
      }
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: attempt.model,
            contents: question,
            config: {
              ...requestConfigBase,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            },
          }),
          attempt.timeoutMs
        );
        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('503 Empty response from Gemini model');
        }
        parsedResult = parseAssistantJson(text);
        lastErr = null;
        break;
      } catch (err: unknown) {
        lastErr = err;
        const info = extractGeminiErrorInfo(err);
        if (!isRetryableGeminiError(info) && !(err instanceof SyntaxError)) {
          throw err;
        }
        console.warn(`Gemini transient/parse error on ${attempt.model} (code=${info.code ?? 'unknown'}): retrying...`);
      }
    }

    if (lastErr || !parsedResult) {
      throw lastErr || new Error('503 Empty result from Gemini');
    }

    res.json(parsedResult);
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
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Phatumrat Buddy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
