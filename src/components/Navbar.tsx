import { AnimatePresence, motion } from 'framer-motion';
import { Menu, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFirebaseAuth } from './FirebaseProvider';
import { Logo } from './Logo';
import { EASE_EDITORIAL, ScrollProgressBar } from './MotionPrimitives';

interface NavbarProps {
  onNavigate: (path: string, presetRole?: 'farmer' | 'retailer' | 'bulk_buyer') => void;
  onOpenDashboard: () => void;
}

const NAV_LINKS = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'marketplace', label: 'Marketplace', href: '#marketplace' },
  { id: 'assistant', label: 'AI Assistant', href: '#assistant' },
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
  { id: 'about', label: 'About', href: '#about' },
];

export function Navbar({ onNavigate, onOpenDashboard }: NavbarProps) {
  const { user, profile, isAdmin } = useFirebaseAuth();
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [mobileOpen, setMobileOpen] = useState(false);

  const firstName = profile?.displayName?.split(' ')[0] || user?.displayName?.split(' ')[0] || 'Account';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Track visible section for animated layoutId active underline
  useEffect(() => {
    const sections = NAV_LINKS.map((l) => document.getElementById(l.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-32% 0px -48% 0px', threshold: [0.1, 0.3, 0.6] }
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.12, ease: EASE_EDITORIAL }}
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'glass-light border-b border-[#123D2A]/10 py-3.5 shadow-card'
          : 'bg-transparent border-b border-white/0 py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-10 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#home"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] rounded-lg shrink-0 transition-transform duration-200 hover:scale-[1.02]"
        >
          <Logo tone={scrolled ? 'dark' : 'light'} />
        </a>

        {/* Zone 2: Primary Navigation Links with layoutId indicator */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-8" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  if (link.id === 'marketplace') {
                    e.preventDefault();
                    onNavigate('/marketplace');
                    return;
                  }
                  if (link.id === 'assistant') {
                    e.preventDefault();
                    onNavigate('/assistant');
                    return;
                  }
                  setActiveSection(link.id);
                }}
                className={`group relative text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] rounded ${
                  scrolled
                    ? isActive
                      ? 'text-[#123D2A]'
                      : 'text-[#123D2A]/72 hover:text-[#123D2A]'
                    : isActive
                      ? 'text-white'
                      : 'text-white/80 hover:text-white'
                }`}
              >
                {link.label}
                {isActive ? (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className={`absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full ${
                      scrolled ? 'bg-[#4CAF50]' : 'bg-[#B7E36A]'
                    }`}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-200 ${
                      scrolled ? 'bg-[#4CAF50]/60' : 'bg-[#B7E36A]/65'
                    }`}
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Auth Actions or Account Trigger */}
        <div className="hidden md:flex items-center gap-5 shrink-0">
          {user && profile ? (
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onOpenDashboard}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                scrolled
                  ? 'bg-[#123D2A] text-[#F8FAF5] hover:bg-[#1B4E37]'
                  : 'bg-[#B7E36A] text-[#123D2A] hover:bg-[#c8ed82]'
              }`}
            >
              <User className="w-4 h-4" />
              <span>
                {firstName}
                {isAdmin ? ' · Admin' : ''}
              </span>
            </motion.button>
          ) : (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('/login')}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-2 px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] rounded ${
                  scrolled
                    ? 'text-[#123D2A] hover:text-[#4CAF50]'
                    : 'text-white/92 hover:text-[#B7E36A]'
                }`}
              >
                Login
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                onClick={() => onNavigate('/register', 'farmer')}
                className={`px-5 py-2.5 text-sm font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] cursor-pointer ${
                  scrolled
                    ? 'bg-[#123D2A] text-[#F8FAF5] hover:bg-[#1B4E37]'
                    : 'bg-[#B7E36A] text-[#123D2A] hover:bg-[#c8ed82]'
                }`}
              >
                Get Started
              </motion.button>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          className={`md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors ${
            scrolled
              ? 'text-[#123D2A] hover:bg-[#123D2A]/8'
              : 'text-white hover:bg-white/15'
          }`}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </motion.button>
      </div>

      {/* Hairline scroll progress rail */}
      {scrolled && <ScrollProgressBar />}

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            className="md:hidden glass-dark text-[#F8FAF5] border border-white/12 mt-3 mx-4 rounded-2xl p-6 shadow-elevated"
          >
            <nav className="flex flex-col gap-1">
              {NAV_LINKS.map((link, idx) => (
                <motion.a
                  key={link.href}
                  href={link.href}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.04, duration: 0.22 }}
                  onClick={(e) => {
                    setMobileOpen(false);
                    if (link.id === 'marketplace') {
                      e.preventDefault();
                      onNavigate('/marketplace');
                      return;
                    }
                    if (link.id === 'assistant') {
                      e.preventDefault();
                      onNavigate('/assistant');
                    }
                  }}
                  className="py-3 text-base font-medium text-white/90 hover:text-[#B7E36A] border-b border-white/10 last:border-b-0 transition-colors"
                >
                  {link.label}
                </motion.a>
              ))}
            </nav>
            <div className="flex items-center gap-3 mt-5 pt-2">
              {user && profile ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenDashboard();
                  }}
                  className="flex-1 py-3 text-sm font-semibold rounded-full bg-[#B7E36A] text-[#123D2A] hover:bg-[#c8ed82] transition-colors"
                >
                  Open Dashboard ({firstName})
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate('/login');
                    }}
                    className="flex-1 py-3 text-sm font-medium rounded-full border border-white/25 text-white hover:bg-white/10 transition-colors"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate('/register', 'farmer');
                    }}
                    className="flex-1 py-3 text-sm font-semibold rounded-full bg-[#B7E36A] text-[#123D2A] hover:bg-[#c8ed82] transition-colors"
                  >
                    Get Started
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
