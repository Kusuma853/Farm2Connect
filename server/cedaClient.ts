/**
 * Official CEDA (Centre for Economic Data & Analysis, Ashoka University)
 * Agmarknet API Client — built strictly from:
 *   https://api.ceda.ashoka.edu.in/documentation/ (OpenAPI 3.0.0)
 *
 * Authentication: Authorization: Bearer <MARKET_DATA_API_KEY>
 * Endpoints implemented verbatim:
 *   GET  /agmarknet/commodities  -> { commodities: [{ id, name }] }
 *   GET  /agmarknet/geographies  -> { geographies: [{ state_id, state_name, districts: [{ district_id, district_name }] }] }
 *   POST /agmarknet/markets      -> { data: [{ census_state_id, census_district_id, market_id, market_name }] }
 *   POST /agmarknet/prices       -> { data: [{ date, commodity_id, census_state_id, census_district_id, market_id, min_price, max_price, modal_price }] }
 *   POST /agmarknet/quantities   -> { data: [{ date, commodity_id, census_state_id, census_district_id, market_id, quantity }] }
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

export interface CedaPriceRow {
  date: string;
  commodity_id: number;
  census_state_id: number;
  census_district_id: number;
  market_id: number;
  min_price: number;
  max_price: number;
  modal_price: number;
}

export interface CedaQuantityRow {
  date: string;
  commodity_id: number;
  census_state_id: number;
  census_district_id: number;
  market_id: number;
  quantity: number;
}

export class CedaApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'CedaApiError';
    this.status = status;
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Configuration & SSRF-safe base URL normalization (reads env dynamically)
// ---------------------------------------------------------------------------
function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '169.254.169.254' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}

export function getCedaConfigStatus(): {
  urlSet: boolean;
  keySet: boolean;
  urlValid: boolean;
  host: string | null;
} {
  const rawUrl = process.env.MARKET_DATA_API_URL?.trim() ?? '';
  const rawKey = process.env.MARKET_DATA_API_KEY?.trim() ?? '';
  const urlSet = Boolean(rawUrl);
  const keySet = Boolean(rawKey);
  if (!urlSet) {
    return { urlSet: false, keySet, urlValid: false, host: null };
  }
  try {
    const parsed = new URL(rawUrl);
    const valid =
      parsed.protocol === 'https:' && !isBlockedHost(parsed.hostname);
    return {
      urlSet,
      keySet,
      urlValid: valid,
      host: valid ? parsed.hostname : null,
    };
  } catch {
    return { urlSet: true, keySet, urlValid: false, host: null };
  }
}

function resolveCedaBaseUrl(): string {
  const rawUrl = process.env.MARKET_DATA_API_URL?.trim() ?? '';
  if (!rawUrl) {
    throw new CedaApiError(
      'MARKET_DATA_API_URL is not configured in server secrets.',
      503,
      'CEDA_NOT_CONFIGURED'
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new CedaApiError(
      'MARKET_DATA_API_URL is not a valid HTTPS URL.',
      503,
      'CEDA_INVALID_URL'
    );
  }
  if (parsed.protocol !== 'https:' || isBlockedHost(parsed.hostname)) {
    throw new CedaApiError(
      'MARKET_DATA_API_URL must be a public HTTPS endpoint.',
      503,
      'CEDA_INVALID_URL'
    );
  }
  // Normalize trailing slashes and strip optional trailing /documentation or /agmarknet suffixes
  let cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (cleanPath.endsWith('/documentation')) {
    cleanPath = cleanPath.slice(0, -'/documentation'.length);
  }
  if (cleanPath.endsWith('/agmarknet')) {
    cleanPath = cleanPath.slice(0, -'/agmarknet'.length);
  }
  cleanPath = cleanPath.replace(/\/+$/, '');
  // Official CEDA OpenAPI base path is /v1; add it when only the CEDA root host was configured
  if (!cleanPath && parsed.hostname.toLowerCase() === 'api.ceda.ashoka.edu.in') {
    cleanPath = '/v1';
  }
  return `${parsed.origin}${cleanPath}`;
}

function resolveCedaApiKey(): string {
  const key = process.env.MARKET_DATA_API_KEY?.trim() ?? '';
  if (!key) {
    throw new CedaApiError(
      'MARKET_DATA_API_KEY is not configured in server secrets.',
      503,
      'CEDA_NOT_CONFIGURED'
    );
  }
  return key;
}

// ---------------------------------------------------------------------------
// In-memory TTL cache + in-flight deduplication (respects CEDA rate limits)
// ---------------------------------------------------------------------------
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  cachedAt: string;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

const TTL_STATIC_MS = 24 * 60 * 60 * 1000; // 24h for commodities & geographies
const TTL_MARKETS_MS = 6 * 60 * 60 * 1000; // 6h for markets
const TTL_DATA_MS = 60 * 60 * 1000; // 1h for prices & quantities

async function withCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  shouldCache?: (value: T) => boolean
): Promise<{ value: T; cached: boolean; cachedAt: string }> {
  const now = Date.now();
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return { value: hit.value, cached: true, cachedAt: hit.cachedAt };
  }

  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    const val = await existing;
    return {
      value: val,
      cached: true,
      cachedAt: new Date(now).toISOString(),
    };
  }

  const promise = loader();
  inFlight.set(key, promise);
  try {
    const val = await promise;
    const cachedAt = new Date().toISOString();
    if (!shouldCache || shouldCache(val)) {
      cache.set(key, {
        value: val,
        expiresAt: Date.now() + ttlMs,
        cachedAt,
      });
      if (cache.size > 400) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
    }
    return { value: val, cached: false, cachedAt };
  } finally {
    inFlight.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Core HTTP helper with Bearer Auth, timeout & gentle 429 retry
// ---------------------------------------------------------------------------
async function cedaFetch<T>(
  method: 'GET' | 'POST',
  endpointPath: string,
  body?: Record<string, unknown>,
  attempt = 0
): Promise<T> {
  const baseUrl = resolveCedaBaseUrl();
  const apiKey = resolveCedaApiKey();
  const url = `${baseUrl}${endpointPath}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
    }

    const resp = await fetch(url, {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      signal: controller.signal,
    });

    if (resp.status === 429) {
      if (attempt < 1) {
        const retryAfterSec = Number(resp.headers.get('retry-after')) || 2;
        const waitMs = Math.min(Math.max(retryAfterSec * 1000, 1000), 4000);
        await new Promise((r) => setTimeout(r, waitMs));
        return cedaFetch<T>(method, endpointPath, body, attempt + 1);
      }
      throw new CedaApiError(
        'CEDA API rate limit reached. Please wait a moment and retry.',
        429,
        'CEDA_RATE_LIMITED'
      );
    }

    if (resp.status === 401 || resp.status === 403) {
      throw new CedaApiError(
        'CEDA API authentication failed (check MARKET_DATA_API_KEY in Settings > Secrets).',
        401,
        'CEDA_UNAUTHORIZED'
      );
    }

    if (resp.status === 400) {
      let detail = 'Invalid request parameters sent to CEDA API.';
      try {
        const errJson = (await resp.json()) as {
          message?: string;
          error?: string;
          detail?: string;
        };
        if (typeof errJson?.message === 'string') detail = errJson.message.slice(0, 180);
        else if (typeof errJson?.detail === 'string') detail = errJson.detail.slice(0, 180);
        else if (typeof errJson?.error === 'string') detail = errJson.error.slice(0, 180);
      } catch {
        // ignore JSON parse errors
      }
      throw new CedaApiError(detail, 400, 'CEDA_BAD_REQUEST');
    }

    if (!resp.ok) {
      throw new CedaApiError(
        `CEDA API responded with HTTP ${resp.status}.`,
        502,
        'CEDA_UPSTREAM_ERROR'
      );
    }

    return (await resp.json()) as T;
  } catch (err) {
    if (err instanceof CedaApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new CedaApiError(
        'CEDA API request timed out. Please try again.',
        504,
        'CEDA_TIMEOUT'
      );
    }
    throw new CedaApiError(
      'Unable to reach the CEDA Agmarknet API right now.',
      502,
      'CEDA_NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// 5 Official CEDA Agmarknet API Operations
// ---------------------------------------------------------------------------
// Safe last-seen response key shapes (never stores credentials or full payloads)
let lastCommodityShape: string[] = [];
let lastGeographyShape: string[] = [];
let lastCommoditySampleKeys: string[] = [];
let lastGeographySampleKeys: string[] = [];

function unwrapOutput(json: unknown): Record<string, unknown> {
  if (!json || typeof json !== 'object') return {};
  const obj = json as Record<string, unknown>;
  if (obj.output && typeof obj.output === 'object' && !Array.isArray(obj.output)) {
    return obj.output as Record<string, unknown>;
  }
  return obj;
}

export async function getCedaCommodities(): Promise<{
  commodities: CedaCommodity[];
  cached: boolean;
  cachedAt: string;
}> {
  const { value, cached, cachedAt } = await withCache(
    'ceda:commodities',
    TTL_STATIC_MS,
    async () => {
      const rawJson = await cedaFetch<unknown>('GET', '/agmarknet/commodities');
      if (rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)) {
        lastCommodityShape = Object.keys(rawJson as Record<string, unknown>).slice(0, 10);
      } else {
        lastCommodityShape = [Array.isArray(rawJson) ? 'array' : typeof rawJson];
      }
      const json = unwrapOutput(rawJson);
      const list = Array.isArray(json.commodities)
        ? json.commodities
        : Array.isArray(json.data)
          ? json.data
          : Array.isArray(rawJson)
            ? rawJson
            : [];
      if (list[0] && typeof list[0] === 'object') {
        lastCommoditySampleKeys = Object.keys(list[0] as Record<string, unknown>).slice(0, 10);
      }
      return (list as Array<Record<string, unknown>>)
        .map((c) => {
          const id = c?.id ?? c?.commodity_id;
          const name = c?.name ?? c?.commodity_name;
          return {
            id: Number(id),
            name: typeof name === 'string' ? name.trim() : '',
          };
        })
        .filter((c) => Number.isInteger(c.id) && c.id >= 0 && c.name.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    (items) => items.length > 0
  );
  return { commodities: value, cached, cachedAt };
}

export async function getCedaGeographies(): Promise<{
  geographies: CedaState[];
  cached: boolean;
  cachedAt: string;
}> {
  const { value, cached, cachedAt } = await withCache(
    'ceda:geographies',
    TTL_STATIC_MS,
    async () => {
      const rawJson = await cedaFetch<unknown>('GET', '/agmarknet/geographies');
      if (rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)) {
        lastGeographyShape = Object.keys(rawJson as Record<string, unknown>).slice(0, 10);
      } else {
        lastGeographyShape = [Array.isArray(rawJson) ? 'array' : typeof rawJson];
      }
      const json = unwrapOutput(rawJson);
      const list = Array.isArray(json.geographies)
        ? json.geographies
        : Array.isArray(json.data)
          ? json.data
          : Array.isArray(rawJson)
            ? rawJson
            : [];
      if (list[0] && typeof list[0] === 'object') {
        lastGeographySampleKeys = Object.keys(list[0] as Record<string, unknown>).slice(0, 10);
      }
      const stateMap = new Map<
        number,
        { state_id: number; state_name: string; districtMap: Map<number, string> }
      >();

      for (const row of list as Array<Record<string, unknown>>) {
        if (!row || typeof row !== 'object') continue;
        // Handle nested Swagger shape: { state_id, state_name, districts: [...] }
        if (
          row.state_id !== undefined &&
          typeof row.state_name === 'string' &&
          Array.isArray(row.districts)
        ) {
          const sid = Number(row.state_id);
          if (!Number.isInteger(sid)) continue;
          const entry = stateMap.get(sid) ?? {
            state_id: sid,
            state_name: row.state_name.trim(),
            districtMap: new Map<number, string>(),
          };
          for (const d of row.districts as Array<Record<string, unknown>>) {
            const did = Number(d?.district_id ?? d?.census_district_id);
            const dname = d?.district_name ?? d?.census_district_name;
            if (Number.isInteger(did) && typeof dname === 'string' && dname.trim()) {
              entry.districtMap.set(did, dname.trim());
            }
          }
          stateMap.set(sid, entry);
          continue;
        }

        // Handle live flat CEDA shape: { census_state_id, census_state_name, census_district_id, census_district_name }
        const sid = Number(row.census_state_id ?? row.state_id);
        const sname = row.census_state_name ?? row.state_name;
        if (!Number.isInteger(sid) || typeof sname !== 'string' || !sname.trim()) {
          continue;
        }
        const entry = stateMap.get(sid) ?? {
          state_id: sid,
          state_name: sname.trim(),
          districtMap: new Map<number, string>(),
        };
        const did = Number(row.census_district_id ?? row.district_id);
        const dname = row.census_district_name ?? row.district_name;
        if (Number.isInteger(did) && did > 0 && typeof dname === 'string' && dname.trim()) {
          entry.districtMap.set(did, dname.trim());
        }
        stateMap.set(sid, entry);
      }

      return Array.from(stateMap.values())
        .map((s) => ({
          state_id: s.state_id,
          state_name: s.state_name,
          districts: Array.from(s.districtMap.entries())
            .map(([district_id, district_name]) => ({
              district_id,
              district_name,
            }))
            .sort((a, b) => a.district_name.localeCompare(b.district_name)),
        }))
        .sort((a, b) => a.state_name.localeCompare(b.state_name));
    },
    (items) => items.length > 0
  );
  return { geographies: value, cached, cachedAt };
}

export async function getCedaMarkets(params: {
  commodity_id: number;
  state_id: number;
  district_id: number;
  indicator: 'price' | 'quantity';
}): Promise<{ data: CedaMarket[]; cached: boolean; cachedAt: string }> {
  const key = `ceda:markets:${params.commodity_id}:${params.state_id}:${params.district_id}:${params.indicator}`;
  const { value, cached, cachedAt } = await withCache(
    key,
    TTL_MARKETS_MS,
    async () => {
      const rawJson = await cedaFetch<unknown>(
        'POST',
        '/agmarknet/markets',
        {
          commodity_id: params.commodity_id,
          state_id: params.state_id,
          district_id: params.district_id,
          indicator: params.indicator,
        }
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data)
        ? unwrapped.data
        : Array.isArray(rawJson)
          ? rawJson
          : [];
      return rows as CedaMarket[];
    }
  );
  return { data: value, cached, cachedAt };
}

export interface CedaSeriesQuery {
  commodity_id: number;
  state_id: number;
  district_id?: number[];
  market_id?: number[];
  from_date: string;
  to_date: string;
}

export async function getCedaPrices(
  params: CedaSeriesQuery
): Promise<{ data: CedaPriceRow[]; cached: boolean; cachedAt: string }> {
  const payload: Record<string, unknown> = {
    commodity_id: params.commodity_id,
    state_id: params.state_id,
    from_date: params.from_date,
    to_date: params.to_date,
  };
  if (params.district_id && params.district_id.length > 0) {
    payload.district_id = params.district_id;
  }
  if (params.market_id && params.market_id.length > 0) {
    payload.market_id = params.market_id;
  }
  const key = `ceda:prices:${JSON.stringify(payload)}`;
  const { value, cached, cachedAt } = await withCache(
    key,
    TTL_DATA_MS,
    async () => {
      const rawJson = await cedaFetch<unknown>(
        'POST',
        '/agmarknet/prices',
        payload
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data)
        ? unwrapped.data
        : Array.isArray(rawJson)
          ? rawJson
          : [];
      return rows as CedaPriceRow[];
    }
  );
  return { data: value, cached, cachedAt };
}

export async function getCedaQuantities(
  params: CedaSeriesQuery
): Promise<{ data: CedaQuantityRow[]; cached: boolean; cachedAt: string }> {
  const payload: Record<string, unknown> = {
    commodity_id: params.commodity_id,
    state_id: params.state_id,
    from_date: params.from_date,
    to_date: params.to_date,
  };
  if (params.district_id && params.district_id.length > 0) {
    payload.district_id = params.district_id;
  }
  if (params.market_id && params.market_id.length > 0) {
    payload.market_id = params.market_id;
  }
  const key = `ceda:quantities:${JSON.stringify(payload)}`;
  const { value, cached, cachedAt } = await withCache(
    key,
    TTL_DATA_MS,
    async () => {
      const rawJson = await cedaFetch<unknown>(
        'POST',
        '/agmarknet/quantities',
        payload
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data)
        ? unwrapped.data
        : Array.isArray(rawJson)
          ? rawJson
          : [];
      return rows as CedaQuantityRow[];
    }
  );
  return { data: value, cached, cachedAt };
}

// ---------------------------------------------------------------------------
// Smart ID Resolvers (Crop name, State, District -> official CEDA IDs)
// ---------------------------------------------------------------------------
const COMMODITY_SYNONYMS: Record<string, string[]> = {
  tomato: ['tomato', 'tamatar'],
  tomatoes: ['tomato'],
  'roma tomatoes': ['tomato'],
  onion: ['onion'],
  onions: ['onion'],
  'red onions': ['onion'],
  potato: ['potato'],
  potatoes: ['potato'],
  rice: ['rice', 'paddy(dhan)(common)', 'paddy'],
  'basmati rice': ['rice', 'paddy(dhan)(basmati)', 'basmati'],
  paddy: ['paddy(dhan)(common)', 'paddy', 'rice'],
  chilli: ['green chilli', 'dry chillies', 'chillies'],
  chillies: ['green chilli', 'dry chillies', 'chillies'],
  'green chillies': ['green chilli', 'chillies'],
  'red chillies': ['dry chillies', 'red chilli', 'chillies'],
  mango: ['mango', 'mango (raw-ripe)'],
  mangoes: ['mango', 'mango (raw-ripe)'],
  'alphonso mangoes': ['mango'],
  turmeric: ['turmeric'],
  cotton: ['cotton'],
  groundnut: ['groundnut'],
  maize: ['maize'],
  wheat: ['wheat'],
  banana: ['banana'],
  garlic: ['garlic'],
  ginger: ['ginger(green)', 'ginger(dry)', 'ginger'],
  brinjal: ['brinjal'],
  cabbage: ['cabbage'],
  cauliflower: ['cauliflower'],
  okra: ['bhindi(ladies finger)', 'bhindi'],
  bhindi: ['bhindi(ladies finger)', 'bhindi'],
  soybean: ['soyabean', 'soybean'],
  soyabean: ['soyabean', 'soybean'],
  chana: ['bengal gram(gram)(whole)', 'gram', 'bengal gram'],
  moong: ['green gram (moong)(whole)', 'moong'],
  toor: ['arhar (tur/red gram)(whole)', 'red gram', 'arhar'],
  coriander: ['coriander(leaves)', 'corriander seed', 'coriander'],
};

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function resolveCommodityByName(
  commodities: CedaCommodity[],
  query: string
): CedaCommodity | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const qNorm = norm(q);

  // 1. Exact case-insensitive match
  const exact = commodities.find((c) => norm(c.name) === qNorm);
  if (exact) return exact;

  // 2. Synonym map match
  const synCandidates = COMMODITY_SYNONYMS[q] ?? [];
  for (const syn of synCandidates) {
    const sNorm = norm(syn);
    const m =
      commodities.find((c) => norm(c.name) === sNorm) ||
      commodities.find((c) => norm(c.name).includes(sNorm));
    if (m) return m;
  }

  // 3. Contains / word match
  const startsWith = commodities.find((c) => norm(c.name).startsWith(qNorm));
  if (startsWith) return startsWith;

  const contains = commodities.find((c) => norm(c.name).includes(qNorm));
  if (contains) return contains;

  // 4. Individual significant word match (e.g. "Guntur Dry Chillies")
  const tokens = q
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z]/g, ''))
    .filter((t) => t.length >= 4);
  for (const token of tokens) {
    const synList = COMMODITY_SYNONYMS[token] ?? [token];
    for (const syn of synList) {
      const m =
        commodities.find((c) => norm(c.name) === norm(syn)) ||
        commodities.find((c) => norm(c.name).includes(norm(syn)));
      if (m) return m;
    }
  }

  return null;
}

const STATE_ABBR: Record<string, string> = {
  ap: 'andhra pradesh',
  'andhra': 'andhra pradesh',
  ts: 'telangana',
  tg: 'telangana',
  mh: 'maharashtra',
  ka: 'karnataka',
  tn: 'tamil nadu',
  mp: 'madhya pradesh',
  up: 'uttar pradesh',
  gj: 'gujarat',
  rj: 'rajasthan',
  pb: 'punjab',
  hr: 'haryana',
  wb: 'west bengal',
  kl: 'kerala',
  or: 'odisha',
};

export function resolveLocationIds(
  geographies: CedaState[],
  locationText: string
): { state: CedaState | null; district: CedaDistrict | null } {
  const raw = locationText.trim().toLowerCase();
  if (!raw) return { state: null, district: null };

  const parts = raw
    .split(/[,/|-]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  let matchedState: CedaState | null = null;
  let matchedDistrict: CedaDistrict | null = null;

  // Match state name or abbreviation
  for (const part of [...parts].reverse()) {
    const expanded = STATE_ABBR[part] ?? part;
    const found = geographies.find(
      (s) =>
        norm(s.state_name) === norm(expanded) ||
        norm(s.state_name).includes(norm(expanded))
    );
    if (found) {
      matchedState = found;
      break;
    }
  }

  // Match district inside matched state first, then across all states
  if (matchedState) {
    for (const part of parts) {
      const pNorm = norm(part);
      if (pNorm === norm(matchedState.state_name)) continue;
      const dist = matchedState.districts.find(
        (d) =>
          norm(d.district_name) === pNorm ||
          norm(d.district_name).includes(pNorm) ||
          pNorm.includes(norm(d.district_name))
      );
      if (dist) {
        matchedDistrict = dist;
        break;
      }
    }
  }

  if (!matchedDistrict) {
    for (const part of parts) {
      const pNorm = norm(part);
      if (pNorm.length < 3) continue;
      for (const s of geographies) {
        const dist = s.districts.find((d) => norm(d.district_name) === pNorm);
        if (dist) {
          matchedState = s;
          matchedDistrict = dist;
          break;
        }
      }
      if (matchedDistrict) break;
    }
  }

  // Prioritize substring district match inside AP/Telangana if still unmatched
  if (!matchedDistrict) {
    const focusStates = geographies.filter(
      (s) =>
        s.state_name.toLowerCase().includes('andhra') ||
        s.state_name.toLowerCase().includes('telangana')
    );
    for (const part of parts) {
      const pNorm = norm(part);
      if (pNorm.length < 4) continue;
      for (const s of focusStates) {
        const dist = s.districts.find((d) =>
          norm(d.district_name).includes(pNorm)
        );
        if (dist) {
          matchedState = s;
          matchedDistrict = dist;
          break;
        }
      }
      if (matchedDistrict) break;
    }
  }

  return { state: matchedState, district: matchedDistrict };
}

export function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// High-level lookup that automatically widens date window for periodic updates
// ---------------------------------------------------------------------------
export interface CedaLookupResult {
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
  series: Array<{
    date: string;
    min_price: number;
    max_price: number;
    modal_price: number;
    quantity: number | null;
    market_id: number;
    market_name?: string;
  }>;
  cached: boolean;
  cachedAt: string;
  attribution: string;
}

export const CEDA_ATTRIBUTION_TEXT =
  'Source: Centre for Economic Data & Analysis (CEDA), Ashoka University — Agmarknet (DMI, Ministry of Agriculture & Farmers Welfare, Government of India). Data is updated periodically, not in real time.';

export async function lookupCedaMarketSnapshot(input: {
  commodityId?: number;
  commodityName?: string;
  stateId?: number;
  districtId?: number;
  marketId?: number;
  locationText?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<CedaLookupResult | null> {
  const [{ commodities }, { geographies }] = await Promise.all([
    getCedaCommodities(),
    getCedaGeographies(),
  ]);

  const commodity =
    (input.commodityId
      ? commodities.find((c) => c.id === input.commodityId)
      : null) ??
    (input.commodityName
      ? resolveCommodityByName(commodities, input.commodityName)
      : null);

  if (!commodity) return null;

  let state: CedaState | null =
    typeof input.stateId === 'number' && input.stateId > 0
      ? geographies.find((s) => s.state_id === input.stateId) ?? null
      : null;
  let district: CedaDistrict | null =
    state && typeof input.districtId === 'number' && input.districtId > 0
      ? state.districts.find((d) => d.district_id === input.districtId) ?? null
      : null;

  if (!state && input.locationText) {
    const resolved = resolveLocationIds(geographies, input.locationText);
    state = resolved.state;
    district = resolved.district;
  }

  const effectiveStateId = state?.state_id ?? 0; // 0 = All India per official CEDA spec
  let markets: CedaMarket[] = [];
  let selectedMarket: CedaMarket | null = null;

  if (state && district) {
    try {
      const mResp = await getCedaMarkets({
        commodity_id: commodity.id,
        state_id: state.state_id,
        district_id: district.district_id,
        indicator: 'price',
      });
      markets = mResp.data;
      if (input.marketId) {
        selectedMarket =
          markets.find((m) => m.market_id === input.marketId) ?? null;
      }
    } catch {
      // Non-fatal: continue with district-level prices
    }
  }

  const marketNameMap = new Map<number, string>();
  for (const m of markets) marketNameMap.set(m.market_id, m.market_name);

  // Query a single 730-day window (2 calls max instead of 6–8) to respect CEDA rate limits
  // while still capturing periodically published observations reliably.
  const queryFrom = input.fromDate ?? isoDateDaysAgo(730);
  const queryTo = input.toDate ?? isoDateDaysAgo(0);
  let windowDaysUsed = input.fromDate && input.toDate ? 0 : 730;

  let priceRows: CedaPriceRow[] = [];
  let qtyRows: CedaQuantityRow[] = [];
  let cached = false;
  let cachedAt = new Date().toISOString();

  const queryPayload: CedaSeriesQuery = {
    commodity_id: commodity.id,
    state_id: effectiveStateId,
    district_id: district ? [district.district_id] : undefined,
    market_id:
      district && selectedMarket ? [selectedMarket.market_id] : undefined,
    from_date: queryFrom,
    to_date: queryTo,
  };

  try {
    const pResp = await getCedaPrices(queryPayload);
    priceRows = pResp.data;
    cached = pResp.cached;
    cachedAt = pResp.cachedAt;
  } catch (err) {
    if (err instanceof CedaApiError && (err.status === 401 || err.status === 429)) {
      throw err;
    }
  }

  // Fallback: if district had zero price rows, retry once at state level
  if (priceRows.length === 0 && district && state && !input.fromDate) {
    const stateQuery: CedaSeriesQuery = {
      commodity_id: commodity.id,
      state_id: state.state_id,
      from_date: queryFrom,
      to_date: queryTo,
    };
    try {
      const pResp = await getCedaPrices(stateQuery);
      if (pResp.data.length > 0) {
        priceRows = pResp.data;
        cached = pResp.cached;
        cachedAt = pResp.cachedAt;
        windowDaysUsed = 730;
        district = null;
        selectedMarket = null;
      }
    } catch (err) {
      if (err instanceof CedaApiError && (err.status === 401 || err.status === 429)) {
        throw err;
      }
    }
  }

  // Only request quantities when price data exists (saves half the API calls)
  if (priceRows.length > 0) {
    try {
      const qResp = await getCedaQuantities({
        commodity_id: commodity.id,
        state_id: effectiveStateId,
        district_id: district ? [district.district_id] : undefined,
        market_id:
          district && selectedMarket ? [selectedMarket.market_id] : undefined,
        from_date: queryFrom,
        to_date: queryTo,
      });
      qtyRows = qResp.data;
    } catch {
      // Quantities are optional enrichment; never fail price lookup
    }
  }

  const normDate = (d: string) => d.slice(0, 10);

  const qtyByKey = new Map<string, number>();
  for (const q of qtyRows) {
    if (!q || typeof q.date !== 'string') continue;
    const k = `${normDate(q.date)}:${q.market_id ?? 0}`;
    qtyByKey.set(k, (qtyByKey.get(k) ?? 0) + (Number(q.quantity) || 0));
  }

  const sortedPrices = [...priceRows]
    .filter(
      (r) =>
        r &&
        typeof r.date === 'string' &&
        (Number(r.min_price) > 0 ||
          Number(r.max_price) > 0 ||
          Number(r.modal_price) > 0)
    )
    .map((r) => ({ ...r, date: normDate(r.date) }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const latestDate = sortedPrices[0]?.date ?? null;
  const latestRows = latestDate
    ? sortedPrices.filter((r) => r.date === latestDate)
    : [];

  let summary: CedaLookupResult['summary'] = null;
  if (latestRows.length > 0) {
    const mins = latestRows.map((r) => Number(r.min_price)).filter((n) => n > 0);
    const maxs = latestRows.map((r) => Number(r.max_price)).filter((n) => n > 0);
    const modals = latestRows
      .map((r) => Number(r.modal_price))
      .filter((n) => n > 0);

    const minPrice = mins.length ? Math.min(...mins) : 0;
    const maxPrice = maxs.length ? Math.max(...maxs) : minPrice;
    const modalPrice = modals.length
      ? Math.round(modals.reduce((s, n) => s + n, 0) / modals.length)
      : Math.round((minPrice + maxPrice) / 2);

    const latestQtyRows = qtyRows.filter(
      (q) => typeof q?.date === 'string' && normDate(q.date) === latestDate
    );
    const totalQuantity =
      latestQtyRows.length > 0
        ? Math.round(
            latestQtyRows.reduce((s, q) => s + (Number(q.quantity) || 0), 0) *
              100
          ) / 100
        : null;

    summary = {
      minPrice: Math.round(minPrice),
      maxPrice: Math.round(maxPrice),
      modalPrice,
      recordCount: latestRows.length,
      totalQuantity,
    };
  }

  const series = sortedPrices.slice(0, 60).map((r) => ({
    date: r.date,
    min_price: Math.round(Number(r.min_price) || 0),
    max_price: Math.round(Number(r.max_price) || 0),
    modal_price: Math.round(Number(r.modal_price) || 0),
    quantity: qtyByKey.get(`${r.date}:${r.market_id ?? 0}`) ?? null,
    market_id: Number(r.market_id) || 0,
    market_name: marketNameMap.get(Number(r.market_id)),
  }));

  return {
    commodity,
    state,
    district,
    market: selectedMarket,
    latestDate,
    windowDaysUsed,
    summary,
    series,
    cached,
    cachedAt,
    attribution: CEDA_ATTRIBUTION_TEXT,
  };
}

// ---------------------------------------------------------------------------
// Safe Server-Side Health Check (NEVER returns API key, headers or raw URL)
// ---------------------------------------------------------------------------
export async function checkCedaHealth(): Promise<{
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
}> {
  const checkedAt = new Date().toISOString();
  const cfg = getCedaConfigStatus();

  if (!cfg.urlSet || !cfg.keySet) {
    return {
      connected: false,
      configured: false,
      status: 'not_configured',
      host: cfg.host,
      latencyMs: null,
      message:
        'CEDA secrets are not detected on the running server. Confirm MARKET_DATA_API_URL and MARKET_DATA_API_KEY in Settings > Secrets.',
      checkedAt,
    };
  }

  if (!cfg.urlValid) {
    return {
      connected: false,
      configured: true,
      status: 'invalid_url',
      host: null,
      latencyMs: null,
      message:
        'MARKET_DATA_API_URL must be a valid public HTTPS base URL (e.g. https://api.ceda.ashoka.edu.in/v1).',
      checkedAt,
    };
  }

  const start = Date.now();
  try {
    const [cResp, gResp] = await Promise.all([
      getCedaCommodities(),
      getCedaGeographies(),
    ]);
    const ap = gResp.geographies.find((s) =>
      s.state_name.toLowerCase().includes('andhra pradesh')
    );
    const ts = gResp.geographies.find((s) =>
      s.state_name.toLowerCase().includes('telangana')
    );
    return {
      connected: true,
      configured: true,
      status: 'ok',
      host: cfg.host,
      latencyMs: Date.now() - start,
      commodityCount: cResp.commodities.length,
      stateCount: gResp.geographies.length,
      andhraPradeshDistricts: ap?.districts.length ?? 0,
      telanganaDistricts: ts?.districts.length ?? 0,
      cached: cResp.cached && gResp.cached,
      ...(cResp.commodities.length === 0 || gResp.geographies.length === 0
        ? {
            diagnostics: {
              commodityShape: lastCommodityShape,
              commoditySampleKeys: lastCommoditySampleKeys,
              geographyShape: lastGeographyShape,
              geographySampleKeys: lastGeographySampleKeys,
            },
          }
        : {}),
      message: 'Connected to CEDA Agmarknet API successfully.',
      checkedAt,
    };
  } catch (err) {
    const status = err instanceof CedaApiError ? err.code : 'CEDA_ERROR';
    const message =
      err instanceof CedaApiError
        ? err.message
        : 'Unable to connect to CEDA Agmarknet API.';
    return {
      connected: false,
      configured: true,
      status,
      host: cfg.host,
      latencyMs: Date.now() - start,
      message,
      checkedAt,
    };
  }
}
