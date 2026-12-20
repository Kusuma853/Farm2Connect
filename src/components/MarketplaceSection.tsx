import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CROP_LISTINGS,
  CropCategory,
  CropListing,
  QualityGrade,
} from '../data/farmData';
import { CropListingRecord } from '../lib/farmFirestore';
import {
  EASE_EDITORIAL,
  RevealBlock,
  SmoothImage,
  TiltCard,
} from './MotionPrimitives';

interface MarketplaceSectionProps {
  liveListings?: CropListingRecord[];
  onSelectCrop: (crop: CropListing | CropListingRecord) => void;
  onOpenFullMarketplace?: () => void;
}

const CATEGORIES: ('All' | CropCategory)[] = [
  'All',
  'Vegetables',
  'Grains',
  'Fruits',
  'Spices',
];

const GRADES: ('All' | QualityGrade)[] = ['All', 'Grade A+', 'Grade A'];

export function BotanicalHarvestVisual({ crop }: { crop: CropListing }) {
  const palette = crop.botanicalPalette ?? {
    bgFrom: '#123D2A',
    bgTo: '#0B261A',
    accent: '#B7E36A',
    label: crop.name,
  };

  return (
    <div
      className="w-full h-full relative flex flex-col justify-between p-5 overflow-hidden"
      style={{
        background: `radial-gradient(circle at 80% 22%, ${palette.accent}35 0%, transparent 55%), linear-gradient(145deg, ${palette.bgFrom} 0%, ${palette.bgTo} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 240 160"
        fill="none"
        className="absolute -right-6 -bottom-4 w-48 h-48 opacity-35 pointer-events-none transition-transform duration-700 ease-out group-hover:rotate-6 group-hover:scale-105"
        aria-hidden="true"
      >
        <circle cx="145" cy="95" r="56" stroke={palette.accent} strokeWidth="1.2" />
        <circle
          cx="145"
          cy="95"
          r="36"
          stroke={palette.accent}
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <path
          d="M95 140C105 90 140 58 196 48C186 98 150 132 95 140Z"
          stroke={palette.accent}
          strokeWidth="1.5"
          fill={`${palette.accent}18`}
        />
        <path d="M95 140L155 82" stroke={palette.accent} strokeWidth="1.2" />
      </svg>

      <div className="relative z-10 text-xs font-mono text-white/75">
        {crop.state} · {crop.harvestDate}
      </div>
      <div className="relative z-10">
        <p
          className="font-display text-2xl font-bold tracking-tight"
          style={{ color: palette.accent }}
        >
          {palette.label}
        </p>
        <p className="text-xs text-white/75 mt-1">{crop.moistureOrBrix}</p>
      </div>
    </div>
  );
}

export function MarketplaceSection({
  liveListings = [],
  onSelectCrop,
  onOpenFullMarketplace,
}: MarketplaceSectionProps) {
  const shouldReduce = useReducedMotion();
  const [category, setCategory] = useState<'All' | CropCategory>('All');
  const [grade, setGrade] = useState<'All' | QualityGrade>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'priceLow' | 'quantityHigh'>(
    'featured'
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const allListings: (CropListing | CropListingRecord)[] = useMemo(() => {
    if (liveListings.length === 0) return CROP_LISTINGS;
    return liveListings;
  }, [liveListings]);

  const filteredCrops = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allListings.filter((crop) => {
      const matchCat = category === 'All' || crop.category === category;
      const matchGrade = grade === 'All' || crop.grade === grade;
      const matchSearch =
        !q ||
        crop.name.toLowerCase().includes(q) ||
        crop.location.toLowerCase().includes(q) ||
        crop.state.toLowerCase().includes(q) ||
        crop.farmerName.toLowerCase().includes(q);
      return matchCat && matchGrade && matchSearch;
    });

    if (sortBy === 'priceLow') {
      return [...list].sort((a, b) => a.pricePerKg - b.pricePerKg);
    }
    if (sortBy === 'quantityHigh') {
      return [...list].sort((a, b) => b.quantityTons - a.quantityTons);
    }
    return list;
  }, [allListings, category, grade, search, sortBy]);

  return (
    <section
      id="marketplace"
      className="py-24 lg:py-32 bg-[#EFF4E9] text-[#123D2A]"
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <RevealBlock className="max-w-2xl">
            <p className="text-sm font-semibold text-[#4CAF50] mb-3">
              Featured Crop Listings
            </p>
            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.08] tracking-tight text-[#123D2A]">
              Direct harvest lots ready for negotiation.
            </h2>
          </RevealBlock>

          <RevealBlock delay={0.1}>
            <p className="text-sm text-[#466052] max-w-[38ch] leading-relaxed">
              Browse verified farm lots with transparent quality grades, harvest
              dates, and direct regional pickup pricing. Click any lot to test a
              direct offer.
            </p>
          </RevealBlock>
        </div>

        {/* Interactive Filter & Discovery Toolbar */}
        <RevealBlock
          delay={0.08}
          className="bg-white rounded-2xl border border-[#123D2A]/10 p-4 sm:p-5 mb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-card"
        >
          {/* Category Segmented Controls with layoutId active pill */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter crops by category"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`relative px-3.5 py-2 text-xs sm:text-sm font-medium rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#F8FAF5]'
                      : 'text-[#466052] hover:text-[#123D2A]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="market-category-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#123D2A]"
                    />
                  )}
                  <span className="relative z-10">
                    {cat === 'All' ? 'All Produce' : cat}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search, Grade & Sort */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <label className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#466052] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search crop or location..."
                className="w-full sm:w-56 pl-9 pr-3.5 py-2 text-sm rounded-full bg-[#F8FAF5] border border-[#123D2A]/12 text-[#123D2A] placeholder:text-[#466052]/70 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
              />
            </label>

            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className="w-4 h-4 text-[#466052] shrink-0 hidden sm:block"
                aria-hidden="true"
              />
              <select
                value={grade}
                onChange={(e) =>
                  setGrade(e.target.value as 'All' | QualityGrade)
                }
                aria-label="Filter by quality grade"
                className="py-2 px-3 text-sm rounded-full bg-[#F8FAF5] border border-[#123D2A]/12 text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] cursor-pointer"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g === 'All' ? 'All Grades' : g}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'featured' | 'priceLow' | 'quantityHigh'
                  )
                }
                aria-label="Sort crop listings"
                className="py-2 px-3 text-sm rounded-full bg-[#F8FAF5] border border-[#123D2A]/12 text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] cursor-pointer"
              >
                <option value="featured">Featured</option>
                <option value="priceLow">Price: Low to High</option>
                <option value="quantityHigh">Largest Quantity</option>
              </select>
            </div>
          </div>
        </RevealBlock>

        {/* Listings Grid with AnimatePresence & 3D TiltCards */}
        {filteredCrops.length === 0 ? (
          <motion.div
            initial={shouldReduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl bg-white border border-dashed border-[#123D2A]/18 py-16 px-6 text-center shadow-card"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#EFF4E9] text-[#4CAF50] flex items-center justify-center mx-auto mb-4">
              <Search className="w-5 h-5" />
            </div>
            <p className="font-display text-xl font-bold text-[#123D2A]">
              No matching harvest lots found
            </p>
            <p className="mt-2 text-sm text-[#466052]">
              Try clearing your search term or switching back to all produce
              categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setGrade('All');
                setSearch('');
                setSortBy('featured');
              }}
              className="mt-5 px-5 py-2.5 text-sm font-semibold rounded-full bg-[#123D2A] text-white hover:bg-[#1B4E37] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </motion.div>
        ) : (
          <motion.div
            layout
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7"
          >
            <AnimatePresence mode="popLayout">
              {filteredCrops.map((crop, idx) => {
                const showPhoto = Boolean(crop.image) && !failedImages[crop.id];
                const savingsPct = Math.round(
                  ((crop.mandiBenchmarkPerKg - crop.pricePerKg) /
                    crop.mandiBenchmarkPerKg) *
                    100
                );

                return (
                  <motion.div
                    key={crop.id}
                    layout
                    initial={shouldReduce ? false : { opacity: 0, y: 20, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduce ? undefined : { opacity: 0, scale: 0.95 }}
                    transition={{
                      duration: 0.42,
                      delay: idx * 0.04,
                      ease: EASE_EDITORIAL,
                    }}
                  >
                    <TiltCard maxTilt={4.5} glareTone="light" className="h-full rounded-3xl">
                      <article className="group h-full rounded-3xl overflow-hidden bg-white border border-[#123D2A]/10 hover:border-[#4CAF50]/50 flex flex-col shadow-card hover:shadow-card-hover transition-all duration-300">
                        {/* Visual Media */}
                        <button
                          type="button"
                          onClick={() => onSelectCrop(crop)}
                          className="aspect-[4/3] w-full overflow-hidden bg-[#123D2A] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B7E36A]"
                        >
                          {showPhoto ? (
                            <SmoothImage
                              src={crop.image!}
                              alt={`${crop.name} (${crop.variety}) from ${crop.location}, ${crop.state}`}
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [crop.id]: true,
                                }))
                              }
                              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                            />
                          ) : (
                            <BotanicalHarvestVisual crop={crop} />
                          )}
                        </button>

                        {/* Listing Details — clean unboxed metadata */}
                        <div className="p-6 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-2 text-xs font-medium text-[#466052]">
                              <span>{crop.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#123D2A] font-semibold">
                                {crop.grade}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{crop.harvestDate}</span>
                            </div>

                            <div className="mt-2.5 flex items-baseline justify-between gap-3">
                              <h3 className="font-display text-xl font-bold text-[#123D2A] leading-snug">
                                {crop.name}
                              </h3>
                              <div className="text-right shrink-0">
                                <span className="font-mono tabular-nums text-xl font-semibold text-[#123D2A]">
                                  ₹{crop.pricePerKg}
                                </span>
                                <span className="text-xs text-[#466052]">/kg</span>
                              </div>
                            </div>

                            <p className="mt-1 text-xs text-[#466052]">
                              {crop.variety} · {savingsPct}% below ₹
                              {crop.mandiBenchmarkPerKg}/kg mandi avg.
                            </p>

                            {/* Quantity & Location */}
                            <div className="mt-5 pt-4 border-t border-[#123D2A]/8 grid grid-cols-2 gap-3 text-xs">
                              <div>
                                <p className="text-[#466052]/80">Available volume</p>
                                <p className="font-mono tabular-nums text-sm font-semibold text-[#123D2A] mt-0.5">
                                  {crop.quantityTons} tons
                                </p>
                              </div>
                              <div>
                                <p className="text-[#466052]/80">Farm origin</p>
                                <p className="text-sm font-medium text-[#123D2A] mt-0.5 inline-flex items-center gap-1 truncate max-w-full">
                                  <MapPin
                                    className="w-3.5 h-3.5 text-[#4CAF50] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{crop.location}</span>
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-6 flex items-center justify-between gap-3 pt-4 border-t border-[#123D2A]/8">
                            <span className="text-xs text-[#466052] truncate">
                              {crop.farmerName}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectCrop(crop)}
                              className="group/link inline-flex items-center gap-1.5 text-sm font-semibold text-[#123D2A] hover:text-[#4CAF50] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            >
                              <span>Negotiate</span>
                              <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    </TiltCard>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}

        {onOpenFullMarketplace && (
          <div className="mt-12 text-center">
            <button
              type="button"
              onClick={onOpenFullMarketplace}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer shadow-[0_14px_30px_-14px_rgba(18,61,42,0.5)]"
            >
              <span>Open Full Procurement Marketplace</span>
              <ArrowUpRight className="w-4 h-4 text-[#B7E36A]" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
