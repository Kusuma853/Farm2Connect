import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  Package,
  ShieldCheck,
  Sprout,
  Star,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  advanceOrderStatus,
  fetchReviewsForOrder,
  FulfillmentType,
  getAllowedNextStatuses,
  getDisplayOrderId,
  MarketplaceRole,
  OrderRecord,
  ReviewRecord,
  scheduleOrderFulfillment,
  submitOrderReview,
  UserProfile,
} from '../../lib/farmFirestore';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { OrderTrackingTimeline } from './OrderTrackingTimeline';

interface OrderDetailModalProps {
  order: OrderRecord | null;
  actorProfile: UserProfile | null;
  actorRole: MarketplaceRole | 'admin';
  onClose: () => void;
  onUpdated: () => void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const TIME_SLOTS = [
  '06:00 AM – 09:00 AM',
  '09:00 AM – 12:00 PM',
  '12:00 PM – 03:00 PM',
  '03:00 PM – 06:00 PM',
];

function formatINR(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function OrderDetailModal({
  order,
  actorProfile,
  actorRole,
  onClose,
  onUpdated,
  onToast,
}: OrderDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Schedule form state
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('pickup');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTimeSlot, setScheduledTimeSlot] = useState(TIME_SLOTS[0]);
  const [fulfillmentAddress, setFulfillmentAddress] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [fulfillmentNotes, setFulfillmentNotes] = useState('');

  // Reviews state
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (!order) return;
    setError(null);
    setFulfillmentType(order.fulfillmentType ?? 'pickup');
    setScheduledDate(
      order.scheduledDate || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    );
    setScheduledTimeSlot(order.scheduledTimeSlot || TIME_SLOTS[0]);
    setFulfillmentAddress(
      order.fulfillmentAddress ||
        (order.fulfillmentType === 'delivery'
          ? order.retailerLocation || ''
          : order.farmerLocation || '')
    );
    setTransporterName(order.transporterName || '');
    setVehicleNumber(order.vehicleNumber || '');
    setFulfillmentNotes(order.fulfillmentNotes || '');
    setRating(5);
    setComment('');

    setReviewsLoading(true);
    void fetchReviewsForOrder(order.id)
      .then((rows) => setReviews(rows))
      .catch(() => setReviews([]))
      .finally(() => setReviewsLoading(false));
  }, [order]);

  if (!order) return null;

  const displayId = getDisplayOrderId(order);
  const allowedNext = getAllowedNextStatuses(order, actorRole);
  const canSchedule = allowedNext.includes('scheduled');
  const canDispatch = allowedNext.includes('dispatched');
  const canDeliver = allowedNext.includes('delivered');
  const canComplete = allowedNext.includes('completed');
  const canCancel = allowedNext.includes('cancelled');

  const isParticipant =
    actorProfile &&
    (actorProfile.uid === order.farmerId || actorProfile.uid === order.retailerId);
  const myExistingReview = actorProfile
    ? reviews.find((r) => r.reviewerId === actorProfile.uid)
    : undefined;
  const alreadyMarkedReviewed =
    actorProfile &&
    ((actorProfile.uid === order.farmerId && order.farmerReviewed) ||
      (actorProfile.uid === order.retailerId && order.retailerReviewed));
  const canReview =
    order.status === 'completed' &&
    isParticipant &&
    !myExistingReview &&
    !alreadyMarkedReviewed;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(displayId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('info', displayId);
    }
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!scheduledDate.trim()) {
      setError('Please pick a pickup or delivery date.');
      return;
    }
    if (fulfillmentAddress.trim().length < 4) {
      setError('Please enter a valid pickup gate or delivery address.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await scheduleOrderFulfillment(order, actorRole, {
        fulfillmentType,
        scheduledDate: scheduledDate.trim(),
        scheduledTimeSlot,
        fulfillmentAddress: fulfillmentAddress.trim(),
        transporterName: transporterName.trim(),
        vehicleNumber: vehicleNumber.trim(),
        fulfillmentNotes: fulfillmentNotes.trim(),
      });
      onToast(
        'success',
        `${fulfillmentType === 'pickup' ? 'Pickup' : 'Delivery'} scheduled for ${displayId}`
      );
      onUpdated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save schedule right now.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (
    next: 'dispatched' | 'delivered' | 'completed' | 'cancelled'
  ) => {
    setError(null);
    setBusy(true);
    try {
      await advanceOrderStatus(
        order,
        actorRole,
        next,
        next === 'dispatched'
          ? {
              transporterName: transporterName.trim(),
              vehicleNumber: vehicleNumber.trim(),
            }
          : undefined
      );
      onToast('success', `Order ${displayId} marked as ${next}.`);
      onUpdated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Order status change rejected.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!actorProfile) return;
    if (comment.trim().length < 4) {
      setError('Please share at least 4 characters in your written review.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await submitOrderReview(order, actorProfile, {
        rating,
        comment: comment.trim(),
      });
      onToast('success', 'Thank you! Your verified review has been saved.');
      const fresh = await fetchReviewsForOrder(order.id);
      setReviews(fresh);
      onUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not submit review right now.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0B2318]/55 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${displayId} details`}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-[#123D2A]/12"
        >
          {/* Sticky Modal Header */}
          <div className="sticky top-0 z-20 bg-[#123D2A] text-[#F8FAF5] px-6 py-4 flex items-center justify-between gap-4 rounded-t-3xl">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Package className="w-4 h-4 text-[#B7E36A]" />
                <span className="font-mono text-xs font-bold tracking-wider text-[#B7E36A]">
                  {displayId}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-semibold transition-colors cursor-pointer"
                  aria-label="Copy Order ID"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-[#B7E36A]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <h2 className="mt-0.5 font-display text-lg sm:text-xl font-bold truncate">
                {order.cropName}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Close order details"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {/* Animated 5-Stage Tracking Timeline */}
            <OrderTrackingTimeline order={order} />

            {/* Deal Terms Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: 'Quantity',
                  value: `${(order.quantityKg / 100).toFixed(2)} qtl`,
                  sub: `${order.quantityKg.toLocaleString('en-IN')} kg`,
                },
                {
                  label: 'Agreed Price',
                  value: `${formatINR(order.agreedPricePerKg * 100)}`,
                  sub: `per qtl (₹${order.agreedPricePerKg.toFixed(1)}/kg)`,
                },
                {
                  label: 'Total Deal Amount',
                  value: formatINR(order.totalAmount),
                  sub: 'Direct farm-to-buyer',
                  accent: true,
                },
                {
                  label: 'Status',
                  value: order.status.charAt(0).toUpperCase() + order.status.slice(1),
                  sub: order.fulfillmentType
                    ? order.fulfillmentType === 'pickup'
                      ? 'Farm pickup'
                      : 'Direct delivery'
                    : 'Awaiting logistics',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-2xl p-3.5 border ${
                    stat.accent
                      ? 'bg-[#123D2A] text-[#F8FAF5] border-[#123D2A]'
                      : 'bg-[#F8FAF5] text-[#123D2A] border-[#123D2A]/10'
                  }`}
                >
                  <p
                    className={`text-[10px] font-mono uppercase tracking-[0.14em] ${
                      stat.accent ? 'text-[#B7E36A]' : 'text-[#466052]'
                    }`}
                  >
                    {stat.label}
                  </p>
                  <p className="mt-1 font-display text-lg font-bold tabular-nums leading-tight">
                    {stat.value}
                  </p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      stat.accent ? 'text-white/75' : 'text-[#466052]'
                    }`}
                  >
                    {stat.sub}
                  </p>
                </div>
              ))}
            </div>

            {/* Farmer & Retailer Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/10 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E9F6E8] text-[#1E6B2E] flex items-center justify-center shrink-0">
                  <Sprout className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#4CAF50]">
                    Farmer (Seller)
                  </p>
                  <p className="font-display text-sm font-bold text-[#123D2A] truncate">
                    {order.farmerName || 'Verified Farm2Connect Farmer'}
                  </p>
                  {order.farmerLocation && (
                    <p className="text-xs text-[#466052] mt-0.5 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#4CAF50] shrink-0" />
                      <span className="truncate">{order.farmerLocation}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/10 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#466052]">
                    Retailer / Buyer
                  </p>
                  <p className="font-display text-sm font-bold text-[#123D2A] truncate">
                    {order.retailerName || 'Verified Farm2Connect Buyer'}
                  </p>
                  <p className="text-xs text-[#466052] mt-0.5">
                    {order.retailerLocation || order.pickupWindow || 'Direct procurement partner'}
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-900 font-medium">
                {error}
              </div>
            )}

            {/* Existing Fulfillment Details (read-only view when scheduled/dispatched/done) */}
            {(order.scheduledDate || order.fulfillmentAddress) && !canSchedule && (
              <div className="rounded-2xl bg-[#EFF4E9] border border-[#4CAF50]/25 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#123D2A]">
                  <Truck className="w-4 h-4 text-[#4CAF50]" />
                  <span>
                    {order.fulfillmentType === 'delivery'
                      ? 'Direct Delivery Details'
                      : 'Farm Pickup Details'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#466052]">
                  {order.scheduledDate && (
                    <p>
                      <strong className="text-[#123D2A]">Slot:</strong>{' '}
                      {order.scheduledDate} · {order.scheduledTimeSlot || ''}
                    </p>
                  )}
                  {order.fulfillmentAddress && (
                    <p>
                      <strong className="text-[#123D2A]">Location:</strong>{' '}
                      {order.fulfillmentAddress}
                    </p>
                  )}
                  {order.transporterName && (
                    <p>
                      <strong className="text-[#123D2A]">Transporter:</strong>{' '}
                      {order.transporterName}
                    </p>
                  )}
                  {order.vehicleNumber && (
                    <p>
                      <strong className="text-[#123D2A]">Vehicle:</strong>{' '}
                      {order.vehicleNumber}
                    </p>
                  )}
                </div>
                {order.fulfillmentNotes && (
                  <p className="text-xs text-[#466052] italic">
                    “{order.fulfillmentNotes}”
                  </p>
                )}
              </div>
            )}

            {/* Step 3: Schedule Pickup or Delivery Form */}
            {canSchedule && (
              <form
                onSubmit={handleSaveSchedule}
                className="rounded-2xl border border-[#4CAF50]/30 bg-[#F8FAF5] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#4CAF50]" />
                    <h3 className="font-display text-base font-bold text-[#123D2A]">
                      {order.status === 'scheduled'
                        ? 'Update Pickup / Delivery Schedule'
                        : 'Schedule Pickup or Delivery'}
                    </h3>
                  </div>
                  <div className="inline-flex p-1 rounded-xl bg-white border border-[#123D2A]/12 gap-1">
                    {(['pickup', 'delivery'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setFulfillmentType(mode)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          fulfillmentType === mode
                            ? 'bg-[#123D2A] text-[#B7E36A]'
                            : 'text-[#466052]'
                        }`}
                      >
                        {mode === 'pickup' ? 'Farm Pickup' : 'Direct Delivery'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                      Scheduled Date
                    </label>
                    <input
                      type="date"
                      required
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                      Time Window
                    </label>
                    <select
                      value={scheduledTimeSlot}
                      onChange={(e) => setScheduledTimeSlot(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                    {fulfillmentType === 'pickup'
                      ? 'Farm Gate / Collection Point'
                      : 'Delivery Address / Cold Storage'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={fulfillmentAddress}
                    onChange={(e) => setFulfillmentAddress(e.target.value)}
                    placeholder={
                      fulfillmentType === 'pickup'
                        ? 'e.g. Tenali Road Farm Gate, Guntur'
                        : 'e.g. Bowenpally Market Yard, Bay 14, Hyderabad'
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                      Transporter / Driver (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={transporterName}
                      onChange={(e) => setTransporterName(e.target.value)}
                      placeholder="e.g. Sri Sai Agro Logistics"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                      Vehicle Number (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="e.g. AP 07 TX 4821"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#123D2A] mb-1">
                    Handling / Crate Notes (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={fulfillmentNotes}
                    onChange={(e) => setFulfillmentNotes(e.target.value)}
                    placeholder="e.g. 20 kg plastic crates, morning weighbridge slip required"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
                  ) : (
                    <Calendar className="w-4 h-4 text-[#B7E36A]" />
                  )}
                  <span>
                    {order.status === 'scheduled'
                      ? 'Save Updated Schedule'
                      : 'Confirm Schedule'}
                  </span>
                </button>
              </form>
            )}

            {/* Validated Role-Specific Status Action Bar */}
            {(canDispatch || canDeliver || canComplete || canCancel) && (
              <div className="rounded-2xl border border-[#123D2A]/10 p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#466052]">
                  <ShieldCheck className="w-4 h-4 text-[#4CAF50]" />
                  <span>
                    Role-verified actions for{' '}
                    <strong className="text-[#123D2A] capitalize">
                      {actorRole.replace('_', ' ')}
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canDispatch && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition('dispatched')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-[#B7E36A]" />
                      <span>Mark Dispatched</span>
                    </button>
                  )}
                  {canDeliver && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition('delivered')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#123D2A]/20 text-[#123D2A] text-xs font-semibold hover:bg-[#EFF4E9] disabled:opacity-60 cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5 text-[#4CAF50]" />
                      <span>Confirm Delivered</span>
                    </button>
                  )}
                  {canComplete && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition('completed')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4CAF50] text-white text-xs font-semibold hover:bg-[#43A047] disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Complete Order</span>
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition('cancelled')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Step 5: Ratings & Reviews Section */}
            <div className="space-y-4 pt-2 border-t border-[#123D2A]/10">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                <h3 className="font-display text-base font-bold text-[#123D2A]">
                  Ratings & Reviews ({reviews.length})
                </h3>
              </div>

              {order.status !== 'completed' ? (
                <p className="text-xs text-[#466052] rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/8 p-4">
                  Ratings and written reviews unlock once this order is marked{' '}
                  <strong>Completed</strong>.
                </p>
              ) : (
                <>
                  {canReview && (
                    <form
                      onSubmit={handleSubmitReview}
                      className="rounded-2xl bg-[#F8FAF5] border border-amber-200/80 p-5 space-y-3"
                    >
                      <p className="text-xs font-semibold text-[#123D2A]">
                        Rate your experience with{' '}
                        {actorProfile?.uid === order.farmerId
                          ? order.retailerName || 'this buyer'
                          : order.farmerName || 'this farmer'}
                      </p>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled = star <= (hoverRating || rating);
                          return (
                            <motion.button
                              key={star}
                              type="button"
                              whileHover={{ scale: 1.15 }}
                              whileTap={{ scale: 0.92 }}
                              onMouseEnter={() => setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(0)}
                              onClick={() => setRating(star)}
                              className="p-1 cursor-pointer"
                              aria-label={`Rate ${star} stars`}
                            >
                              <Star
                                className={`w-6 h-6 transition-colors ${
                                  filled
                                    ? 'text-amber-500 fill-amber-400'
                                    : 'text-[#123D2A]/20'
                                }`}
                              />
                            </motion.button>
                          );
                        })}
                        <span className="ml-2 text-xs font-mono font-bold text-[#123D2A]">
                          {rating}/5
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        required
                        minLength={4}
                        maxLength={600}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Share honest feedback on produce quality, weight accuracy, timeliness, and communication..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B7E36A]" />}
                        <span>Submit Verified Review</span>
                      </button>
                    </form>
                  )}

                  {reviewsLoading ? (
                    <p className="text-xs text-[#466052]">Loading reviews...</p>
                  ) : reviews.length === 0 ? (
                    !canReview && (
                      <p className="text-xs text-[#466052]">
                        No reviews submitted yet for this completed order.
                      </p>
                    )
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-sm font-bold text-[#123D2A]">
                                {rev.reviewerName || 'Verified Participant'}
                              </span>
                              {rev.reviewerRole && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF4E9] text-[#466052] capitalize">
                                  {rev.reviewerRole.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <div className="inline-flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= rev.rating
                                      ? 'text-amber-500 fill-amber-400'
                                      : 'text-[#123D2A]/15'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <p className="text-xs text-[#466052] leading-relaxed">
                            {rev.comment}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
