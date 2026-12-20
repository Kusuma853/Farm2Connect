import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { PLATFORM_STATS, StatItem } from '../data/farmData';
import { EASE_EDITORIAL, STAGGER_CONTAINER, STAGGER_ITEM, VIEWPORT_ONCE } from './MotionPrimitives';

function AnimatedCounter({ item }: { item: StatItem }) {
  const shouldReduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.45 });
  const [display, setDisplay] = useState(shouldReduce ? item.value : 0);

  useEffect(() => {
    if (shouldReduce) {
      setDisplay(item.value);
      return;
    }
    if (!inView) return;
    const controls = animate(0, item.value, {
      duration: 1.65,
      ease: EASE_EDITORIAL,
      onUpdate: (latest) => {
        setDisplay(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [inView, item.value, shouldReduce]);

  return (
    <span ref={ref} className="font-mono tabular-nums tracking-tight">
      {item.prefix ?? ''}
      {display.toLocaleString('en-IN')}
      {item.suffix}
    </span>
  );
}

export function StatsSection() {
  const shouldReduce = useReducedMotion();

  return (
    <section
      aria-label="Platform reach and impact"
      className="relative bg-[#123D2A] text-[#F8FAF5] border-b border-white/10 overflow-hidden"
    >
      {/* Subtle drifting gradient sheen */}
      <div
        aria-hidden="true"
        className="gradient-pan pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#4CAF50]/8 to-transparent"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-14 lg:py-16">
        <motion.div
          variants={STAGGER_CONTAINER}
          initial={shouldReduce ? false : 'hidden'}
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10"
        >
          {PLATFORM_STATS.map((item, idx) => (
            <motion.div
              key={item.label}
              variants={STAGGER_ITEM}
              className={`relative ${idx !== 0 ? 'lg:pl-8' : ''}`}
            >
              {idx !== 0 && (
                <motion.span
                  aria-hidden="true"
                  initial={shouldReduce ? false : { scaleY: 0 }}
                  whileInView={{ scaleY: 1 }}
                  viewport={VIEWPORT_ONCE}
                  transition={{ duration: 0.7, delay: idx * 0.08, ease: EASE_EDITORIAL }}
                  className="hidden lg:block absolute left-0 top-1 bottom-1 w-[1px] origin-top bg-white/14"
                />
              )}
              <div className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold text-[#B7E36A] leading-none">
                <AnimatedCounter item={item} />
              </div>
              <p className="mt-3 text-sm sm:text-base font-medium text-white">
                {item.label}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-white/65">
                {item.detail}
              </p>
            </motion.div>
          ))}
        </motion.div>
        <p className="mt-8 text-xs text-white/50">
          Illustrative demo metrics representing projected regional network scale.
        </p>
      </div>
    </section>
  );
}
