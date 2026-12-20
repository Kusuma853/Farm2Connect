import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CEDA_ATTRIBUTION_TEXT,
  CedaApiError,
  checkCedaHealth,
  getCedaCommodities,
  getCedaConfigStatus,
  getCedaGeographies,
  getCedaMarkets,
  getCedaPrices,
  getCedaQuantities,
  lookupCedaMarketSnapshot,
} from './server/cedaClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';
const isProd = process.env.NODE_ENV === 'production';

// ---------------------------------------------------------------------------
// Server-side Gemini client helper (key never leaves server memory)
// ---------------------------------------------------------------------------
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// ---------------------------------------------------------------------------
// Lightweight in-memory sliding-window rate limiter per IP
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;

function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : undefined) ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  const hits = (rateBuckets.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (hits.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error:
        'Too many AI requests right now. Please wait a minute and try again.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  hits.push(now);
  rateBuckets.set(ip, hits);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((t) => now - t >= RATE_WINDOW_MS)) {
        rateBuckets.delete(k);
      }
    }
  }
  next();
}

// ---------------------------------------------------------------------------
// Input sanitization & safe JSON helpers
// ---------------------------------------------------------------------------
function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function cleanPositiveNumber(raw: unknown, fallback: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

function parseJsonSafe<T>(text: string | undefined): T | null {
  if (!text) return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Strip optional markdown code fences if a model wraps JSON
    const stripped = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(stripped) as T;
    } catch {
      return null;
    }
  }
}

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const upper = msg.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('401') ||
    upper.includes('403')
  ) {
    return {
      status: 502,
      code: 'API_KEY_INVALID',
      message:
        'The AI service rejected the configured credentials. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'AI request quota has been reached for now. Please try again shortly.',
    };
  }
  if (upper.includes('DEADLINE') || upper.includes('TIMEOUT') || upper.includes('ABORT')) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      message: 'The AI assistant took too long to respond. Please retry.',
    };
  }
  return {
    status: 502,
    code: 'AI_UNAVAILABLE',
    message:
      'The AI service is temporarily unavailable. Please try again in a moment.',
  };
}

// ---------------------------------------------------------------------------
// Market API rate limiter & parameter validation helpers
// ---------------------------------------------------------------------------
const marketRateBuckets = new Map<string, number[]>();
const MARKET_RATE_MAX = 60;

function marketRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : undefined) ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  const hits = (marketRateBuckets.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (hits.length >= MARKET_RATE_MAX) {
    res.status(429).json({
      error: 'Too many market data requests. Please pause briefly and try again.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  hits.push(now);
  marketRateBuckets.set(ip, hits);
  if (marketRateBuckets.size > 5000) {
    for (const [k, v] of marketRateBuckets.entries()) {
      if (v.every((t) => now - t >= RATE_WINDOW_MS)) {
        marketRateBuckets.delete(k);
      }
    }
  }
  next();
}

function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function cleanIntArray(raw: unknown, maxLen = 25): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const nums = raw
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, maxLen);
  return nums.length > 0 ? nums : undefined;
}

function handleMarketError(res: Response, err: unknown) {
  if (err instanceof CedaApiError) {
    res.status(err.status).json({
      code: err.code,
      error: err.message,
    });
    return;
  }
  res.status(502).json({
    code: 'CEDA_ERROR',
    error: 'Unable to fetch market data from CEDA Agmarknet right now.',
  });
}

// ---------------------------------------------------------------------------
// Express App
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '150kb' }));

// Health & configuration status (never returns any secrets)
app.get('/api/ai/status', (_req: Request, res: Response) => {
  const cedaCfg = getCedaConfigStatus();
  const cedaReady = cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid;
  res.json({
    aiConfigured: Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    ),
    marketDataConfigured: cedaReady,
    cedaConfigured: cedaReady,
    model: MODEL_NAME,
  });
});

// ---------------------------------------------------------------------------
// Official CEDA Agmarknet Market Data Proxy Routes (server-side Bearer auth)
// ---------------------------------------------------------------------------
app.get('/api/market/health', marketRateLimit, async (_req: Request, res: Response) => {
  const health = await checkCedaHealth();
  res.json(health);
});

app.get('/api/market/commodities', marketRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await getCedaCommodities();
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT,
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});

app.get('/api/market/geographies', marketRateLimit, async (_req: Request, res: Response) => {
  try {
    const result = await getCedaGeographies();
    const focusStates = result.geographies.filter((s) => {
      const lower = s.state_name.toLowerCase();
      return lower.includes('andhra pradesh') || lower.includes('telangana');
    });
    res.json({
      ...result,
      focusStates,
      attribution: CEDA_ATTRIBUTION_TEXT,
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});

app.post('/api/market/markets', marketRateLimit, async (req: Request, res: Response) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id);
  const district_id = Number(req.body?.district_id);
  const indicator = req.body?.indicator === 'quantity' ? 'quantity' : 'price';

  if (
    !Number.isInteger(commodity_id) ||
    commodity_id <= 0 ||
    !Number.isInteger(state_id) ||
    state_id <= 0 ||
    !Number.isInteger(district_id) ||
    district_id <= 0
  ) {
    res.status(400).json({
      error: 'Valid integer commodity_id, state_id, and district_id are required.',
    });
    return;
  }

  try {
    const result = await getCedaMarkets({
      commodity_id,
      state_id,
      district_id,
      indicator,
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT,
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});

app.post('/api/market/prices', marketRateLimit, async (req: Request, res: Response) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id ?? 0);
  const from_date = isValidIsoDate(req.body?.from_date)
    ? req.body.from_date.trim()
    : '';
  const to_date = isValidIsoDate(req.body?.to_date)
    ? req.body.to_date.trim()
    : '';

  if (
    !Number.isInteger(commodity_id) ||
    commodity_id <= 0 ||
    !Number.isInteger(state_id) ||
    state_id < 0 ||
    !from_date ||
    !to_date
  ) {
    res.status(400).json({
      error:
        'Valid commodity_id, state_id (0 for All India), from_date, and to_date (YYYY-MM-DD) are required.',
    });
    return;
  }

  try {
    const result = await getCedaPrices({
      commodity_id,
      state_id,
      district_id: cleanIntArray(req.body?.district_id),
      market_id: cleanIntArray(req.body?.market_id),
      from_date,
      to_date,
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT,
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});

app.post('/api/market/quantities', marketRateLimit, async (req: Request, res: Response) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id ?? 0);
  const from_date = isValidIsoDate(req.body?.from_date)
    ? req.body.from_date.trim()
    : '';
  const to_date = isValidIsoDate(req.body?.to_date)
    ? req.body.to_date.trim()
    : '';

  if (
    !Number.isInteger(commodity_id) ||
    commodity_id <= 0 ||
    !Number.isInteger(state_id) ||
    state_id < 0 ||
    !from_date ||
    !to_date
  ) {
    res.status(400).json({
      error:
        'Valid commodity_id, state_id (0 for All India), from_date, and to_date (YYYY-MM-DD) are required.',
    });
    return;
  }

  try {
    const result = await getCedaQuantities({
      commodity_id,
      state_id,
      district_id: cleanIntArray(req.body?.district_id),
      market_id: cleanIntArray(req.body?.market_id),
      from_date,
      to_date,
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT,
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});

app.post('/api/market/lookup', marketRateLimit, async (req: Request, res: Response) => {
  const commodityId =
    req.body?.commodityId && Number.isInteger(Number(req.body.commodityId))
      ? Number(req.body.commodityId)
      : undefined;
  const commodityName = cleanText(req.body?.commodityName, 80) || undefined;
  const stateId =
    req.body?.stateId !== undefined && Number.isInteger(Number(req.body.stateId))
      ? Number(req.body.stateId)
      : undefined;
  const districtId =
    req.body?.districtId && Number.isInteger(Number(req.body.districtId))
      ? Number(req.body.districtId)
      : undefined;
  const marketId =
    req.body?.marketId && Number.isInteger(Number(req.body.marketId))
      ? Number(req.body.marketId)
      : undefined;
  const locationText = cleanText(req.body?.locationText, 120) || undefined;
  const fromDate = isValidIsoDate(req.body?.fromDate)
    ? req.body.fromDate.trim()
    : undefined;
  const toDate = isValidIsoDate(req.body?.toDate)
    ? req.body.toDate.trim()
    : undefined;

  if (!commodityId && !commodityName) {
    res.status(400).json({
      error: 'Provide commodityId or commodityName to look up market prices.',
    });
    return;
  }

  try {
    const snapshot = await lookupCedaMarketSnapshot({
      commodityId,
      commodityName,
      stateId,
      districtId,
      marketId,
      locationText,
      fromDate,
      toDate,
    });
    if (!snapshot) {
      res.status(404).json({
        code: 'COMMODITY_NOT_FOUND',
        error: 'No matching CEDA commodity was found for that crop name.',
      });
      return;
    }
    res.json(snapshot);
  } catch (err) {
    handleMarketError(res, err);
  }
});

// ---------------------------------------------------------------------------
// FEATURE 1: AI CROP PRICE ASSISTANT
// ---------------------------------------------------------------------------
interface PriceAssistantOutput {
  minPricePerQuintal: number;
  maxPricePerQuintal: number;
  suggestedPricePerQuintal: number;
  trendDirection: 'rising' | 'stable' | 'softening' | 'seasonal_volatile';
  marketTrendExplanation: string;
  pricingConsiderations: string[];
  simpleExplanation: string;
  confidenceNote: string;
}

app.post(
  '/api/ai/price-assistant',
  aiRateLimit,
  async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error:
          'Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const cropName = cleanText(req.body?.cropName, 80);
    const location = cleanText(req.body?.location, 120);
    const gradeRaw = cleanText(req.body?.grade, 20).toUpperCase();
    const grade = ['A', 'B', 'C', 'A+'].includes(gradeRaw)
      ? gradeRaw
      : 'A';
    const quantityQuintals = cleanPositiveNumber(
      req.body?.quantityQuintals,
      10,
      50_000
    );
    const language = req.body?.language === 'te' ? 'te' : 'en';

    if (cropName.length < 2) {
      res.status(400).json({ error: 'Please enter a valid crop name.' });
      return;
    }
    if (location.length < 2) {
      res.status(400).json({ error: 'Please enter a village or district.' });
      return;
    }

    const cedaCfg = getCedaConfigStatus();
    let cedaSnapshot: Awaited<ReturnType<typeof lookupCedaMarketSnapshot>> = null;
    let fallbackReason: string | null = null;

    if (cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid) {
      try {
        cedaSnapshot = await lookupCedaMarketSnapshot({
          commodityName: cropName,
          locationText: location,
        });
        if (!cedaSnapshot) {
          fallbackReason = `No exact CEDA Agmarknet commodity match found for "${cropName}". Showing AI-generated estimate.`;
        } else if (!cedaSnapshot.summary || !cedaSnapshot.latestDate) {
          fallbackReason = `CEDA Agmarknet returned no recent observations for ${cedaSnapshot.commodity.name} in this region. Showing AI-generated estimate.`;
        }
      } catch (err) {
        fallbackReason =
          err instanceof CedaApiError
            ? `CEDA API unavailable (${err.message}). Showing AI-generated estimate as fallback.`
            : 'CEDA Agmarknet API could not be reached. Showing AI-generated estimate as fallback.';
      }
    } else {
      fallbackReason =
        'CEDA API secrets (MARKET_DATA_API_URL / MARKET_DATA_API_KEY) are not active on this server. Showing AI-generated estimate as fallback.';
    }

    const hasVerifiedCeda = Boolean(
      cedaSnapshot && cedaSnapshot.summary && cedaSnapshot.latestDate
    );

    const langDirective =
      language === 'te'
        ? 'Write ALL text fields (marketTrendExplanation, pricingConsiderations, simpleExplanation, confidenceNote) in natural, simple Telugu (తెలుగు) suitable for Indian farmers. Keep Indian currency numbers clear (e.g., ₹2,400).'
        : 'Write ALL text fields in clear, warm, simple English suitable for Indian farmers and retailers.';

    const sourceContext = hasVerifiedCeda
      ? `PERIODIC GOVERNMENT MARKET DATA FROM CEDA AGMARKNET (Centre for Economic Data & Analysis, Ashoka University):
- Commodity: ${cedaSnapshot!.commodity.name}
- Region: ${[cedaSnapshot!.market?.market_name, cedaSnapshot!.district?.district_name, cedaSnapshot!.state?.state_name ?? 'All India'].filter(Boolean).join(', ')}
- Latest observation date: ${cedaSnapshot!.latestDate} (search window: last ${cedaSnapshot!.windowDaysUsed} days; updated periodically, NOT real-time)
- Minimum price: ₹${cedaSnapshot!.summary!.minPrice}/quintal
- Modal price: ₹${cedaSnapshot!.summary!.modalPrice}/quintal
- Maximum price: ₹${cedaSnapshot!.summary!.maxPrice}/quintal
- Market records on latest date: ${cedaSnapshot!.summary!.recordCount}
- Total reported arrival quantity: ${cedaSnapshot!.summary!.totalQuantity !== null ? `${cedaSnapshot!.summary!.totalQuantity} (reported units)` : 'Not reported'}
Ground your price range carefully in these actual CEDA Agmarknet figures. Always mention the observation date (${cedaSnapshot!.latestDate}) and remind the user that CEDA data is updated periodically, not in real time.`
      : `NO LIVE OR VERIFIED MARKET DATA WAS RETURNED (${fallbackReason}).
Provide an illustrative AI-generated reference estimate based on general Indian agricultural market patterns for this crop, grade, and region. NEVER claim or imply that these numbers are live, real-time, APMC-verified, or guaranteed market prices.`;

    const systemInstruction = `You are Farm2Connect's AI Crop Price Assistant helping Indian farmers and direct buyers understand fair farm-gate pricing in INR per quintal (1 quintal = 100 kg).
${sourceContext}
${langDirective}
Keep explanations practical, concise, honest, and easy to understand.`;

    const prompt = `Analyze fair direct-trade pricing for:
- Crop: ${cropName}
- Location (Village/District): ${location}
- Quality Grade: Grade ${grade}
- Quantity: ${quantityQuintals} quintals (${quantityQuintals * 100} kg)
- Current month/season: ${new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })}

Return valid JSON matching the requested schema. Ensure minPricePerQuintal <= suggestedPricePerQuintal <= maxPricePerQuintal, and all three are realistic positive INR values per quintal for Indian agriculture.`;

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              minPricePerQuintal: {
                type: 'number',
                description: 'Lower end of reference price range in INR per quintal.',
              },
              maxPricePerQuintal: {
                type: 'number',
                description: 'Upper end of reference price range in INR per quintal.',
              },
              suggestedPricePerQuintal: {
                type: 'number',
                description: 'Balanced suggested starting price in INR per quintal.',
              },
              trendDirection: {
                type: 'string',
                enum: ['rising', 'stable', 'softening', 'seasonal_volatile'],
              },
              marketTrendExplanation: {
                type: 'string',
                description: '2-3 sentence explanation of regional/seasonal market dynamics.',
              },
              pricingConsiderations: {
                type: 'array',
                items: { type: 'string' },
                description: '4 concise practical pricing tips (grade, transport, moisture, bulk negotiation).',
              },
              simpleExplanation: {
                type: 'string',
                description: 'Plain-language 2 sentence takeaway anyone can read quickly.',
              },
              confidenceNote: {
                type: 'string',
                description: 'Honest note about estimate basis and why verifying local mandi rates matters.',
              },
            },
            required: [
              'minPricePerQuintal',
              'maxPricePerQuintal',
              'suggestedPricePerQuintal',
              'trendDirection',
              'marketTrendExplanation',
              'pricingConsiderations',
              'simpleExplanation',
              'confidenceNote',
            ],
          },
        },
      });

      const parsed = parseJsonSafe<PriceAssistantOutput>(interaction.output_text);
      if (
        !parsed ||
        !Number.isFinite(parsed.minPricePerQuintal) ||
        !Number.isFinite(parsed.maxPricePerQuintal) ||
        !Number.isFinite(parsed.suggestedPricePerQuintal)
      ) {
        res.status(502).json({
          code: 'INVALID_AI_RESPONSE',
          error:
            'The AI returned an unexpected response format. Please try again.',
        });
        return;
      }

      const minQ = Math.max(100, Math.round(Math.min(parsed.minPricePerQuintal, parsed.maxPricePerQuintal)));
      const maxQ = Math.max(minQ, Math.round(Math.max(parsed.minPricePerQuintal, parsed.maxPricePerQuintal)));
      const sugQ = Math.max(minQ, Math.min(maxQ, Math.round(parsed.suggestedPricePerQuintal)));

      res.json({
        cropName,
        location,
        grade,
        quantityQuintals,
        minPricePerQuintal: minQ,
        maxPricePerQuintal: maxQ,
        suggestedPricePerQuintal: sugQ,
        pricePerKgRange: `₹${(minQ / 100).toFixed(1)} – ₹${(maxQ / 100).toFixed(1)} / kg`,
        estimatedLotValueMin: Math.round(minQ * quantityQuintals),
        estimatedLotValueMax: Math.round(maxQ * quantityQuintals),
        trendDirection: parsed.trendDirection || 'stable',
        marketTrendExplanation: cleanText(parsed.marketTrendExplanation, 600),
        pricingConsiderations: Array.isArray(parsed.pricingConsiderations)
          ? parsed.pricingConsiderations
              .slice(0, 6)
              .map((s) => cleanText(s, 220))
              .filter(Boolean)
          : [],
        simpleExplanation: cleanText(parsed.simpleExplanation, 500),
        confidenceNote: cleanText(parsed.confidenceNote, 360),
        dataSource: hasVerifiedCeda ? 'ceda_agmarknet' : 'ai_estimate',
        verified: hasVerifiedCeda,
        fallbackReason: hasVerifiedCeda ? null : fallbackReason,
        cedaSnapshot: hasVerifiedCeda
          ? {
              commodity: cedaSnapshot!.commodity,
              state: cedaSnapshot!.state?.state_name ?? 'All India',
              district: cedaSnapshot!.district?.district_name ?? null,
              market: cedaSnapshot!.market?.market_name ?? null,
              latestDate: cedaSnapshot!.latestDate,
              windowDaysUsed: cedaSnapshot!.windowDaysUsed,
              minPrice: cedaSnapshot!.summary!.minPrice,
              modalPrice: cedaSnapshot!.summary!.modalPrice,
              maxPrice: cedaSnapshot!.summary!.maxPrice,
              recordCount: cedaSnapshot!.summary!.recordCount,
              totalQuantity: cedaSnapshot!.summary!.totalQuantity,
              cached: cedaSnapshot!.cached,
              attribution: CEDA_ATTRIBUTION_TEXT,
            }
          : null,
        sourceLabel: hasVerifiedCeda
          ? language === 'te'
            ? `CEDA Agmarknet డేటా (${cedaSnapshot!.latestDate} నాటిది · కాలానుగుణ అప్‌డేట్)`
            : `CEDA Agmarknet Data (${cedaSnapshot!.latestDate} · Periodically Updated)`
          : language === 'te'
            ? 'AI అంచనా మాత్రమే (ఫాల్‌బ్యాక్) — ధృవీకరించబడిన లైవ్ మార్కెట్ ధర కాదు'
            : 'AI-Generated Estimate (Fallback) — Not a Verified Market Price',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  }
);

// ---------------------------------------------------------------------------
// FEATURE 2: SMART RETAILER RECOMMENDATIONS
// ---------------------------------------------------------------------------
interface CandidateListing {
  id: string;
  name: string;
  category: string;
  grade: string;
  pricePerQuintal: number;
  quantityQuintals: number;
  village: string;
  district: string;
  state: string;
  harvestDate: string;
  source: 'live' | 'demo';
}

interface RecommendationOutput {
  summary: string;
  recommendations: {
    listingId: string;
    matchScore: number;
    reason: string;
    budgetNote: string;
  }[];
  buyingTip: string;
}

app.post(
  '/api/ai/recommendations',
  aiRateLimit,
  async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error:
          'Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const prefs = req.body?.preferences ?? {};
    const cropCategory = cleanText(prefs.cropCategory, 50) || 'All';
    const location = cleanText(prefs.location, 100);
    const maxBudget = Number(prefs.maxBudgetPerQuintal) > 0
      ? Math.min(Number(prefs.maxBudgetPerQuintal), 1_000_000)
      : null;
    const minQuantity = Number(prefs.minQuantityQuintals) > 0
      ? Math.min(Number(prefs.minQuantityQuintals), 50_000)
      : null;
    const qualityGrade = cleanText(prefs.qualityGrade, 20) || 'All';
    const notes = cleanText(prefs.notes, 350);
    const language = req.body?.language === 'te' ? 'te' : 'en';

    const rawListings = Array.isArray(req.body?.listings) ? req.body.listings : [];
    const candidates: CandidateListing[] = rawListings
      .slice(0, 40)
      .map((item: Record<string, unknown>) => ({
        id: cleanText(item?.id, 100),
        name: cleanText(item?.name, 80),
        category: cleanText(item?.category, 40),
        grade: cleanText(item?.grade, 20),
        pricePerQuintal: Math.max(0, Number(item?.pricePerQuintal) || 0),
        quantityQuintals: Math.max(0, Number(item?.quantityQuintals) || 0),
        village: cleanText(item?.village, 60),
        district: cleanText(item?.district, 60),
        state: cleanText(item?.state, 60),
        harvestDate: cleanText(item?.harvestDate, 40),
        source: item?.source === 'live' ? 'live' : 'demo',
      }))
      .filter((c: CandidateListing) => c.id && c.name);

    if (candidates.length === 0) {
      res.status(400).json({
        error: 'No crop listings were provided to match against.',
      });
      return;
    }

    // Best-effort CEDA benchmark cross-reference for price comparison (up to 6 unique pairs)
    const priceComparisons: Record<
      string,
      {
        modalPrice: number;
        minPrice: number;
        maxPrice: number;
        latestDate: string;
        diffPct: number;
        marketLabel: string;
        commodityName: string;
      }
    > = {};
    const cedaCfg = getCedaConfigStatus();
    if (cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid) {
      const uniqueLookups = new Map<
        string,
        { cropName: string; locationText: string; listingIds: string[] }
      >();
      for (const c of candidates) {
        const key = `${c.name.toLowerCase()}||${c.state.toLowerCase()}`;
        const existing = uniqueLookups.get(key);
        if (existing) {
          existing.listingIds.push(c.id);
        } else if (uniqueLookups.size < 6) {
          uniqueLookups.set(key, {
            cropName: c.name,
            locationText: `${c.district}, ${c.state}`.trim(),
            listingIds: [c.id],
          });
        }
      }

      const settled = await Promise.allSettled(
        Array.from(uniqueLookups.values()).map(async (group) => ({
          group,
          snap: await lookupCedaMarketSnapshot({
            commodityName: group.cropName,
            locationText: group.locationText,
          }),
        }))
      );

      for (const entry of settled) {
        if (entry.status !== 'fulfilled') continue;
        const { group, snap } = entry.value;
        if (!snap?.summary || !snap.latestDate || snap.summary.modalPrice <= 0) {
          continue;
        }
        const marketLabel = [
          snap.market?.market_name,
          snap.district?.district_name,
          snap.state?.state_name ?? 'All India',
        ]
          .filter(Boolean)
          .join(', ');

        for (const id of group.listingIds) {
          const listing = candidates.find((c) => c.id === id);
          if (!listing || listing.pricePerQuintal <= 0) continue;
          const diffPct = Math.round(
            ((listing.pricePerQuintal - snap.summary.modalPrice) /
              snap.summary.modalPrice) *
              100
          );
          priceComparisons[id] = {
            modalPrice: snap.summary.modalPrice,
            minPrice: snap.summary.minPrice,
            maxPrice: snap.summary.maxPrice,
            latestDate: snap.latestDate,
            diffPct,
            marketLabel,
            commodityName: snap.commodity.name,
          };
        }
      }
    }

    const validIds = new Set(candidates.map((c) => c.id));
    const langDirective =
      language === 'te'
        ? 'Write summary, reason, budgetNote, and buyingTip in clear Telugu (తెలుగు). Keep listingId strictly identical to the provided IDs.'
        : 'Write summary, reason, budgetNote, and buyingTip in clear, helpful English.';

    const systemInstruction = `You are Farm2Connect's Smart Procurement Advisor for Indian retailers, restaurants, and bulk buyers.
You ONLY recommend listings from the candidate JSON array provided. NEVER invent new listing IDs.
Rank up to 5 best-matching crop listings based on category, location proximity/region, budget per quintal, minimum quantity, quality grade, value vs CEDA modal price (when provided), and buyer notes. Prioritize live listings slightly when fit is similar.
Never describe CEDA benchmark prices as real-time — they are periodically updated Agmarknet observations.
${langDirective}`;

    const hasBenchmarks = Object.keys(priceComparisons).length > 0;
    const prompt = `BUYER PREFERENCES:
- Category: ${cropCategory}
- Preferred location/region: ${location || 'Any Indian region'}
- Max budget per quintal (INR): ${maxBudget ?? 'Flexible'}
- Min quantity needed (quintals): ${minQuantity ?? 'Any'}
- Quality grade preference: ${qualityGrade}
- Extra requirements: ${notes || 'None'}

CANDIDATE LISTINGS:
${JSON.stringify(candidates)}
${hasBenchmarks ? `\nCEDA AGMARKNET PERIODIC PRICE BENCHMARKS (keyed by listingId):\n${JSON.stringify(priceComparisons)}\n` : ''}
Return JSON with a short summary, up to 5 ranked recommendations (exact listingId, matchScore 0-100, concise reason, budgetNote), and one practical buyingTip.`;

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              recommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    listingId: { type: 'string' },
                    matchScore: { type: 'number' },
                    reason: { type: 'string' },
                    budgetNote: { type: 'string' },
                  },
                  required: ['listingId', 'matchScore', 'reason', 'budgetNote'],
                },
              },
              buyingTip: { type: 'string' },
            },
            required: ['summary', 'recommendations', 'buyingTip'],
          },
        },
      });

      const parsed = parseJsonSafe<RecommendationOutput>(interaction.output_text);
      if (!parsed || !Array.isArray(parsed.recommendations)) {
        res.status(502).json({
          code: 'INVALID_AI_RESPONSE',
          error: 'Could not interpret AI recommendations. Please try again.',
        });
        return;
      }

      const seen = new Set<string>();
      const filtered = parsed.recommendations
        .filter((r) => r && validIds.has(r.listingId) && !seen.has(r.listingId))
        .map((r) => {
          seen.add(r.listingId);
          return {
            listingId: r.listingId,
            matchScore: Math.max(0, Math.min(100, Math.round(Number(r.matchScore) || 70))),
            reason: cleanText(r.reason, 280),
            budgetNote: cleanText(r.budgetNote, 180),
          };
        })
        .slice(0, 5);

      res.json({
        summary: cleanText(parsed.summary, 400),
        recommendations: filtered,
        buyingTip: cleanText(parsed.buyingTip, 320),
        priceComparisons,
        cedaAttribution: hasBenchmarks ? CEDA_ATTRIBUTION_TEXT : null,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  }
);

// ---------------------------------------------------------------------------
// FEATURE 3: BILINGUAL AI AGRICULTURAL CHATBOT (English + Telugu)
// ---------------------------------------------------------------------------
interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface ChatOutput {
  reply: string;
  detectedLanguage: 'en' | 'te';
  suggestedFollowUps: string[];
}

app.post('/api/ai/chat', aiRateLimit, async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error:
        'Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const message = cleanText(req.body?.message, 1500);
  if (!message) {
    res.status(400).json({ error: 'Please type a question to send.' });
    return;
  }

  const languagePref =
    req.body?.language === 'te'
      ? 'te'
      : req.body?.language === 'en'
        ? 'en'
        : 'auto';
  const userRole = cleanText(req.body?.userRole, 30);
  const contextSummary = cleanText(req.body?.contextSummary, 400);

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const history: ChatTurn[] = rawHistory
    .slice(-14)
    .map((h: Record<string, unknown>) => ({
      role: h?.role === 'assistant' ? 'assistant' : 'user',
      text: cleanText(h?.text, 1000),
    }))
    .filter((h: ChatTurn) => Boolean(h.text));

  const langRule =
    languagePref === 'te'
      ? 'Always respond in natural, easy-to-read Telugu (తెలుగు) using Telugu script, and write suggestedFollowUps in Telugu.'
      : languagePref === 'en'
        ? 'Respond in clear, friendly English (unless the user explicitly asks for Telugu), and write suggestedFollowUps in English.'
        : 'Detect the language of the user message. If the user writes in Telugu (Telugu script or Romanized Telugu), reply fluently in Telugu script. Otherwise reply in clear, friendly English. Match suggestedFollowUps to the same language.';

  const systemInstruction = `You are the Farm2Connect AI Agricultural Assistant — a warm, trustworthy guide for Indian farmers, retailers, restaurants, and bulk buyers.

About Farm2Connect:
- Farmers list harvests (crop name, category, Grade A/B/C, quantity in quintals, asking price in ₹/quintal, village/district, photos) from the Farmer Dashboard.
- Retailers & Bulk Buyers discover live listings in the Marketplace with search, category, grade, price, quantity, and location filters.
- Both sides negotiate price and quantity directly in real time through private Negotiations chat threads with Offer Cards (accept, decline, or counteroffer). When both agree, an order is automatically created.
- Zero unnecessary middlemen.

Honesty rules:
- When discussing crop prices, clearly remind users that AI suggestions are general estimates — NOT verified live mandi prices — unless verified market data is provided.
- Never invent specific user phone numbers, emails, or fake farmer accounts.
- Keep responses concise, structured with short sentences or simple bullet lines (using plain text, no heavy markdown clutter), and actionable.
${userRole ? `- Current user role: ${userRole}` : ''}
${contextSummary ? `- Marketplace context: ${contextSummary}` : ''}
${langRule}`;

  const historyInput = history.map((turn) => ({
    type: turn.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
    content: [{ type: 'text' as const, text: turn.text }],
  }));

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: systemInstruction,
      input: [
        ...historyInput,
        { type: 'user_input', content: [{ type: 'text', text: message }] },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Helpful, concise answer in plain friendly text.',
            },
            detectedLanguage: {
              type: 'string',
              enum: ['en', 'te'],
            },
            suggestedFollowUps: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 short follow-up questions in the same language.',
            },
          },
          required: ['reply', 'detectedLanguage', 'suggestedFollowUps'],
        },
      },
    });

    const parsed = parseJsonSafe<ChatOutput>(interaction.output_text);
    if (!parsed || !parsed.reply) {
      // Fallback safely if plain text was returned
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          code: 'INVALID_AI_RESPONSE',
          error: 'No reply was generated. Please try asking again.',
        });
        return;
      }
      res.json({
        reply: rawText.slice(0, 2500),
        detectedLanguage: languagePref === 'te' ? 'te' : 'en',
        suggestedFollowUps: [],
      });
      return;
    }

    res.json({
      reply: cleanText(parsed.reply, 2500),
      detectedLanguage: parsed.detectedLanguage === 'te' ? 'te' : 'en',
      suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
        ? parsed.suggestedFollowUps
            .slice(0, 3)
            .map((q) => cleanText(q, 110))
            .filter(Boolean)
        : [],
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});

// Unknown /api route handler
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ---------------------------------------------------------------------------
// Frontend Mounting (Vite dev middlewares or built static dist/)
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Farm2Connect server listening on http://localhost:${PORT}`);
  });
}

void startServer();
