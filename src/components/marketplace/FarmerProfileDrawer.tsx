import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  MapPin,
  MessageSquare,
  Scale,
  Sprout,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { MarketplaceItem } from '../../data/demoMarketplace';
import { EASE_EDITORIAL } from '../MotionPrimitives';

interface FarmerProfileDrawerProps {
  farmerId: string | null;
  allItems: MarketplaceItem[];
  onClose: () => void;
  onSelectItem: (item: MarketplaceItem) => void;
  onContactFarmer: (item: MarketplaceItem) => void;
}

export function FarmerProfileDrawer({
  farmerId,
  allItems,
  onClose,
  onSelectItem,
  onContactFarmer,
}: FarmerProfileDrawerProps) {
  useEffect(() => {
    if (!farmerId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [farmerId, onClose]);

  const farmerLots = farmerId
    ? allItems.filter((item) => item.farmerId === farmerId)
    : [];
  const primary = farmerLots[0];
  const totalQuintals =
    Math.round(
      farmerLots.reduce((sum, l) => sum + l.quantityQuintals, 0) * 10
    ) / 10;
  const categories = Array.from(new Set(farmerLots.map((l) => l.category)));

  return (
    <AnimatePresence>
      {farmerId && primary && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="farmer-profile-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
            className="relative z-10 w-full max-w-md bg-[#F8FAF5] text-[#123D2A] h-full shadow-2xl overflow-y-auto clean-scroll flex flex-col"
          >
            {/* Header band */}
            <div className="bg-[#123D2A] text-[#F8FAF5] p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-2xl bg-[#B7E36A] text-[#123D2A] font-display font-bold text-2xl flex items-center justify-center shrink-0">
                    {primary.farmerName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#B7E36A]">
                      {primary.source === 'live'
                        ? 'Live Grower Profile'
                        : 'Sample Grower Profile'}
                    </p>
                    <h2
                      id="farmer-profile-title"
                      className="font-display text-xl font-bold text-white"
                    >
                      {primary.farmerName}
                    </h2>
                    <p className="text-xs text-white/76">{primary.farmName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close farmer profile"
                  className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-white/80">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#B7E36A]" />
                  {primary.village}, {primary.district}, {primary.state}
                </span>
                {primary.source === 'live' && (
                  <span className="inline-flex items-center gap-1 text-[#B7E36A] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Registered Farmer
                  </span>
                )}
              </div>
            </div>

            {/* Public farm summary metrics */}
            <div className="p-6 space-y-6 flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-4">
                  <p className="text-[11px] font-semibold text-[#466052]">
                    Active Harvest Lots
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#123D2A] tabular-nums">
                    {farmerLots.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-4">
                  <p className="text-[11px] font-semibold text-[#466052]">
                    Total Available Stock
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#123D2A] tabular-nums">
                    {totalQuintals} qtl
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#466052] mb-2">
                  Primary Crop Categories
                </p>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-3 py-1 rounded-full bg-[#EFF4E9] text-[#123D2A] text-xs font-semibold"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Farmer's active listings */}
              <div>
                <p className="text-xs font-semibold text-[#466052] mb-3">
                  Listings from {primary.farmerName.split(' ')[0]}
                </p>
                <div className="space-y-2.5">
                  {farmerLots.map((lot) => (
                    <button
                      key={lot.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectItem(lot);
                      }}
                      className="w-full rounded-2xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50] p-3.5 text-left transition-colors cursor-pointer flex items-center gap-3.5"
                    >
                      <div className="w-14 h-14 rounded-xl bg-[#EFF4E9] overflow-hidden shrink-0">
                        {lot.image ? (
                          <img
                            src={lot.image}
                            alt={lot.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#123D2A] text-[#B7E36A]">
                            <Sprout className="w-6 h-6" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm font-bold text-[#123D2A] truncate">
                          {lot.name}
                        </p>
                        <p className="text-xs text-[#466052] mt-0.5 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Scale className="w-3 h-3 text-[#4CAF50]" />
                            {lot.quantityQuintals} qtl
                          </span>
                          <span>· Grade {lot.grade}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-display text-sm font-bold text-[#123D2A] tabular-nums">
                          ₹{lot.pricePerQuintal.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] font-mono text-[#466052]">/ qtl</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-[#EFF4E9]/75 border border-[#123D2A]/10 p-4 text-xs text-[#466052] leading-relaxed">
                For privacy and safety, personal mobile numbers and email
                addresses are never shown publicly. Use direct messaging below
                to coordinate pickup and grading with this grower.
              </div>
            </div>

            <div className="p-5 bg-white border-t border-[#123D2A]/10">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onContactFarmer(primary);
                }}
                className="w-full py-3 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4 text-[#B7E36A]" />
                <span>Contact {primary.farmerName.split(' ')[0]}</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
