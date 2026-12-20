import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  Compass,
  Globe,
  IndianRupee,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { MarketplaceItem } from '../../data/demoMarketplace';
import { AiLanguage, fetchAiStatus } from '../../lib/aiClient';
import { Logo } from '../Logo';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { AgriChatbotPanel } from './AgriChatbotPanel';
import { CedaMarketExplorerPanel } from './CedaMarketExplorerPanel';
import { CropPriceAssistantPanel } from './CropPriceAssistantPanel';
import { SmartRecommendationsPanel } from './SmartRecommendationsPanel';

export type AiTab = 'mandi' | 'price' | 'recommendations' | 'chat';

interface AiAssistantHubProps {
  listings: MarketplaceItem[];
  defaultTab?: AiTab;
  defaultLocation?: string;
  embedded?: boolean;
  onBackHome?: () => void;
  onSelectListing?: (item: MarketplaceItem) => void;
}

const TABS: {
  id: AiTab;
  labelEn: string;
  labelTe: string;
  Icon: typeof IndianRupee;
}[] = [
  {
    id: 'mandi',
    labelEn: 'AP & TS Mandi Prices',
    labelTe: 'ఏపీ & టీఎస్ మార్కెట్ ధరలు',
    Icon: BarChart3,
  },
  {
    id: 'price',
    labelEn: 'Crop Price Assistant',
    labelTe: 'పంట ధర సహాయకుడు',
    Icon: IndianRupee,
  },
  {
    id: 'recommendations',
    labelEn: 'Smart Buyer Picks',
    labelTe: 'స్మార్ట్ సిఫార్సులు',
    Icon: Compass,
  },
  {
    id: 'chat',
    labelEn: 'AI Chatbot (EN / తెలుగు)',
    labelTe: 'AI చాట్‌బాట్',
    Icon: MessageSquare,
  },
];

export function AiAssistantHub({
  listings,
  defaultTab = 'price',
  defaultLocation = '',
  embedded = false,
  onBackHome,
  onSelectListing,
}: AiAssistantHubProps) {
  const [tab, setTab] = useState<AiTab>(defaultTab);
  const [language, setLanguage] = useState<AiLanguage>('en');
  const [marketDataConfigured, setMarketDataConfigured] = useState(false);
  const isTe = language === 'te';

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    void fetchAiStatus().then((status) => {
      setMarketDataConfigured(status.marketDataConfigured);
    });
  }, []);

  const contextSummary = `${listings.filter((l) => l.source === 'live').length} live farmer crop listings and ${listings.filter((l) => l.source === 'demo').length} sample demo showcase lots currently loaded.`;

  const content = (
    <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-7'}>
      {/* Intro Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4CAF50]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isTe ? 'AI వ్యవసాయ సహాయకుడు' : 'AI Agricultural Assistant'}
            </span>
          </div>
          <h1
            className={`mt-1.5 font-display font-bold text-[#123D2A] tracking-tight ${
              embedded ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            {isTe
              ? 'రైతులు & కొనుగోలుదారులకు స్మార్ట్ AI మార్గదర్శనం'
              : 'Smarter pricing, matching & bilingual support.'}
          </h1>
          <p className="mt-1.5 text-sm text-[#466052] max-w-[60ch]">
            {marketDataConfigured
              ? isTe
                ? 'లైవ్ మార్కెట్ ఫీడ్ మరియు సురక్షిత సర్వర్-సైడ్ AI సహాయంతో నడుస్తుంది.'
                : 'Connected to your configured market feed with server-side Gemini guidance.'
              : isTe
                ? 'ధరల సూచనలు AI అంచనాలుగా స్పష్టంగా చూపబడతాయి. ధృవీకరించబడిన లైవ్ మార్కెట్ ధరలు కావు.'
                : 'Price guidance is transparently marked as AI-generated estimates until a live market data feed is configured.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLanguage(isTe ? 'en' : 'te')}
          className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#123D2A]/14 hover:border-[#4CAF50] text-xs font-semibold text-[#123D2A] transition-colors cursor-pointer shrink-0 shadow-sm"
        >
          <Globe className="w-4 h-4 text-[#4CAF50]" />
          <span>{isTe ? 'Switch to English' : 'తెలుగులో చూడండి'}</span>
        </button>
      </div>

      {/* Tab Bar */}
      <div
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-[#EFF4E9] w-fit max-w-full"
        role="tablist"
        aria-label="AI Assistant tools"
      >
        {TABS.map(({ id, labelEn, labelTe, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`relative px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'text-[#F8FAF5]' : 'text-[#466052] hover:text-[#123D2A]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={embedded ? 'ai-tab-embedded' : 'ai-tab-page'}
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#123D2A]"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 ${
                  active ? 'text-[#B7E36A]' : ''
                }`}
              />
              <span className="relative z-10">
                {isTe ? labelTe : labelEn}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Feature */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
        >
          {tab === 'mandi' && (
            <CedaMarketExplorerPanel
              language={language}
              listings={listings}
              onSelectListing={onSelectListing}
            />
          )}
          {tab === 'price' && (
            <CropPriceAssistantPanel
              language={language}
              defaultLocation={defaultLocation}
            />
          )}
          {tab === 'recommendations' && (
            <SmartRecommendationsPanel
              language={language}
              listings={listings}
              defaultLocation={defaultLocation}
              onSelectListing={onSelectListing}
            />
          )}
          {tab === 'chat' && (
            <AgriChatbotPanel
              language={language}
              onLanguageChange={setLanguage}
              contextSummary={contextSummary}
              compact={embedded}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A]">
      <header className="sticky top-0 z-40 glass-dark text-[#F8FAF5] border-b border-white/12 shadow-card">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="cursor-pointer"
            >
              <Logo tone="light" />
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 pl-4 border-l border-white/15 text-xs font-semibold text-[#B7E36A]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Assistant</span>
            </span>
          </div>

          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/18 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </button>
          )}
        </div>
      </header>
      <main>{content}</main>
    </div>
  );
}
