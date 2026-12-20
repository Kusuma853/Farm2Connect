import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Package,
  Search,
  Star,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchReviewsForUser,
  getDisplayOrderId,
  MarketplaceRole,
  OrderRecord,
  OrderStatus,
  ReviewRecord,
  UserProfile,
} from '../../lib/farmFirestore';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { OrderDetailModal } from './OrderDetailModal';
import { OrderTrackingTimeline } from './OrderTrackingTimeline';

interface OrderManagementHubProps {
  orders: OrderRecord[];
  actorProfile: UserProfile | null;
  actorRole: MarketplaceRole | 'admin';
  onRefresh: () => void | Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
  title?: string;
  subtitle?: string;
}

type OrderView = 'active' | 'history' | 'reviews' | 'all';

const STATUS_BADGE: Record<
  OrderStatus,
  { label: string; className: string }
> = {
  confirmed: {
    label: 'Deal Accepted',
    className: 'bg-[#EFF4E9] text-[#123D2A] border border-[#123D2A]/12',
  },
  scheduled: {
    label: 'Scheduled',
    className: 'bg-sky-50 text-sky-900 border border-sky-200/80',
  },
  dispatched: {
    label: 'In Transit',
    className: 'bg-amber-50 text-amber-900 border border-amber-200/80',
  },
  delivered: {
    label: 'Delivered',
    className: 'bg-[#E9F6E8] text-[#1E6B2E] border border-[#4CAF50]/30',
  },
  completed: {
    label: 'Completed',
    className: 'bg-[#123D2A] text-[#B7E36A]',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-50 text-red-800 border border-red-200/80',
  },
};

function formatINR(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function OrderManagementHub({
  orders,
  actorProfile,
  actorRole,
  onRefresh,
  onToast,
  title = 'Order Management',
  subtitle = 'Track every deal from negotiation and pickup scheduling through completion and verified reviews.',
}: OrderManagementHubProps) {
  const [view, setView] = useState<OrderView>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  const [reviewsReceived, setReviewsReceived] = useState<ReviewRecord[]>([]);
  const [reviewsSubmitted, setReviewsSubmitted] = useState<ReviewRecord[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!actorProfile?.uid || actorRole === 'admin') return;
    setReviewsLoading(true);
    try {
      const data = await fetchReviewsForUser(actorProfile.uid);
      setReviewsReceived(data.received);
      setReviewsSubmitted(data.submitted);
    } catch {
      // Non-fatal
    } finally {
      setReviewsLoading(false);
    }
  }, [actorProfile?.uid, actorRole]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews, orders.length]);

  const activeOrders = useMemo(
    () => orders.filter((o) => !['completed', 'cancelled'].includes(o.status)),
    [orders]
  );
  const historyOrders = useMemo(
    () => orders.filter((o) => o.status === 'completed' || o.status === 'cancelled'),
    [orders]
  );
  const completedValue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + o.totalAmount, 0),
    [orders]
  );
  const totalDealValue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.totalAmount, 0),
    [orders]
  );
  const avgRating = useMemo(() => {
    if (reviewsReceived.length === 0) return null;
    const sum = reviewsReceived.reduce((s, r) => s + r.rating, 0);
    return (sum / reviewsReceived.length).toFixed(1);
  }, [reviewsReceived]);

  const filteredOrders = useMemo(() => {
    const base =
      view === 'active'
        ? activeOrders
        : view === 'history'
          ? historyOrders
          : orders;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        getDisplayOrderId(o),
        o.cropName,
        o.farmerName || '',
        o.retailerName || '',
        o.farmerLocation || '',
        o.fulfillmentAddress || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeOrders, historyOrders, orders, searchQuery, statusFilter, view]);

  const getQuickCta = (ord: OrderRecord): string => {
    if (ord.status === 'confirmed') return 'Schedule Pickup / Delivery';
    if (ord.status === 'scheduled') {
      return actorRole === 'farmer' ? 'Manage / Dispatch' : 'Track / Confirm';
    }
    if (ord.status === 'dispatched') {
      return actorRole === 'farmer' ? 'Track Shipment' : 'Confirm Received';
    }
    if (ord.status === 'delivered') {
      return actorRole === 'farmer' ? 'View Details' : 'Complete Order';
    }
    if (ord.status === 'completed') {
      const reviewed =
        (actorProfile?.uid === ord.farmerId && ord.farmerReviewed) ||
        (actorProfile?.uid === ord.retailerId && ord.retailerReviewed);
      return reviewed || actorRole === 'admin' ? 'View Summary' : 'Rate & Review';
    }
    return 'View Details';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#4CAF50]">
            End-to-End Trade Lifecycle
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#123D2A]">
            {title}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#466052] max-w-[60ch]">
            {subtitle}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label: 'Total Orders',
            value: orders.length,
            sub: `${formatINR(totalDealValue)} gross value`,
          },
          {
            label: 'Active In-Progress',
            value: activeOrders.length,
            sub: 'Confirmed to delivered',
          },
          {
            label: 'Completed Value',
            value: formatINR(completedValue),
            sub: `${orders.filter((o) => o.status === 'completed').length} settled deals`,
            accent: true,
          },
          {
            label: actorRole === 'admin' ? 'Cancelled Orders' : 'My Rating',
            value:
              actorRole === 'admin'
                ? orders.filter((o) => o.status === 'cancelled').length
                : avgRating
                  ? `${avgRating} ★`
                  : 'New',
            sub:
              actorRole === 'admin'
                ? 'In history log'
                : `${reviewsReceived.length} received · ${reviewsSubmitted.length} given`,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-2xl p-4 sm:p-5 border transition-all duration-300 ${
              kpi.accent
                ? 'bg-[#123D2A] text-[#F8FAF5] border-[#123D2A] shadow-elevated'
                : 'bg-white text-[#123D2A] border-[#123D2A]/10 shadow-card hover:shadow-card-hover hover:border-[#4CAF50]/40'
            }`}
          >
            <p
              className={`text-[11px] font-semibold ${
                kpi.accent ? 'text-[#B7E36A]' : 'text-[#466052]'
              }`}
            >
              {kpi.label}
            </p>
            <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums">
              {kpi.value}
            </p>
            <p
              className={`mt-0.5 text-[11px] ${
                kpi.accent ? 'text-white/75' : 'text-[#466052]'
              }`}
            >
              {kpi.sub}
            </p>
          </div>
        ))}
      </div>

      {/* View Switcher + Search & Status Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-[#EFF4E9] gap-1 w-fit max-w-full overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${orders.length})` },
              { id: 'active', label: `Active (${activeOrders.length})` },
              { id: 'history', label: `History (${historyOrders.length})` },
              ...(actorRole !== 'admin'
                ? [{ id: 'reviews', label: `Reviews (${reviewsReceived.length + reviewsSubmitted.length})` }]
                : []),
            ] as { id: OrderView; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setView(t.id)}
              className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                view === t.id
                  ? 'text-[#F8FAF5]'
                  : 'text-[#466052] hover:text-[#123D2A]'
              }`}
            >
              {view === t.id && (
                <motion.span
                  layoutId="orders-view-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#123D2A]"
                />
              )}
              <span className="relative z-10">{t.label}</span>
            </button>
          ))}
        </div>

        {view !== 'reviews' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search className="w-4 h-4 text-[#466052] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Order ID, crop, partner..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#123D2A]/14 text-xs text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
              className="px-3 py-2 rounded-xl bg-white border border-[#123D2A]/14 text-xs font-medium text-[#123D2A]"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Deal Accepted</option>
              <option value="scheduled">Scheduled</option>
              <option value="dispatched">In Transit</option>
              <option value="delivered">Delivered</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        )}
      </div>

      {/* Reviews View */}
      {view === 'reviews' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[
            { heading: 'Reviews Received', items: reviewsReceived, empty: 'No reviews received yet. Complete orders to build your verified Farm2Connect reputation.' },
            { heading: 'Reviews Submitted', items: reviewsSubmitted, empty: 'You have not reviewed any completed orders yet.' },
          ].map((col) => (
            <div
              key={col.heading}
              className="rounded-3xl bg-white border border-[#123D2A]/10 p-5 sm:p-6 space-y-4"
            >
              <h3 className="font-display text-lg font-bold text-[#123D2A]">
                {col.heading} ({col.items.length})
              </h3>
              {reviewsLoading ? (
                <p className="text-xs text-[#466052]">Loading reviews...</p>
              ) : col.items.length === 0 ? (
                <p className="text-sm text-[#466052] py-4">{col.empty}</p>
              ) : (
                <div className="space-y-3">
                  {col.items.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/10 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#123D2A]">
                          {rev.cropName || 'Farm2Connect Order'}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= rev.rating ? 'fill-amber-400' : 'text-[#123D2A]/15'
                              }`}
                            />
                          ))}
                        </span>
                      </div>
                      <p className="text-xs text-[#466052] leading-relaxed">
                        {rev.comment}
                      </p>
                      <p className="text-[10px] font-mono text-[#466052]/80">
                        By {rev.reviewerName || 'Verified Member'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[#123D2A]/20 p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-[#4CAF50] mx-auto" />
          <p className="font-display text-lg font-bold text-[#123D2A]">
            {orders.length === 0 ? 'No orders yet' : 'No matching orders found'}
          </p>
          <p className="text-xs text-[#466052] max-w-[44ch] mx-auto">
            {orders.length === 0
              ? 'Once a negotiation offer is accepted, the confirmed order appears here with live tracking, pickup scheduling, and verified reviews.'
              : 'Try clearing your search or status filter.'}
          </p>
        </div>
      ) : view === 'history' ? (
        /* Transaction History Table */
        <div className="rounded-3xl bg-white border border-[#123D2A]/10 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8FAF5] border-b border-[#123D2A]/10 text-[#466052]">
                  <th className="py-3 px-4 font-semibold">Order ID</th>
                  <th className="py-3 px-4 font-semibold">Crop</th>
                  <th className="py-3 px-4 font-semibold">Farmer / Buyer</th>
                  <th className="py-3 px-4 font-semibold">Qty</th>
                  <th className="py-3 px-4 font-semibold">Agreed / qtl</th>
                  <th className="py-3 px-4 font-semibold">Total</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#123D2A]/8">
                {filteredOrders.map((ord) => {
                  const badge = STATUS_BADGE[ord.status] ?? STATUS_BADGE.confirmed;
                  return (
                    <tr key={ord.id} className="hover:bg-[#F8FAF5]/60 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#123D2A] whitespace-nowrap">
                        {getDisplayOrderId(ord)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#123D2A]">
                        {ord.cropName}
                      </td>
                      <td className="py-3.5 px-4 text-[#466052]">
                        <span>{ord.farmerName || 'Farmer'}</span>
                        <span className="mx-1.5 opacity-40">→</span>
                        <span>{ord.retailerName || 'Buyer'}</span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                        {(ord.quantityKg / 100).toFixed(2)} qtl
                      </td>
                      <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                        {formatINR(ord.agreedPricePerKg * 100)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#123D2A] tabular-nums whitespace-nowrap">
                        {formatINR(ord.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(ord)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFF4E9] hover:bg-[#123D2A] text-[#123D2A] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <span>{getQuickCta(ord)}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cards View with Compact Animated Timeline */
        <div className="space-y-4">
          {filteredOrders.map((ord, idx) => {
            const badge = STATUS_BADGE[ord.status] ?? STATUS_BADGE.confirmed;
            const cta = getQuickCta(ord);
            return (
              <motion.article
                key={ord.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.28, ease: EASE_EDITORIAL }}
                className="rounded-3xl bg-white border border-[#123D2A]/10 hover:border-[#4CAF50]/45 p-5 sm:p-6 shadow-xs transition-colors space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-[#466052] bg-[#F8FAF5] border border-[#123D2A]/10 px-2.5 py-0.5 rounded-full">
                        {getDisplayOrderId(ord)}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                      {ord.fulfillmentType && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF4E9] text-[#123D2A]">
                          <Truck className="w-3 h-3 text-[#4CAF50]" />
                          {ord.fulfillmentType === 'pickup' ? 'Farm Pickup' : 'Direct Delivery'}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#123D2A]">
                      {ord.cropName}
                    </h3>

                    <p className="text-xs text-[#466052] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        Farmer: <strong className="text-[#123D2A]">{ord.farmerName || 'Verified Grower'}</strong>
                      </span>
                      <span>
                        Buyer: <strong className="text-[#123D2A]">{ord.retailerName || 'Verified Buyer'}</strong>
                      </span>
                      {ord.scheduledDate && (
                        <span className="inline-flex items-center gap-1 text-[#1E6B2E] font-medium">
                          <Calendar className="w-3 h-3" />
                          {ord.scheduledDate} {ord.scheduledTimeSlot ? `· ${ord.scheduledTimeSlot}` : ''}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                    <div className="text-left md:text-right">
                      <p className="font-display text-xl font-bold text-[#123D2A] tabular-nums">
                        {formatINR(ord.totalAmount)}
                      </p>
                      <p className="text-[11px] text-[#466052] tabular-nums">
                        {(ord.quantityKg / 100).toFixed(2)} qtl × {formatINR(ord.agreedPricePerKg * 100)}/qtl
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(ord)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer"
                    >
                      {ord.status === 'completed' && cta === 'Rate & Review' ? (
                        <Star className="w-3.5 h-3.5 text-[#B7E36A]" />
                      ) : ord.status === 'completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-[#B7E36A]" />
                      )}
                      <span>{cta}</span>
                    </button>
                  </div>
                </div>

                {/* Compact Animated 5-Stage Progress Rail */}
                <OrderTrackingTimeline order={ord} compact />
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Order Detail / Scheduling / Review Modal */}
      <OrderDetailModal
        order={selectedOrder}
        actorProfile={actorProfile}
        actorRole={actorRole}
        onClose={() => setSelectedOrder(null)}
        onUpdated={() => {
          void onRefresh();
          void loadReviews();
        }}
        onToast={onToast}
      />
    </div>
  );
}
