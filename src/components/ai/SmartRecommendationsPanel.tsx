import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { MarketplaceItem } from '../../data/demoMarketplace';
import {
  AiLanguage,
  RecommendationsResponse,
  requestSmartRecommendations,
} from '../../lib/aiClient';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { CedaAttribution } from './CedaAttribution';

interface SmartRecommendationsPanelProps {
  language: AiLanguage;
  listings: MarketplaceItem[];
  defaultLocation?: string;
  onSelectListing?: (item: MarketplaceItem) => void;
}

const CATEGORIES = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains',
  'Spices',
  'Pulses',
  'Oilseeds',
];

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function SmartRecommendationsPanel({
  language,
  listings,
  defaultLocation = '',
  onSelectListing,
}: SmartRecommendationsPanelProps) {
  const isTe = language === 'te';

  const [cropCategory, setCropCategory] = useState('All');
  const [location, setLocation] = useState(defaultLocation);
  const [maxBudget, setMaxBudget] = useState('');
  const [minQuantity, setMinQuantity] = useState('');
  const [qualityGrade, setQualityGrade] = useState('All');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendationsResponse | null>(null);

  const listingMap = useMemo(() => {
    const map = new Map<string, MarketplaceItem>();
    for (const item of listings) map.set(item.id, item);
    return map;
  }, [listings]);

  const handleRecommend = async (e?: FormEvent) => {
    e?.preventDefault();
    if (listings.length === 0) {
      setError(
        isTe
          ? 'ప్రస్తుతం సరిపోల్చడానికి పంట లిస్టింగ్స్ లేవు.'
          : 'No marketplace crop listings are currently available to rank.'
      );
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const data = await requestSmartRecommendations(
        {
          cropCategory,
          location: location.trim(),
          maxBudgetPerQuintal: maxBudget ? Number(maxBudget) : undefined,
          minQuantityQuintals: minQuantity ? Number(minQuantity) : undefined,
          qualityGrade,
          notes: notes.trim(),
        },
        listings,
        language
      );
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate recommendations right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const liveCount = listings.filter((l) => l.source === 'live').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Preferences Form */}
      <form
        onSubmit={handleRecommend}
        className="lg:col-span-5 rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm space-y-4"
      >
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
            {isTe ? 'స్మార్ట్ సిఫార్సులు' : 'Smart Retailer Matching'}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#123D2A] leading-tight">
            {isTe
              ? 'మీ అవసరాలకు తగిన పంటలను కనుగొనండి'
              : 'Find your best-fit harvest lots'}
          </h2>
          <p className="mt-1.5 text-xs text-[#466052]">
            {isTe
              ? `${listings.length} పంట లిస్టింగ్స్ నుండి AI ఉత్తమ ఎంపికలను ర్యాంక్ చేస్తుంది (${liveCount} లైవ్).`
              : `Ranks ${listings.length} Farm2Connect listings (${liveCount} live) using your category, region, budget, and grade needs.`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1">
              {isTe ? 'పంట వర్గం' : 'Crop Category'}
            </label>
            <select
              value={cropCategory}
              onChange={(e) => setCropCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1">
              {isTe ? 'నాణ్యత గ్రేడ్' : 'Quality Requirement'}
            </label>
            <select
              value={qualityGrade}
              onChange={(e) => setQualityGrade(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A]"
            >
              <option value="All">{isTe ? 'ఏ గ్రేడ్ అయినా' : 'Any Grade'}</option>
              <option value="A">Grade A</option>
              <option value="B">Grade B</option>
              <option value="C">Grade C</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
            {isTe ? 'ప్రాంతం / రాష్ట్రం' : 'Preferred Location'}
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[#4CAF50] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={
                isTe ? 'ఉదా: ఆంధ్రప్రదేశ్, మహారాష్ట్ర' : 'e.g. Maharashtra, Andhra Pradesh, Hyderabad'
              }
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1">
              {isTe ? 'గరిష్ట బడ్జెట్ (₹/క్వి)' : 'Max Budget (₹/qtl)'}
            </label>
            <input
              type="number"
              min="100"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              placeholder="e.g. 3500"
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm tabular-nums text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#123D2A] mb-1">
              {isTe ? 'కనీస పరిమాణం (క్వి)' : 'Min Qty (quintals)'}
            </label>
            <input
              type="number"
              min="1"
              value={minQuantity}
              onChange={(e) => setMinQuantity(e.target.value)}
              placeholder="e.g. 10"
              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm tabular-nums text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
            {isTe ? 'అదనపు ప్రాధాన్యతలు (ఐచ్ఛికం)' : 'Retailer Preferences (optional)'}
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isTe
                ? 'ఉదా: రెస్టారెంట్ కోసం తాజా కూరగాయలు, త్వరగా పికప్ కావాలి...'
                : 'e.g. Steady weekly supply for supermarket chain, firm shelf-life...'
            }
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
        </div>

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          className="w-full py-3.5 px-5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#B7E36A]" />
          )}
          <span>
            {loading
              ? isTe
                ? 'ఉత్తమ పంటలను వెతుకుతున్నాము...'
                : 'Matching Listings...'
              : isTe
                ? 'AI సిఫార్సులు పొందండి'
                : 'Recommend Crop Listings'}
          </span>
        </motion.button>
      </form>

      {/* Recommendations Results */}
      <div className="lg:col-span-7 space-y-4">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key="rec-error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-red-50 border border-red-200 p-6 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-red-900">
                    {isTe ? 'సిఫార్సులు రూపొందించలేకపోయాము' : 'Recommendation error'}
                  </p>
                  <p className="text-xs text-red-800 mt-1">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRecommend()}
                className="px-3.5 py-2 rounded-full bg-white border border-red-200 text-xs font-semibold text-red-800 cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isTe ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</span>
              </button>
            </motion.div>
          )}

          {!error && loading && (
            <motion.div
              key="rec-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-white border border-[#123D2A]/10 p-10 flex flex-col items-center justify-center text-center gap-3 min-h-[300px]"
            >
              <Loader2 className="w-7 h-7 animate-spin text-[#4CAF50]" />
              <p className="font-display text-lg font-bold text-[#123D2A]">
                {isTe
                  ? 'మీ బడ్జెట్ మరియు నాణ్యతకు సరిపోయే లాట్లను పోల్చుతున్నాము...'
                  : 'Scoring marketplace lots against your buying criteria...'}
              </p>
            </motion.div>
          )}

          {!error && !loading && !result && (
            <motion.div
              key="rec-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-3xl bg-white border border-dashed border-[#123D2A]/20 p-10 text-center space-y-3 min-h-[300px] flex flex-col items-center justify-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-[#4CAF50]" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#123D2A]">
                {isTe
                  ? 'మీ ప్రాధాన్యతలను సెట్ చేసి ప్రారంభించండి'
                  : 'Personalized procurement picks'}
              </h3>
              <p className="text-sm text-[#466052] max-w-[44ch] leading-relaxed">
                {isTe
                  ? 'బడ్జెట్, వర్గం మరియు నాణ్యత ఆధారంగా AI ఉత్తమ ఫార్మర్ లాట్లను ర్యాంక్ చేసి కారణాలను వివరిస్తుంది.'
                  : 'Set your category, budget, location, or grade preferences and click Recommend to see ranked Farm2Connect lots with clear match notes.'}
              </p>
            </motion.div>
          )}

          {!error && !loading && result && (
            <motion.div
              key="rec-result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="space-y-4"
            >
              <div className="rounded-2xl bg-[#EFF4E9] border border-[#4CAF50]/25 p-5">
                <p className="text-sm font-medium text-[#123D2A] leading-relaxed">
                  {result.summary}
                </p>
                {result.buyingTip && (
                  <p className="mt-2 text-xs text-[#466052] inline-flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4CAF50] shrink-0 mt-0.5" />
                    <span>{result.buyingTip}</span>
                  </p>
                )}
              </div>

              {result.recommendations.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 text-sm text-[#466052]">
                  {isTe
                    ? 'మీ నిబంధనలకు సరిపోయే లిస్టింగ్స్ కనుగొనబడలేదు. బడ్జెట్ లేదా ప్రాంతాన్ని సవరించండి.'
                    : 'No close matches found for these strict filters. Try relaxing your budget or region.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {result.recommendations.map((rec, idx) => {
                    const item = listingMap.get(rec.listingId);
                    if (!item) return null;
                    return (
                      <motion.article
                        key={rec.listingId}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05, duration: 0.28 }}
                        className="rounded-2xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50]/50 p-4 sm:p-5 shadow-sm transition-colors flex flex-col sm:flex-row gap-4"
                      >
                        <div className="w-full sm:w-28 h-24 rounded-xl bg-[#EFF4E9] overflow-hidden shrink-0">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-[#123D2A] text-[#B7E36A] text-xs font-mono">
                              Grade {item.grade}
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-display text-base font-bold text-[#123D2A]">
                                  {item.name}
                                </h3>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                    item.source === 'live'
                                      ? 'bg-[#E9F6E8] text-[#1E6B2E]'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                  }`}
                                >
                                  {item.source === 'live' ? 'Live' : 'Demo Lot'}
                                </span>
                              </div>
                              <p className="text-xs text-[#466052] mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-[#4CAF50]" />
                                  {item.village}, {item.district}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Scale className="w-3 h-3 text-[#4CAF50]" />
                                  {item.quantityQuintals} qtl
                                </span>
                                <span>Grade {item.grade}</span>
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="inline-block px-2.5 py-1 rounded-full bg-[#123D2A] text-[#B7E36A] text-xs font-mono font-bold">
                                {rec.matchScore}% match
                              </span>
                              <p className="mt-1 font-display text-sm font-bold text-[#123D2A] tabular-nums">
                                {formatINR(item.pricePerQuintal)}/qtl
                              </p>
                            </div>
                          </div>

                          <p className="text-xs text-[#123D2A]/85 leading-relaxed">
                            {rec.reason}
                          </p>

                          {result.priceComparisons?.[rec.listingId] && (() => {
                            const cmp = result.priceComparisons[rec.listingId];
                            const isLower = cmp.diffPct <= 0;
                            return (
                              <div
                                className={`inline-flex flex-wrap items-center gap-1.5 text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                                  isLower
                                    ? 'bg-[#E9F6E8] text-[#1E6B2E]'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                }`}
                              >
                                {isLower ? (
                                  <TrendingDown className="w-3 h-3" />
                                ) : (
                                  <TrendingUp className="w-3 h-3" />
                                )}
                                <span>
                                  {cmp.diffPct === 0
                                    ? 'At'
                                    : `${Math.abs(cmp.diffPct)}% ${isLower ? 'below' : 'above'}`}{' '}
                                  CEDA modal ({formatINR(cmp.modalPrice)}/qtl · {cmp.latestDate})
                                </span>
                              </div>
                            );
                          })()}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] font-medium text-[#1E6B2E]">
                              {rec.budgetNote}
                            </span>
                            {onSelectListing && (
                              <button
                                type="button"
                                onClick={() => onSelectListing(item)}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#EFF4E9] hover:bg-[#123D2A] text-[#123D2A] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <span>{isTe ? 'లాట్ చూడండి' : 'View & Negotiate'}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}

              {result.cedaAttribution && (
                <CedaAttribution compact language={language} />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
