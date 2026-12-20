import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { FAQ_ITEMS, TESTIMONIALS } from '../data/farmData';
import {
  EASE_EDITORIAL,
  RevealBlock,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  TiltCard,
  VIEWPORT_ONCE,
} from './MotionPrimitives';

export function TestimonialsFaqSection() {
  const shouldReduce = useReducedMotion();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section className="py-24 lg:py-32 bg-[#F8FAF5] text-[#123D2A]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        {/* Testimonials */}
        <RevealBlock className="max-w-2xl mb-14">
          <p className="text-sm font-semibold text-[#4CAF50] mb-3">
            Voices From the Field
          </p>
          <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.08] tracking-tight text-[#123D2A]">
            Trusted by growers, FPOs, and fresh retail buyers.
          </h2>
        </RevealBlock>

        <motion.div
          variants={STAGGER_CONTAINER}
          initial={shouldReduce ? false : 'hidden'}
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 md:grid-cols-3 gap-7 mb-28"
        >
          {TESTIMONIALS.map((item) => (
            <motion.div key={item.name} variants={STAGGER_ITEM}>
              <TiltCard maxTilt={4} glareTone="light" className="h-full rounded-3xl">
                <figure className="h-full rounded-3xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50]/40 p-8 flex flex-col justify-between transition-colors duration-300">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#4CAF50] mb-5">
                      {item.outcome}
                    </p>
                    <blockquote className="text-sm sm:text-base text-[#123D2A]/90 leading-relaxed">
                      &ldquo;{item.quote}&rdquo;
                    </blockquote>
                  </div>
                  <figcaption className="mt-8 pt-5 border-t border-[#123D2A]/10">
                    <p className="font-display font-bold text-base text-[#123D2A]">
                      {item.name}
                    </p>
                    <p className="text-xs text-[#466052] mt-0.5">
                      {item.role} · {item.organization}
                    </p>
                  </figcaption>
                </figure>
              </TiltCard>
            </motion.div>
          ))}
        </motion.div>

        {/* FAQ Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start pt-8 border-t border-[#123D2A]/10">
          <RevealBlock className="lg:col-span-4 lg:sticky lg:top-28">
            <p className="text-sm font-semibold text-[#4CAF50] mb-3">
              Common Questions
            </p>
            <h2 className="font-display font-bold text-[clamp(1.85rem,3vw,2.6rem)] leading-[1.1] tracking-tight text-[#123D2A]">
              Everything you need to know before your first trade.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#466052] leading-relaxed">
              Still have a question about farmer verification, grading, or bulk
              retail procurement? Reach our desk directly below.
            </p>
          </RevealBlock>

          <RevealBlock
            delay={0.08}
            className="lg:col-span-8 divide-y divide-[#123D2A]/12 border-b border-[#123D2A]/12"
          >
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="py-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="group w-full py-5 flex items-center justify-between gap-6 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4CAF50] rounded-lg"
                  >
                    <span className="font-display text-lg sm:text-xl font-semibold text-[#123D2A] group-hover:text-[#1B4E37] transition-colors leading-snug">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#466052] transition-transform duration-300 ease-out ${
                        isOpen ? 'rotate-180 text-[#123D2A]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        initial={shouldReduce ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={shouldReduce ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
                        className="overflow-hidden"
                      >
                        <p className="pb-6 pr-8 text-sm sm:text-base text-[#466052] leading-relaxed">
                          {faq.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </RevealBlock>
        </div>
      </div>
    </section>
  );
}
