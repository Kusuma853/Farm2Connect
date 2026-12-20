import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Handshake,
  Heart,
  IndianRupee,
  Loader2,
  MapPin,
  MessageSquare,
  Scale,
  Send,
  ShieldCheck,
  Sprout,
  User as UserIcon,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { MarketplaceItem } from '../../data/demoMarketplace';
import {
  createOffer,
  getOrCreateConversation,
  sendMessage,
} from '../../lib/farmFirestore';
import { useFirebaseAuth } from '../FirebaseProvider';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { ToastTone } from '../ToastBanner';

interface CropDetailsPageProps {
  item: MarketplaceItem;
  allItems: MarketplaceItem[];
  isFavourite: boolean;
  onToggleFavourite: (id: string) => void;
  onBack: () => void;
  onSelectRelated: (item: MarketplaceItem) => void;
  onViewFarmer: (farmerId: string) => void;
  onNavigate: (path: string, presetRole?: 'farmer' | 'retailer' | 'bulk_buyer') => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
  openNegotiateInitially?: boolean;
  openContactInitially?: boolean;
}

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function CropDetailsPage({
  item,
  allItems,
  isFavourite,
  onToggleFavourite,
  onBack,
  onSelectRelated,
  onViewFarmer,
  onNavigate,
  onToast,
  openNegotiateInitially = false,
  openContactInitially = false,
}: CropDetailsPageProps) {
  const { user, profile } = useFirebaseAuth();
  const [imgFailed, setImgFailed] = useState(false);
  const [negotiateOpen, setNegotiateOpen] = useState(openNegotiateInitially);
  const [contactOpen, setContactOpen] = useState(openContactInitially);

  // Negotiation form
  const [qtyQuintals, setQtyQuintals] = useState<string>(
    String(Math.min(item.quantityQuintals, Math.max(1, item.minOrderQuintals)))
  );
  const [offerPerQuintal, setOfferPerQuintal] = useState<string>(
    String(Math.round(item.pricePerQuintal * 0.96))
  );
  const [pickupWindow, setPickupWindow] = useState('Within 48 hours');
  const [note, setNote] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);
  const [offerSent, setOfferSent] = useState(false);

  // Contact form
  const [msgText, setMsgText] = useState(
    `Hello ${item.farmerName.split(' ')[0]}, I am interested in your ${item.name} lot (${item.quantityQuintals} quintals). Could you confirm moisture/packing and pickup availability?`
  );
  const [sendingMsg, setSendingMsg] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setNegotiateOpen(openNegotiateInitially);
    setContactOpen(openContactInitially);
    setOfferSent(false);
    setQtyQuintals(
      String(Math.min(item.quantityQuintals, Math.max(1, item.minOrderQuintals)))
    );
    setOfferPerQuintal(String(Math.round(item.pricePerQuintal * 0.96)));
    setMsgText(
      `Hello ${item.farmerName.split(' ')[0]}, I am interested in your ${item.name} lot (${item.quantityQuintals} quintals). Could you confirm moisture/packing and pickup availability?`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [item, openNegotiateInitially, openContactInitially]);

  const parsedQty = Math.max(0, Number(qtyQuintals) || 0);
  const parsedOfferQtl = Math.max(0, Number(offerPerQuintal) || 0);
  const offerTotal = parsedQty * parsedOfferQtl;
  const mandiQtl = Math.round(item.mandiBenchmarkPerKg * 100);
  const savingsPct =
    mandiQtl > item.pricePerQuintal
      ? Math.round(((mandiQtl - item.pricePerQuintal) / mandiQtl) * 100)
      : 0;
  const isOwnListing = Boolean(user && item.farmerId === user.uid);

  const related = allItems
    .filter((x) => x.id !== item.id && x.category === item.category)
    .concat(
      allItems.filter((x) => x.id !== item.id && x.category !== item.category)
    )
    .slice(0, 3);

  const handleSubmitOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (parsedQty <= 0 || parsedQty > item.quantityQuintals) {
      onToast(
        'error',
        'Invalid quantity',
        `Enter between 0.1 and ${item.quantityQuintals} quintals.`
      );
      return;
    }
    if (parsedOfferQtl <= 0) {
      onToast('error', 'Enter a valid offer price per quintal.');
      return;
    }

    if (item.source === 'demo') {
      setOfferSent(true);
      onToast(
        'info',
        'Sample Demo Negotiation',
        'This is a preview lot. Live negotiation requests are saved to Firestore on published farmer listings.'
      );
      return;
    }

    if (!user || !profile) {
      onToast(
        'info',
        'Sign in required',
        'Create or sign in to a Retailer account to send real negotiation offers.'
      );
      onNavigate('/login');
      return;
    }

    if (isOwnListing) {
      onToast('error', 'You cannot negotiate on your own crop listing.');
      return;
    }

    setSubmittingOffer(true);
    try {
      const qtyKg = Math.round(parsedQty * 100);
      const priceKg = Math.max(1, Math.round((parsedOfferQtl / 100) * 100) / 100);
      const conv = await getOrCreateConversation({
        farmerId: item.farmerId,
        retailerId: profile.uid,
        cropListingId: item.id,
        cropName: item.name,
      });
      await createOffer({
        cropListingId: item.id,
        cropName: item.name,
        farmerId: item.farmerId,
        retailer: profile,
        quantityKg: qtyKg,
        offeredPricePerKg: priceKg,
        askingPricePerKg: item.pricePerKg,
        conversationId: conv.id,
        pickupWindow: pickupWindow.trim() || 'Within 48 hours',
        note: note.trim(),
      });
      await sendMessage(
        conv,
        user.uid,
        `New offer submitted: ${parsedQty} qtl (${qtyKg} kg) of ${item.name} at ${formatINR(parsedOfferQtl)}/qtl (Total ${formatINR(offerTotal)}). Pickup: ${pickupWindow.trim() || 'Within 48 hours'}.${note.trim() ? ` Note: ${note.trim()}` : ''}`
      ).catch(() => undefined);
      setOfferSent(true);
      onToast(
        'success',
        'Negotiation request sent!',
        `${item.farmerName} received your offer of ${formatINR(parsedOfferQtl)}/qtl.`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not submit offer',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleSendContactMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;

    if (item.source === 'demo') {
      setContactOpen(false);
      onToast(
        'info',
        'Sample Demo Inquiry',
        'This lot is part of our demo showcase. Sign in as a Retailer to message farmers on live Firestore listings.'
      );
      return;
    }

    if (!user || !profile) {
      onToast('info', 'Please sign in to contact this farmer.');
      onNavigate('/login');
      return;
    }

    if (isOwnListing) {
      onToast('error', 'This is your own listing.');
      return;
    }

    setSendingMsg(true);
    try {
      const conv = await getOrCreateConversation({
        farmerId: item.farmerId,
        retailerId: profile.uid,
        cropListingId: item.id,
        cropName: item.name,
      });
      await sendMessage(conv, user.uid, msgText.trim());
      setContactOpen(false);
      onToast(
        'success',
        'Message sent to farmer',
        `You can continue the thread inside your Retailer Dashboard.`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not send message',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const palette = item.botanicalPalette ?? {
    bgFrom: '#123D2A',
    bgTo: '#0B261A',
    accent: '#B7E36A',
    label: item.name,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
      className="max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-10"
    >
      {/* Breadcrumb bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#123D2A] hover:text-[#4CAF50] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Marketplace</span>
        </button>

        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
              item.source === 'live'
                ? 'bg-[#E9F6E8] text-[#1E6B2E]'
                : 'bg-amber-50 text-amber-800 border border-amber-200/80'
            }`}
          >
            {item.source === 'live' ? 'Live Firestore Listing' : 'Sample Demo Lot'}
          </span>

          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => onToggleFavourite(item.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              isFavourite
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-white border-[#123D2A]/14 text-[#123D2A] hover:border-[#4CAF50]'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isFavourite ? 'fill-red-600 text-red-600' : ''}`}
            />
            <span>{isFavourite ? 'Saved' : 'Save Favourite'}</span>
          </motion.button>
        </div>
      </div>

      {/* Main 2-column showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Large Crop Photograph */}
        <div className="lg:col-span-7 space-y-4">
          <motion.div
            initial={{ opacity: 0.6, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
            className="relative rounded-3xl overflow-hidden bg-[#123D2A] aspect-[4/3] shadow-[0_24px_55px_-28px_rgba(18,61,42,0.45)] group"
          >
            {item.image && !imgFailed ? (
              <img
                src={item.image}
                alt={item.name}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              />
            ) : (
              <div
                className="w-full h-full flex flex-col justify-between p-10"
                style={{
                  background: `radial-gradient(circle at 80% 20%, ${palette.accent}42 0%, transparent 55%), linear-gradient(145deg, ${palette.bgFrom} 0%, ${palette.bgTo} 100%)`,
                }}
              >
                <span className="text-xs font-mono uppercase tracking-[0.2em] text-white/75">
                  {item.category} · {item.state}
                </span>
                <div>
                  <p
                    className="font-display text-4xl sm:text-5xl font-bold"
                    style={{ color: palette.accent }}
                  >
                    {palette.label}
                  </p>
                  <p className="mt-2 text-sm text-white/80">
                    {item.moistureOrBrix}
                  </p>
                </div>
              </div>
            )}

            <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-[#123D2A]/88 text-[#B7E36A] text-xs font-mono font-semibold backdrop-blur-sm">
              Grade {item.grade}
            </div>
            {savingsPct > 0 && (
              <div className="absolute bottom-4 left-4 px-3 py-1.5 rounded-full bg-[#B7E36A] text-[#123D2A] text-xs font-bold shadow">
                {savingsPct}% lower than mandi avg ({formatINR(mandiQtl)}/qtl)
              </div>
            )}
          </motion.div>

          {/* Description & Specs Card */}
          <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#123D2A]">
                Lot Overview & Quality Details
              </h2>
              <p className="mt-2 text-sm text-[#466052] leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#123D2A]/8">
              {[
                { label: 'Quality Spec', value: item.moistureOrBrix },
                { label: 'Shelf Life', value: `${item.shelfLifeDays} days` },
                { label: 'Min Order', value: `${item.minOrderQuintals} qtl` },
                { label: 'Harvested', value: item.harvestDate },
              ].map((spec) => (
                <div
                  key={spec.label}
                  className="rounded-2xl bg-[#F8FAF5] p-3.5 border border-[#123D2A]/8"
                >
                  <p className="text-[11px] font-semibold text-[#466052]">
                    {spec.label}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#123D2A]">
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Pricing, Prominent Negotiate Price CTA & Farmer Profile */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          <div className="rounded-3xl bg-white border border-[#123D2A]/12 p-6 sm:p-7 shadow-[0_20px_48px_-28px_rgba(18,61,42,0.28)] space-y-5">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
                {item.category} · {item.listingDateLabel}
              </p>
              <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-[#123D2A] tracking-tight">
                {item.name}
              </h1>
              <p className="mt-1 text-sm text-[#466052]">{item.variety}</p>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 py-4 border-y border-[#123D2A]/10">
              <div>
                <p className="text-[11px] font-semibold text-[#466052]">
                  Asking Price
                </p>
                <p className="font-display text-3xl sm:text-4xl font-bold text-[#123D2A] tabular-nums">
                  {formatINR(item.pricePerQuintal)}
                  <span className="text-sm font-medium text-[#466052]">
                    {' '}
                    / quintal
                  </span>
                </p>
                <p className="text-xs text-[#466052] mt-0.5 tabular-nums">
                  ₹{item.pricePerKg}/kg · Mandi benchmark: {formatINR(mandiQtl)}/qtl
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-[#466052]">
                  Available Stock
                </p>
                <p className="font-display text-2xl font-bold text-[#123D2A] tabular-nums">
                  {item.quantityQuintals} qtl
                </p>
                <p className="text-[11px] text-[#466052]">
                  ({(item.quantityQuintals / 10).toFixed(1)} metric tons)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs text-[#466052]">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#4CAF50] shrink-0" />
                <span>
                  {item.village}, {item.district}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#4CAF50] shrink-0" />
                <span>~{item.distanceKm} km corridor</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#4CAF50] shrink-0" />
                <span>{item.harvestDate}</span>
              </div>
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#4CAF50] shrink-0" />
                <span>Min {item.minOrderQuintals} qtl</span>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="space-y-3 pt-1">
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setNegotiateOpen((v) => !v)}
                className="w-full py-3.5 px-6 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-[0_14px_30px_-14px_rgba(18,61,42,0.6)]"
              >
                <Handshake className="w-4 h-4 text-[#B7E36A]" />
                <span>Negotiate Price</span>
              </motion.button>

              <button
                type="button"
                onClick={() => setContactOpen(true)}
                className="w-full py-3 px-6 rounded-full border border-[#123D2A]/18 text-[#123D2A] text-sm font-semibold hover:bg-[#EFF4E9] transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4 text-[#4CAF50]" />
                <span>Contact Farmer</span>
              </button>
            </div>

            {/* Expandable Inline Negotiation Form */}
            <AnimatePresence>
              {negotiateOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  {offerSent ? (
                    <div className="mt-2 rounded-2xl bg-[#E9F6E8] border border-[#4CAF50]/30 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[#1E6B2E] font-bold text-sm">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {item.source === 'demo'
                            ? 'Demo negotiation previewed!'
                            : 'Negotiation request submitted!'}
                        </span>
                      </div>
                      <p className="text-xs text-[#123D2A]/85 leading-relaxed">
                        {item.source === 'demo'
                          ? 'Publish or browse a Live Firestore listing to send a real offer saved straight to the farmer dashboard.'
                          : `Your offer of ${parsedQty} qtl at ${formatINR(parsedOfferQtl)}/qtl is now visible to ${item.farmerName}.`}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {item.source === 'live' && profile && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(
                                profile.role === 'farmer'
                                  ? '/dashboard/farmer'
                                  : '/dashboard/retailer'
                              )
                            }
                            className="px-4 py-1.5 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer"
                          >
                            Open Negotiations
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setOfferSent(false)}
                          className="text-xs font-semibold text-[#123D2A] underline cursor-pointer"
                        >
                          Send another offer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSubmitOffer}
                      className="mt-2 rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/12 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#123D2A]">
                          Propose Direct Offer
                        </p>
                        <span className="text-[11px] font-mono text-[#466052]">
                          {item.source === 'demo' ? 'Demo mode' : 'Live offer'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#466052] mb-1">
                            Quantity (qtl)
                          </label>
                          <input
                            type="number"
                            min="0.1"
                            max={item.quantityQuintals}
                            step="0.5"
                            required
                            value={qtyQuintals}
                            onChange={(e) => setQtyQuintals(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#123D2A]/16 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#466052] mb-1">
                            Offer (₹ / qtl)
                          </label>
                          <div className="relative">
                            <IndianRupee className="w-3.5 h-3.5 text-[#466052]/70 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="number"
                              min="1"
                              required
                              value={offerPerQuintal}
                              onChange={(e) => setOfferPerQuintal(e.target.value)}
                              className="w-full pl-7 pr-2.5 py-2 rounded-xl bg-white border border-[#123D2A]/16 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#466052] mb-1">
                          Preferred pickup window
                        </label>
                        <select
                          value={pickupWindow}
                          onChange={(e) => setPickupWindow(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#123D2A]/16 text-xs font-medium"
                        >
                          <option value="Within 24 hours">Within 24 hours</option>
                          <option value="Within 48 hours">Within 48 hours</option>
                          <option value="Within 5 days">Within 5 days</option>
                          <option value="Scheduled weekly pickup">
                            Scheduled weekly pickup
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#466052] mb-1">
                          Note to farmer (optional)
                        </label>
                        <textarea
                          rows={2}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Mention crate packing, transport truck, or repeat order plans..."
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#123D2A]/16 text-xs focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-[#466052]">Estimated Total</span>
                        <span className="font-display font-bold text-base text-[#123D2A] tabular-nums">
                          {formatINR(offerTotal)}
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={submittingOffer}
                        className="w-full py-2.5 rounded-full bg-[#4CAF50] text-white text-xs font-semibold hover:bg-[#439A46] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        {submittingOffer && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Send Negotiation Request</span>
                      </button>
                    </form>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center gap-2 text-[11px] text-[#466052] pt-2 border-t border-[#123D2A]/8">
              <ShieldCheck className="w-4 h-4 text-[#4CAF50] shrink-0" />
              <span>
                Read-only procurement listing. Only the owning farmer can edit
                price or availability.
              </span>
            </div>
          </div>

          {/* Farmer Information Card */}
          <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#123D2A] text-[#B7E36A] font-display font-bold text-xl flex items-center justify-center shrink-0">
                  {item.farmerName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#4CAF50]">
                    Listed By
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#123D2A]">
                    {item.farmerName}
                  </h3>
                  <p className="text-xs text-[#466052]">
                    {item.farmName} · {item.state}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onViewFarmer(item.farmerId)}
                className="px-3.5 py-2 rounded-full border border-[#123D2A]/16 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Profile</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Related Harvest Lots */}
      {related.length > 0 && (
        <section className="pt-6 border-t border-[#123D2A]/10">
          <h2 className="font-display text-xl font-bold text-[#123D2A] mb-5">
            More Harvest Lots to Compare
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {related.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectRelated(rel)}
                className="group rounded-2xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50] overflow-hidden text-left transition-all cursor-pointer shadow-sm"
              >
                <div className="aspect-[16/10] bg-[#EFF4E9] overflow-hidden">
                  {rel.image ? (
                    <img
                      src={rel.image}
                      alt={rel.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#123D2A] text-[#B7E36A]">
                      <Sprout className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#123D2A] truncate">
                      {rel.name}
                    </p>
                    <p className="text-xs text-[#466052] truncate">
                      {rel.village}, {rel.district} · Grade {rel.grade}
                    </p>
                  </div>
                  <p className="font-display text-sm font-bold text-[#123D2A] shrink-0 tabular-nums">
                    {formatINR(rel.pricePerQuintal)}/qtl
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Contact Farmer Modal */}
      <AnimatePresence>
        {contactOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setContactOpen(false)}
              className="absolute inset-0 bg-[#0B261A]/68 backdrop-blur-sm"
            />
            <motion.form
              onSubmit={handleSendContactMessage}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 max-w-md w-full rounded-3xl bg-white p-6 shadow-2xl border border-[#123D2A]/10 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#4CAF50]">
                    Direct Inquiry
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#123D2A]">
                    Message {item.farmerName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setContactOpen(false)}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-full hover:bg-[#EFF4E9] cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#466052]" />
                </button>
              </div>
              <textarea
                rows={4}
                required
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="w-full py-3 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {sendingMsg ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
                ) : (
                  <Send className="w-4 h-4 text-[#B7E36A]" />
                )}
                <span>Send Message</span>
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
