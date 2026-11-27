import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INDIAN_STATES_AND_UTS } from './server/data/states.ts';
import {
  getSchemeById,
  getStorageMode,
  initializeSchemeStore,
  querySchemes,
} from './server/models/SchemeModel.ts';
import { matchCitizenToSchemes } from './server/services/eligibilityService.ts';
import {
  GeminiServiceError,
  generateSchemeAssistantReply,
} from './server/services/geminiService.ts';
import type {
  ChatHistoryTurn,
  CitizenOccupation,
  CitizenProfileInput,
  SchemeCategory,
  SchemeLevel,
  SocialCategory,
  SupportedLanguage,
} from './server/types/scheme.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_CATEGORIES: SchemeCategory[] = [
  'agriculture',
  'education',
  'healthcare',
  'women_child',
  'entrepreneurship',
  'employment_skills',
  'senior_citizens',
  'housing_welfare',
];

const VALID_OCCUPATIONS: CitizenOccupation[] = [
  'farmer',
  'student',
  'unemployed',
  'salaried_worker',
  'entrepreneur',
  'artisan',
  'homemaker',
  'senior_citizen',
];

const VALID_SOCIAL_CATEGORIES: SocialCategory[] = ['General', 'OBC', 'SC', 'ST', 'EWS'];

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  const storeStatus = await initializeSchemeStore();

  // Health & system metadata endpoint (no secrets exposed)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      storageMode: getStorageMode(),
      datasetNotice: 'Curated sample dataset for preliminary guidance',
      aiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // List States and Union Territories
  app.get('/api/states', (_req: Request, res: Response) => {
    res.json({ states: INDIAN_STATES_AND_UTS });
  });

  // Query / filter schemes
  app.get('/api/schemes', async (req: Request, res: Response) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : undefined;
      const rawCategory = typeof req.query.category === 'string' ? req.query.category : 'all';
      const category =
        rawCategory === 'all' || VALID_CATEGORIES.includes(rawCategory as SchemeCategory)
          ? (rawCategory as SchemeCategory | 'all')
          : 'all';

      const rawLevel = typeof req.query.level === 'string' ? req.query.level : 'all';
      const level =
        rawLevel === 'Central' || rawLevel === 'State' ? (rawLevel as SchemeLevel) : 'all';

      const state = typeof req.query.state === 'string' ? req.query.state.slice(0, 80) : 'all';
      const occupation =
        typeof req.query.occupation === 'string' ? req.query.occupation.slice(0, 40) : 'all';

      const schemes = await querySchemes({ search, category, state, occupation, level });
      res.json({
        schemes,
        total: schemes.length,
        storageMode: storeStatus.storageMode,
      });
    } catch (error) {
      console.error('Error querying schemes:', error);
      res.status(500).json({ error: 'Unable to retrieve schemes right now.' });
    }
  });

  // Single scheme detail
  app.get('/api/schemes/:id', async (req: Request, res: Response) => {
    try {
      const idParam = typeof req.params.id === 'string' ? req.params.id : '';
      const scheme = await getSchemeById(idParam);
      if (!scheme) {
        res.status(404).json({ error: 'Scheme not found.' });
        return;
      }
      res.json({ scheme });
    } catch (error) {
      console.error('Error fetching scheme detail:', error);
      res.status(500).json({ error: 'Unable to fetch scheme details.' });
    }
  });

  // Personalized eligibility matching endpoint
  app.post('/api/schemes/match', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;

      const age = Number(body.age);
      const annualIncome = Number(body.annualIncome);
      const state = typeof body.state === 'string' ? body.state.trim() : '';
      const occupation = typeof body.occupation === 'string' ? body.occupation.trim() : '';
      const gender = typeof body.gender === 'string' ? body.gender.trim() : '';
      const socialCategory =
        typeof body.socialCategory === 'string' ? body.socialCategory.trim() : 'General';

      if (!Number.isFinite(age) || age < 0 || age > 120) {
        res.status(400).json({ error: 'Please enter a valid age between 0 and 120.' });
        return;
      }

      if (!Number.isFinite(annualIncome) || annualIncome < 0 || annualIncome > 100000000) {
        res.status(400).json({ error: 'Please enter a valid non-negative annual family income.' });
        return;
      }

      const validState = INDIAN_STATES_AND_UTS.some(
        (s) => s.value.toLowerCase() === state.toLowerCase()
      );
      if (!validState) {
        res.status(400).json({ error: 'Please select a valid Indian State or Union Territory.' });
        return;
      }

      if (!VALID_OCCUPATIONS.includes(occupation as CitizenOccupation)) {
        res.status(400).json({ error: 'Please select a valid occupation.' });
        return;
      }

      if (gender !== 'female' && gender !== 'male' && gender !== 'other') {
        res.status(400).json({ error: 'Please select a valid gender option.' });
        return;
      }

      const safeSocialCategory: SocialCategory = VALID_SOCIAL_CATEGORIES.includes(
        socialCategory as SocialCategory
      )
        ? (socialCategory as SocialCategory)
        : 'General';

      const profile: CitizenProfileInput = {
        age,
        annualIncome,
        state,
        occupation: occupation as CitizenOccupation,
        gender,
        socialCategory: safeSocialCategory,
        isBplCardHolder: Boolean(body.isBplCardHolder),
        ownsAgriculturalLand: Boolean(body.ownsAgriculturalLand),
        hasGirlChildUnder10: Boolean(body.hasGirlChildUnder10),
      };

      const allSchemes = await querySchemes();
      const matches = matchCitizenToSchemes(profile, allSchemes);

      res.json({
        profile,
        matches,
        totalMatched: matches.length,
        disclaimer:
          'Preliminary profile matching only—not confirmed eligibility or government approval. Verify all uncollected conditions and official circulars with the concerned Government Authority.',
      });
    } catch (error) {
      console.error('Eligibility match error:', error);
      res.status(500).json({ error: 'Failed to evaluate eligibility criteria.' });
    }
  });

  // Track in-flight chat requests per client to prevent duplicate simultaneous calls
  const activeChatClients = new Set<string>();

  // AI-powered government scheme chatbot endpoint
  app.post('/api/chat', async (req: Request, res: Response) => {
    const sessionHeader = req.header('x-citizen-session');
    const clientKey =
      (sessionHeader && sessionHeader.trim().slice(0, 64)) ||
      req.ip ||
      'anonymous-client';

    if (activeChatClients.has(clientKey)) {
      res.status(429).json({
        error:
          'Your previous question is still being processed. Please wait for the response before sending another.',
        code: 'CONCURRENT_REQUEST_IN_PROGRESS',
      });
      return;
    }

    activeChatClients.add(clientKey);
    try {
      if (!req.body || typeof req.body !== 'object') {
        res.status(400).json({
          error: 'Invalid request payload. Expected a JSON object.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

      if (!rawMessage) {
        res.status(400).json({
          error: 'Please enter a question about a government scheme before sending.',
          code: 'EMPTY_MESSAGE',
        });
        return;
      }

      if (rawMessage.length > 1500) {
        res.status(400).json({
          error: 'Your message is too long. Please keep questions under 1,500 characters.',
          code: 'MESSAGE_TOO_LONG',
        });
        return;
      }

      const language: SupportedLanguage = body.language === 'hi' ? 'hi' : 'en';
      const schemeId = typeof body.schemeId === 'string' ? body.schemeId.slice(0, 64) : undefined;

      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history: ChatHistoryTurn[] = rawHistory
        .filter(
          (item): item is { role: 'user' | 'model'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' ||
              (item as { role?: unknown }).role === 'model') &&
            typeof (item as { text?: unknown }).text === 'string' &&
            (item as { text: string }).text.trim().length > 0
        )
        .slice(-8)
        .map((item) => ({
          role: item.role,
          text: item.text.slice(0, 2000),
        }));

      const result = await generateSchemeAssistantReply({
        message: rawMessage,
        language,
        history,
        schemeId,
      });

      res.status(200).json({
        reply: result.reply,
        model: result.model,
      });
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        console.error('[API /api/chat] GeminiServiceError:', {
          statusCode: error.statusCode,
          errorCode: error.errorCode,
          quotaCategory: error.quotaCategory,
          quotaMetric: error.quotaMetric,
          quotaId: error.quotaId,
          retryAfterSeconds: error.retryAfterSeconds,
          message: error.message,
        });
        if (error.statusCode === 429 && error.retryAfterSeconds) {
          res.setHeader('Retry-After', String(error.retryAfterSeconds));
        }
        res.status(error.statusCode).json({
          error: error.message,
          code: error.errorCode,
          ...(error.quotaCategory ? { quotaCategory: error.quotaCategory } : {}),
          ...(error.quotaMetric ? { quotaMetric: error.quotaMetric } : {}),
          ...(error.quotaId ? { quotaId: error.quotaId } : {}),
          ...(error.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: error.retryAfterSeconds }
            : {}),
        });
        return;
      }

      const errMessage = error instanceof Error ? error.message : String(error);
      console.error('[API /api/chat] Unexpected error:', {
        name: error instanceof Error ? error.name : 'UnknownError',
        message: errMessage,
      });

      res.status(500).json({
        error: 'Unable to generate an AI response right now. Please try again shortly.',
        code: 'INTERNAL_CHAT_ERROR',
      });
    } finally {
      activeChatClients.delete(clientKey);
    }
  });

  // Development vs Production static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Government Scheme Finder server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
