import { MarketplaceItem } from '../data/demoMarketplace';

export type AiLanguage = 'en' | 'te';

export interface AiStatusResponse {
  aiConfigured: boolean;
  marketDataConfigured: boolean;
  cedaConfigured?: boolean;
  model?: string;
}

export interface PriceAssistantRequest {
  cropName: string;
  location: string;
  grade: 'A' | 'B' | 'C';
  quantityQuintals: number;
  language: AiLanguage;
}

export interface CedaPriceSnapshotSummary {
  commodity: { id: number; name: string };
  state: string;
  district: string | null;
  market: string | null;
  latestDate: string | null;
  windowDaysUsed: number;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  recordCount: number;
  totalQuantity: number | null;
  cached: boolean;
  attribution: string;
}

export interface PriceAssistantResponse {
  cropName: string;
  location: string;
  grade: string;
  quantityQuintals: number;
  minPricePerQuintal: number;
  maxPricePerQuintal: number;
  suggestedPricePerQuintal: number;
  pricePerKgRange: string;
  estimatedLotValueMin: number;
  estimatedLotValueMax: number;
  trendDirection: 'rising' | 'stable' | 'softening' | 'seasonal_volatile';
  marketTrendExplanation: string;
  pricingConsiderations: string[];
  simpleExplanation: string;
  confidenceNote: string;
  dataSource: 'ceda_agmarknet' | 'verified_api' | 'ai_estimate';
  verified: boolean;
  fallbackReason?: string | null;
  cedaSnapshot?: CedaPriceSnapshotSummary | null;
  sourceLabel: string;
  generatedAt: string;
}

export interface RecommendationPreferences {
  cropCategory: string;
  location: string;
  maxBudgetPerQuintal?: number;
  minQuantityQuintals?: number;
  qualityGrade: string;
  notes?: string;
}

export interface RecommendationMatch {
  listingId: string;
  matchScore: number;
  reason: string;
  budgetNote: string;
}

export interface ListingCedaComparison {
  modalPrice: number;
  minPrice: number;
  maxPrice: number;
  latestDate: string;
  diffPct: number;
  marketLabel: string;
  commodityName: string;
}

export interface RecommendationsResponse {
  summary: string;
  recommendations: RecommendationMatch[];
  buyingTip: string;
  priceComparisons?: Record<string, ListingCedaComparison>;
  cedaAttribution?: string | null;
  generatedAt: string;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiChatResponse {
  reply: string;
  detectedLanguage: 'en' | 'te';
  suggestedFollowUps: string[];
}

class AiApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
    this.code = code;
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AiApiError(
      'Unable to reach the Farm2Connect AI server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await resp.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON error response
  }

  if (!resp.ok) {
    const errMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `AI request failed (${resp.status}). Please try again.`;
    throw new AiApiError(
      errMsg,
      resp.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }

  return data as T;
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  try {
    const resp = await fetch('/api/ai/status');
    if (!resp.ok) {
      return { aiConfigured: false, marketDataConfigured: false };
    }
    return (await resp.json()) as AiStatusResponse;
  } catch {
    return { aiConfigured: false, marketDataConfigured: false };
  }
}

export function requestPriceEstimate(
  payload: PriceAssistantRequest
): Promise<PriceAssistantResponse> {
  return postJson<PriceAssistantResponse>('/api/ai/price-assistant', payload);
}

export function requestSmartRecommendations(
  preferences: RecommendationPreferences,
  listings: MarketplaceItem[],
  language: AiLanguage
): Promise<RecommendationsResponse> {
  const safeListings = listings.slice(0, 40).map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    grade: item.grade,
    pricePerQuintal: item.pricePerQuintal,
    quantityQuintals: item.quantityQuintals,
    village: item.village,
    district: item.district,
    state: item.state,
    harvestDate: item.harvestDate,
    source: item.source,
  }));

  return postJson<RecommendationsResponse>('/api/ai/recommendations', {
    preferences,
    listings: safeListings,
    language,
  });
}

export function sendAiChatMessage(payload: {
  message: string;
  history: AiChatTurn[];
  language: 'en' | 'te' | 'auto';
  userRole?: string;
  contextSummary?: string;
}): Promise<AiChatResponse> {
  return postJson<AiChatResponse>('/api/ai/chat', payload);
}
