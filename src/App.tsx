/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Loader2, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiAssistantHub } from './components/ai/AiAssistantHub';
import { AuthModal } from './components/AuthModal';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
} from './components/AuthPages';
import { ContactSection } from './components/ContactSection';
import { CropNegotiationDrawer } from './components/CropNegotiationDrawer';
import { FeaturesBentoSection } from './components/FeaturesBentoSection';
import {
  AuthSessionResult,
  getDashboardPathForSession,
  useFirebaseAuth,
} from './components/FirebaseProvider';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { MarketplaceSection } from './components/MarketplaceSection';
import { EASE_EDITORIAL, IntroLoader } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { ProblemSolutionSection } from './components/ProblemSolutionSection';
import { FarmerDashboardApp } from './components/farmer/FarmerDashboardApp';
import { RetailerMarketplaceApp } from './components/marketplace/RetailerMarketplaceApp';
import {
  AdminDashboard,
  RetailerDashboard,
} from './components/RoleDashboards';
import { StatsSection } from './components/StatsSection';
import { TestimonialsFaqSection } from './components/TestimonialsFaqSection';
import {
  ToastBanner,
  ToastMessage,
  ToastTone,
} from './components/ToastBanner';
import {
  DEMO_MARKETPLACE_ITEMS,
  mapLiveToMarketplaceItem,
} from './data/demoMarketplace';
import { CROP_LISTINGS, CropListing } from './data/farmData';
import {
  CropListingRecord,
  fetchPublishedCropListings,
  MarketplaceRole,
} from './lib/farmFirestore';

type AppRoute =
  | '/'
  | '/marketplace'
  | '/assistant'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/dashboard/farmer'
  | '/dashboard/retailer'
  | '/dashboard/admin';

function normalizePath(raw: string): AppRoute {
  const clean = raw.replace(/\/+$/, '') || '/';
  if (
    clean === '/marketplace' ||
    clean === '/assistant' ||
    clean === '/login' ||
    clean === '/register' ||
    clean === '/forgot-password' ||
    clean === '/dashboard/farmer' ||
    clean === '/dashboard/retailer' ||
    clean === '/dashboard/admin'
  ) {
    return clean;
  }
  return '/';
}

export default function App() {
  const { authReady, loadingProfile, user, profile, isAdmin, needsOnboarding } =
    useFirebaseAuth();

  const [route, setRoute] = useState<AppRoute>(() =>
    normalizePath(window.location.pathname)
  );
  const [registerRole, setRegisterRole] = useState<MarketplaceRole>('farmer');
  const [selectedCrop, setSelectedCrop] = useState<
    CropListing | CropListingRecord | null
  >(null);
  const [liveListings, setLiveListings] = useState<CropListingRecord[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showIntroLoader] = useState<boolean>(() => {
    try {
      if (window.sessionStorage.getItem('f2c_intro_seen') === '1') return false;
      window.sessionStorage.setItem('f2c_intro_seen', '1');
      return normalizePath(window.location.pathname) === '/';
    } catch {
      return normalizePath(window.location.pathname) === '/';
    }
  });
  const guardNotifiedRef = useRef<string>('');

  const marketplaceItemsForAi = useMemo(
    () => [
      ...liveListings.map(mapLiveToMarketplaceItem),
      ...DEMO_MARKETPLACE_ITEMS,
    ],
    [liveListings]
  );

  const addToast = useCallback(
    (tone: ToastTone, title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const navigate = useCallback(
    (nextPath: string, presetRole?: MarketplaceRole) => {
      const target = normalizePath(nextPath);
      if (presetRole) {
        setRegisterRole(presetRole);
      }
      if (window.location.pathname !== target) {
        window.history.pushState({}, '', target);
      }
      setRoute(target);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshMarketplace = useCallback(async () => {
    setLoadingLive(true);
    try {
      const rows = await fetchPublishedCropListings();
      setLiveListings(rows);
    } catch {
      // Fall back gracefully to preview showcase items if offline or uninitialized
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    void refreshMarketplace();
  }, [refreshMarketplace]);

  // Protected route guard & role-based redirection
  useEffect(() => {
    if (!authReady) return;
    const isDashboard = route.startsWith('/dashboard/');
    const isAuthPage =
      route === '/login' ||
      route === '/register' ||
      route === '/forgot-password';

    if (isDashboard && !user) {
      const key = `unauth:${route}`;
      if (guardNotifiedRef.current !== key) {
        guardNotifiedRef.current = key;
        addToast('info', 'Please sign in', 'Login to access your Farm2Connect dashboard.');
      }
      navigate('/login');
      return;
    }

    if (user && !loadingProfile && profile) {
      const expected = normalizePath(
        getDashboardPathForSession(profile, isAdmin)
      );
      if (isAuthPage && !needsOnboarding) {
        navigate(expected);
        return;
      }
      if (isDashboard && route !== expected) {
        navigate(expected);
      }
    }
  }, [
    authReady,
    loadingProfile,
    user,
    profile,
    isAdmin,
    needsOnboarding,
    route,
    navigate,
    addToast,
  ]);

  const handleAuthSuccess = useCallback(
    (result: AuthSessionResult, notice: string) => {
      guardNotifiedRef.current = '';
      if (result.profile) {
        addToast('success', notice);
        navigate(getDashboardPathForSession(result.profile, result.isAdmin));
      }
    },
    [addToast, navigate]
  );

  const handleOpenDashboard = useCallback(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    navigate(getDashboardPathForSession(profile, isAdmin));
  }, [user, profile, isAdmin, navigate]);

  const handleExploreMarketplace = useCallback(() => {
    navigate('/marketplace');
  }, [navigate]);

  const handleSelectCropById = useCallback(
    (id: string) => {
      const liveMatch = liveListings.find((item) => item.id === id);
      if (liveMatch) {
        setSelectedCrop(liveMatch);
        return;
      }
      const found = CROP_LISTINGS.find((item) => item.id === id);
      if (found) setSelectedCrop(found);
    },
    [liveListings]
  );

  const renderDashboardGate = () => {
    if (!authReady || (user && loadingProfile)) {
      return (
        <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A] flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#123D2A]/10 shadow-card p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF4E9] text-[#4CAF50] flex items-center justify-center mx-auto">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
            <div>
              <p className="font-display text-lg font-bold text-[#123D2A]">
                Preparing your workspace
              </p>
              <p className="mt-1 text-xs text-[#466052]">
                Connecting securely to your Farm2Connect account...
              </p>
            </div>
            <div className="h-1.5 w-full rounded-full shimmer-surface" />
          </div>
        </div>
      );
    }
    if (!user || !profile) {
      return null;
    }
    if (route === '/dashboard/admin' && isAdmin) {
      return (
        <AdminDashboard
          onNavigate={(p) => navigate(p)}
          onListingsChanged={() => void refreshMarketplace()}
          onToast={addToast}
        />
      );
    }
    if (route === '/dashboard/farmer' && profile.role === 'farmer') {
      return (
        <FarmerDashboardApp
          onNavigate={(p) => navigate(p)}
          onListingsChanged={() => void refreshMarketplace()}
          onToast={addToast}
        />
      );
    }
    return (
      <RetailerDashboard
        onNavigate={(p) => navigate(p)}
        onListingsChanged={() => void refreshMarketplace()}
        onToast={addToast}
      />
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      {showIntroLoader && <IntroLoader />}
      <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A]">
        <AnimatePresence mode="wait">
          {route === '/' && (
            <motion.div
              key="route-home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            >
              <Navbar
                onNavigate={navigate}
                onOpenDashboard={handleOpenDashboard}
              />

              <main>
                <HeroSection
                  onExploreMarketplace={handleExploreMarketplace}
                  onJoinAsFarmer={() => navigate('/register', 'farmer')}
                  onSelectCropById={handleSelectCropById}
                />
                <StatsSection />
                <ProblemSolutionSection />
                <HowItWorksSection />
                <FeaturesBentoSection />
                <MarketplaceSection
                  liveListings={liveListings}
                  onSelectCrop={setSelectedCrop}
                  onOpenFullMarketplace={() => navigate('/marketplace')}
                />
                <TestimonialsFaqSection />
                <ContactSection />
              </main>

              <Footer onNavigate={navigate} />

              <CropNegotiationDrawer
                crop={selectedCrop}
                onClose={() => setSelectedCrop(null)}
                onRequireAuth={() => {
                  setSelectedCrop(null);
                  navigate('/login');
                }}
              />
            </motion.div>
          )}

          {route === '/marketplace' && (
            <motion.div
              key="route-marketplace"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              <RetailerMarketplaceApp
                liveListings={liveListings}
                loadingLive={loadingLive}
                onRefreshLive={refreshMarketplace}
                onNavigate={navigate}
                onOpenDashboard={handleOpenDashboard}
                onToast={addToast}
              />
            </motion.div>
          )}

          {route === '/assistant' && (
            <motion.div
              key="route-assistant"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              <AiAssistantHub
                listings={marketplaceItemsForAi}
                defaultTab={profile?.role === 'farmer' ? 'price' : 'recommendations'}
                defaultLocation={
                  [profile?.village, profile?.district].filter(Boolean).join(', ')
                }
                onBackHome={() => navigate('/')}
                onSelectListing={() => navigate('/marketplace')}
              />
            </motion.div>
          )}

          {route === '/login' && (
            <motion.div
              key="route-login"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              <LoginPage
                onNavigate={(p) => navigate(p)}
                onAuthSuccess={handleAuthSuccess}
                onToast={addToast}
              />
            </motion.div>
          )}

          {route === '/register' && (
            <motion.div
              key="route-register"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              <RegisterPage
                defaultRole={registerRole}
                onNavigate={(p) => navigate(p)}
                onAuthSuccess={handleAuthSuccess}
                onToast={addToast}
              />
            </motion.div>
          )}

          {route === '/forgot-password' && (
            <motion.div
              key="route-forgot"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              <ForgotPasswordPage
                onNavigate={(p) => navigate(p)}
                onToast={addToast}
              />
            </motion.div>
          )}

          {route.startsWith('/dashboard/') && (
            <motion.div
              key={`route-${route}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            >
              {renderDashboardGate()}
            </motion.div>
          )}
        </AnimatePresence>

        {/* First-time Google onboarding modal if profile doesn't exist yet */}
        <AuthModal
          defaultRole={registerRole}
          onComplete={(result) =>
            handleAuthSuccess(result, 'Profile created! Welcome to Farm2Connect.')
          }
        />

        {/* Floating AI Assistant Launcher on public storefront routes */}
        {(route === '/' || route === '/marketplace') && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.88, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            whileHover={{ scale: 1.04, y: -2 }}
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            onClick={() => navigate('/assistant')}
            aria-label="Open AI Agricultural Assistant"
            className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-full glass-dark text-[#F8FAF5] text-xs font-semibold shadow-elevated border border-[#B7E36A]/38 hover:border-[#B7E36A]/70 hover:bg-[#1B4E37] transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#B7E36A]" />
            <span className="hidden sm:inline">AI Assistant</span>
          </motion.button>
        )}

        <ToastBanner toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
