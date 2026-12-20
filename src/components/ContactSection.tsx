import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import { useState } from 'react';
import { MagneticButton } from './MagneticButton';
import { EASE_EDITORIAL, RevealBlock } from './MotionPrimitives';

export function ContactSection() {
  const shouldReduce = useReducedMotion();
  const [name, setName] = useState('');
  const [role, setRole] = useState<'Farmer' | 'Retailer' | 'FPO'>('Farmer');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedContact = contact.trim();
    const trimmedMsg = message.trim();

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
    const isPhone = /^[+\d][\d\s-]{7,}$/.test(trimmedContact);
    if (!isEmail && !isPhone) {
      setError('Please enter a valid email address or mobile number.');
      return;
    }
    if (trimmedMsg.length < 10) {
      setError('Please share a brief note (at least 10 characters).');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  return (
    <section
      id="contact"
      className="py-24 lg:py-32 bg-[#EFF4E9] text-[#123D2A]"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        <RevealBlock className="rounded-[32px] bg-[#123D2A] text-[#F8FAF5] p-8 sm:p-12 lg:p-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start relative overflow-hidden">
          <div
            aria-hidden="true"
            className="ambient-drift pointer-events-none absolute -bottom-28 -left-24 w-96 h-96 rounded-full bg-[#B7E36A]/18 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="ambient-drift-alt pointer-events-none absolute -top-20 right-1/4 w-80 h-80 rounded-full bg-[#4CAF50]/18 blur-[110px]"
          />

          {/* Left Info */}
          <div className="lg:col-span-5 relative z-10">
            <p className="text-sm font-semibold text-[#B7E36A] mb-3">
              Get in Touch
            </p>
            <h2 className="font-display font-bold text-[clamp(2rem,3.4vw,2.9rem)] leading-[1.08] tracking-tight text-white">
              Partner with Farm2Connect in your region.
            </h2>
            <p className="mt-5 text-sm sm:text-base text-white/76 leading-relaxed max-w-[44ch]">
              Whether you grow fresh produce, manage a village FPO, or source
              for retail stores and restaurants, our onboarding team will help
              you get started.
            </p>

            <div className="mt-10 space-y-5 text-sm text-white/85">
              <div className="flex items-start gap-3.5">
                <Mail className="w-5 h-5 text-[#B7E36A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-white">hello@farm2connect.in</p>
                  <p className="text-xs text-white/60 mt-0.5">
                    Partner & procurement inquiries
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Phone className="w-5 h-5 text-[#B7E36A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-mono tabular-nums font-medium text-white">
                    +91 20 4852 1900
                  </p>
                  <p className="text-xs text-white/60 mt-0.5">
                    Mon–Sat · 8:00 AM to 7:00 PM IST
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <MapPin className="w-5 h-5 text-[#B7E36A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-white">Pune & Nashik Desks</p>
                  <p className="text-xs text-white/60 mt-0.5">
                    Maharashtra Agritech Corridor, India
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 relative z-10">
            <AnimatePresence mode="wait">
              {submitted ? (
                <motion.div
                  key="submitted"
                  initial={shouldReduce ? false : { opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={shouldReduce ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.32, ease: EASE_EDITORIAL }}
                  className="rounded-3xl bg-white/10 border border-white/15 p-8 sm:p-10 backdrop-blur-md"
                >
                  <CheckCircle2 className="w-10 h-10 text-[#B7E36A] mb-4" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Thanks for reaching out, {name}.
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed max-w-[46ch]">
                    We recorded your {role.toLowerCase()} inquiry in this preview.
                    Our regional team typically responds within one business day.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setContact('');
                      setMessage('');
                    }}
                    className="mt-6 px-6 py-2.5 rounded-full bg-[#B7E36A] text-[#123D2A] font-semibold text-sm hover:bg-[#c8ed82] transition-colors cursor-pointer"
                  >
                    Send Another Message
                  </button>
                </motion.div>
              ) : (
                <motion.form
                  key="form"
                  onSubmit={handleSubmit}
                  noValidate
                  initial={shouldReduce ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduce ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.32, ease: EASE_EDITORIAL }}
                  className="rounded-3xl bg-white text-[#123D2A] p-7 sm:p-9 space-y-5 shadow-xl"
                >
                  {/* Role selector with layoutId sliding indicator */}
                  <div>
                    <span className="block text-xs font-semibold text-[#466052] mb-2">
                      I am joining as a
                    </span>
                    <div className="inline-flex items-center p-1 rounded-full bg-[#EFF4E9] gap-1">
                      {(['Farmer', 'Retailer', 'FPO'] as const).map((option) => {
                        const active = role === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setRole(option)}
                            className={`relative px-4 py-1.5 text-xs sm:text-sm font-medium rounded-full transition-colors cursor-pointer ${
                              active
                                ? 'text-white'
                                : 'text-[#466052] hover:text-[#123D2A]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="contact-role-pill"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 32,
                                }}
                                className="absolute inset-0 rounded-full bg-[#123D2A]"
                              />
                            )}
                            <span className="relative z-10">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                      >
                        Full name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ramesh Kulkarni"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] placeholder:text-[#466052]/60 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-info"
                        className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                      >
                        Email or phone
                      </label>
                      <input
                        id="contact-info"
                        type="text"
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="you@farm.in or +91 98..."
                        className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] placeholder:text-[#466052]/60 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-msg"
                      className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                    >
                      How can we help?
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us about your crops, monthly volume, or sourcing hubs..."
                      className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] placeholder:text-[#466052]/60 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
                    />
                  </div>

                  {error && (
                    <motion.p
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-xs font-medium text-red-700"
                    >
                      {error}
                    </motion.p>
                  )}

                  <MagneticButton
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] font-semibold text-sm hover:bg-[#1B4E37] transition-colors cursor-pointer"
                  >
                    <span>Send Inquiry</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
                  </MagneticButton>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </RevealBlock>
      </div>
    </section>
  );
}
