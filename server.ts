import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  DatasetValidationError,
  MAX_FILE_SIZE_BYTES,
  parseUploadedBuffer,
  profileDataset,
} from './src/server/dataEngine.ts';
import { DEMO_DATASETS, getDemoBuffer } from './src/server/demoDatasets.ts';
import {
  askAboutDatasetWithGemini,
  GeminiServiceError,
  interpretDatasetWithGemini,
} from './src/server/geminiService.ts';
import type { ClarificationInput, ParsedDatasetPayload } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SessionEntry {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  profile: ParsedDatasetPayload;
  createdAt: number;
}

const sessionStore = new Map<string, SessionEntry>();
const MAX_SESSIONS = 25;
const SESSION_TTL_MS = 30 * 60 * 1000;

function storeSession(entry: SessionEntry): void {
  const now = Date.now();
  for (const [k, v] of sessionStore.entries()) {
    if (now - v.createdAt > SESSION_TTL_MS) {
      sessionStore.delete(k);
    }
  }
  if (sessionStore.size >= MAX_SESSIONS) {
    const oldestKey = sessionStore.keys().next().value;
    if (oldestKey) sessionStore.delete(oldestKey);
  }
  sessionStore.set(entry.profile.datasetId, entry);
}

// Simple sliding-window rate limiter for AI endpoints
const aiRateBuckets = new Map<string, number[]>();
function rateLimitAi(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || 'local';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 25;
  const timestamps = (aiRateBuckets.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dalam 1 menit. Silakan tunggu sebentar sebelum mencoba lagi.',
    });
    return;
  }
  timestamps.push(now);
  aiRateBuckets.set(ip, timestamps);
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const ClarificationSchema = z.object({
  datasetContextNote: z.string().max(400).optional(),
  columnDescriptions: z.record(z.string(), z.string().max(200)).default({}),
  narrativeLength: z.enum(['singkat', 'standar', 'detail']).default('standar'),
  audience: z.enum(['umum', 'manajerial', 'teknis']).default('umum'),
  includeDiagram: z.boolean().default(true),
});

const InterpretRequestSchema = z.object({
  datasetId: z.string().min(1),
  clarifications: ClarificationSchema,
});

const SwitchSheetSchema = z.object({
  datasetId: z.string().min(1),
  sheetName: z.string().min(1),
});

const AskRequestSchema = z.object({
  datasetId: z.string().min(1),
  question: z.string().min(2).max(500),
  clarifications: ClarificationSchema.optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.get('/api/demos', (_req, res) => {
    res.json({ demos: DEMO_DATASETS });
  });

  app.post('/api/demos/:id/parse', (req, res) => {
    try {
      const demo = getDemoBuffer(req.params.id);
      if (!demo) {
        res.status(404).json({ error: 'Dataset demo tidak ditemukan.' });
        return;
      }
      const requestedSheet =
        typeof req.body?.sheetName === 'string' ? req.body.sheetName : undefined;
      const mime =
        demo.meta.format === 'csv'
          ? 'text/csv'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const raw = parseUploadedBuffer(demo.buffer, demo.meta.fileName, mime, requestedSheet);
      const profile = profileDataset(raw);
      storeSession({
        buffer: demo.buffer,
        fileName: demo.meta.fileName,
        mimeType: mime,
        profile,
        createdAt: Date.now(),
      });
      res.json(profile);
    } catch (err) {
      if (err instanceof DatasetValidationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memproses dataset demo.' });
    }
  });

  app.post('/api/datasets/parse', (req, res) => {
    upload.single('file')(req, res, (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            error: `Ukuran file melebihi batas maksimum ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`,
          });
          return;
        }
        res.status(400).json({ error: 'Gagal menerima file yang diunggah.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Silakan pilih file CSV atau XLSX terlebih dahulu.' });
        return;
      }

      try {
        const requestedSheet =
          typeof req.body?.sheetName === 'string' ? req.body.sheetName : undefined;
        const raw = parseUploadedBuffer(
          req.file.buffer,
          req.file.originalname,
          req.file.mimetype,
          requestedSheet
        );
        const profile = profileDataset(raw);
        storeSession({
          buffer: req.file.buffer,
          fileName: req.file.originalname,
          mimeType: req.file.mimetype,
          profile,
          createdAt: Date.now(),
        });
        res.json(profile);
      } catch (err) {
        if (err instanceof DatasetValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Terjadi kesalahan saat membaca struktur file.' });
      }
    });
  });

  app.post('/api/datasets/switch-sheet', (req, res) => {
    const parsedBody = SwitchSheetSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Parameter worksheet tidak valid.' });
      return;
    }

    const session = sessionStore.get(parsedBody.data.datasetId);
    if (!session) {
      res.status(404).json({
        error: 'Sesi dataset telah kedaluwarsa. Silakan unggah ulang atau pilih kembali dataset.',
      });
      return;
    }

    try {
      const raw = parseUploadedBuffer(
        session.buffer,
        session.fileName,
        session.mimeType,
        parsedBody.data.sheetName
      );
      const nextProfile = profileDataset(raw);
      storeSession({
        ...session,
        profile: nextProfile,
        createdAt: Date.now(),
      });
      res.json(nextProfile);
    } catch (err) {
      if (err instanceof DatasetValidationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal beralih ke worksheet yang dipilih.' });
    }
  });

  app.post('/api/datasets/interpret', rateLimitAi, async (req, res) => {
    const parsedBody = InterpretRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Parameter permintaan interpretasi tidak valid.' });
      return;
    }

    const session = sessionStore.get(parsedBody.data.datasetId);
    if (!session) {
      res.status(404).json({
        error: 'Sesi dataset tidak ditemukan atau telah berakhir. Muat ulang dataset terlebih dahulu.',
      });
      return;
    }

    try {
      const clarifications: ClarificationInput = parsedBody.data.clarifications;
      const interpretation = await interpretDatasetWithGemini(session.profile, clarifications);
      const selectedDiagram =
        clarifications.includeDiagram && interpretation.recommended_diagram_id
          ? session.profile.availableDiagrams.find(
              (d) => d.id === interpretation.recommended_diagram_id
            ) ?? session.profile.availableDiagrams[0] ?? null
          : null;

      res.json({
        interpretation,
        selectedDiagram,
        availableDiagrams: clarifications.includeDiagram ? session.profile.availableDiagrams : [],
      });
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Terjadi kesalahan saat menerjemahkan dataset.' });
    }
  });

  app.post('/api/datasets/ask', rateLimitAi, async (req, res) => {
    const parsedBody = AskRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Pertanyaan harus diisi (minimal 2 karakter).' });
      return;
    }

    const session = sessionStore.get(parsedBody.data.datasetId);
    if (!session) {
      res.status(404).json({
        error: 'Sesi dataset tidak ditemukan atau telah berakhir. Muat ulang dataset terlebih dahulu.',
      });
      return;
    }

    try {
      const clarifications: ClarificationInput = parsedBody.data.clarifications ?? {
        columnDescriptions: {},
        narrativeLength: 'standar',
        audience: 'umum',
        includeDiagram: true,
      };
      const answer = await askAboutDatasetWithGemini(
        session.profile,
        clarifications,
        parsedBody.data.question
      );
      res.json(answer);
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memproses pertanyaan tentang dataset.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output tidak ditemukan.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AI Data Translator server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
