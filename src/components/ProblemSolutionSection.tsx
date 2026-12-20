import { motion, useInView, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Check, Minus, Sprout, Store } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ASSETS } from '../data/farmData';
import { EASE_EDITORIAL, RevealBlock, SmoothImage, VIEWPORT_ONCE } from './MotionPrimitives';

gsap.registerPlugin(ScrollTrigger);

const TRADITIONAL_STEPS = [
  'Farmer',
  'Village Broker',
  'Regional Mandi',
  'Commission Agent',
  'Wholesaler',
  'Retailer',
];

const PROBLEM_POINTS = [
  'Multiple commission layers cut farm-gate payouts down to roughly 38% of final retail value.',
  'Delayed auction settlements and unpredictable spot prices leave growers carrying every risk.',
  'Repeated loading and unloading across yards adds 2–3 days of transit spoilage before shelves.',
];

const SOLUTION_POINTS = [
  'Direct farm-to-retailer trades let farmers keep up to 82% of final harvest value.',
  'Transparent regional price benchmarks anchor fair negotiations before harvest dispatch.',
  'Verified pickup windows move graded produce straight from farm gate to store.',
];

/**
 * Animated SVG connecting bridge illustrating direct Farmer ↔ Retailer trade
 * with self-drawing pathLength lines and a smooth traveling harvest signal.
 */
function DirectBridgeIllustration() {
  const shouldReduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.45 });

  return (
    <div
      ref={ref}
      className="mt-7 rounded-2xl bg-white/[0.05] border border-white/10 px-4 sm:px-5 py-5"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* Farmer Node */}
        <motion.div
          initial={shouldReduce ? false : { opacity: 0, x: -12, scale: 0.92 }}
          animate={inView ? { opacity: 1, x: 0, scale: 1 } : undefined}
          transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
          className="flex flex-col items-center gap-2 shrink-0"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#1B4E37] border border-[#B7E36A]/45 flex items-center justify-center text-[#B7E36A] shadow-[0_10px_28px_-10px_rgba(183,227,106,0.4)]">
            <Sprout className="w-6 h-6" strokeWidth={1.8} />
          </div>
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            Verified Farmer
          </span>
        </motion.div>

        {/* Animated SVG Connecting Lines */}
        <div className="flex-1 min-w-[70px] flex flex-col items-center gap-1.5">
          <svg
            viewBox="0 0 220 44"
            fill="none"
            className="w-full h-11 overflow-visible"
            aria-hidden="true"
          >
            {/* Subtle curved upper path: Harvest dispatch */}
            <motion.path
              d="M6 18 C 68 4, 152 4, 214 18"
              stroke="rgba(183,227,106,0.28)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              initial={shouldReduce ? false : { pathLength: 0, opacity: 0 }}
              animate={inView ? { pathLength: 1, opacity: 1 } : undefined}
              transition={{ duration: 0.9, delay: 0.15, ease: EASE_EDITORIAL }}
            />

            {/* Primary glowing direct line */}
            <motion.path
              d="M6 22 L214 22"
              stroke="url(#f2c-direct-grad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={shouldReduce ? false : { pathLength: 0, opacity: 0.2 }}
              animate={inView ? { pathLength: 1, opacity: 1 } : undefined}
              transition={{ duration: 0.95, delay: 0.12, ease: EASE_EDITORIAL }}
            />

            {/* Subtle curved lower path: Transparent settlement */}
            <motion.path
              d="M214 26 C 152 40, 68 40, 6 26"
              stroke="rgba(76,175,80,0.38)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              initial={shouldReduce ? false : { pathLength: 0, opacity: 0 }}
              animate={inView ? { pathLength: 1, opacity: 1 } : undefined}
              transition={{ duration: 0.9, delay: 0.25, ease: EASE_EDITORIAL }}
            />

            {/* Traveling pulse dots along the direct connection */}
            {!shouldReduce && inView && (
              <>
                <motion.circle
                  cy="22"
                  r="4"
                  fill="#B7E36A"
                  initial={{ cx: 10, opacity: 0 }}
                  animate={{
                    cx: [10, 210],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: 2.3,
                    repeat: Infinity,
                    repeatDelay: 0.7,
                    ease: 'easeInOut',
                  }}
                />
                <motion.circle
                  cy="22"
                  r="3"
                  fill="#4CAF50"
                  initial={{ cx: 210, opacity: 0 }}
                  animate={{
                    cx: [210, 10],
                    opacity: [0, 0.9, 0.9, 0],
                  }}
                  transition={{
                    duration: 2.3,
                    delay: 1.4,
                    repeat: Infinity,
                    repeatDelay: 0.7,
                    ease: 'easeInOut',
                  }}
                />
              </>
            )}

            {/* Directional arrowheads */}
            <motion.path
              d="M206 16 L215 22 L206 28"
              stroke="#B7E36A"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={shouldReduce ? false : { opacity: 0 }}
              animate={inView ? { opacity: 1 } : undefined}
              transition={{ duration: 0.3, delay: 0.9 }}
            />
            <motion.path
              d="M14 16 L5 22 L14 28"
              stroke="#4CAF50"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={shouldReduce ? false : { opacity: 0 }}
              animate={inView ? { opacity: 1 } : undefined}
              transition={{ duration: 0.3, delay: 0.95 }}
            />

            <defs>
              <linearGradient
                id="f2c-direct-grad"
                x1="6"
                y1="22"
                x2="214"
                y2="22"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#4CAF50" />
                <stop offset="0.5" stopColor="#B7E36A" />
                <stop offset="1" stopColor="#4CAF50" />
              </linearGradient>
            </defs>
          </svg>
          <span className="font-mono text-[11px] tracking-wide text-[#B7E36A]/90">
            0 intermediaries · direct trade
          </span>
        </div>

        {/* Retailer Node */}
        <motion.div
          initial={shouldReduce ? false : { opacity: 0, x: 12, scale: 0.92 }}
          animate={inView ? { opacity: 1, x: 0, scale: 1 } : undefined}
          transition={{ duration: 0.55, delay: 0.14, ease: EASE_EDITORIAL }}
          className="flex flex-col items-center gap-2 shrink-0"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#1B4E37] border border-[#B7E36A]/45 flex items-center justify-center text-[#B7E36A] shadow-[0_10px_28px_-10px_rgba(183,227,106,0.4)]">
            <Store className="w-6 h-6" strokeWidth={1.8} />
          </div>
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            Verified Retailer
          </span>
        </motion.div>
      </div>
    </div>
  );
}

/**
 * Animated traditional chain flow showing staggered friction handoffs.
 */
function TraditionalChainDiagram() {
  const shouldReduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.45 });

  return (
    <div
      ref={ref}
      className="mt-7 rounded-2xl bg-[#E3EAE0]/70 border border-[#123D2A]/8 px-4 sm:px-5 py-5"
    >
      <div className="flex flex-wrap items-center gap-y-2.5 text-xs font-medium text-[#466052]">
        {TRADITIONAL_STEPS.map((step, i) => (
          <motion.span
            key={step}
            initial={shouldReduce ? false : { opacity: 0, y: 8 }}
            animate={inView ? { opacity: 1, y: 0 } : undefined}
            transition={{
              duration: 0.4,
              delay: i * 0.08,
              ease: EASE_EDITORIAL,
            }}
            className="inline-flex items-center"
          >
            <span
              className={`py-1 ${
                i === 0 || i === TRADITIONAL_STEPS.length - 1
                  ? 'font-semibold text-[#123D2A]'
                  : 'text-[#466052] line-through decoration-[#8FA195]/80'
              }`}
            >
              {step}
            </span>
            {i < TRADITIONAL_STEPS.length - 1 && (
              <motion.span
                initial={shouldReduce ? false : { scaleX: 0 }}
                animate={inView ? { scaleX: 1 } : undefined}
                transition={{ duration: 0.3, delay: i * 0.08 + 0.06 }}
                className="inline-flex origin-left"
              >
                <ArrowRight
                  className="w-3.5 h-3.5 mx-2 text-[#8FA195]"
                  aria-hidden="true"
                />
              </motion.span>
            )}
          </motion.span>
        ))}
      </div>
      <p className="mt-3 font-mono text-[11px] text-[#466052]/80">
        4 commission hops · slower transit &amp; price loss
      </p>
    </div>
  );
}

export function ProblemSolutionSection() {
  const shouldReduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const photoWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shouldReduce) return;
    const ctx = gsap.context(() => {
      if (photoWrapRef.current && sectionRef.current) {
        gsap.fromTo(
          photoWrapRef.current,
          { scale: 1.12, yPercent: -5 },
          {
            scale: 1.0,
            yPercent: 5,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.65,
              invalidateOnRefresh: true,
            },
          }
        );
      }
    }, sectionRef);

    return () => ctx.revert();
  }, [shouldReduce]);

  return (
    <section
      id="about"
      ref={sectionRef}
      className="py-24 lg:py-32 bg-[#F8FAF5] text-[#123D2A]"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        {/* Top Editorial Intro Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-stretch mb-20">
          <RevealBlock className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#4CAF50] mb-4">
              Why Farm2Connect exists
            </p>
            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.08] tracking-tight text-[#123D2A]">
              Fresh harvests lose value at every unnecessary handoff.
            </h2>
            <p className="mt-6 text-base sm:text-lg text-[#466052] leading-relaxed max-w-[56ch]">
              Across Indian agriculture, produce changes hands up to five times
              between the field and the grocery aisle. Growers receive too little
              for months of labor, while retailers pay inflated margins for older
              stock. Farm2Connect rebuilds the chain into one direct conversation.
            </p>

            {/* Value Retention Comparison Bars */}
            <div className="mt-10 pt-8 border-t border-[#123D2A]/12 space-y-6">
              <div>
                <div className="flex items-baseline justify-between gap-4 mb-2">
                  <span className="text-sm font-medium text-[#466052]">
                    Traditional supply chain · Farmer share
                  </span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#123D2A]">
                    38%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E3EAE0] overflow-hidden">
                  <motion.div
                    initial={shouldReduce ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: 0.38 }}
                    viewport={VIEWPORT_ONCE}
                    transition={{ duration: 0.95, ease: EASE_EDITORIAL }}
                    className="h-full origin-left rounded-full bg-[#8FA195] will-change-transform"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-4 mb-2">
                  <span className="text-sm font-semibold text-[#123D2A]">
                    Farm2Connect direct · Farmer share
                  </span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#123D2A]">
                    82%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E3EAE0] overflow-hidden">
                  <motion.div
                    initial={shouldReduce ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: 0.82 }}
                    viewport={VIEWPORT_ONCE}
                    transition={{
                      duration: 1.15,
                      delay: 0.16,
                      ease: EASE_EDITORIAL,
                    }}
                    className="h-full origin-left rounded-full bg-gradient-to-r from-[#123D2A] via-[#4CAF50] to-[#B7E36A] will-change-transform"
                  />
                </div>
              </div>
              <p className="text-xs text-[#466052]/80">
                Illustrative share of retail landed price based on fresh produce
                benchmark scenarios.
              </p>
            </div>
          </RevealBlock>

          {/* Editorial Farmer Portrait with GSAP Parallax */}
          <RevealBlock
            delay={0.12}
            className="lg:col-span-6 relative rounded-[28px] overflow-hidden bg-[#123D2A] min-h-[360px] lg:min-h-[480px]"
          >
            <div ref={photoWrapRef} className="w-full h-full will-change-transform">
              <SmoothImage
                src={ASSETS.farmerPortrait}
                alt="Indian farmer inspecting fresh tomatoes in a lush green field while using his smartphone"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#0B261A]/85 via-[#0B261A]/35 to-transparent pointer-events-none"
            />
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="text-sm font-medium text-[#B7E36A]">
                Sahyadri Ridge Farms · Nashik
              </p>
              <p className="mt-1 text-base sm:text-lg font-display font-semibold">
                Direct smartphone negotiations replace three rounds of mandi brokerage.
              </p>
            </div>
          </RevealBlock>
        </div>

        {/* Problem vs Solution Clean 2-Column Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Traditional Problem Column */}
          <RevealBlock className="rounded-3xl bg-[#EFF4E9] p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#466052]">
                The Traditional Model
              </p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#123D2A]">
                Six handoffs erode margin and freshness
              </h3>

              <TraditionalChainDiagram />

              <ul className="mt-8 space-y-4 border-t border-[#123D2A]/10 pt-7">
                {PROBLEM_POINTS.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-sm sm:text-base text-[#466052] leading-relaxed"
                  >
                    <Minus
                      className="w-4 h-4 mt-1 shrink-0 text-[#8FA195]"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </RevealBlock>

          {/* Farm2Connect Solution Column with Animated Connecting Bridge */}
          <RevealBlock
            delay={0.12}
            className="rounded-3xl bg-[#123D2A] text-[#F8FAF5] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="ambient-drift pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#B7E36A]/18 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="ambient-drift-alt pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#4CAF50]/18 blur-3xl"
            />

            <div className="relative z-10">
              <p className="text-xs font-semibold tracking-wide text-[#B7E36A]">
                With Farm2Connect
              </p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                One direct line from harvest to shelf
              </h3>

              <DirectBridgeIllustration />

              <ul className="mt-8 space-y-4 border-t border-white/15 pt-7">
                {SOLUTION_POINTS.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-sm sm:text-base text-white/86 leading-relaxed"
                  >
                    <Check
                      className="w-4 h-4 mt-1 shrink-0 text-[#B7E36A]"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </RevealBlock>
        </div>
      </div>
    </section>
  );
}
