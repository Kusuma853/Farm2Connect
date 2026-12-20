import { motion, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowRight, Sprout } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ASSETS, HERO_FLOATING_CROPS } from '../data/farmData';
import { MagneticButton } from './MagneticButton';
import { EASE_EDITORIAL, SmoothImage, TiltCard } from './MotionPrimitives';

gsap.registerPlugin(ScrollTrigger);

interface HeroSectionProps {
  onExploreMarketplace: () => void;
  onJoinAsFarmer: () => void;
  onSelectCropById: (id: string) => void;
}

const LINE_ONE = ['From', 'Farm', 'to', 'Market.'];
const LINE_TWO = ['Without', 'the', 'Middleman.'];

// Distinct organic float paths (prime-ish durations so cards never sync up)
const ORGANIC_FLOAT = [
  { y: [0, -11, 2, -6, 0], x: [0, 3, -2, 1, 0], rotate: [-0.6, 0.5, -0.2, 0.3, -0.6], duration: 8.6 },
  { y: [0, 8, -9, 3, 0], x: [0, -3, 2, -1, 0], rotate: [0.5, -0.5, 0.3, -0.2, 0.5], duration: 9.8 },
  { y: [0, -8, 6, -4, 0], x: [0, -2, 3, 0, 0], rotate: [0.4, -0.3, 0.6, -0.2, 0.4], duration: 9.1 },
  { y: [0, 10, -7, 4, 0], x: [0, 2, -3, 1, 0], rotate: [-0.5, 0.4, -0.4, 0.2, -0.5], duration: 10.7 },
];

export function HeroSection({
  onExploreMarketplace,
  onJoinAsFarmer,
  onSelectCropById,
}: HeroSectionProps) {
  const shouldReduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLImageElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const cardsClusterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shouldReduce) return;
    const ctx = gsap.context(() => {
      if (bgRef.current && sectionRef.current) {
        gsap.fromTo(
          bgRef.current,
          { scale: 1.1, yPercent: -3 },
          {
            scale: 1.02,
            yPercent: 16,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.75,
              invalidateOnRefresh: true,
            },
          }
        );
      }

      if (cardsClusterRef.current && sectionRef.current) {
        gsap.to(cardsClusterRef.current, {
          y: -58,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.9,
            invalidateOnRefresh: true,
          },
        });
      }

      if (scrimRef.current && sectionRef.current) {
        gsap.to(scrimRef.current, {
          opacity: 0.92,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }
    }, sectionRef);

    return () => ctx.revert();
  }, [shouldReduce]);

  return (
    <section
      id="home"
      ref={sectionRef}
      className="relative min-h-[min(100svh,920px)] flex items-center overflow-hidden bg-[#0B261A] pt-28 pb-20 lg:pt-32 lg:pb-24"
    >
      {/* Parallax Aerial Indian Farmland Backdrop */}
      <div className="absolute inset-0 overflow-hidden">
        <motion.div
          initial={shouldReduce ? false : { opacity: 0.55 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.1, ease: EASE_EDITORIAL }}
          className="w-full h-full"
        >
          <img
            ref={bgRef}
            src={ASSETS.heroFarmland}
            alt="Aerial golden hour view of lush green terraced Indian farmland"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center will-change-transform"
          />
        </motion.div>

        {/* Measured contrast scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B261A]/92 via-[#123D2A]/70 to-[#0B261A]/42"
        />
        <div
          ref={scrimRef}
          aria-hidden="true"
          className="absolute inset-0 opacity-65 bg-gradient-to-t from-[#0B261A] via-[#0B261A]/15 to-[#0B261A]/50 will-change-[opacity]"
        />

        {/* Animated atmospheric gradients (compositor-only) */}
        <div
          aria-hidden="true"
          className="ambient-drift pointer-events-none absolute -bottom-36 left-1/4 w-[580px] h-[580px] rounded-full bg-[#B7E36A]/20 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="ambient-drift-alt pointer-events-none absolute top-10 right-10 w-[420px] h-[420px] rounded-full bg-[#4CAF50]/20 blur-[110px]"
        />
      </div>

      {/* Main Hero Grid */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* Left Copy Column */}
        <div className="lg:col-span-7 max-w-2xl">
          <motion.p
            initial={shouldReduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.18, ease: EASE_EDITORIAL }}
            className="text-sm font-medium text-[#B7E36A] tracking-wide mb-5 flex items-center gap-2.5"
          >
            <span>Direct Agricultural Marketplace</span>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <span className="text-white/80">India</span>
          </motion.p>

          {/* Cinematic word-by-word masked reveal */}
          <h1 className="font-display font-bold text-white tracking-[-0.025em] leading-[1.06] text-[clamp(2.45rem,4.8vw,4.35rem)]">
            <span className="flex flex-wrap gap-x-[0.26em]">
              {LINE_ONE.map((word, idx) => (
                <span key={word} className="inline-block overflow-hidden pb-1">
                  <motion.span
                    className="inline-block will-change-transform"
                    initial={shouldReduce ? false : { y: '110%', opacity: 0 }}
                    animate={{ y: '0%', opacity: 1 }}
                    transition={{
                      duration: 0.78,
                      delay: 0.24 + idx * 0.065,
                      ease: EASE_EDITORIAL,
                    }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </span>

            <span className="flex flex-wrap gap-x-[0.26em] mt-0.5">
              {LINE_TWO.map((word, idx) => (
                <span key={word} className="inline-block overflow-hidden pb-1">
                  <motion.span
                    className={`inline-block will-change-transform ${
                      word === 'Middleman.' ? 'text-[#B7E36A]' : ''
                    }`}
                    initial={shouldReduce ? false : { y: '110%', opacity: 0 }}
                    animate={{ y: '0%', opacity: 1 }}
                    transition={{
                      duration: 0.82,
                      delay: 0.48 + idx * 0.08,
                      ease: EASE_EDITORIAL,
                    }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </span>
          </h1>

          <motion.p
            initial={shouldReduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.68, ease: EASE_EDITORIAL }}
            className="mt-6 text-base sm:text-lg text-white/85 leading-relaxed max-w-[54ch]"
          >
            Empowering farmers. Connecting markets. Building a smarter agricultural
            future. Trade graded fresh harvests directly with verified buyers and
            retailers at transparent farm-gate prices.
          </motion.p>

          <motion.div
            initial={shouldReduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.68, delay: 0.82, ease: EASE_EDITORIAL }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <MagneticButton
              onClick={onExploreMarketplace}
              className="group inline-flex items-center gap-2.5 bg-[#B7E36A] text-[#123D2A] font-semibold text-sm sm:text-base px-7 py-3.5 rounded-full hover:bg-[#c8ed82] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shadow-[0_14px_34px_-12px_rgba(183,227,106,0.45)]"
            >
              <span>Explore Marketplace</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
            </MagneticButton>

            <MagneticButton
              onClick={onJoinAsFarmer}
              className="inline-flex items-center gap-2.5 bg-white/10 backdrop-blur-md text-white border border-white/25 font-semibold text-sm sm:text-base px-7 py-3.5 rounded-full hover:bg-white/18 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A]"
            >
              <Sprout className="w-4 h-4 text-[#B7E36A]" />
              <span>Join as Farmer</span>
            </MagneticButton>
          </motion.div>

          <motion.div
            initial={shouldReduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.75, delay: 0.96, ease: EASE_EDITORIAL }}
            className="mt-10 pt-7 border-t border-white/15 flex flex-wrap items-center gap-x-8 gap-y-3 text-xs sm:text-sm text-white/76"
          >
            <span>Direct negotiation</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>Zero commission layers</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>Quality-graded harvest lots</span>
          </motion.div>
        </div>

        {/* Right Floating Crop Cards Constellation with Organic Motion & 3D Tilt */}
        <div
          ref={cardsClusterRef}
          className="lg:col-span-5 relative will-change-transform"
        >
          <div className="grid grid-cols-2 gap-4 sm:gap-5">
            {HERO_FLOATING_CROPS.map((crop, idx) => {
              const drift = ORGANIC_FLOAT[idx % ORGANIC_FLOAT.length];
              return (
                <motion.div
                  key={crop.id}
                  initial={shouldReduce ? false : { opacity: 0, y: 32, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.78,
                    delay: 0.42 + idx * 0.1,
                    ease: EASE_EDITORIAL,
                  }}
                  className={idx === 1 || idx === 3 ? 'sm:translate-y-7' : ''}
                >
                  <motion.div
                    animate={
                      shouldReduce
                        ? undefined
                        : {
                            y: drift.y,
                            x: drift.x,
                            rotate: drift.rotate,
                          }
                    }
                    transition={
                      shouldReduce
                        ? undefined
                        : {
                            duration: drift.duration,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }
                    }
                    className="will-change-transform"
                  >
                    <TiltCard maxTilt={7} glareTone="lime" className="rounded-2xl">
                      <button
                        type="button"
                        onClick={() => onSelectCropById(crop.id)}
                        className="group relative w-full text-left rounded-2xl overflow-hidden bg-[#0E2E20]/82 backdrop-blur-xl border border-white/18 hover:border-[#B7E36A]/65 transition-colors duration-300 shadow-[0_24px_50px_-20px_rgba(0,0,0,0.68)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A]"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 inset-x-0 h-[1px] z-10 bg-gradient-to-r from-transparent via-[#B7E36A]/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        />
                        <div className="aspect-[4/3] w-full overflow-hidden bg-[#123D2A]">
                          <SmoothImage
                            src={crop.image}
                            alt={`${crop.name} harvested in ${crop.origin}`}
                            eager
                            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                          />
                        </div>
                        <div className="p-3.5 sm:p-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                              {crop.name}
                            </h3>
                            <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#B7E36A] shrink-0">
                              {crop.price}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-white/72 truncate">
                            {crop.origin} · Grade {crop.grade} · {crop.delta}
                          </p>
                        </div>
                      </button>
                    </TiltCard>
                  </motion.div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle Scroll Cue */}
      {!shouldReduce && (
        <motion.a
          href="#marketplace"
          aria-label="Scroll to explore"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 1.1, ease: EASE_EDITORIAL }}
          className="hidden sm:inline-flex items-center gap-2 text-xs text-white/60 hover:text-[#B7E36A] transition-colors absolute bottom-6 left-1/2 -translate-x-1/2 z-10"
        >
          <span>Scroll to explore</span>
          <motion.span
            animate={{ y: [0, 4, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </motion.span>
        </motion.a>
      )}
    </section>
  );
}
