import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Handshake,
  Heart,
  LayoutDashboard,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  User as UserIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEMO_MARKETPLACE_ITEMS,
  mapLiveToMarketplaceItem,
  MarketplaceItem,
} from '../../data/demoMarketplace';
import { CropCategory } from '../../data/farmData';
import { CropListingRecord } from '../../lib/farmFirestore';
import { useFirebaseAuth } from '../FirebaseProvider';
import { Logo } from '../Logo';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { ToastTone } from '../ToastBanner';
import { CropDetailsPage } from './CropDetailsPage';
import { FarmerProfileDrawer } from './FarmerProfileDrawer';

interface RetailerMarketplaceAppProps {
  liveListings: CropListingRecord[];
  loadingLive?: boolean;
  onRefreshLive: () => Promise<void>;
  onNavigate: (
    path: string,
    presetRole?: 'farmer' | 'retailer' | 'bulk_buyer'
  ) => void;
  onOpenDashboard: () => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
  initialCropId?: string | null;
}

type SortKey = 'recent' | 'priceLow' | 'priceHigh' | 'nearest';
type SourceTab = 'all' | 'live' | 'demo' | 'favourites';

const CATEGORY_OPTIONS: ('All' | CropCategory)[] = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains',
  'Spices',
  'Pulses',
  'Oilseeds',
];

const GRADE_OPTIONS: ('All' | 'A' | 'B' | 'C')[] = ['All', 'A', 'B', 'C'];

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function RetailerMarketplaceApp({
  liveListings,
  loadingLive = false,
  onRefreshLive,
  onNavigate,
  onOpenDashboard,
  onToast,
  initialCropId = null,
}: RetailerMarketplaceAppProps) {
  const { user, profile } = useFirebaseAuth();
  const favStorageKey = `f2c_favourites_${user?.uid ?? 'guest'}`;

  const [favourites, setFavourites] = useState<string[]>([]);
  const [sourceTab, setSourceTab] = useState<SourceTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'All' | CropCategory>('All');
  const [grade, setGrade] = useState<'All' | 'A' | 'B' | 'C'>('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [minQuantity, setMinQuantity] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Detail & profile state
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [openNegotiateOnSelect, setOpenNegotiateOnSelect] = useState(false);
  const [openContactOnSelect, setOpenContactOnSelect] = useState(false);
  const [profileFarmerId, setProfileFarmerId] = useState<string | null>(null);

  // Load saved favourites for the active user/guest
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(favStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setFavourites(parsed);
      } else {
        setFavourites([]);
      }
    } catch {
      setFavourites([]);
    }
  }, [favStorageKey]);

  const toggleFavourite = useCallback(
    (id: string) => {
      setFavourites((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
        try {
          window.localStorage.setItem(favStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        onToast(
          exists ? 'info' : 'success',
          exists ? 'Removed from favourites' : 'Saved to favourites'
        );
        return next;
      });
    },
    [favStorageKey, onToast]
  );

  // Merge strictly separated lists
  const liveItems = useMemo(
    () => liveListings.map(mapLiveToMarketplaceItem),
    [liveListings]
  );
  const allItems = useMemo(
    () => [...liveItems, ...DEMO_MARKETPLACE_ITEMS],
    [liveItems]
  );

  // Pre-select crop if navigated with an initial ID
  useEffect(() => {
    if (!initialCropId) return;
    const match = allItems.find((item) => item.id === initialCropId);
    if (match) {
      setSelectedItem(match);
    }
  }, [initialCropId, allItems]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count++;
    if (category !== 'All') count++;
    if (grade !== 'All') count++;
    if (minPrice.trim()) count++;
    if (maxPrice.trim()) count++;
    if (locationQuery.trim()) count++;
    if (minQuantity.trim()) count++;
    return count;
  }, [searchQuery, category, grade, minPrice, maxPrice, locationQuery, minQuantity]);

  const resetFilters = () => {
    setSearchQuery('');
    setCategory('All');
    setGrade('All');
    setMinPrice('');
    setMaxPrice('');
    setLocationQuery('');
    setMinQuantity('');
    setSortBy('recent');
  };

  const applyFilterAndSort = useCallback(
    (items: MarketplaceItem[]) => {
      const q = searchQuery.trim().toLowerCase();
      const locQ = locationQuery.trim().toLowerCase();
      const minP = minPrice.trim() ? Number(minPrice) : 0;
      const maxP = maxPrice.trim() ? Number(maxPrice) : Infinity;
      const minQ = minQuantity.trim() ? Number(minQuantity) : 0;

      const filtered = items.filter((item) => {
        if (sourceTab === 'favourites' && !favourites.includes(item.id)) {
          return false;
        }
        if (
          q &&
          !item.name.toLowerCase().includes(q) &&
          !item.variety.toLowerCase().includes(q) &&
          !item.farmerName.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (category !== 'All' && item.category !== category) return false;
        if (grade !== 'All' && item.grade !== grade) return false;
        if (item.pricePerQuintal < minP || item.pricePerQuintal > maxP) {
          return false;
        }
        if (
          locQ &&
          !item.village.toLowerCase().includes(locQ) &&
          !item.district.toLowerCase().includes(locQ) &&
          !item.state.toLowerCase().includes(locQ)
        ) {
          return false;
        }
        if (item.quantityQuintals < minQ) return false;
        return true;
      });

      const sorted = [...filtered];
      sorted.sort((a, b) => {
        if (sortBy === 'priceLow') return a.pricePerQuintal - b.pricePerQuintal;
        if (sortBy === 'priceHigh') return b.pricePerQuintal - a.pricePerQuintal;
        if (sortBy === 'nearest') return a.distanceKm - b.distanceKm;
        return b.listedAtMs - a.listedAtMs;
      });
      return sorted;
    },
    [
      searchQuery,
      locationQuery,
      minPrice,
      maxPrice,
      minQuantity,
      category,
      grade,
      sortBy,
      sourceTab,
      favourites,
    ]
  );

  const filteredLive = useMemo(
    () => (sourceTab === 'demo' ? [] : applyFilterAndSort(liveItems)),
    [liveItems, sourceTab, applyFilterAndSort]
  );

  const filteredDemo = useMemo(
    () =>
      sourceTab === 'live' ? [] : applyFilterAndSort(DEMO_MARKETPLACE_ITEMS),
    [sourceTab, applyFilterAndSort]
  );

  const totalVisibleCount = filteredLive.length + filteredDemo.length;

  const openItemDetails = (
    item: MarketplaceItem,
    opts?: { negotiate?: boolean; contact?: boolean }
  ) => {
    setOpenNegotiateOnSelect(Boolean(opts?.negotiate));
    setOpenContactOnSelect(Boolean(opts?.contact));
    setSelectedItem(item);
  };

  const renderProductCard = (item: MarketplaceItem, idx: number) => {
    const isFav = favourites.includes(item.id);
    const hasPhoto = Boolean(item.image && !failedImages[item.id]);
    const palette = item.botanicalPalette ?? {
      bgFrom: '#123D2A',
      bgTo: '#0B261A',
      accent: '#B7E36A',
      label: item.name,
    };

    return (
      <motion.article
        key={item.id}
        layout
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{
          delay: Math.min(idx * 0.04, 0.24),
          duration: 0.3,
          ease: EASE_EDITORIAL,
        }}
        whileHover={{ y: -4 }}
        className="group rounded-3xl bg-white border border-[#123D2A]/10 overflow-hidden shadow-card hover:shadow-card-hover hover:border-[#4CAF50]/48 transition-all duration-300 flex flex-col"
      >
        {/* Crop Photograph */}
        <div
          onClick={() => openItemDetails(item)}
          className="relative aspect-[16/10] bg-[#EFF4E9] overflow-hidden cursor-pointer"
        >
          {hasPhoto ? (
            <img
              src={item.image}
              alt={item.name}
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [item.id]: true }))
              }
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
            />
          ) : (
            <div
              className="w-full h-full flex flex-col justify-between p-5"
              style={{
                background: `radial-gradient(circle at 80% 22%, ${palette.accent}38 0%, transparent 55%), linear-gradient(145deg, ${palette.bgFrom} 0%, ${palette.bgTo} 100%)`,
              }}
            >
              <span className="text-[11px] font-mono text-white/75">
                {item.category} · {item.state}
              </span>
              <div>
                <p
                  className="font-display text-xl font-bold tracking-tight"
                  style={{ color: palette.accent }}
                >
                  {palette.label}
                </p>
                <p className="text-[11px] text-white/75">{item.moistureOrBrix}</p>
              </div>
            </div>
          )}

          {/* Top-left Source label */}
          <span
            className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wide shadow-sm ${
              item.source === 'live'
                ? 'bg-[#123D2A]/90 text-[#B7E36A]'
                : 'bg-white/92 text-amber-800'
            }`}
          >
            {item.source === 'live' ? 'Live Listing' : 'Demo Preview'}
          </span>

          {/* Top-right Favourite button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.82 }}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavourite(item.id);
            }}
            aria-label={isFav ? 'Remove from favourites' : 'Save to favourites'}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/92 hover:bg-white shadow-sm flex items-center justify-center transition-colors cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${
                isFav ? 'fill-red-500 text-red-500' : 'text-[#123D2A]'
              }`}
            />
          </motion.button>

          {/* Bottom-left Grade */}
          <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-[#123D2A]/85 text-white text-[11px] font-mono font-semibold backdrop-blur-sm">
            Grade {item.grade}
          </span>
        </div>

        {/* Card Body */}
        <div className="p-5 flex-1 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => openItemDetails(item)}
                className="font-display text-lg font-bold text-[#123D2A] hover:text-[#4CAF50] transition-colors text-left truncate block cursor-pointer"
              >
                {item.name}
              </button>
              <button
                type="button"
                onClick={() => setProfileFarmerId(item.farmerId)}
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#466052] hover:text-[#123D2A] cursor-pointer"
              >
                <UserIcon className="w-3 h-3 text-[#4CAF50]" />
                <span className="underline decoration-[#123D2A]/20 underline-offset-2">
                  {item.farmerName}
                </span>
              </button>
            </div>
            <div className="text-right shrink-0">
              <p className="font-display text-lg font-bold text-[#123D2A] tabular-nums">
                {formatINR(item.pricePerQuintal)}
              </p>
              <p className="text-[10px] font-mono text-[#466052]">per quintal</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-[#466052]">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="truncate">
                {item.village}, {item.district}
              </span>
            </div>
            <div className="flex items-center gap-1.5 justify-end">
              <Scale className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="font-semibold text-[#123D2A] tabular-nums">
                {item.quantityQuintals} qtl
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate col-span-2 text-[11px] text-[#466052]/85">
              <Calendar className="w-3 h-3 text-[#4CAF50] shrink-0" />
              <span>
                {item.listingDateLabel} · Harvest: {item.harvestDate}
              </span>
            </div>
          </div>

          {/* Card Footer Actions */}
          <div className="mt-auto pt-4 border-t border-[#123D2A]/8 flex items-center gap-2">
            <button
              type="button"
              onClick={() => openItemDetails(item, { negotiate: true })}
              className="flex-1 py-2.5 px-3 rounded-full bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Handshake className="w-3.5 h-3.5 text-[#B7E36A]" />
              <span>Negotiate</span>
            </button>
            <button
              type="button"
              onClick={() => openItemDetails(item, { contact: true })}
              aria-label={`Contact ${item.farmerName}`}
              className="p-2.5 rounded-full border border-[#123D2A]/16 text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => openItemDetails(item)}
              aria-label={`View details for ${item.name}`}
              className="p-2.5 rounded-full border border-[#123D2A]/16 text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 glass-dark text-[#F8FAF5] border-b border-white/12 shadow-card">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="cursor-pointer shrink-0"
            >
              <Logo tone="light" />
            </button>
            <span className="hidden md:inline-flex items-center pl-5 border-l border-white/15 text-xs font-semibold text-[#B7E36A] whitespace-nowrap">
              Retailer Procurement Marketplace
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-[#B7E36A] hover:bg-white/18 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedItem(null);
                setSourceTab((prev) =>
                  prev === 'favourites' ? 'all' : 'favourites'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                sourceTab === 'favourites'
                  ? 'bg-[#B7E36A] text-[#123D2A]'
                  : 'bg-white/10 text-white hover:bg-white/18'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  sourceTab === 'favourites' ? 'fill-[#123D2A]' : ''
                }`}
              />
              <span className="hidden sm:inline">Favourites</span>
              <span className="font-mono">({favourites.length})</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            {user && profile ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#B7E36A] text-[#123D2A] text-xs font-semibold hover:bg-[#c8ed82] cursor-pointer whitespace-nowrap"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="px-4 py-1.5 rounded-full bg-[#B7E36A] text-[#123D2A] text-xs font-semibold hover:bg-[#c8ed82] cursor-pointer whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {selectedItem ? (
          <CropDetailsPage
            key={`details-${selectedItem.id}`}
            item={selectedItem}
            allItems={allItems}
            isFavourite={favourites.includes(selectedItem.id)}
            onToggleFavourite={toggleFavourite}
            onBack={() => setSelectedItem(null)}
            onSelectRelated={(rel) => openItemDetails(rel)}
            onViewFarmer={(fid) => setProfileFarmerId(fid)}
            onNavigate={onNavigate}
            onToast={onToast}
            openNegotiateInitially={openNegotiateOnSelect}
            openContactInitially={openContactOnSelect}
          />
        ) : (
          <motion.main
            key="marketplace-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            className="max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-7"
          >
            {/* Procurement Header & Quick Search */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#123D2A]/10">
              <div>
                <p className="text-xs font-semibold text-[#4CAF50]">
                  Direct From Farm Gate
                </p>
                <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123D2A]">
                  Fresh Harvest Marketplace
                </h1>
                <p className="mt-1.5 text-sm text-[#466052] max-w-[58ch]">
                  Source graded produce directly from verified Indian growers and
                  FPOs. Live Firestore listings appear first and are clearly
                  separated from our sample demo catalog.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void onRefreshLive()}
                  className="px-4 py-2 rounded-full border border-[#123D2A]/14 bg-white text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] cursor-pointer inline-flex items-center gap-1.5"
                >
                  {loadingLive && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Refresh Live Lots</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#B7E36A]" />
                  <span>
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </span>
                </button>
              </div>
            </div>

            {/* Source Separation Tabs & Sort Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', `All Lots (${allItems.length})`],
                    ['live', `Live Firestore (${liveItems.length})`],
                    ['demo', `Demo Showcase (${DEMO_MARKETPLACE_ITEMS.length})`],
                    ['favourites', `Favourites (${favourites.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSourceTab(id)}
                    className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      sourceTab === id
                        ? 'text-[#F8FAF5]'
                        : 'bg-white border border-[#123D2A]/12 text-[#466052] hover:bg-[#EFF4E9]'
                    }`}
                  >
                    {sourceTab === id && (
                      <motion.span
                        layoutId="market-source-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 380,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-full bg-[#123D2A]"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <label
                  htmlFor="market-sort"
                  className="text-xs font-semibold text-[#466052]"
                >
                  Sort by:
                </label>
                <select
                  id="market-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="px-3.5 py-2 rounded-full bg-white border border-[#123D2A]/15 text-xs font-semibold text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                >
                  <option value="recent">Recently listed</option>
                  <option value="priceLow">Lowest price</option>
                  <option value="priceHigh">Highest price</option>
                  <option value="nearest">Nearest location</option>
                </select>
              </div>
            </div>

            {/* Animated Search & Filter Panel */}
            <AnimatePresence initial={false}>
              {filtersOpen && (
                <motion.section
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                  className="overflow-hidden"
                >
                  <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-5 sm:p-6 shadow-card space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {/* Crop name search */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search crop name or variety..."
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>

                      {/* Category */}
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as 'All' | CropCategory)
                        }
                        aria-label="Filter by category"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs font-medium text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      >
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c === 'All' ? 'All Categories' : c}
                          </option>
                        ))}
                      </select>

                      {/* Quality */}
                      <select
                        value={grade}
                        onChange={(e) =>
                          setGrade(e.target.value as 'All' | 'A' | 'B' | 'C')
                        }
                        aria-label="Filter by quality grade"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs font-medium text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      >
                        {GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g === 'All' ? 'All Quality Grades' : `Grade ${g}`}
                          </option>
                        ))}
                      </select>

                      {/* Location */}
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={locationQuery}
                          onChange={(e) => setLocationQuery(e.target.value)}
                          placeholder="Village, district, or state..."
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 items-center">
                      <input
                        type="number"
                        min="0"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        placeholder="Min price (₹ / quintal)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                      <input
                        type="number"
                        min="0"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        placeholder="Max price (₹ / quintal)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={minQuantity}
                        onChange={(e) => setMinQuantity(e.target.value)}
                        placeholder="Min quantity (quintals)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                      <div className="flex items-center justify-between lg:justify-end gap-3">
                        <span className="text-xs text-[#466052]">
                          <strong className="text-[#123D2A]">{totalVisibleCount}</strong>{' '}
                          lots found
                        </span>
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* LIVE FIRESTORE SECTION */}
            {sourceTab !== 'demo' && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#123D2A]">
                      Live Farmer Listings
                    </h2>
                    <p className="text-xs text-[#466052]">
                      Published directly by registered farmers from Cloud
                      Firestore.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#1E6B2E] font-semibold">
                    {filteredLive.length} live
                  </span>
                </div>

                {loadingLive && liveItems.length === 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading live listings">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="rounded-3xl bg-white border border-[#123D2A]/10 overflow-hidden shadow-card">
                        <div className="aspect-[16/10] shimmer-surface" />
                        <div className="p-5 space-y-3">
                          <div className="h-5 w-2/3 rounded-lg shimmer-surface" />
                          <div className="h-3.5 w-1/2 rounded-lg shimmer-surface" />
                          <div className="h-9 w-full rounded-full shimmer-surface mt-4" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredLive.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-dashed border-[#123D2A]/18 p-10 text-center space-y-2.5 shadow-card">
                    <div className="w-11 h-11 rounded-2xl bg-[#EFF4E9] text-[#4CAF50] flex items-center justify-center mx-auto">
                      <Sprout className="w-5 h-5" />
                    </div>
                    <p className="font-display text-base font-bold text-[#123D2A]">
                      {liveItems.length === 0
                        ? 'No live farmer listings yet'
                        : 'No matching live listings'}
                    </p>
                    <p className="text-xs sm:text-sm text-[#466052] max-w-md mx-auto leading-relaxed">
                      {liveItems.length === 0
                        ? 'Explore the clearly separated sample showcase below while growers publish fresh harvest lots.'
                        : 'Try clearing a filter or searching another crop or district.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    <AnimatePresence mode="popLayout">
                      {filteredLive.map((item, idx) =>
                        renderProductCard(item, idx)
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </section>
            )}

            {/* CLEARLY SEPARATED DEMO SHOWCASE SECTION */}
            {sourceTab !== 'live' && filteredDemo.length > 0 && (
              <section className="space-y-4 pt-4 border-t border-[#123D2A]/10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-amber-700">
                      Illustrative Preview Data
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#123D2A]">
                      Sample Indian Agricultural Listings
                    </h2>
                    <p className="text-xs text-[#466052]">
                      Realistic regional sample lots separated from live
                      Firestore listings for marketplace preview and testing.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-amber-800 font-semibold">
                    {filteredDemo.length} demo lots
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  <AnimatePresence mode="popLayout">
                    {filteredDemo.map((item, idx) =>
                      renderProductCard(item, idx)
                    )}
                  </AnimatePresence>
                </div>
              </section>
            )}

            {totalVisibleCount === 0 && sourceTab === 'favourites' && (
              <div className="rounded-3xl bg-white border border-dashed border-[#123D2A]/20 p-12 text-center">
                <Heart className="w-10 h-10 text-[#4CAF50] mx-auto mb-3" />
                <h3 className="font-display text-lg font-bold text-[#123D2A]">
                  No saved favourites yet
                </h3>
                <p className="mt-1 text-sm text-[#466052]">
                  Tap the heart icon on any crop card to bookmark it for quick
                  comparison.
                </p>
                <button
                  type="button"
                  onClick={() => setSourceTab('all')}
                  className="mt-5 px-5 py-2.5 rounded-full bg-[#123D2A] text-white text-xs font-semibold cursor-pointer"
                >
                  Browse All Lots
                </button>
              </div>
            )}
          </motion.main>
        )}
      </AnimatePresence>

      {/* Public Farmer Profile Drawer */}
      <FarmerProfileDrawer
        farmerId={profileFarmerId}
        allItems={allItems}
        onClose={() => setProfileFarmerId(null)}
        onSelectItem={(item) => openItemDetails(item)}
        onContactFarmer={(item) => openItemDetails(item, { contact: true })}
      />
    </div>
  );
}
