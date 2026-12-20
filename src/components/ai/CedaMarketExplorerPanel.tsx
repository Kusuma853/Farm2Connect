import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MarketplaceItem } from '../../data/demoMarketplace';
import { AiLanguage } from '../../lib/aiClient';
import {
  CedaCommodity,
  CedaHealthResponse,
  CedaLookupResponse,
  CedaMarket,
  CedaState,
  checkMarketApiHealth,
  fetchCedaCommodities,
  fetchCedaGeographies,
  fetchCedaMarkets,
  lookupCedaPrices,
} from '../../lib/cedaClient';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { CedaAttribution } from './CedaAttribution';

interface CedaMarketExplorerPanelProps {
  language: AiLanguage;
  listings: MarketplaceItem[];
  onSelectListing?: (item: MarketplaceItem) => void;
}

type FocusRegion = 'ap' | 'ts' | 'all';

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function cropMatchesCommodity(listingName: string, commodityName: string): boolean {
  const ln = listingName.toLowerCase();
  const cn = commodityName.toLowerCase();
  if (ln.includes(cn) || cn.includes(ln)) return true;
  const tokens = cn
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 4 && t !== 'green' && t !== 'whole' && t !== 'common');
  return tokens.some((t) => ln.includes(t));
}

export function CedaMarketExplorerPanel({
  language,
  listings,
  onSelectListing,
}: CedaMarketExplorerPanelProps) {
  const isTe = language === 'te';

  const [health, setHealth] = useState<CedaHealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [commodities, setCommodities] = useState<CedaCommodity[]>([]);
  const [geographies, setGeographies] = useState<CedaState[]>([]);
  const [focusStates, setFocusStates] = useState<CedaState[]>([]);
  const [markets, setMarkets] = useState<CedaMarket[]>([]);
  const [metaLoading, setMetaLoading] = useState(false);
  const [marketsLoading, setMarketsLoading] = useState(false);

  const [region, setRegion] = useState<FocusRegion>('ap');
  const [commodityId, setCommodityId] = useState<number>(0);
  const [districtId, setDistrictId] = useState<number>(0);
  const [marketId, setMarketId] = useState<number>(0);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<CedaLookupResponse | null>(null);

  const activeState = useMemo<CedaState | null>(() => {
    if (region === 'all') return null;
    const match =
      region === 'ap'
        ? focusStates.find((s) =>
            s.state_name.toLowerCase().includes('andhra pradesh')
          ) ||
          geographies.find((s) =>
            s.state_name.toLowerCase().includes('andhra pradesh')
          )
        : focusStates.find((s) =>
            s.state_name.toLowerCase().includes('telangana')
          ) ||
          geographies.find((s) =>
            s.state_name.toLowerCase().includes('telangana')
          );
    return match ?? null;
  }, [focusStates, geographies, region]);

  const loadMetadata = useCallback(async () => {
    setMetaLoading(true);
    setError(null);
    try {
      const [cResp, gResp] = await Promise.all([
        fetchCedaCommodities(),
        fetchCedaGeographies(),
      ]);
      setCommodities(cResp.commodities);
      setGeographies(gResp.geographies);
      setFocusStates(gResp.focusStates);

      if (cResp.commodities.length > 0) {
        const preferred =
          cResp.commodities.find((c) => c.name.toLowerCase() === 'tomato') ||
          cResp.commodities.find((c) => c.name.toLowerCase().includes('tomato')) ||
          cResp.commodities.find((c) => c.name.toLowerCase().includes('onion')) ||
          cResp.commodities[0];
        setCommodityId(preferred.id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load commodities and geographies from CEDA.'
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  const runHealthCheck = useCallback(async () => {
    setHealthLoading(true);
    try {
      const h = await checkMarketApiHealth();
      setHealth(h);
      if (h.connected) {
        await loadMetadata();
      }
    } catch {
      setHealth({
        connected: false,
        configured: false,
        status: 'health_check_failed',
        host: null,
        latencyMs: null,
        message: 'Could not reach the server-side market health check endpoint.',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setHealthLoading(false);
    }
  }, [loadMetadata]);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  // Reset district & market when region changes
  useEffect(() => {
    setDistrictId(0);
    setMarketId(0);
    setMarkets([]);
  }, [region]);

  // Load markets when commodity + state + district are all selected
  useEffect(() => {
    if (!health?.connected || !commodityId || !activeState || !districtId) {
      setMarkets([]);
      setMarketId(0);
      return;
    }
    let cancelled = false;
    setMarketsLoading(true);
    void fetchCedaMarkets({
      commodity_id: commodityId,
      state_id: activeState.state_id,
      district_id: districtId,
      indicator: 'price',
    })
      .then((res) => {
        if (!cancelled) {
          setMarkets(res.data);
          setMarketId(0);
        }
      })
      .catch(() => {
        if (!cancelled) setMarkets([]);
      })
      .finally(() => {
        if (!cancelled) setMarketsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeState, commodityId, districtId, health?.connected]);

  const fetchPrices = useCallback(async () => {
    if (!commodityId) return;
    setLookupLoading(true);
    setError(null);
    try {
      const data = await lookupCedaPrices({
        commodityId,
        stateId: activeState ? activeState.state_id : 0,
        districtId: districtId || undefined,
        marketId: marketId || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setSnapshot(data);
    } catch (err) {
      setSnapshot(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not retrieve CEDA mandi prices right now.'
      );
    } finally {
      setLookupLoading(false);
    }
  }, [activeState, commodityId, districtId, fromDate, marketId, toDate]);

  // Auto-fetch once initial commodity & state metadata are loaded
  useEffect(() => {
    if (health?.connected && commodityId && (region === 'all' || activeState)) {
      if (!snapshot && !lookupLoading && !error) {
        void fetchPrices();
      }
    }
  }, [activeState, commodityId, error, fetchPrices, health?.connected, lookupLoading, region, snapshot]);

  const chartData = useMemo(() => {
    if (!snapshot?.series?.length) return [];
    const byDate = new Map<
      string,
      { mins: number[]; maxs: number[]; modals: number[]; qty: number }
    >();
    for (const row of snapshot.series) {
      const entry = byDate.get(row.date) ?? {
        mins: [],
        maxs: [],
        modals: [],
        qty: 0,
      };
      if (row.min_price > 0) entry.mins.push(row.min_price);
      if (row.max_price > 0) entry.maxs.push(row.max_price);
      if (row.modal_price > 0) entry.modals.push(row.modal_price);
      if (row.quantity) entry.qty += row.quantity;
      byDate.set(row.date, entry);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, agg]) => ({
        date: date.slice(5),
        fullDate: date,
        min: agg.mins.length ? Math.min(...agg.mins) : 0,
        max: agg.maxs.length ? Math.max(...agg.maxs) : 0,
        modal: agg.modals.length
          ? Math.round(agg.modals.reduce((s, n) => s + n, 0) / agg.modals.length)
          : 0,
        quantity: Math.round(agg.qty * 10) / 10,
      }));
  }, [snapshot]);

  const matchingListings = useMemo(() => {
    if (!snapshot?.commodity?.name) return [];
    return listings
      .filter((item) =>
        cropMatchesCommodity(item.name, snapshot.commodity.name)
      )
      .slice(0, 6);
  }, [listings, snapshot?.commodity?.name]);

  return (
    <div className="space-y-6">
      {/* Safe Connection Diagnostic Strip (zero credentials exposed) */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
          healthLoading
            ? 'bg-white border-[#123D2A]/10 text-[#466052]'
            : health?.connected
              ? 'bg-[#E9F6E8] border-[#4CAF50]/30 text-[#1E6B2E]'
              : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {healthLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#4CAF50] shrink-0" />
          ) : health?.connected ? (
            <ShieldCheck className="w-4 h-4 text-[#4CAF50] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="font-semibold">
              {healthLoading
                ? isTe
                  ? 'CEDA Agmarknet API కనెక్షన్ తనిఖీ జరుగుతోంది...'
                  : 'Checking CEDA Agmarknet API connection...'
                : health?.connected
                  ? isTe
                    ? `CEDA Agmarknet కనెక్ట్ చేయబడింది (${health.commodityCount ?? 0} పంటలు · AP ${health.andhraPradeshDistricts ?? 0} / TS ${health.telanganaDistricts ?? 0} జిల్లాలు)`
                    : `Connected to CEDA Agmarknet (${health.commodityCount ?? 0} commodities · AP ${health.andhraPradeshDistricts ?? 0} districts · TS ${health.telanganaDistricts ?? 0} districts)`
                  : isTe
                    ? 'CEDA లైవ్ API ప్రస్తుతం అందుబాటులో లేదు — AI అంచనా ఫాల్‌బ్యాక్ మోడ్'
                    : 'CEDA Agmarknet API not reachable right now — Fallback mode active'}
            </p>
            {!healthLoading && health?.message && !health.connected && (
              <p className="text-[11px] opacity-90 mt-0.5">{health.message}</p>
            )}
            {!healthLoading && health?.connected && (
              <p className="text-[11px] opacity-85 mt-0.5">
                {health.host ? `${health.host} · ` : ''}
                {health.latencyMs !== null ? `${health.latencyMs}ms · ` : ''}
                {health.cached ? 'cached · ' : ''}
                {isTe
                  ? 'కాలానుగుణ అప్‌డేట్ (రియల్-టైమ్ కాదు)'
                  : 'Periodically updated govt. data (not real-time)'}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void runHealthCheck()}
          disabled={healthLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-current/20 text-[11px] font-semibold hover:bg-white transition-colors cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`}
          />
          <span>{isTe ? 'మళ్లీ తనిఖీ' : 'Check Connection'}</span>
        </button>
      </div>

      {/* Controls Card */}
      <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
              {isTe ? 'ఆంధ్రప్రదేశ్ & తెలంగాణ మండీలు' : 'Andhra Pradesh & Telangana Mandis'}
            </p>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#123D2A]">
              {isTe
                ? 'CEDA Agmarknet మార్కెట్ ధరల అన్వేషకుడు'
                : 'Agmarknet Market Price Explorer'}
            </h2>
          </div>

          {/* Focus Region Selector */}
          <div className="inline-flex p-1 rounded-xl bg-[#EFF4E9] gap-1 self-start">
            {(
              [
                { id: 'ap', label: isTe ? 'ఆంధ్రప్రదేశ్' : 'Andhra Pradesh' },
                { id: 'ts', label: isTe ? 'తెలంగాణ' : 'Telangana' },
                { id: 'all', label: isTe ? 'అఖిల భారత' : 'All India' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRegion(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  region === opt.id
                    ? 'bg-[#123D2A] text-[#B7E36A]'
                    : 'text-[#466052] hover:text-[#123D2A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic API-populated filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
              {isTe ? 'పంట (CEDA ID)' : 'Commodity'}
            </label>
            <select
              value={commodityId}
              disabled={!health?.connected || metaLoading || commodities.length === 0}
              onChange={(e) => setCommodityId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] disabled:opacity-60"
            >
              {commodities.length === 0 ? (
                <option value={0}>
                  {healthLoading || metaLoading ? 'Loading...' : 'Unavailable'}
                </option>
              ) : (
                commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
              {isTe ? 'జిల్లా' : 'District'}
            </label>
            <select
              value={districtId}
              disabled={!activeState || activeState.districts.length === 0}
              onChange={(e) => setDistrictId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] disabled:opacity-60"
            >
              <option value={0}>
                {region === 'all'
                  ? isTe
                    ? 'అన్ని రాష్ట్రాలు'
                    : 'All India aggregate'
                  : isTe
                    ? 'అన్ని జిల్లాలు'
                    : 'All Districts'}
              </option>
              {activeState?.districts.map((d) => (
                <option key={d.district_id} value={d.district_id}>
                  {d.district_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
              {isTe ? 'మార్కెట్ (మండీ)' : 'Market (Mandi)'}
            </label>
            <select
              value={marketId}
              disabled={!districtId || marketsLoading || markets.length === 0}
              onChange={(e) => setMarketId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] disabled:opacity-60"
            >
              <option value={0}>
                {marketsLoading
                  ? 'Loading markets...'
                  : districtId
                    ? isTe
                      ? 'అన్ని మండీలు'
                      : 'All Markets'
                    : isTe
                      ? 'ముందుగా జిల్లా ఎంచుకోండి'
                      : 'Select district first'}
              </option>
              {markets.map((m) => (
                <option key={m.market_id} value={m.market_id}>
                  {m.market_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
              {isTe ? 'నుండి (ఐచ్ఛికం)' : 'From Date (optional)'}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A]"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
              {isTe ? 'వరకు (ఐచ్ఛికం)' : 'To Date (optional)'}
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A]"
              />
              <button
                type="button"
                disabled={!health?.connected || !commodityId || lookupLoading}
                onClick={() => void fetchPrices()}
                className="px-4 py-2.5 rounded-xl bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-50 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                {lookupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
                ) : (
                  <BarChart3 className="w-4 h-4 text-[#B7E36A]" />
                )}
                <span>{isTe ? 'చూపించు' : 'Fetch'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Explicit fallback banner when CEDA is unavailable */}
      {!healthLoading && !health?.connected && (
        <div className="rounded-3xl bg-white border border-dashed border-amber-300 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-[#123D2A]">
            {isTe
              ? 'లైవ్ CEDA మండీ ధరలు ప్రస్తుతం కనెక్ట్ కాలేదు'
              : 'Live CEDA Agmarknet Data Unavailable'}
          </h3>
          <p className="text-sm text-[#466052] max-w-[54ch] mx-auto leading-relaxed">
            {isTe
              ? 'Farm2Connect ఎప్పుడూ కల్పిత ప్రభుత్వ మండీ ధరలను చూపదు. దయచేసి Settings > Secrets లో MARKET_DATA_API_URL మరియు MARKET_DATA_API_KEY సెట్ చేయబడి, సర్వర్ రీస్టార్ట్ చేయబడిందో నిర్ధారించండి. ఈలోగా మీరు AI Crop Price Assistant ట్యాబ్‌లో స్పష్టంగా లేబుల్ చేసిన AI అంచనాలను పొందవచ్చు.'
              : 'Farm2Connect never displays fabricated government mandi prices. Verify that MARKET_DATA_API_URL and MARKET_DATA_API_KEY are saved in Settings > Secrets and restart the server. In the meantime, the Crop Price Assistant tab remains available in explicitly labelled AI-Estimate fallback mode.'}
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs text-red-900">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void fetchPrices()}
            className="px-3 py-1.5 rounded-full bg-white border border-red-200 font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Results View */}
      {health?.connected && snapshot && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
          className="space-y-6"
        >
          {!snapshot.summary ? (
            <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-8 text-center space-y-2">
              <p className="font-display text-lg font-bold text-[#123D2A]">
                No observations returned for this filter
              </p>
              <p className="text-sm text-[#466052]">
                CEDA Agmarknet had no price records for{' '}
                <strong>{snapshot.commodity.name}</strong> in{' '}
                <strong>
                  {[
                    snapshot.market?.market_name,
                    snapshot.district?.district_name,
                    snapshot.state?.state_name ?? 'All India',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </strong>
                . Try choosing All Districts, All Markets, or a wider date range.
              </p>
            </div>
          ) : (
            <>
              {/* Observation Meta + Min / Modal / Max Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 shadow-sm">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#466052]">
                    {isTe ? 'కనిష్ట ధర (Min)' : 'Minimum Price'}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                    {formatINR(snapshot.summary.minPrice)}
                  </p>
                  <p className="mt-1 text-xs text-[#466052]">₹ / quintal</p>
                </div>

                <div className="rounded-2xl bg-[#123D2A] text-[#F8FAF5] p-5 shadow-sm">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#B7E36A]">
                    {isTe ? 'మోడల్ ధర (Modal)' : 'Modal Price'}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold tabular-nums">
                    {formatINR(snapshot.summary.modalPrice)}
                  </p>
                  <p className="mt-1 text-xs text-white/75">
                    ₹ / quintal · {snapshot.summary.recordCount} market record
                    {snapshot.summary.recordCount === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 shadow-sm">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#466052]">
                    {isTe ? 'గరిష్ట ధర (Max)' : 'Maximum Price'}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                    {formatINR(snapshot.summary.maxPrice)}
                  </p>
                  <p className="mt-1 text-xs text-[#466052]">₹ / quintal</p>
                </div>

                <div className="rounded-2xl bg-[#EFF4E9] border border-[#4CAF50]/20 p-5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E6B2E] inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{isTe ? 'నమోదైన తేదీ' : 'Observation Date'}</span>
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold text-[#123D2A] tabular-nums">
                    {snapshot.latestDate}
                  </p>
                  <p className="mt-1 text-[11px] text-[#466052] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-700" />
                    <span>
                      {snapshot.summary.totalQuantity !== null
                        ? `Arrival: ${snapshot.summary.totalQuantity.toLocaleString('en-IN')} · `
                        : ''}
                      Periodic update
                    </span>
                  </p>
                </div>
              </div>

              {/* Trend Chart */}
              {chartData.length > 1 && (
                <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#123D2A]">
                        {snapshot.commodity.name} —{' '}
                        {[
                          snapshot.market?.market_name,
                          snapshot.district?.district_name,
                          snapshot.state?.state_name ?? 'All India',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </h3>
                      <p className="text-xs text-[#466052]">
                        Observed min, modal, and max prices (₹/quintal) across{' '}
                        {chartData.length} reported dates. Data is cached and
                        updated periodically.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E6B2E] bg-[#E9F6E8] px-3 py-1 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {snapshot.cached ? 'Cached CEDA Response' : 'CEDA API Response'}
                      </span>
                    </span>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="cedaModalFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4CAF50" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#4CAF50" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#123D2A14" />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: '#466052' }}
                        />
                        <YAxis
                          tickFormatter={(v) => `₹${v}`}
                          tick={{ fontSize: 11, fill: '#466052' }}
                          width={64}
                        />
                        <Tooltip
                          formatter={(val: unknown, name: unknown) => [
                            `${formatINR(Number(val) || 0)}/qtl`,
                            String(name).toUpperCase(),
                          ]}
                          labelFormatter={(_, payload) =>
                            payload?.[0]?.payload?.fullDate
                              ? `Observed: ${payload[0].payload.fullDate}`
                              : ''
                          }
                          contentStyle={{
                            borderRadius: '14px',
                            border: '1px solid rgba(18,61,42,0.12)',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="max"
                          name="Max"
                          stroke="#123D2A"
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          fill="transparent"
                        />
                        <Area
                          type="monotone"
                          dataKey="modal"
                          name="Modal"
                          stroke="#4CAF50"
                          strokeWidth={2.5}
                          fill="url(#cedaModalFill)"
                        />
                        <Area
                          type="monotone"
                          dataKey="min"
                          name="Min"
                          stroke="#94A3B8"
                          strokeWidth={1.5}
                          strokeDasharray="3 3"
                          fill="transparent"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Farm2Connect vs CEDA Modal Price Comparison */}
              <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#4CAF50]">
                    {isTe ? 'ధరల పోలిక' : 'Marketplace Price Comparison'}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#123D2A] mt-0.5">
                    Farm2Connect listings vs. {snapshot.commodity.name} modal price (
                    {formatINR(snapshot.summary.modalPrice)}/qtl)
                  </h3>
                </div>

                {matchingListings.length === 0 ? (
                  <p className="text-sm text-[#466052]">
                    No active Farm2Connect listings currently match{' '}
                    <strong>{snapshot.commodity.name}</strong>.
                  </p>
                ) : (
                  <div className="divide-y divide-[#123D2A]/8">
                    {matchingListings.map((item) => {
                      const diffPct = Math.round(
                        ((item.pricePerQuintal - snapshot.summary!.modalPrice) /
                          snapshot.summary!.modalPrice) *
                          100
                      );
                      const isLower = diffPct <= 0;
                      return (
                        <div
                          key={item.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display font-bold text-sm text-[#123D2A]">
                                {item.name}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  item.source === 'live'
                                    ? 'bg-[#E9F6E8] text-[#1E6B2E]'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                }`}
                              >
                                {item.source === 'live' ? 'Live Listing' : 'Demo Lot'}
                              </span>
                            </div>
                            <p className="text-xs text-[#466052] mt-0.5 inline-flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-[#4CAF50]" />
                              <span>
                                {item.village}, {item.district}, {item.state} · Grade{' '}
                                {item.grade}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="font-display text-sm font-bold text-[#123D2A] tabular-nums">
                                {formatINR(item.pricePerQuintal)}/qtl
                              </p>
                              <p
                                className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                                  isLower ? 'text-[#1E6B2E]' : 'text-amber-700'
                                }`}
                              >
                                {isLower ? (
                                  <TrendingDown className="w-3 h-3" />
                                ) : (
                                  <TrendingUp className="w-3 h-3" />
                                )}
                                <span>
                                  {diffPct === 0
                                    ? 'At modal'
                                    : `${Math.abs(diffPct)}% ${isLower ? 'below' : 'above'} modal`}
                                </span>
                              </p>
                            </div>
                            {onSelectListing && (
                              <button
                                type="button"
                                onClick={() => onSelectListing(item)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFF4E9] hover:bg-[#123D2A] text-[#123D2A] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <span>View</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
      )}

      <CedaAttribution language={language} />
    </div>
  );
}
