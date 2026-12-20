// server.ts
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// server/cedaClient.ts
var CedaApiError = class extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "CedaApiError";
    this.status = status;
    this.code = code;
  }
};
function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1" || h === "169.254.169.254" || h.endsWith(".local") || h.endsWith(".internal")) {
    return true;
  }
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}
function getCedaConfigStatus() {
  const rawUrl = process.env.MARKET_DATA_API_URL?.trim() ?? "";
  const rawKey = process.env.MARKET_DATA_API_KEY?.trim() ?? "";
  const urlSet = Boolean(rawUrl);
  const keySet = Boolean(rawKey);
  if (!urlSet) {
    return { urlSet: false, keySet, urlValid: false, host: null };
  }
  try {
    const parsed = new URL(rawUrl);
    const valid = parsed.protocol === "https:" && !isBlockedHost(parsed.hostname);
    return {
      urlSet,
      keySet,
      urlValid: valid,
      host: valid ? parsed.hostname : null
    };
  } catch {
    return { urlSet: true, keySet, urlValid: false, host: null };
  }
}
function resolveCedaBaseUrl() {
  const rawUrl = process.env.MARKET_DATA_API_URL?.trim() ?? "";
  if (!rawUrl) {
    throw new CedaApiError(
      "MARKET_DATA_API_URL is not configured in server secrets.",
      503,
      "CEDA_NOT_CONFIGURED"
    );
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new CedaApiError(
      "MARKET_DATA_API_URL is not a valid HTTPS URL.",
      503,
      "CEDA_INVALID_URL"
    );
  }
  if (parsed.protocol !== "https:" || isBlockedHost(parsed.hostname)) {
    throw new CedaApiError(
      "MARKET_DATA_API_URL must be a public HTTPS endpoint.",
      503,
      "CEDA_INVALID_URL"
    );
  }
  let cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath.endsWith("/documentation")) {
    cleanPath = cleanPath.slice(0, -"/documentation".length);
  }
  if (cleanPath.endsWith("/agmarknet")) {
    cleanPath = cleanPath.slice(0, -"/agmarknet".length);
  }
  cleanPath = cleanPath.replace(/\/+$/, "");
  if (!cleanPath && parsed.hostname.toLowerCase() === "api.ceda.ashoka.edu.in") {
    cleanPath = "/v1";
  }
  return `${parsed.origin}${cleanPath}`;
}
function resolveCedaApiKey() {
  const key = process.env.MARKET_DATA_API_KEY?.trim() ?? "";
  if (!key) {
    throw new CedaApiError(
      "MARKET_DATA_API_KEY is not configured in server secrets.",
      503,
      "CEDA_NOT_CONFIGURED"
    );
  }
  return key;
}
var cache = /* @__PURE__ */ new Map();
var inFlight = /* @__PURE__ */ new Map();
var TTL_STATIC_MS = 24 * 60 * 60 * 1e3;
var TTL_MARKETS_MS = 6 * 60 * 60 * 1e3;
var TTL_DATA_MS = 60 * 60 * 1e3;
async function withCache(key, ttlMs, loader, shouldCache) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    return { value: hit.value, cached: true, cachedAt: hit.cachedAt };
  }
  const existing = inFlight.get(key);
  if (existing) {
    const val = await existing;
    return {
      value: val,
      cached: true,
      cachedAt: new Date(now).toISOString()
    };
  }
  const promise = loader();
  inFlight.set(key, promise);
  try {
    const val = await promise;
    const cachedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (!shouldCache || shouldCache(val)) {
      cache.set(key, {
        value: val,
        expiresAt: Date.now() + ttlMs,
        cachedAt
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
async function cedaFetch(method, endpointPath, body, attempt = 0) {
  const baseUrl = resolveCedaBaseUrl();
  const apiKey = resolveCedaApiKey();
  const url = `${baseUrl}${endpointPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12e3);
  try {
    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`
    };
    if (method === "POST") {
      headers["Content-Type"] = "application/json";
    }
    const resp = await fetch(url, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body ?? {}) : void 0,
      signal: controller.signal
    });
    if (resp.status === 429) {
      if (attempt < 1) {
        const retryAfterSec = Number(resp.headers.get("retry-after")) || 2;
        const waitMs = Math.min(Math.max(retryAfterSec * 1e3, 1e3), 4e3);
        await new Promise((r) => setTimeout(r, waitMs));
        return cedaFetch(method, endpointPath, body, attempt + 1);
      }
      throw new CedaApiError(
        "CEDA API rate limit reached. Please wait a moment and retry.",
        429,
        "CEDA_RATE_LIMITED"
      );
    }
    if (resp.status === 401 || resp.status === 403) {
      throw new CedaApiError(
        "CEDA API authentication failed (check MARKET_DATA_API_KEY in Settings > Secrets).",
        401,
        "CEDA_UNAUTHORIZED"
      );
    }
    if (resp.status === 400) {
      let detail = "Invalid request parameters sent to CEDA API.";
      try {
        const errJson = await resp.json();
        if (typeof errJson?.message === "string") detail = errJson.message.slice(0, 180);
        else if (typeof errJson?.detail === "string") detail = errJson.detail.slice(0, 180);
        else if (typeof errJson?.error === "string") detail = errJson.error.slice(0, 180);
      } catch {
      }
      throw new CedaApiError(detail, 400, "CEDA_BAD_REQUEST");
    }
    if (!resp.ok) {
      throw new CedaApiError(
        `CEDA API responded with HTTP ${resp.status}.`,
        502,
        "CEDA_UPSTREAM_ERROR"
      );
    }
    return await resp.json();
  } catch (err) {
    if (err instanceof CedaApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new CedaApiError(
        "CEDA API request timed out. Please try again.",
        504,
        "CEDA_TIMEOUT"
      );
    }
    throw new CedaApiError(
      "Unable to reach the CEDA Agmarknet API right now.",
      502,
      "CEDA_NETWORK_ERROR"
    );
  } finally {
    clearTimeout(timer);
  }
}
var lastCommodityShape = [];
var lastGeographyShape = [];
var lastCommoditySampleKeys = [];
var lastGeographySampleKeys = [];
function unwrapOutput(json) {
  if (!json || typeof json !== "object") return {};
  const obj = json;
  if (obj.output && typeof obj.output === "object" && !Array.isArray(obj.output)) {
    return obj.output;
  }
  return obj;
}
async function getCedaCommodities() {
  const { value, cached, cachedAt } = await withCache(
    "ceda:commodities",
    TTL_STATIC_MS,
    async () => {
      const rawJson = await cedaFetch("GET", "/agmarknet/commodities");
      if (rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)) {
        lastCommodityShape = Object.keys(rawJson).slice(0, 10);
      } else {
        lastCommodityShape = [Array.isArray(rawJson) ? "array" : typeof rawJson];
      }
      const json = unwrapOutput(rawJson);
      const list = Array.isArray(json.commodities) ? json.commodities : Array.isArray(json.data) ? json.data : Array.isArray(rawJson) ? rawJson : [];
      if (list[0] && typeof list[0] === "object") {
        lastCommoditySampleKeys = Object.keys(list[0]).slice(0, 10);
      }
      return list.map((c) => {
        const id = c?.id ?? c?.commodity_id;
        const name = c?.name ?? c?.commodity_name;
        return {
          id: Number(id),
          name: typeof name === "string" ? name.trim() : ""
        };
      }).filter((c) => Number.isInteger(c.id) && c.id >= 0 && c.name.length > 0).sort((a, b) => a.name.localeCompare(b.name));
    },
    (items) => items.length > 0
  );
  return { commodities: value, cached, cachedAt };
}
async function getCedaGeographies() {
  const { value, cached, cachedAt } = await withCache(
    "ceda:geographies",
    TTL_STATIC_MS,
    async () => {
      const rawJson = await cedaFetch("GET", "/agmarknet/geographies");
      if (rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)) {
        lastGeographyShape = Object.keys(rawJson).slice(0, 10);
      } else {
        lastGeographyShape = [Array.isArray(rawJson) ? "array" : typeof rawJson];
      }
      const json = unwrapOutput(rawJson);
      const list = Array.isArray(json.geographies) ? json.geographies : Array.isArray(json.data) ? json.data : Array.isArray(rawJson) ? rawJson : [];
      if (list[0] && typeof list[0] === "object") {
        lastGeographySampleKeys = Object.keys(list[0]).slice(0, 10);
      }
      const stateMap = /* @__PURE__ */ new Map();
      for (const row of list) {
        if (!row || typeof row !== "object") continue;
        if (row.state_id !== void 0 && typeof row.state_name === "string" && Array.isArray(row.districts)) {
          const sid2 = Number(row.state_id);
          if (!Number.isInteger(sid2)) continue;
          const entry2 = stateMap.get(sid2) ?? {
            state_id: sid2,
            state_name: row.state_name.trim(),
            districtMap: /* @__PURE__ */ new Map()
          };
          for (const d of row.districts) {
            const did2 = Number(d?.district_id ?? d?.census_district_id);
            const dname2 = d?.district_name ?? d?.census_district_name;
            if (Number.isInteger(did2) && typeof dname2 === "string" && dname2.trim()) {
              entry2.districtMap.set(did2, dname2.trim());
            }
          }
          stateMap.set(sid2, entry2);
          continue;
        }
        const sid = Number(row.census_state_id ?? row.state_id);
        const sname = row.census_state_name ?? row.state_name;
        if (!Number.isInteger(sid) || typeof sname !== "string" || !sname.trim()) {
          continue;
        }
        const entry = stateMap.get(sid) ?? {
          state_id: sid,
          state_name: sname.trim(),
          districtMap: /* @__PURE__ */ new Map()
        };
        const did = Number(row.census_district_id ?? row.district_id);
        const dname = row.census_district_name ?? row.district_name;
        if (Number.isInteger(did) && did > 0 && typeof dname === "string" && dname.trim()) {
          entry.districtMap.set(did, dname.trim());
        }
        stateMap.set(sid, entry);
      }
      return Array.from(stateMap.values()).map((s) => ({
        state_id: s.state_id,
        state_name: s.state_name,
        districts: Array.from(s.districtMap.entries()).map(([district_id, district_name]) => ({
          district_id,
          district_name
        })).sort((a, b) => a.district_name.localeCompare(b.district_name))
      })).sort((a, b) => a.state_name.localeCompare(b.state_name));
    },
    (items) => items.length > 0
  );
  return { geographies: value, cached, cachedAt };
}
async function getCedaMarkets(params) {
  const key = `ceda:markets:${params.commodity_id}:${params.state_id}:${params.district_id}:${params.indicator}`;
  const { value, cached, cachedAt } = await withCache(
    key,
    TTL_MARKETS_MS,
    async () => {
      const rawJson = await cedaFetch(
        "POST",
        "/agmarknet/markets",
        {
          commodity_id: params.commodity_id,
          state_id: params.state_id,
          district_id: params.district_id,
          indicator: params.indicator
        }
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data) ? unwrapped.data : Array.isArray(rawJson) ? rawJson : [];
      return rows;
    }
  );
  return { data: value, cached, cachedAt };
}
async function getCedaPrices(params) {
  const payload = {
    commodity_id: params.commodity_id,
    state_id: params.state_id,
    from_date: params.from_date,
    to_date: params.to_date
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
      const rawJson = await cedaFetch(
        "POST",
        "/agmarknet/prices",
        payload
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data) ? unwrapped.data : Array.isArray(rawJson) ? rawJson : [];
      return rows;
    }
  );
  return { data: value, cached, cachedAt };
}
async function getCedaQuantities(params) {
  const payload = {
    commodity_id: params.commodity_id,
    state_id: params.state_id,
    from_date: params.from_date,
    to_date: params.to_date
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
      const rawJson = await cedaFetch(
        "POST",
        "/agmarknet/quantities",
        payload
      );
      const unwrapped = unwrapOutput(rawJson);
      const rows = Array.isArray(unwrapped.data) ? unwrapped.data : Array.isArray(rawJson) ? rawJson : [];
      return rows;
    }
  );
  return { data: value, cached, cachedAt };
}
var COMMODITY_SYNONYMS = {
  tomato: ["tomato", "tamatar"],
  tomatoes: ["tomato"],
  "roma tomatoes": ["tomato"],
  onion: ["onion"],
  onions: ["onion"],
  "red onions": ["onion"],
  potato: ["potato"],
  potatoes: ["potato"],
  rice: ["rice", "paddy(dhan)(common)", "paddy"],
  "basmati rice": ["rice", "paddy(dhan)(basmati)", "basmati"],
  paddy: ["paddy(dhan)(common)", "paddy", "rice"],
  chilli: ["green chilli", "dry chillies", "chillies"],
  chillies: ["green chilli", "dry chillies", "chillies"],
  "green chillies": ["green chilli", "chillies"],
  "red chillies": ["dry chillies", "red chilli", "chillies"],
  mango: ["mango", "mango (raw-ripe)"],
  mangoes: ["mango", "mango (raw-ripe)"],
  "alphonso mangoes": ["mango"],
  turmeric: ["turmeric"],
  cotton: ["cotton"],
  groundnut: ["groundnut"],
  maize: ["maize"],
  wheat: ["wheat"],
  banana: ["banana"],
  garlic: ["garlic"],
  ginger: ["ginger(green)", "ginger(dry)", "ginger"],
  brinjal: ["brinjal"],
  cabbage: ["cabbage"],
  cauliflower: ["cauliflower"],
  okra: ["bhindi(ladies finger)", "bhindi"],
  bhindi: ["bhindi(ladies finger)", "bhindi"],
  soybean: ["soyabean", "soybean"],
  soyabean: ["soyabean", "soybean"],
  chana: ["bengal gram(gram)(whole)", "gram", "bengal gram"],
  moong: ["green gram (moong)(whole)", "moong"],
  toor: ["arhar (tur/red gram)(whole)", "red gram", "arhar"],
  coriander: ["coriander(leaves)", "corriander seed", "coriander"]
};
function norm(s) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}
function resolveCommodityByName(commodities, query) {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const qNorm = norm(q);
  const exact = commodities.find((c) => norm(c.name) === qNorm);
  if (exact) return exact;
  const synCandidates = COMMODITY_SYNONYMS[q] ?? [];
  for (const syn of synCandidates) {
    const sNorm = norm(syn);
    const m = commodities.find((c) => norm(c.name) === sNorm) || commodities.find((c) => norm(c.name).includes(sNorm));
    if (m) return m;
  }
  const startsWith = commodities.find((c) => norm(c.name).startsWith(qNorm));
  if (startsWith) return startsWith;
  const contains = commodities.find((c) => norm(c.name).includes(qNorm));
  if (contains) return contains;
  const tokens = q.split(/\s+/).map((t) => t.replace(/[^a-z]/g, "")).filter((t) => t.length >= 4);
  for (const token of tokens) {
    const synList = COMMODITY_SYNONYMS[token] ?? [token];
    for (const syn of synList) {
      const m = commodities.find((c) => norm(c.name) === norm(syn)) || commodities.find((c) => norm(c.name).includes(norm(syn)));
      if (m) return m;
    }
  }
  return null;
}
var STATE_ABBR = {
  ap: "andhra pradesh",
  "andhra": "andhra pradesh",
  ts: "telangana",
  tg: "telangana",
  mh: "maharashtra",
  ka: "karnataka",
  tn: "tamil nadu",
  mp: "madhya pradesh",
  up: "uttar pradesh",
  gj: "gujarat",
  rj: "rajasthan",
  pb: "punjab",
  hr: "haryana",
  wb: "west bengal",
  kl: "kerala",
  or: "odisha"
};
function resolveLocationIds(geographies, locationText) {
  const raw = locationText.trim().toLowerCase();
  if (!raw) return { state: null, district: null };
  const parts = raw.split(/[,/|-]+/).map((p) => p.trim()).filter(Boolean);
  let matchedState = null;
  let matchedDistrict = null;
  for (const part of [...parts].reverse()) {
    const expanded = STATE_ABBR[part] ?? part;
    const found = geographies.find(
      (s) => norm(s.state_name) === norm(expanded) || norm(s.state_name).includes(norm(expanded))
    );
    if (found) {
      matchedState = found;
      break;
    }
  }
  if (matchedState) {
    for (const part of parts) {
      const pNorm = norm(part);
      if (pNorm === norm(matchedState.state_name)) continue;
      const dist = matchedState.districts.find(
        (d) => norm(d.district_name) === pNorm || norm(d.district_name).includes(pNorm) || pNorm.includes(norm(d.district_name))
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
  if (!matchedDistrict) {
    const focusStates = geographies.filter(
      (s) => s.state_name.toLowerCase().includes("andhra") || s.state_name.toLowerCase().includes("telangana")
    );
    for (const part of parts) {
      const pNorm = norm(part);
      if (pNorm.length < 4) continue;
      for (const s of focusStates) {
        const dist = s.districts.find(
          (d) => norm(d.district_name).includes(pNorm)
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
function isoDateDaysAgo(daysAgo) {
  const d = /* @__PURE__ */ new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}
var CEDA_ATTRIBUTION_TEXT = "Source: Centre for Economic Data & Analysis (CEDA), Ashoka University \u2014 Agmarknet (DMI, Ministry of Agriculture & Farmers Welfare, Government of India). Data is updated periodically, not in real time.";
async function lookupCedaMarketSnapshot(input) {
  const [{ commodities }, { geographies }] = await Promise.all([
    getCedaCommodities(),
    getCedaGeographies()
  ]);
  const commodity = (input.commodityId ? commodities.find((c) => c.id === input.commodityId) : null) ?? (input.commodityName ? resolveCommodityByName(commodities, input.commodityName) : null);
  if (!commodity) return null;
  let state = typeof input.stateId === "number" && input.stateId > 0 ? geographies.find((s) => s.state_id === input.stateId) ?? null : null;
  let district = state && typeof input.districtId === "number" && input.districtId > 0 ? state.districts.find((d) => d.district_id === input.districtId) ?? null : null;
  if (!state && input.locationText) {
    const resolved = resolveLocationIds(geographies, input.locationText);
    state = resolved.state;
    district = resolved.district;
  }
  const effectiveStateId = state?.state_id ?? 0;
  let markets = [];
  let selectedMarket = null;
  if (state && district) {
    try {
      const mResp = await getCedaMarkets({
        commodity_id: commodity.id,
        state_id: state.state_id,
        district_id: district.district_id,
        indicator: "price"
      });
      markets = mResp.data;
      if (input.marketId) {
        selectedMarket = markets.find((m) => m.market_id === input.marketId) ?? null;
      }
    } catch {
    }
  }
  const marketNameMap = /* @__PURE__ */ new Map();
  for (const m of markets) marketNameMap.set(m.market_id, m.market_name);
  const queryFrom = input.fromDate ?? isoDateDaysAgo(730);
  const queryTo = input.toDate ?? isoDateDaysAgo(0);
  let windowDaysUsed = input.fromDate && input.toDate ? 0 : 730;
  let priceRows = [];
  let qtyRows = [];
  let cached = false;
  let cachedAt = (/* @__PURE__ */ new Date()).toISOString();
  const queryPayload = {
    commodity_id: commodity.id,
    state_id: effectiveStateId,
    district_id: district ? [district.district_id] : void 0,
    market_id: district && selectedMarket ? [selectedMarket.market_id] : void 0,
    from_date: queryFrom,
    to_date: queryTo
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
  if (priceRows.length === 0 && district && state && !input.fromDate) {
    const stateQuery = {
      commodity_id: commodity.id,
      state_id: state.state_id,
      from_date: queryFrom,
      to_date: queryTo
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
  if (priceRows.length > 0) {
    try {
      const qResp = await getCedaQuantities({
        commodity_id: commodity.id,
        state_id: effectiveStateId,
        district_id: district ? [district.district_id] : void 0,
        market_id: district && selectedMarket ? [selectedMarket.market_id] : void 0,
        from_date: queryFrom,
        to_date: queryTo
      });
      qtyRows = qResp.data;
    } catch {
    }
  }
  const normDate = (d) => d.slice(0, 10);
  const qtyByKey = /* @__PURE__ */ new Map();
  for (const q of qtyRows) {
    if (!q || typeof q.date !== "string") continue;
    const k = `${normDate(q.date)}:${q.market_id ?? 0}`;
    qtyByKey.set(k, (qtyByKey.get(k) ?? 0) + (Number(q.quantity) || 0));
  }
  const sortedPrices = [...priceRows].filter(
    (r) => r && typeof r.date === "string" && (Number(r.min_price) > 0 || Number(r.max_price) > 0 || Number(r.modal_price) > 0)
  ).map((r) => ({ ...r, date: normDate(r.date) })).sort((a, b) => b.date.localeCompare(a.date));
  const latestDate = sortedPrices[0]?.date ?? null;
  const latestRows = latestDate ? sortedPrices.filter((r) => r.date === latestDate) : [];
  let summary = null;
  if (latestRows.length > 0) {
    const mins = latestRows.map((r) => Number(r.min_price)).filter((n) => n > 0);
    const maxs = latestRows.map((r) => Number(r.max_price)).filter((n) => n > 0);
    const modals = latestRows.map((r) => Number(r.modal_price)).filter((n) => n > 0);
    const minPrice = mins.length ? Math.min(...mins) : 0;
    const maxPrice = maxs.length ? Math.max(...maxs) : minPrice;
    const modalPrice = modals.length ? Math.round(modals.reduce((s, n) => s + n, 0) / modals.length) : Math.round((minPrice + maxPrice) / 2);
    const latestQtyRows = qtyRows.filter(
      (q) => typeof q?.date === "string" && normDate(q.date) === latestDate
    );
    const totalQuantity = latestQtyRows.length > 0 ? Math.round(
      latestQtyRows.reduce((s, q) => s + (Number(q.quantity) || 0), 0) * 100
    ) / 100 : null;
    summary = {
      minPrice: Math.round(minPrice),
      maxPrice: Math.round(maxPrice),
      modalPrice,
      recordCount: latestRows.length,
      totalQuantity
    };
  }
  const series = sortedPrices.slice(0, 60).map((r) => ({
    date: r.date,
    min_price: Math.round(Number(r.min_price) || 0),
    max_price: Math.round(Number(r.max_price) || 0),
    modal_price: Math.round(Number(r.modal_price) || 0),
    quantity: qtyByKey.get(`${r.date}:${r.market_id ?? 0}`) ?? null,
    market_id: Number(r.market_id) || 0,
    market_name: marketNameMap.get(Number(r.market_id))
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
    attribution: CEDA_ATTRIBUTION_TEXT
  };
}
async function checkCedaHealth() {
  const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
  const cfg = getCedaConfigStatus();
  if (!cfg.urlSet || !cfg.keySet) {
    return {
      connected: false,
      configured: false,
      status: "not_configured",
      host: cfg.host,
      latencyMs: null,
      message: "CEDA secrets are not detected on the running server. Confirm MARKET_DATA_API_URL and MARKET_DATA_API_KEY in Settings > Secrets.",
      checkedAt
    };
  }
  if (!cfg.urlValid) {
    return {
      connected: false,
      configured: true,
      status: "invalid_url",
      host: null,
      latencyMs: null,
      message: "MARKET_DATA_API_URL must be a valid public HTTPS base URL (e.g. https://api.ceda.ashoka.edu.in/v1).",
      checkedAt
    };
  }
  const start = Date.now();
  try {
    const [cResp, gResp] = await Promise.all([
      getCedaCommodities(),
      getCedaGeographies()
    ]);
    const ap = gResp.geographies.find(
      (s) => s.state_name.toLowerCase().includes("andhra pradesh")
    );
    const ts = gResp.geographies.find(
      (s) => s.state_name.toLowerCase().includes("telangana")
    );
    return {
      connected: true,
      configured: true,
      status: "ok",
      host: cfg.host,
      latencyMs: Date.now() - start,
      commodityCount: cResp.commodities.length,
      stateCount: gResp.geographies.length,
      andhraPradeshDistricts: ap?.districts.length ?? 0,
      telanganaDistricts: ts?.districts.length ?? 0,
      cached: cResp.cached && gResp.cached,
      ...cResp.commodities.length === 0 || gResp.geographies.length === 0 ? {
        diagnostics: {
          commodityShape: lastCommodityShape,
          commoditySampleKeys: lastCommoditySampleKeys,
          geographyShape: lastGeographyShape,
          geographySampleKeys: lastGeographySampleKeys
        }
      } : {},
      message: "Connected to CEDA Agmarknet API successfully.",
      checkedAt
    };
  } catch (err) {
    const status = err instanceof CedaApiError ? err.code : "CEDA_ERROR";
    const message = err instanceof CedaApiError ? err.message : "Unable to connect to CEDA Agmarknet API.";
    return {
      connected: false,
      configured: true,
      status,
      host: cfg.host,
      latencyMs: Date.now() - start,
      message,
      checkedAt
    };
  }
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var MODEL_NAME = "gemini-helium";
var isProd = process.env.NODE_ENV === "production";
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
var rateBuckets = /* @__PURE__ */ new Map();
var RATE_WINDOW_MS = 6e4;
var RATE_MAX_REQUESTS = 25;
function aiRateLimit(req, res, next) {
  const ip = (typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0]?.trim() : void 0) || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const hits = (rateBuckets.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (hits.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: "Too many AI requests right now. Please wait a minute and try again.",
      code: "RATE_LIMITED"
    });
    return;
  }
  hits.push(now);
  rateBuckets.set(ip, hits);
  if (rateBuckets.size > 5e3) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((t) => now - t >= RATE_WINDOW_MS)) {
        rateBuckets.delete(k);
      }
    }
  }
  next();
}
function cleanText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}
function cleanPositiveNumber(raw, fallback, max) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}
function parseJsonSafe(text) {
  if (!text) return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const stripped = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      return JSON.parse(stripped);
    } catch {
      return null;
    }
  }
}
function mapGeminiError(err) {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const upper = msg.toUpperCase();
  if (upper.includes("API_KEY_INVALID") || upper.includes("PERMISSION_DENIED") || upper.includes("401") || upper.includes("403")) {
    return {
      status: 502,
      code: "API_KEY_INVALID",
      message: "The AI service rejected the configured credentials. Please check GEMINI_API_KEY in Settings > Secrets."
    };
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message: "AI request quota has been reached for now. Please try again shortly."
    };
  }
  if (upper.includes("DEADLINE") || upper.includes("TIMEOUT") || upper.includes("ABORT")) {
    return {
      status: 504,
      code: "AI_TIMEOUT",
      message: "The AI assistant took too long to respond. Please retry."
    };
  }
  return {
    status: 502,
    code: "AI_UNAVAILABLE",
    message: "The AI service is temporarily unavailable. Please try again in a moment."
  };
}
var marketRateBuckets = /* @__PURE__ */ new Map();
var MARKET_RATE_MAX = 60;
function marketRateLimit(req, res, next) {
  const ip = (typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0]?.trim() : void 0) || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const hits = (marketRateBuckets.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (hits.length >= MARKET_RATE_MAX) {
    res.status(429).json({
      error: "Too many market data requests. Please pause briefly and try again.",
      code: "RATE_LIMITED"
    });
    return;
  }
  hits.push(now);
  marketRateBuckets.set(ip, hits);
  if (marketRateBuckets.size > 5e3) {
    for (const [k, v] of marketRateBuckets.entries()) {
      if (v.every((t) => now - t >= RATE_WINDOW_MS)) {
        marketRateBuckets.delete(k);
      }
    }
  }
  next();
}
function isValidIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}
function cleanIntArray(raw, maxLen = 25) {
  if (!Array.isArray(raw)) return void 0;
  const nums = raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0).slice(0, maxLen);
  return nums.length > 0 ? nums : void 0;
}
function handleMarketError(res, err) {
  if (err instanceof CedaApiError) {
    res.status(err.status).json({
      code: err.code,
      error: err.message
    });
    return;
  }
  res.status(502).json({
    code: "CEDA_ERROR",
    error: "Unable to fetch market data from CEDA Agmarknet right now."
  });
}
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "150kb" }));
app.get("/api/ai/status", (_req, res) => {
  const cedaCfg = getCedaConfigStatus();
  const cedaReady = cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid;
  res.json({
    aiConfigured: Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY"
    ),
    marketDataConfigured: cedaReady,
    cedaConfigured: cedaReady,
    model: MODEL_NAME
  });
});
app.get("/api/market/health", marketRateLimit, async (_req, res) => {
  const health = await checkCedaHealth();
  res.json(health);
});
app.get("/api/market/commodities", marketRateLimit, async (_req, res) => {
  try {
    const result = await getCedaCommodities();
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.get("/api/market/geographies", marketRateLimit, async (_req, res) => {
  try {
    const result = await getCedaGeographies();
    const focusStates = result.geographies.filter((s) => {
      const lower = s.state_name.toLowerCase();
      return lower.includes("andhra pradesh") || lower.includes("telangana");
    });
    res.json({
      ...result,
      focusStates,
      attribution: CEDA_ATTRIBUTION_TEXT
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.post("/api/market/markets", marketRateLimit, async (req, res) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id);
  const district_id = Number(req.body?.district_id);
  const indicator = req.body?.indicator === "quantity" ? "quantity" : "price";
  if (!Number.isInteger(commodity_id) || commodity_id <= 0 || !Number.isInteger(state_id) || state_id <= 0 || !Number.isInteger(district_id) || district_id <= 0) {
    res.status(400).json({
      error: "Valid integer commodity_id, state_id, and district_id are required."
    });
    return;
  }
  try {
    const result = await getCedaMarkets({
      commodity_id,
      state_id,
      district_id,
      indicator
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.post("/api/market/prices", marketRateLimit, async (req, res) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id ?? 0);
  const from_date = isValidIsoDate(req.body?.from_date) ? req.body.from_date.trim() : "";
  const to_date = isValidIsoDate(req.body?.to_date) ? req.body.to_date.trim() : "";
  if (!Number.isInteger(commodity_id) || commodity_id <= 0 || !Number.isInteger(state_id) || state_id < 0 || !from_date || !to_date) {
    res.status(400).json({
      error: "Valid commodity_id, state_id (0 for All India), from_date, and to_date (YYYY-MM-DD) are required."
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
      to_date
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.post("/api/market/quantities", marketRateLimit, async (req, res) => {
  const commodity_id = Number(req.body?.commodity_id);
  const state_id = Number(req.body?.state_id ?? 0);
  const from_date = isValidIsoDate(req.body?.from_date) ? req.body.from_date.trim() : "";
  const to_date = isValidIsoDate(req.body?.to_date) ? req.body.to_date.trim() : "";
  if (!Number.isInteger(commodity_id) || commodity_id <= 0 || !Number.isInteger(state_id) || state_id < 0 || !from_date || !to_date) {
    res.status(400).json({
      error: "Valid commodity_id, state_id (0 for All India), from_date, and to_date (YYYY-MM-DD) are required."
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
      to_date
    });
    res.json({
      ...result,
      attribution: CEDA_ATTRIBUTION_TEXT
    });
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.post("/api/market/lookup", marketRateLimit, async (req, res) => {
  const commodityId = req.body?.commodityId && Number.isInteger(Number(req.body.commodityId)) ? Number(req.body.commodityId) : void 0;
  const commodityName = cleanText(req.body?.commodityName, 80) || void 0;
  const stateId = req.body?.stateId !== void 0 && Number.isInteger(Number(req.body.stateId)) ? Number(req.body.stateId) : void 0;
  const districtId = req.body?.districtId && Number.isInteger(Number(req.body.districtId)) ? Number(req.body.districtId) : void 0;
  const marketId = req.body?.marketId && Number.isInteger(Number(req.body.marketId)) ? Number(req.body.marketId) : void 0;
  const locationText = cleanText(req.body?.locationText, 120) || void 0;
  const fromDate = isValidIsoDate(req.body?.fromDate) ? req.body.fromDate.trim() : void 0;
  const toDate = isValidIsoDate(req.body?.toDate) ? req.body.toDate.trim() : void 0;
  if (!commodityId && !commodityName) {
    res.status(400).json({
      error: "Provide commodityId or commodityName to look up market prices."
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
      toDate
    });
    if (!snapshot) {
      res.status(404).json({
        code: "COMMODITY_NOT_FOUND",
        error: "No matching CEDA commodity was found for that crop name."
      });
      return;
    }
    res.json(snapshot);
  } catch (err) {
    handleMarketError(res, err);
  }
});
app.post(
  "/api/ai/price-assistant",
  aiRateLimit,
  async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: "AI_NOT_CONFIGURED",
        error: "Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets."
      });
      return;
    }
    const cropName = cleanText(req.body?.cropName, 80);
    const location = cleanText(req.body?.location, 120);
    const gradeRaw = cleanText(req.body?.grade, 20).toUpperCase();
    const grade = ["A", "B", "C", "A+"].includes(gradeRaw) ? gradeRaw : "A";
    const quantityQuintals = cleanPositiveNumber(
      req.body?.quantityQuintals,
      10,
      5e4
    );
    const language = req.body?.language === "te" ? "te" : "en";
    if (cropName.length < 2) {
      res.status(400).json({ error: "Please enter a valid crop name." });
      return;
    }
    if (location.length < 2) {
      res.status(400).json({ error: "Please enter a village or district." });
      return;
    }
    const cedaCfg = getCedaConfigStatus();
    let cedaSnapshot = null;
    let fallbackReason = null;
    if (cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid) {
      try {
        cedaSnapshot = await lookupCedaMarketSnapshot({
          commodityName: cropName,
          locationText: location
        });
        if (!cedaSnapshot) {
          fallbackReason = `No exact CEDA Agmarknet commodity match found for "${cropName}". Showing AI-generated estimate.`;
        } else if (!cedaSnapshot.summary || !cedaSnapshot.latestDate) {
          fallbackReason = `CEDA Agmarknet returned no recent observations for ${cedaSnapshot.commodity.name} in this region. Showing AI-generated estimate.`;
        }
      } catch (err) {
        fallbackReason = err instanceof CedaApiError ? `CEDA API unavailable (${err.message}). Showing AI-generated estimate as fallback.` : "CEDA Agmarknet API could not be reached. Showing AI-generated estimate as fallback.";
      }
    } else {
      fallbackReason = "CEDA API secrets (MARKET_DATA_API_URL / MARKET_DATA_API_KEY) are not active on this server. Showing AI-generated estimate as fallback.";
    }
    const hasVerifiedCeda = Boolean(
      cedaSnapshot && cedaSnapshot.summary && cedaSnapshot.latestDate
    );
    const langDirective = language === "te" ? "Write ALL text fields (marketTrendExplanation, pricingConsiderations, simpleExplanation, confidenceNote) in natural, simple Telugu (\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41) suitable for Indian farmers. Keep Indian currency numbers clear (e.g., \u20B92,400)." : "Write ALL text fields in clear, warm, simple English suitable for Indian farmers and retailers.";
    const sourceContext = hasVerifiedCeda ? `PERIODIC GOVERNMENT MARKET DATA FROM CEDA AGMARKNET (Centre for Economic Data & Analysis, Ashoka University):
- Commodity: ${cedaSnapshot.commodity.name}
- Region: ${[cedaSnapshot.market?.market_name, cedaSnapshot.district?.district_name, cedaSnapshot.state?.state_name ?? "All India"].filter(Boolean).join(", ")}
- Latest observation date: ${cedaSnapshot.latestDate} (search window: last ${cedaSnapshot.windowDaysUsed} days; updated periodically, NOT real-time)
- Minimum price: \u20B9${cedaSnapshot.summary.minPrice}/quintal
- Modal price: \u20B9${cedaSnapshot.summary.modalPrice}/quintal
- Maximum price: \u20B9${cedaSnapshot.summary.maxPrice}/quintal
- Market records on latest date: ${cedaSnapshot.summary.recordCount}
- Total reported arrival quantity: ${cedaSnapshot.summary.totalQuantity !== null ? `${cedaSnapshot.summary.totalQuantity} (reported units)` : "Not reported"}
Ground your price range carefully in these actual CEDA Agmarknet figures. Always mention the observation date (${cedaSnapshot.latestDate}) and remind the user that CEDA data is updated periodically, not in real time.` : `NO LIVE OR VERIFIED MARKET DATA WAS RETURNED (${fallbackReason}).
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
- Current month/season: ${(/* @__PURE__ */ new Date()).toLocaleString("en-IN", { month: "long", year: "numeric" })}

Return valid JSON matching the requested schema. Ensure minPricePerQuintal <= suggestedPricePerQuintal <= maxPricePerQuintal, and all three are realistic positive INR values per quintal for Indian agriculture.`;
    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              minPricePerQuintal: {
                type: "number",
                description: "Lower end of reference price range in INR per quintal."
              },
              maxPricePerQuintal: {
                type: "number",
                description: "Upper end of reference price range in INR per quintal."
              },
              suggestedPricePerQuintal: {
                type: "number",
                description: "Balanced suggested starting price in INR per quintal."
              },
              trendDirection: {
                type: "string",
                enum: ["rising", "stable", "softening", "seasonal_volatile"]
              },
              marketTrendExplanation: {
                type: "string",
                description: "2-3 sentence explanation of regional/seasonal market dynamics."
              },
              pricingConsiderations: {
                type: "array",
                items: { type: "string" },
                description: "4 concise practical pricing tips (grade, transport, moisture, bulk negotiation)."
              },
              simpleExplanation: {
                type: "string",
                description: "Plain-language 2 sentence takeaway anyone can read quickly."
              },
              confidenceNote: {
                type: "string",
                description: "Honest note about estimate basis and why verifying local mandi rates matters."
              }
            },
            required: [
              "minPricePerQuintal",
              "maxPricePerQuintal",
              "suggestedPricePerQuintal",
              "trendDirection",
              "marketTrendExplanation",
              "pricingConsiderations",
              "simpleExplanation",
              "confidenceNote"
            ]
          }
        }
      });
      const parsed = parseJsonSafe(interaction.output_text);
      if (!parsed || !Number.isFinite(parsed.minPricePerQuintal) || !Number.isFinite(parsed.maxPricePerQuintal) || !Number.isFinite(parsed.suggestedPricePerQuintal)) {
        res.status(502).json({
          code: "INVALID_AI_RESPONSE",
          error: "The AI returned an unexpected response format. Please try again."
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
        pricePerKgRange: `\u20B9${(minQ / 100).toFixed(1)} \u2013 \u20B9${(maxQ / 100).toFixed(1)} / kg`,
        estimatedLotValueMin: Math.round(minQ * quantityQuintals),
        estimatedLotValueMax: Math.round(maxQ * quantityQuintals),
        trendDirection: parsed.trendDirection || "stable",
        marketTrendExplanation: cleanText(parsed.marketTrendExplanation, 600),
        pricingConsiderations: Array.isArray(parsed.pricingConsiderations) ? parsed.pricingConsiderations.slice(0, 6).map((s) => cleanText(s, 220)).filter(Boolean) : [],
        simpleExplanation: cleanText(parsed.simpleExplanation, 500),
        confidenceNote: cleanText(parsed.confidenceNote, 360),
        dataSource: hasVerifiedCeda ? "ceda_agmarknet" : "ai_estimate",
        verified: hasVerifiedCeda,
        fallbackReason: hasVerifiedCeda ? null : fallbackReason,
        cedaSnapshot: hasVerifiedCeda ? {
          commodity: cedaSnapshot.commodity,
          state: cedaSnapshot.state?.state_name ?? "All India",
          district: cedaSnapshot.district?.district_name ?? null,
          market: cedaSnapshot.market?.market_name ?? null,
          latestDate: cedaSnapshot.latestDate,
          windowDaysUsed: cedaSnapshot.windowDaysUsed,
          minPrice: cedaSnapshot.summary.minPrice,
          modalPrice: cedaSnapshot.summary.modalPrice,
          maxPrice: cedaSnapshot.summary.maxPrice,
          recordCount: cedaSnapshot.summary.recordCount,
          totalQuantity: cedaSnapshot.summary.totalQuantity,
          cached: cedaSnapshot.cached,
          attribution: CEDA_ATTRIBUTION_TEXT
        } : null,
        sourceLabel: hasVerifiedCeda ? language === "te" ? `CEDA Agmarknet \u0C21\u0C47\u0C1F\u0C3E (${cedaSnapshot.latestDate} \u0C28\u0C3E\u0C1F\u0C3F\u0C26\u0C3F \xB7 \u0C15\u0C3E\u0C32\u0C3E\u0C28\u0C41\u0C17\u0C41\u0C23 \u0C05\u0C2A\u0C4D\u200C\u0C21\u0C47\u0C1F\u0C4D)` : `CEDA Agmarknet Data (${cedaSnapshot.latestDate} \xB7 Periodically Updated)` : language === "te" ? "AI \u0C05\u0C02\u0C1A\u0C28\u0C3E \u0C2E\u0C3E\u0C24\u0C4D\u0C30\u0C2E\u0C47 (\u0C2B\u0C3E\u0C32\u0C4D\u200C\u0C2C\u0C4D\u0C2F\u0C3E\u0C15\u0C4D) \u2014 \u0C27\u0C43\u0C35\u0C40\u0C15\u0C30\u0C3F\u0C02\u0C1A\u0C2C\u0C21\u0C3F\u0C28 \u0C32\u0C48\u0C35\u0C4D \u0C2E\u0C3E\u0C30\u0C4D\u0C15\u0C46\u0C1F\u0C4D \u0C27\u0C30 \u0C15\u0C3E\u0C26\u0C41" : "AI-Generated Estimate (Fallback) \u2014 Not a Verified Market Price",
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  }
);
app.post(
  "/api/ai/recommendations",
  aiRateLimit,
  async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: "AI_NOT_CONFIGURED",
        error: "Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets."
      });
      return;
    }
    const prefs = req.body?.preferences ?? {};
    const cropCategory = cleanText(prefs.cropCategory, 50) || "All";
    const location = cleanText(prefs.location, 100);
    const maxBudget = Number(prefs.maxBudgetPerQuintal) > 0 ? Math.min(Number(prefs.maxBudgetPerQuintal), 1e6) : null;
    const minQuantity = Number(prefs.minQuantityQuintals) > 0 ? Math.min(Number(prefs.minQuantityQuintals), 5e4) : null;
    const qualityGrade = cleanText(prefs.qualityGrade, 20) || "All";
    const notes = cleanText(prefs.notes, 350);
    const language = req.body?.language === "te" ? "te" : "en";
    const rawListings = Array.isArray(req.body?.listings) ? req.body.listings : [];
    const candidates = rawListings.slice(0, 40).map((item) => ({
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
      source: item?.source === "live" ? "live" : "demo"
    })).filter((c) => c.id && c.name);
    if (candidates.length === 0) {
      res.status(400).json({
        error: "No crop listings were provided to match against."
      });
      return;
    }
    const priceComparisons = {};
    const cedaCfg = getCedaConfigStatus();
    if (cedaCfg.urlSet && cedaCfg.keySet && cedaCfg.urlValid) {
      const uniqueLookups = /* @__PURE__ */ new Map();
      for (const c of candidates) {
        const key = `${c.name.toLowerCase()}||${c.state.toLowerCase()}`;
        const existing = uniqueLookups.get(key);
        if (existing) {
          existing.listingIds.push(c.id);
        } else if (uniqueLookups.size < 6) {
          uniqueLookups.set(key, {
            cropName: c.name,
            locationText: `${c.district}, ${c.state}`.trim(),
            listingIds: [c.id]
          });
        }
      }
      const settled = await Promise.allSettled(
        Array.from(uniqueLookups.values()).map(async (group) => ({
          group,
          snap: await lookupCedaMarketSnapshot({
            commodityName: group.cropName,
            locationText: group.locationText
          })
        }))
      );
      for (const entry of settled) {
        if (entry.status !== "fulfilled") continue;
        const { group, snap } = entry.value;
        if (!snap?.summary || !snap.latestDate || snap.summary.modalPrice <= 0) {
          continue;
        }
        const marketLabel = [
          snap.market?.market_name,
          snap.district?.district_name,
          snap.state?.state_name ?? "All India"
        ].filter(Boolean).join(", ");
        for (const id of group.listingIds) {
          const listing = candidates.find((c) => c.id === id);
          if (!listing || listing.pricePerQuintal <= 0) continue;
          const diffPct = Math.round(
            (listing.pricePerQuintal - snap.summary.modalPrice) / snap.summary.modalPrice * 100
          );
          priceComparisons[id] = {
            modalPrice: snap.summary.modalPrice,
            minPrice: snap.summary.minPrice,
            maxPrice: snap.summary.maxPrice,
            latestDate: snap.latestDate,
            diffPct,
            marketLabel,
            commodityName: snap.commodity.name
          };
        }
      }
    }
    const validIds = new Set(candidates.map((c) => c.id));
    const langDirective = language === "te" ? "Write summary, reason, budgetNote, and buyingTip in clear Telugu (\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41). Keep listingId strictly identical to the provided IDs." : "Write summary, reason, budgetNote, and buyingTip in clear, helpful English.";
    const systemInstruction = `You are Farm2Connect's Smart Procurement Advisor for Indian retailers, restaurants, and bulk buyers.
You ONLY recommend listings from the candidate JSON array provided. NEVER invent new listing IDs.
Rank up to 5 best-matching crop listings based on category, location proximity/region, budget per quintal, minimum quantity, quality grade, value vs CEDA modal price (when provided), and buyer notes. Prioritize live listings slightly when fit is similar.
Never describe CEDA benchmark prices as real-time \u2014 they are periodically updated Agmarknet observations.
${langDirective}`;
    const hasBenchmarks = Object.keys(priceComparisons).length > 0;
    const prompt = `BUYER PREFERENCES:
- Category: ${cropCategory}
- Preferred location/region: ${location || "Any Indian region"}
- Max budget per quintal (INR): ${maxBudget ?? "Flexible"}
- Min quantity needed (quintals): ${minQuantity ?? "Any"}
- Quality grade preference: ${qualityGrade}
- Extra requirements: ${notes || "None"}

CANDIDATE LISTINGS:
${JSON.stringify(candidates)}
${hasBenchmarks ? `
CEDA AGMARKNET PERIODIC PRICE BENCHMARKS (keyed by listingId):
${JSON.stringify(priceComparisons)}
` : ""}
Return JSON with a short summary, up to 5 ranked recommendations (exact listingId, matchScore 0-100, concise reason, budgetNote), and one practical buyingTip.`;
    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              recommendations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    listingId: { type: "string" },
                    matchScore: { type: "number" },
                    reason: { type: "string" },
                    budgetNote: { type: "string" }
                  },
                  required: ["listingId", "matchScore", "reason", "budgetNote"]
                }
              },
              buyingTip: { type: "string" }
            },
            required: ["summary", "recommendations", "buyingTip"]
          }
        }
      });
      const parsed = parseJsonSafe(interaction.output_text);
      if (!parsed || !Array.isArray(parsed.recommendations)) {
        res.status(502).json({
          code: "INVALID_AI_RESPONSE",
          error: "Could not interpret AI recommendations. Please try again."
        });
        return;
      }
      const seen = /* @__PURE__ */ new Set();
      const filtered = parsed.recommendations.filter((r) => r && validIds.has(r.listingId) && !seen.has(r.listingId)).map((r) => {
        seen.add(r.listingId);
        return {
          listingId: r.listingId,
          matchScore: Math.max(0, Math.min(100, Math.round(Number(r.matchScore) || 70))),
          reason: cleanText(r.reason, 280),
          budgetNote: cleanText(r.budgetNote, 180)
        };
      }).slice(0, 5);
      res.json({
        summary: cleanText(parsed.summary, 400),
        recommendations: filtered,
        buyingTip: cleanText(parsed.buyingTip, 320),
        priceComparisons,
        cedaAttribution: hasBenchmarks ? CEDA_ATTRIBUTION_TEXT : null,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  }
);
app.post("/api/ai/chat", aiRateLimit, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      code: "AI_NOT_CONFIGURED",
      error: "Gemini AI is not configured on the server yet. Please add GEMINI_API_KEY in Settings > Secrets."
    });
    return;
  }
  const message = cleanText(req.body?.message, 1500);
  if (!message) {
    res.status(400).json({ error: "Please type a question to send." });
    return;
  }
  const languagePref = req.body?.language === "te" ? "te" : req.body?.language === "en" ? "en" : "auto";
  const userRole = cleanText(req.body?.userRole, 30);
  const contextSummary = cleanText(req.body?.contextSummary, 400);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const history = rawHistory.slice(-14).map((h) => ({
    role: h?.role === "assistant" ? "assistant" : "user",
    text: cleanText(h?.text, 1e3)
  })).filter((h) => Boolean(h.text));
  const langRule = languagePref === "te" ? "Always respond in natural, easy-to-read Telugu (\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41) using Telugu script, and write suggestedFollowUps in Telugu." : languagePref === "en" ? "Respond in clear, friendly English (unless the user explicitly asks for Telugu), and write suggestedFollowUps in English." : "Detect the language of the user message. If the user writes in Telugu (Telugu script or Romanized Telugu), reply fluently in Telugu script. Otherwise reply in clear, friendly English. Match suggestedFollowUps to the same language.";
  const systemInstruction = `You are the Farm2Connect AI Agricultural Assistant \u2014 a warm, trustworthy guide for Indian farmers, retailers, restaurants, and bulk buyers.

About Farm2Connect:
- Farmers list harvests (crop name, category, Grade A/B/C, quantity in quintals, asking price in \u20B9/quintal, village/district, photos) from the Farmer Dashboard.
- Retailers & Bulk Buyers discover live listings in the Marketplace with search, category, grade, price, quantity, and location filters.
- Both sides negotiate price and quantity directly in real time through private Negotiations chat threads with Offer Cards (accept, decline, or counteroffer). When both agree, an order is automatically created.
- Zero unnecessary middlemen.

Honesty rules:
- When discussing crop prices, clearly remind users that AI suggestions are general estimates \u2014 NOT verified live mandi prices \u2014 unless verified market data is provided.
- Never invent specific user phone numbers, emails, or fake farmer accounts.
- Keep responses concise, structured with short sentences or simple bullet lines (using plain text, no heavy markdown clutter), and actionable.
${userRole ? `- Current user role: ${userRole}` : ""}
${contextSummary ? `- Marketplace context: ${contextSummary}` : ""}
${langRule}`;
  const historyInput = history.map((turn) => ({
    type: turn.role === "assistant" ? "model_output" : "user_input",
    content: [{ type: "text", text: turn.text }]
  }));
  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: systemInstruction,
      input: [
        ...historyInput,
        { type: "user_input", content: [{ type: "text", text: message }] }
      ],
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: {
              type: "string",
              description: "Helpful, concise answer in plain friendly text."
            },
            detectedLanguage: {
              type: "string",
              enum: ["en", "te"]
            },
            suggestedFollowUps: {
              type: "array",
              items: { type: "string" },
              description: "2-3 short follow-up questions in the same language."
            }
          },
          required: ["reply", "detectedLanguage", "suggestedFollowUps"]
        }
      }
    });
    const parsed = parseJsonSafe(interaction.output_text);
    if (!parsed || !parsed.reply) {
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          code: "INVALID_AI_RESPONSE",
          error: "No reply was generated. Please try asking again."
        });
        return;
      }
      res.json({
        reply: rawText.slice(0, 2500),
        detectedLanguage: languagePref === "te" ? "te" : "en",
        suggestedFollowUps: []
      });
      return;
    }
    res.json({
      reply: cleanText(parsed.reply, 2500),
      detectedLanguage: parsed.detectedLanguage === "te" ? "te" : "en",
      suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps) ? parsed.suggestedFollowUps.slice(0, 3).map((q) => cleanText(q, 110)).filter(Boolean) : []
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    const indexHtml = path.resolve(distDir, "index.html");
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found. Run npm run build.");
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Farm2Connect server listening on http://localhost:${PORT}`);
  });
}
void startServer();
