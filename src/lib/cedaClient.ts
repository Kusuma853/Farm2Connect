/**
 * Client-side typed API helper for Farm2Connect's CEDA Agmarknet proxy routes.
 * Never holds or receives API keys — all requests go to /api/market/*.
 */

export interface CedaCommodity {
  id: number;
  name: string;
}

export interface CedaDistrict {
  district_id: number;
  district_name: string;
}

export interface CedaState {
  state_id: number;
  state_name: string;
  districts: CedaDistrict[];
}

export interface CedaMarket {
  census_state_id: number;
  census_district_id: number;
  market_id: number;
  market_name: string;
}

export interface CedaPricePoint {
  date: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  quantity: number | null;
  market_id: number;
  market_name?: string;
}

export interface CedaHealthResponse {
  connected: boolean;
  configured: boolean;
  status: string;
  host: string | null;
  latencyMs: number | null;
  commodityCount?: number;
  stateCount?: number;
  andhraPradeshDistricts?: number;
  telanganaDistricts?: number;
  cached?: boolean;
  message: string;
  checkedAt: string;
}

export interface CedaLookupResponse {
  commodity: CedaCommodity;
  state: CedaState | null;
  district: CedaDistrict | null;
  market: CedaMarket | null;
  latestDate: string | null;
  windowDaysUsed: number;
  summary: {
    minPrice: number;
    maxPrice: number;
    modalPrice: number;
    recordCount: number;
    totalQuantity: number | null;
  } | null;
  series: CedaPricePoint[];
  cached: boolean;
  cachedAt: string;
  attribution: string;
}

async function fetchMarketJson<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const resp = await fetch(url, init);
  let json: Record<string, unknown> = {};
  try {
    json = (await resp.json()) as Record<string, unknown>;
  } catch {
    // non-json response
  }
  if (!resp.ok) {
    const msg =
      typeof json.error === 'string' && json.error.trim()
        ? json.error
        : `Market data request failed (${resp.status}).`;
    throw new Error(msg);
  }
  return json as T;
}

export function checkMarketApiHealth(): Promise<CedaHealthResponse> {
  return fetchMarketJson<CedaHealthResponse>('/api/market/health');
}

export function fetchCedaCommodities(): Promise<{
  commodities: CedaCommodity[];
  cached: boolean;
  cachedAt: string;
  attribution: string;
}> {
  return fetchMarketJson('/api/market/commodities');
}

export function fetchCedaGeographies(): Promise<{
  geographies: CedaState[];
  focusStates: CedaState[];
  cached: boolean;
  cachedAt: string;
  attribution: string;
}> {
  return fetchMarketJson('/api/market/geographies');
}

export function fetchCedaMarkets(params: {
  commodity_id: number;
  state_id: number;
  district_id: number;
  indicator: 'price' | 'quantity';
}): Promise<{ data: CedaMarket[]; cached: boolean; cachedAt: string }> {
  return fetchMarketJson('/api/market/markets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export function lookupCedaPrices(params: {
  commodityId?: number;
  commodityName?: string;
  stateId?: number;
  districtId?: number;
  marketId?: number;
  locationText?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<CedaLookupResponse> {
  return fetchMarketJson<CedaLookupResponse>('/api/market/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}
