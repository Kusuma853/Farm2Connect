import { motion, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Handshake, PackageCheck, Search, Upload } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  RevealBlock,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  TiltCard,
  VIEWPORT_ONCE,
} from './MotionPrimitives';

gsap.registerPlugin(ScrollTrigger);

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Farmer lists crops',
    description:
      'Growers upload harvest photos, quality grade, expected tonnage, moisture or Brix details, and their target farm-gate price in under two minutes.',
    meta: 'Mobile-first listing',
    icon: Upload,
  },
  {
    number: '02',
    title: 'Retailer discovers crops',
    description:
      'Verified grocers, hotels, and supermarket buyers filter fresh supply by crop category, quality grade, harvest freshness, and proximity to their hub.',
    meta: 'Smart matching',
    icon: Search,
  },
  {
    number: '03',
    title: 'Both negotiate directly',
    description:
      'No commission brokers stand in the middle. Farmers and buyers propose transparent prices, confirm bulk weights, and agree on pickup schedules directly.',
    meta: 'Transparent offers',
    icon: Handshake,
  },
  {
    number: '04',
    title: 'Deal completed',
    description:
      'Once both sides agree, the lot is locked with clear dispatch documentation, verified weight notes, and faster farm-to-shelf settlement.',
    meta: 'Same-day confirmation',
    icon: PackageCheck,
  },
];

export function HowItWorksSection() {
  const shouldReduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const progressLineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shouldReduce) return;
    const ctx = gsap.context(() => {
      if (progressLineRef.current && sectionRef.current) {
        gsap.fromTo(
          progressLineRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 68%',
              end: 'bottom 76%',
              scrub: 0.6,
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
      id="how-it-works"
      ref={sectionRef}
      className="py-24 lg:py-32 bg-[#0B261A] text-[#F8FAF5] relative overflow-hidden"
    >
      {/* Subtle organic lime & forest drifting gradients */}
      <div
        aria-hidden="true"
        className="ambient-drift pointer-events-none absolute top-1/4 -left-32 w-[480px] h-[480px] rounded-full bg-[#4CAF50]/16 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="ambient-drift-alt pointer-events-none absolute bottom-0 -right-24 w-[420px] h-[420px] rounded-full bg-[#B7E36A]/10 blur-[130px]"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-16">
          <RevealBlock className="max-w-2xl">
            <p className="text-sm font-semibold text-[#B7E36A] mb-3">
              How It Works
            </p>
            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.08] tracking-tight text-white">
              Four direct steps from field harvest to confirmed order.
            </h2>
          </RevealBlock>
          <RevealBlock delay={0.1}>
            <p className="text-sm sm:text-base text-white/70 max-w-[38ch] leading-relaxed">
              Built to feel effortless on a rural smartphone and rigorous enough for
              high-volume urban procurement teams.
            </p>
          </RevealBlock>
        </div>

        {/* Desktop GSAP ScrollTrigger Progress Track */}
        <div className="hidden lg:block relative h-[2px] w-full bg-white/12 mb-12 overflow-hidden rounded-full">
          <div
            ref={progressLineRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#4CAF50] via-[#B7E36A] to-[#B7E36A] will-change-transform"
          />
        </div>

        <motion.div
          variants={STAGGER_CONTAINER}
          initial={shouldReduce ? false : 'hidden'}
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-7"
        >
          {WORKFLOW_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <motion.div key={step.number} variants={STAGGER_ITEM}>
                <TiltCard
                  maxTilt={5}
                  glareTone="lime"
                  className="h-full rounded-3xl"
                >
                  <article className="group h-full flex flex-col justify-between rounded-3xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/10 hover:border-[#B7E36A]/45 p-7 transition-colors duration-300">
                    <div>
                      <div className="flex items-center justify-between mb-8">
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#B7E36A]">
                          {step.number}
                        </span>
                        <div className="w-11 h-11 rounded-2xl bg-[#123D2A] border border-white/12 flex items-center justify-center text-[#B7E36A] transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-105">
                          <Icon className="w-5 h-5" strokeWidth={1.8} />
                        </div>
                      </div>
                      <h3 className="font-display text-xl font-bold text-white leading-snug">
                        {step.title}.
                      </h3>
                      <p className="mt-3 text-sm text-white/74 leading-relaxed">
                        {step.description}
                      </p>
                    </div>

                    <p className="mt-8 pt-4 border-t border-white/10 text-xs font-medium text-white/55">
                      {step.meta}
                    </p>
                  </article>
                </TiltCard>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
