import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Compass,
  Filter,
  Handshake,
  MapPin,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { InsightKey, PRICE_INSIGHT_SCENARIOS } from '../data/farmData';
import {
  EASE_EDITORIAL,
  RevealBlock,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  TiltCard,
  VIEWPORT_ONCE,
} from './MotionPrimitives';

const INSIGHT_TABS: { key: InsightKey; label: string }[] = [
  { key: 'tomatoes', label: 'Tomatoes' },
  { key: 'basmati', label: 'Basmati' },
  { key: 'onions', label: 'Onions' },
  { key: 'mangoes', label: 'Mangoes' },
];

const SECONDARY_FEATURES = [
  {
    title: 'Direct Farmer Connections',
    description:
      'Build lasting multi-season sourcing relationships directly with verified growers and FPOs instead of anonymous auction middlemen.',
    detail: 'Verified grower profiles',
    icon: Users,
    span: 'lg:col-span-1',
  },
  {
    title: 'Smart Crop Discovery',
    description:
      'Surface freshly harvested lots matched to your weekly store volume, preferred varieties, and seasonal arrival windows.',
    detail: 'Updated daily',
    icon: Compass,
    span: 'lg:col-span-1',
  },
  {
    title: 'Quality-Based Filtering',
    description:
      'Screen inventory by Grade A+ or Grade A standards, Brix sweetness, moisture percentages, bulb diameter, and packing type.',
    detail: 'Standardized grading',
    icon: Filter,
    span: 'lg:col-span-1',
  },
  {
    title: 'Direct Negotiation',
    description:
      'Exchange clear counter-offers on price per kilogram, minimum order quantity, and pickup slot inside one structured deal thread.',
    detail: 'Zero hidden fees',
    icon: Handshake,
    span: 'lg:col-span-1',
  },
  {
    title: 'Location-Based Matching',
    description:
      'Minimize cold-chain miles and transit spoilage by matching retail hubs directly with nearby farming clusters across India.',
    detail: 'Regional proximity engine',
    icon: MapPin,
    span: 'lg:col-span-1',
  },
];

function PriceTrendChart({
  cropKey,
  direct,
  mandi,
}: {
  cropKey: InsightKey;
  direct: readonly number[];
  mandi: readonly number[];
}) {
  const shouldReduce = useReducedMotion();
  const all = [...direct, ...mandi];
  const min = Math.min(...all) * 0.94;
  const max = Math.max(...all) * 1.04;
  const width = 440;
  const height = 148;
  const padX = 12;
  const padY = 16;

  const toPath = (values: readonly number[]) =>
    values
      .map((val, idx) => {
        const x = padX + (idx / (values.length - 1)) * (width - padX * 2);
        const y =
          height - padY - ((val - min) / (max - min || 1)) * (height - padY * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const directPath = toPath(direct);
  const mandiPath = toPath(mandi);
  const lastDirect = direct[direct.length - 1];
  const lastMandi = mandi[mandi.length - 1];
  const lastX = width - padX;
  const directY =
    height - padY - ((lastDirect - min) / (max - min || 1)) * (height - padY * 2);
  const mandiY =
    height - padY - ((lastMandi - min) / (max - min || 1)) * (height - padY * 2);

  return (
    <svg
      key={cropKey}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-[148px] overflow-visible"
      role="img"
      aria-label="Illustrative 7-day price trend comparing Farm2Connect direct rate and traditional mandi average"
    >
      {/* Subtle horizontal gridlines */}
      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1={padX}
          x2={width - padX}
          y1={height * ratio}
          y2={height * ratio}
          stroke="rgba(255,255,255,0.08)"
          strokeDasharray="4 4"
        />
      ))}

      {/* Mandi benchmark line */}
      <motion.path
        d={mandiPath}
        fill="none"
        stroke="rgba(255,255,255,0.38)"
        strokeWidth="2"
        strokeDasharray="5 5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldReduce ? false : { pathLength: 0, opacity: 0.2 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.65, ease: EASE_EDITORIAL }}
      />

      {/* Direct line with animated draw */}
      <motion.path
        d={directPath}
        fill="none"
        stroke="#B7E36A"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldReduce ? false : { pathLength: 0, opacity: 0.3 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.85, ease: EASE_EDITORIAL }}
      />

      {/* Terminal points */}
      <motion.circle
        cx={lastX}
        cy={mandiY}
        r="4"
        fill="rgba(255,255,255,0.55)"
        initial={shouldReduce ? false : { scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.28 }}
      />
      <motion.circle
        cx={lastX}
        cy={directY}
        r="5.5"
        fill="#B7E36A"
        initial={shouldReduce ? false : { scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.62, type: 'spring', stiffness: 320, damping: 18 }}
      />
    </svg>
  );
}

export function FeaturesBentoSection() {
  const shouldReduce = useReducedMotion();
  const [selectedCrop, setSelectedCrop] = useState<InsightKey>('tomatoes');
  const scenario = PRICE_INSIGHT_SCENARIOS[selectedCrop];

  return (
    <section className="py-24 lg:py-32 bg-[#F8FAF5] text-[#123D2A]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        <RevealBlock className="max-w-2xl mb-14">
          <p className="text-sm font-semibold text-[#4CAF50] mb-3">
            Platform Capabilities
          </p>
          <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.08] tracking-tight text-[#123D2A]">
            Built for transparent pricing and effortless rural-to-urban trade.
          </h2>
        </RevealBlock>

        {/* Asymmetric Bento Grid with Staggered Reveal & 3D Tilt */}
        <motion.div
          variants={STAGGER_CONTAINER}
          initial={shouldReduce ? false : 'hidden'}
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {/* Marquee Feature 1: AI Crop Price Insights (2 columns wide) */}
          <motion.div
            variants={STAGGER_ITEM}
            className="md:col-span-2 lg:col-span-2"
          >
            <TiltCard maxTilt={3} glareTone="lime" className="h-full rounded-3xl">
              <div className="h-full rounded-3xl bg-[#123D2A] text-[#F8FAF5] p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="ambient-drift pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#4CAF50]/22 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="ambient-drift-alt pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-[#B7E36A]/10 blur-3xl"
                />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                  <div className="max-w-lg">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[#B7E36A] mb-3">
                      <TrendingUp className="w-4 h-4" />
                      <span>01 · Market Intelligence Preview</span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                      AI Crop Price Insights
                    </h3>
                    <p className="mt-2.5 text-sm sm:text-base text-white/75 leading-relaxed">
                      Compare farm-direct pricing against regional mandi benchmarks
                      before you negotiate so both growers and buyers start from fair
                      numbers.
                    </p>
                  </div>

                  {/* Interactive Crop Selector with layoutId active pill */}
                  <div
                    className="inline-flex items-center p-1 rounded-full bg-white/10 shrink-0 self-start"
                    role="tablist"
                    aria-label="Select crop for illustrative price benchmark"
                  >
                    {INSIGHT_TABS.map((tab) => {
                      const active = selectedCrop === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedCrop(tab.key)}
                          className={`relative px-3 py-1.5 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'text-[#123D2A]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="insight-active-pill"
                              transition={{
                                type: 'spring',
                                stiffness: 420,
                                damping: 32,
                              }}
                              className="absolute inset-0 rounded-full bg-[#B7E36A]"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Chart + Animated Key Figures */}
                <div className="relative z-10 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pt-6 border-t border-white/12">
                  <div className="lg:col-span-5">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={selectedCrop}
                        initial={shouldReduce ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={shouldReduce ? undefined : { opacity: 0, y: -6 }}
                        transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
                        className="space-y-4"
                      >
                        <div>
                          <p className="text-xs text-white/60">
                            {scenario.crop} · {scenario.region}
                          </p>
                          <div className="mt-1 flex items-baseline gap-3">
                            <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[#B7E36A]">
                              ₹{scenario.farmDirect}
                              <span className="text-base font-normal text-white/60">
                                /kg
                              </span>
                            </span>
                            <span className="font-mono tabular-nums text-sm text-white/55 line-through">
                              ₹{scenario.mandiAvg}/kg mandi
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-6 text-xs">
                          <div>
                            <p className="text-white/55">Est. farmer upside</p>
                            <p className="font-mono tabular-nums text-base font-semibold text-[#B7E36A]">
                              {scenario.farmerGainPct}
                            </p>
                          </div>
                          <div className="h-7 w-[1px] bg-white/15" aria-hidden="true" />
                          <div>
                            <p className="text-white/55">Retailer savings</p>
                            <p className="font-mono tabular-nums text-base font-semibold text-white">
                              {scenario.buyerSavePct}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs text-white/68 leading-relaxed">
                          {scenario.note}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div className="lg:col-span-7">
                    <PriceTrendChart
                      cropKey={selectedCrop}
                      direct={scenario.trend}
                      mandi={scenario.mandiTrend}
                    />
                    <div className="mt-2 flex items-center justify-between text-[11px] text-white/55">
                      <span className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-3 h-[2px] bg-[#B7E36A] inline-block"
                            aria-hidden="true"
                          />
                          Direct price
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-3 h-[2px] border-t border-dashed border-white/55 inline-block"
                            aria-hidden="true"
                          />
                          Mandi avg.
                        </span>
                      </span>
                      <span>Illustrative 7-day curve</span>
                    </div>
                  </div>
                </div>
              </div>
            </TiltCard>
          </motion.div>

          {/* Remaining 5 Capabilities with 3D Tilt & Stagger */}
          {SECONDARY_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                variants={STAGGER_ITEM}
                className={feature.span}
              >
                <TiltCard maxTilt={5} glareTone="light" className="h-full rounded-3xl">
                  <div className="group h-full rounded-3xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50]/48 p-7 flex flex-col justify-between transition-all duration-300 hover:shadow-[0_20px_42px_-26px_rgba(18,61,42,0.28)]">
                    <div>
                      <div className="w-11 h-11 rounded-2xl bg-[#EFF4E9] text-[#123D2A] group-hover:bg-[#123D2A] group-hover:text-[#B7E36A] flex items-center justify-center transition-all duration-250 group-hover:scale-105 mb-6">
                        <Icon className="w-5 h-5" strokeWidth={1.8} />
                      </div>
                      <h3 className="font-display text-xl font-bold text-[#123D2A]">
                        {feature.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-[#466052] leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                    <p className="mt-7 pt-4 border-t border-[#123D2A]/8 text-xs font-medium text-[#466052]/80">
                      {feature.detail}
                    </p>
                  </div>
                </TiltCard>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
