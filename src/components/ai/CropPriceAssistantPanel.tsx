import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  Minus,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  AiLanguage,
  PriceAssistantResponse,
  requestPriceEstimate,
} from '../../lib/aiClient';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { CedaAttribution } from './CedaAttribution';

interface CropPriceAssistantPanelProps {
  language: AiLanguage;
  defaultLocation?: string;
}

const QUICK_CROPS = [
  'Tomatoes',
  'Red Onions',
  'Basmati Rice',
  'Alphonso Mangoes',
  'Turmeric',
  'Green Chillies',
];

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

const TREND_META: Record<
  PriceAssistantResponse['trendDirection'],
  { labelEn: string; labelTe: string; color: string; bg: string; Icon: typeof TrendingUp }
> = {
  rising: {
    labelEn: 'Rising Demand',
    labelTe: 'పెరుగుతున్న డిమాండ్',
    color: 'text-[#1E6B2E]',
    bg: 'bg-[#E9F6E8]',
    Icon: TrendingUp,
  },
  stable: {
    labelEn: 'Generally Stable',
    labelTe: 'స్థిరంగా ఉంది',
    color: 'text-[#123D2A]',
    bg: 'bg-[#EFF4E9]',
    Icon: Minus,
  },
  softening: {
    labelEn: 'Softening Trend',
    labelTe: 'కొద్దిగా తగ్గే ధోరణి',
    color: 'text-amber-800',
    bg: 'bg-amber-50',
    Icon: TrendingDown,
  },
  seasonal_volatile: {
    labelEn: 'Seasonal Fluctuation',
    labelTe: 'సీజనల్ మార్పులు',
    color: 'text-sky-800',
    bg: 'bg-sky-50',
    Icon: TrendingUp,
  },
};

export function CropPriceAssistantPanel({
  language,
  defaultLocation = '',
}: CropPriceAssistantPanelProps) {
  const isTe = language === 'te';

  const [cropName, setCropName] = useState('Tomatoes');
  const [location, setLocation] = useState(defaultLocation || 'Guntur, Andhra Pradesh');
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>('A');
  const [quantityQuintals, setQuantityQuintals] = useState('20');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PriceAssistantResponse | null>(null);

  const runEstimate = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleanCrop = cropName.trim();
    const cleanLoc = location.trim();
    const qty = Number(quantityQuintals);

    if (cleanCrop.length < 2) {
      setError(
        isTe ? 'దయచేసి పంట పేరును నమోదు చేయండి.' : 'Please enter a crop name.'
      );
      return;
    }
    if (cleanLoc.length < 2) {
      setError(
        isTe
          ? 'దయచేసి గ్రామం లేదా జిల్లాను నమోదు చేయండి.'
          : 'Please enter a village or district.'
      );
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError(
        isTe
          ? 'దయచేసి సరైన పరిమాణాన్ని (క్వింటాళ్లలో) నమోదు చేయండి.'
          : 'Please enter a valid quantity in quintals.'
      );
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const data = await requestPriceEstimate({
        cropName: cleanCrop,
        location: cleanLoc,
        grade,
        quantityQuintals: qty,
        language,
      });
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate a price estimate right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const markerPct = result
    ? result.maxPricePerQuintal > result.minPricePerQuintal
      ? Math.max(
          8,
          Math.min(
            92,
            ((result.suggestedPricePerQuintal - result.minPricePerQuintal) /
              (result.maxPricePerQuintal - result.minPricePerQuintal)) *
              100
          )
        )
      : 50
    : 50;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Form */}
      <form
        onSubmit={runEstimate}
        className="lg:col-span-5 rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm space-y-5"
      >
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
            {isTe ? 'AI ధర సహాయకుడు' : 'AI Crop Price Assistant'}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#123D2A] leading-tight">
            {isTe
              ? 'మీ పంటకు న్యాయమైన ధరను తెలుసుకోండి'
              : 'Get a fair reference price range'}
          </h2>
          <p className="mt-1.5 text-xs text-[#466052] leading-relaxed">
            {isTe
              ? 'లైవ్ మార్కెట్ డేటా అందుబాటులో లేనప్పుడు, ఫలితాలు AI అంచనాలుగా స్పష్టంగా చూపబడతాయి.'
              : 'Uses verified market data when configured. Otherwise, clearly marked as an AI-generated estimate — never disguised as a live mandi rate.'}
          </p>
        </div>

        {/* Quick Crop Presets */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CROPS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCropName(preset)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                cropName.toLowerCase() === preset.toLowerCase()
                  ? 'bg-[#123D2A] text-[#B7E36A] border-[#123D2A]'
                  : 'bg-[#F8FAF5] text-[#466052] border-[#123D2A]/12 hover:border-[#4CAF50]'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1.5">
              {isTe ? 'పంట పేరు' : 'Crop Name'}
            </label>
            <input
              type="text"
              required
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              placeholder={isTe ? 'ఉదా: టమాటా, ఉల్లిపాయ, బియ్యం' : 'e.g. Tomatoes, Onions, Basmati Rice'}
              className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1.5">
              {isTe ? 'గ్రామం లేదా జిల్లా' : 'Village or District'}
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-[#4CAF50] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={isTe ? 'ఉదా: గుంటూరు, నాసిక్' : 'e.g. Guntur, AP or Nashik, MH'}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#123D2A] mb-1.5">
                {isTe ? 'నాణ్యత గ్రేడ్' : 'Quality Grade'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['A', 'B', 'C'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrade(g)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      grade === g
                        ? 'bg-[#123D2A] text-[#B7E36A] border-[#123D2A]'
                        : 'bg-[#F8FAF5] text-[#466052] border-[#123D2A]/14 hover:bg-[#EFF4E9]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2A] mb-1.5">
                {isTe ? 'పరిమాణం (క్వింటాళ్లు)' : 'Quantity (quintals)'}
              </label>
              <div className="relative">
                <Scale className="w-3.5 h-3.5 text-[#4CAF50] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="number"
                  min="0.5"
                  max="50000"
                  step="0.5"
                  required
                  value={quantityQuintals}
                  onChange={(e) => setQuantityQuintals(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm tabular-nums text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                />
              </div>
            </div>
          </div>
        </div>

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          className="w-full py-3.5 px-5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-[0_14px_30px_-14px_rgba(18,61,42,0.55)]"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#B7E36A]" />
          )}
          <span>
            {loading
              ? isTe
                ? 'ధర విశ్లేషణ జరుగుతోంది...'
                : 'Analyzing Price Range...'
              : isTe
                ? 'ధర అంచనా పొందండి'
                : 'Analyze Fair Price'}
          </span>
        </motion.button>
      </form>

      {/* Right Result Surface */}
      <div className="lg:col-span-7">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key="price-error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-red-50 border border-red-200 p-6 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-red-900">
                    {isTe ? 'AI సేవ తాత్కాలికంగా అందుబాటులో లేదు' : 'Unable to generate estimate'}
                  </p>
                  <p className="text-xs text-red-800 mt-1 leading-relaxed">
                    {error}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void runEstimate()}
                className="px-3.5 py-2 rounded-full bg-white border border-red-200 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isTe ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</span>
              </button>
            </motion.div>
          )}

          {!error && loading && (
            <motion.div
              key="price-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-white border border-[#123D2A]/10 p-10 flex flex-col items-center justify-center text-center gap-3 min-h-[340px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#4CAF50]" />
              </div>
              <p className="font-display text-lg font-bold text-[#123D2A]">
                {isTe
                  ? `${cropName} కోసం మార్కెట్ అంచనా సిద్ధమవుతోంది...`
                  : `Preparing reference insights for ${cropName}...`}
              </p>
              <p className="text-xs text-[#466052]">
                {isTe
                  ? 'నాణ్యత గ్రేడ్, ప్రాంతం మరియు పరిమాణాన్ని పరిశీలిస్తున్నాము.'
                  : 'Evaluating crop grade, regional corridor, and lot volume.'}
              </p>
            </motion.div>
          )}

          {!error && !loading && !result && (
            <motion.div
              key="price-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-3xl bg-gradient-to-br from-[#123D2A] via-[#174B34] to-[#0D2E1F] text-[#F8FAF5] p-8 sm:p-10 min-h-[340px] flex flex-col justify-between"
            >
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#B7E36A]/20 text-[#B7E36A] flex items-center justify-center mb-5">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                  {isTe
                    ? 'నమ్మకంగా ధర చర్చించండి'
                    : 'Walk into every negotiation prepared.'}
                </h3>
                <p className="mt-3 text-sm text-white/78 max-w-[48ch] leading-relaxed">
                  {isTe
                    ? 'మీ పంట పేరు, గ్రామం/జిల్లా, గ్రేడ్ మరియు క్వింటాళ్లను నమోదు చేసి రిఫరెన్స్ ధర పరిధి, మార్కెట్ ధోరణి మరియు సులభమైన సలహాలను పొందండి.'
                    : 'Enter your crop, village or district, grade, and lot size to receive a clear INR price range, trend overview, and negotiation pointers.'}
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-white/12 flex flex-wrap gap-4 text-xs text-white/75">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                  {isTe ? 'స్పష్టమైన AI అంచనా లేబుల్' : 'Clear AI estimate labeling'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                  {isTe ? 'తెలుగు & ఇంగ్లీష్ మద్దతు' : 'Telugu & English support'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                  {isTe ? '₹/క్వింటాల్ & ₹/కిలో వివరాలు' : 'INR per quintal & per kg'}
                </span>
              </div>
            </motion.div>
          )}

          {!error && !loading && result && (
            <motion.div
              key="price-result"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
              className="rounded-3xl bg-white border border-[#123D2A]/12 shadow-sm overflow-hidden"
            >
              {/* Honest Source Banner */}
              <div
                className={`px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${
                  result.verified
                    ? 'bg-[#E9F6E8] text-[#1E6B2E] border-b border-[#4CAF50]/25'
                    : 'bg-amber-50 text-amber-900 border-b border-amber-200/80'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {result.verified ? (
                    <ShieldCheck className="w-4 h-4 text-[#4CAF50] shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span>{result.sourceLabel}</span>
                </span>
                <span className="font-mono text-[10px] opacity-80">
                  {result.cropName} · Grade {result.grade} · {result.quantityQuintals} qtl
                </span>
              </div>

              {result.dataSource === 'ceda_agmarknet' && result.cedaSnapshot ? (
                <div className="px-6 pt-5">
                  <div className="rounded-2xl bg-[#F8FAF5] border border-[#4CAF50]/25 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E6B2E] font-semibold">
                        {isTe ? 'CEDA Agmarknet గమనికలు' : 'Observed CEDA Agmarknet Benchmark'}
                      </span>
                      <span className="text-[11px] font-mono text-[#466052]">
                        {result.cedaSnapshot.latestDate} ·{' '}
                        {[
                          result.cedaSnapshot.market,
                          result.cedaSnapshot.district,
                          result.cedaSnapshot.state,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl bg-white border border-[#123D2A]/10 py-2.5 px-2">
                        <p className="text-[10px] font-mono uppercase text-[#466052]">Min</p>
                        <p className="text-sm font-bold text-[#123D2A] tabular-nums">
                          {formatINR(result.cedaSnapshot.minPrice)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#123D2A] text-[#F8FAF5] py-2.5 px-2">
                        <p className="text-[10px] font-mono uppercase text-[#B7E36A]">Modal</p>
                        <p className="text-sm font-bold tabular-nums">
                          {formatINR(result.cedaSnapshot.modalPrice)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#123D2A]/10 py-2.5 px-2">
                        <p className="text-[10px] font-mono uppercase text-[#466052]">Max</p>
                        <p className="text-sm font-bold text-[#123D2A] tabular-nums">
                          {formatINR(result.cedaSnapshot.maxPrice)}
                        </p>
                      </div>
                    </div>
                    {result.cedaSnapshot.totalQuantity !== null && (
                      <p className="text-[11px] text-[#466052]">
                        {isTe ? 'నమోదైన రాక పరిమాణం:' : 'Reported arrival quantity:'}{' '}
                        <strong className="text-[#123D2A]">
                          {result.cedaSnapshot.totalQuantity.toLocaleString('en-IN')}
                        </strong>{' '}
                        ({result.cedaSnapshot.recordCount} market record
                        {result.cedaSnapshot.recordCount === 1 ? '' : 's'})
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                result.fallbackReason && (
                  <div className="px-6 pt-4">
                    <p className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3.5 py-2">
                      {result.fallbackReason}
                    </p>
                  </div>
                )
              )}

              <div className="p-6 sm:p-7 space-y-6">
                {/* Range Headline + Trend Badge */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#466052]">
                      {isTe ? 'సూచించిన రిఫరెన్స్ ధర పరిధి' : 'Reference Price Range (per quintal)'}
                    </p>
                    <p className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#123D2A] tabular-nums">
                      {formatINR(result.minPricePerQuintal)} –{' '}
                      {formatINR(result.maxPricePerQuintal)}
                    </p>
                    <p className="mt-1 text-xs text-[#466052] tabular-nums">
                      {result.pricePerKgRange} ·{' '}
                      {isTe ? 'సూచించిన ప్రారంభ ధర:' : 'Suggested anchor:'}{' '}
                      <strong className="text-[#123D2A]">
                        {formatINR(result.suggestedPricePerQuintal)}/qtl
                      </strong>
                    </p>
                  </div>

                  {(() => {
                    const meta = TREND_META[result.trendDirection] ?? TREND_META.stable;
                    const TIcon = meta.Icon;
                    return (
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 ${meta.bg} ${meta.color}`}
                      >
                        <TIcon className="w-3.5 h-3.5" />
                        <span>{isTe ? meta.labelTe : meta.labelEn}</span>
                      </span>
                    );
                  })()}
                </div>

                {/* Visual Range Bar */}
                <div className="space-y-2">
                  <div className="relative h-3 rounded-full bg-gradient-to-r from-[#EFF4E9] via-[#B7E36A] to-[#4CAF50]">
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#123D2A] border-2 border-white shadow-md"
                      style={{ left: `${markerPct}%` }}
                      title={`Suggested: ${formatINR(result.suggestedPricePerQuintal)}/qtl`}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-[#466052] tabular-nums">
                    <span>{formatINR(result.minPricePerQuintal)}</span>
                    <span className="font-semibold text-[#123D2A]">
                      {isTe ? 'మొత్తం విలువ:' : 'Est. lot value:'}{' '}
                      {formatINR(result.estimatedLotValueMin)} –{' '}
                      {formatINR(result.estimatedLotValueMax)}
                    </span>
                    <span>{formatINR(result.maxPricePerQuintal)}</span>
                  </div>
                </div>

                {/* Simple Language Explanation */}
                <div className="rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/10 p-4 sm:p-5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#4CAF50]">
                    {isTe ? 'సులభమైన వివరణ' : 'In Simple Words'}
                  </p>
                  <p className="mt-1.5 text-sm text-[#123D2A] leading-relaxed">
                    {result.simpleExplanation}
                  </p>
                </div>

                {/* Market Trend Explanation */}
                <div>
                  <h3 className="font-display text-base font-bold text-[#123D2A]">
                    {isTe ? 'మార్కెట్ ధోరణి వివరణ' : 'Market Trend Explanation'}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#466052] leading-relaxed">
                    {result.marketTrendExplanation}
                  </p>
                </div>

                {/* Suggested Pricing Considerations */}
                {result.pricingConsiderations.length > 0 && (
                  <div>
                    <h3 className="font-display text-base font-bold text-[#123D2A] mb-2.5">
                      {isTe
                        ? 'ధర నిర్ణయించేటప్పుడు గమనించాల్సిన అంశాలు'
                        : 'Suggested Pricing Considerations'}
                    </h3>
                    <ul className="space-y-2">
                      {result.pricingConsiderations.map((point, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-[#466052]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#4CAF50] shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11px] text-[#466052]/85 pt-3 border-t border-[#123D2A]/8 leading-relaxed">
                  {result.confidenceNote}
                </p>

                {result.dataSource === 'ceda_agmarknet' && (
                  <CedaAttribution compact language={language} />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
