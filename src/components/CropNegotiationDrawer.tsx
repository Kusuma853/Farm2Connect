import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Loader2, MapPin, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CropListing } from '../data/farmData';
import {
  createOffer,
  CropListingRecord,
  getOrCreateConversation,
  sendMessage,
} from '../lib/farmFirestore';
import { useFirebaseAuth } from './FirebaseProvider';
import { BotanicalHarvestVisual } from './MarketplaceSection';

interface CropNegotiationDrawerProps {
  crop: CropListing | CropListingRecord | null;
  onClose: () => void;
  onRequireAuth?: () => void;
}

function isLiveListing(
  item: CropListing | CropListingRecord
): item is CropListingRecord {
  return 'isLive' in item && item.isLive === true;
}

export function CropNegotiationDrawer({
  crop,
  onClose,
  onRequireAuth,
}: CropNegotiationDrawerProps) {
  const { user, profile } = useFirebaseAuth();
  const [quantityKg, setQuantityKg] = useState(500);
  const [offerPrice, setOfferPrice] = useState(0);
  const [pickupWindow, setPickupWindow] = useState('Within 48 hours');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<'live' | 'preview' | null>(null);

  useEffect(() => {
    if (!crop) return;
    setQuantityKg(Math.max(crop.minOrderKg, 500));
    setOfferPrice(Math.max(1, crop.pricePerKg - 1));
    setPickupWindow('Within 48 hours');
    setNote('');
    setError('');
    setSubmitted(null);
  }, [crop]);

  useEffect(() => {
    if (!crop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [crop, onClose]);

  const totalValue = crop ? quantityKg * offerPrice : 0;
  const mandiTotal = crop ? quantityKg * crop.mandiBenchmarkPerKg : 0;
  const savings = Math.max(0, mandiTotal - totalValue);

  const live = crop ? isLiveListing(crop) : false;
  const isOwnListing = Boolean(
    crop && live && user && (crop as CropListingRecord).farmerId === user.uid
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crop) return;
    setError('');

    if (live && !user) {
      onRequireAuth?.();
      return;
    }

    if (live && user && profile && !isOwnListing) {
      const liveCrop = crop as CropListingRecord;
      setBusy(true);
      try {
        await createOffer({
          cropListingId: liveCrop.id,
          cropName: liveCrop.name,
          farmerId: liveCrop.farmerId,
          retailer: profile,
          quantityKg,
          offeredPricePerKg: offerPrice,
          pickupWindow,
          note,
        });
        const conv = await getOrCreateConversation({
          farmerId: liveCrop.farmerId,
          retailerId: user.uid,
          cropListingId: liveCrop.id,
          cropName: liveCrop.name,
        });
        if (note.trim()) {
          await sendMessage(
            conv,
            user.uid,
            `Offer sent: ${quantityKg} kg @ ₹${offerPrice}/kg (${pickupWindow}). ${note.trim()}`
          );
        } else {
          await sendMessage(
            conv,
            user.uid,
            `Offer sent: ${quantityKg} kg @ ₹${offerPrice}/kg (${pickupWindow}).`
          );
        }
        setSubmitted('live');
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to send offer right now.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    setSubmitted('preview');
  };

  return (
    <AnimatePresence>
      {crop && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="negotiation-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg bg-[#F8FAF5] text-[#123D2A] h-full overflow-y-auto clean-scroll shadow-2xl flex flex-col"
          >
            {/* Header Image */}
            <div className="relative aspect-[16/10] w-full shrink-0 bg-[#123D2A]">
              {crop.image ? (
                <img
                  src={crop.image}
                  alt={crop.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <BotanicalHarvestVisual crop={crop} />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0B261A]/85 via-transparent to-[#0B261A]/35"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close negotiation panel"
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#0B261A]/65 backdrop-blur-md text-white hover:bg-[#0B261A] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-4 left-6 right-6 text-white">
                <p className="text-xs font-medium text-[#B7E36A]">
                  {crop.category} · {crop.grade} · {crop.harvestDate}
                  {live ? ' · Live Listing' : ''}
                </p>
                <h2
                  id="negotiation-title"
                  className="font-display text-2xl sm:text-3xl font-bold mt-1"
                >
                  {crop.name}
                </h2>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 sm:p-7 flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#123D2A]/12">
                <div>
                  <p className="text-sm font-semibold text-[#123D2A]">
                    {crop.farmerName} · {crop.farmName}
                  </p>
                  <p className="text-xs text-[#466052] mt-1 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#4CAF50]" />
                    <span>
                      {crop.location}, {crop.state} · approx. {crop.distanceKm}{' '}
                      km away
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#466052]">Asking price</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-[#123D2A]">
                    ₹{crop.pricePerKg}/kg
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm text-[#466052] leading-relaxed">
                {crop.description}
              </p>

              <div className="mt-5 grid grid-cols-3 gap-4 py-4 border-y border-[#123D2A]/10 text-xs">
                <div>
                  <p className="text-[#466052]/80">Quality spec</p>
                  <p className="font-medium text-[#123D2A] mt-0.5">
                    {crop.moistureOrBrix}
                  </p>
                </div>
                <div>
                  <p className="text-[#466052]/80">Min. order</p>
                  <p className="font-mono tabular-nums font-medium text-[#123D2A] mt-0.5">
                    {crop.minOrderKg} kg
                  </p>
                </div>
                <div>
                  <p className="text-[#466052]/80">Shelf life</p>
                  <p className="font-mono tabular-nums font-medium text-[#123D2A] mt-0.5">
                    {crop.shelfLifeDays} days
                  </p>
                </div>
              </div>

              {submitted ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 rounded-2xl bg-[#123D2A] text-white p-6"
                >
                  <CheckCircle2 className="w-8 h-8 text-[#B7E36A] mb-3" />
                  <h3 className="font-display text-xl font-bold">
                    {submitted === 'live'
                      ? 'Offer sent directly to farmer'
                      : 'Direct offer preview recorded'}
                  </h3>
                  <p className="mt-2 text-sm text-white/80 leading-relaxed">
                    {submitted === 'live' ? (
                      <>
                        Your offer of{' '}
                        <span className="font-mono font-semibold text-[#B7E36A]">
                          ₹{offerPrice}/kg
                        </span>{' '}
                        for{' '}
                        <span className="font-mono font-semibold">
                          {quantityKg.toLocaleString('en-IN')} kg
                        </span>{' '}
                        is saved in Cloud Firestore and opened a private
                        conversation thread in your Workspace.
                      </>
                    ) : (
                      <>
                        This showcase lot previewed your{' '}
                        <span className="font-mono font-semibold text-[#B7E36A]">
                          ₹{offerPrice}/kg
                        </span>{' '}
                        offer for{' '}
                        <span className="font-mono font-semibold">
                          {quantityKg.toLocaleString('en-IN')} kg
                        </span>
                        . Sign in and publish live crop listings in your
                        Workspace to send real persisted offers.
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-5 px-5 py-2.5 text-sm font-semibold rounded-full bg-[#B7E36A] text-[#123D2A] hover:bg-[#c8ed82] transition-colors cursor-pointer"
                  >
                    Back to Marketplace
                  </button>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-5 flex-1">
                  <div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <label
                        htmlFor="neg-qty"
                        className="font-semibold text-[#123D2A]"
                      >
                        Order quantity (kg)
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-[#123D2A]">
                        {quantityKg.toLocaleString('en-IN')} kg
                      </span>
                    </div>
                    <input
                      id="neg-qty"
                      type="range"
                      min={crop.minOrderKg}
                      max={Math.max(
                        crop.minOrderKg,
                        Math.min(crop.quantityTons * 1000, 5000)
                      )}
                      step={50}
                      value={quantityKg}
                      onChange={(e) => setQuantityKg(Number(e.target.value))}
                      className="w-full accent-[#123D2A] cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="neg-price"
                        className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                      >
                        Your offer (₹/kg)
                      </label>
                      <input
                        id="neg-price"
                        type="number"
                        min={1}
                        required
                        value={offerPrice}
                        onChange={(e) => setOfferPrice(Number(e.target.value))}
                        className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 font-mono tabular-nums text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="neg-pickup"
                        className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                      >
                        Preferred pickup
                      </label>
                      <select
                        id="neg-pickup"
                        value={pickupWindow}
                        onChange={(e) => setPickupWindow(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] cursor-pointer"
                      >
                        <option>Within 24 hours</option>
                        <option>Within 48 hours</option>
                        <option>This weekend</option>
                        <option>Flexible schedule</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="neg-note"
                      className="block text-sm font-semibold text-[#123D2A] mb-1.5"
                    >
                      Note to farmer (optional)
                    </label>
                    <textarea
                      id="neg-note"
                      rows={2}
                      maxLength={500}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Specify crate preference, delivery hub, or repeat order intent..."
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A] placeholder:text-[#466052]/65 focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                    />
                  </div>

                  <div className="rounded-2xl bg-[#EFF4E9] p-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[#466052]">Estimated order total</span>
                      <span className="font-mono tabular-nums font-semibold text-[#123D2A] text-base">
                        ₹{totalValue.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#466052]">
                        Savings vs. ₹{crop.mandiBenchmarkPerKg}/kg mandi avg.
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#123D2A]">
                        ₹{savings.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {error}
                    </p>
                  )}

                  {isOwnListing ? (
                    <p className="text-xs font-medium text-[#466052] text-center py-2">
                      This is your own listing. Manage or edit it inside your
                      Workspace.
                    </p>
                  ) : (
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] font-semibold text-sm hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {live
                          ? user
                            ? 'Send Direct Offer'
                            : 'Sign In to Send Offer'
                          : 'Preview Direct Offer'}
                      </span>
                    </button>
                  )}

                  <p className="text-xs text-[#466052] inline-flex items-center gap-1.5 justify-center w-full">
                    <ShieldCheck className="w-4 h-4 text-[#4CAF50]" />
                    <span>
                      {live
                        ? 'Persisted securely to Cloud Firestore.'
                        : 'Sample lot preview — publish live lots from Workspace.'}
                    </span>
                  </p>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
