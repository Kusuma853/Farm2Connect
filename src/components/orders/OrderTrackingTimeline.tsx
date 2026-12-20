import { motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Handshake,
  MessageSquare,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { OrderRecord } from '../../lib/farmFirestore';
import { EASE_EDITORIAL } from '../MotionPrimitives';

interface OrderTrackingTimelineProps {
  order: OrderRecord;
  compact?: boolean;
}

interface StageDef {
  key: string;
  label: string;
  sublabel: string;
  Icon: typeof MessageSquare;
  timestamp?: Timestamp;
}

function formatShortDate(ts?: Timestamp): string | null {
  if (!ts?.toDate) return null;
  try {
    return ts.toDate().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

/**
 * Computes the active 0..4 index of the 5-stage Farm2Connect lifecycle:
 *   0: Negotiation
 *   1: Deal Accepted
 *   2: Pickup / Delivery Scheduled (covers scheduled + dispatched)
 *   3: Order Completed (covers delivered + completed)
 *   4: Rating & Review
 */
export function getOrderLifecycleStep(order: OrderRecord): {
  stepIndex: number;
  bothReviewed: boolean;
  anyReviewed: boolean;
} {
  const farmerReviewed = Boolean(order.farmerReviewed);
  const retailerReviewed = Boolean(order.retailerReviewed);
  const anyReviewed = farmerReviewed || retailerReviewed;
  const bothReviewed = farmerReviewed && retailerReviewed;

  if (order.status === 'cancelled') {
    return { stepIndex: -1, bothReviewed, anyReviewed };
  }
  if (order.status === 'completed') {
    return {
      stepIndex: anyReviewed ? 4 : 3,
      bothReviewed,
      anyReviewed,
    };
  }
  if (order.status === 'delivered') {
    return { stepIndex: 3, bothReviewed, anyReviewed };
  }
  if (order.status === 'scheduled' || order.status === 'dispatched') {
    return { stepIndex: 2, bothReviewed, anyReviewed };
  }
  return { stepIndex: 1, bothReviewed, anyReviewed };
}

export function OrderTrackingTimeline({
  order,
  compact = false,
}: OrderTrackingTimelineProps) {
  const { stepIndex, bothReviewed, anyReviewed } = getOrderLifecycleStep(order);

  if (order.status === 'cancelled') {
    const cancelTime = formatShortDate(order.cancelledAt ?? order.updatedAt);
    return (
      <div className="rounded-2xl bg-red-50/80 border border-red-200/80 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-red-900">
          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div>
            <p className="text-xs font-bold">Order Cancelled</p>
            <p className="text-[11px] text-red-800/85">
              Cancelled before dispatch. Both parties retain this record in transaction history.
            </p>
          </div>
        </div>
        {cancelTime && (
          <span className="text-[10px] font-mono text-red-700 shrink-0">
            {cancelTime}
          </span>
        )}
      </div>
    );
  }

  const stages: StageDef[] = [
    {
      key: 'negotiation',
      label: 'Negotiation',
      sublabel: 'Terms agreed',
      Icon: MessageSquare,
      timestamp: order.createdAt,
    },
    {
      key: 'accepted',
      label: 'Deal Accepted',
      sublabel: 'Order confirmed',
      Icon: Handshake,
      timestamp: order.createdAt,
    },
    {
      key: 'scheduled',
      label:
        order.status === 'dispatched'
          ? 'In Transit'
          : order.fulfillmentType === 'delivery'
            ? 'Delivery Scheduled'
            : order.fulfillmentType === 'pickup'
              ? 'Pickup Scheduled'
              : 'Schedule Logistics',
      sublabel:
        order.status === 'dispatched'
          ? order.vehicleNumber
            ? `Vehicle ${order.vehicleNumber}`
            : 'Dispatched from farm'
          : order.scheduledDate
            ? `${order.scheduledDate}${order.scheduledTimeSlot ? ` · ${order.scheduledTimeSlot}` : ''}`
            : 'Awaiting slot',
      Icon: Truck,
      timestamp: order.dispatchedAt ?? order.scheduledAt,
    },
    {
      key: 'completed',
      label: order.status === 'delivered' ? 'Delivered' : 'Completed',
      sublabel:
        order.status === 'completed'
          ? 'Deal settled'
          : order.status === 'delivered'
            ? 'Awaiting final sign-off'
            : 'Pending handover',
      Icon: CheckCircle2,
      timestamp: order.completedAt ?? order.deliveredAt,
    },
    {
      key: 'review',
      label: 'Rating & Review',
      sublabel: bothReviewed
        ? 'Both reviewed'
        : anyReviewed
          ? '1 of 2 reviewed'
          : order.status === 'completed'
            ? 'Ready to rate'
            : 'After completion',
      Icon: Star,
      timestamp: anyReviewed ? order.updatedAt : undefined,
    },
  ];

  const progressPct = Math.max(0, Math.min(100, (stepIndex / (stages.length - 1)) * 100));

  if (compact) {
    return (
      <div className="space-y-1.5">
        <div className="relative h-1.5 rounded-full bg-[#123D2A]/10 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.65, ease: EASE_EDITORIAL }}
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#123D2A] via-[#4CAF50] to-[#B7E36A]"
          />
        </div>
        <div className="flex items-center justify-between gap-1 text-[10px]">
          {stages.map((st, idx) => {
            const done = idx < stepIndex || (idx === 4 && bothReviewed);
            const current = idx === stepIndex && !done;
            return (
              <span
                key={st.key}
                className={`truncate ${
                  done
                    ? 'font-semibold text-[#1E6B2E]'
                    : current
                      ? 'font-bold text-[#123D2A]'
                      : 'text-[#466052]/65'
                }`}
              >
                {idx === 2 ? 'Logistics' : idx === 4 ? 'Review' : st.label.split(' ')[0]}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#F8FAF5] border border-[#123D2A]/10 p-4 sm:p-6">
      <div className="relative">
        {/* Desktop horizontal progress rail */}
        <div className="hidden sm:block absolute top-5 left-6 right-6 h-1 rounded-full bg-[#123D2A]/10 overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progressPct / 100 }}
            transition={{ duration: 0.75, ease: EASE_EDITORIAL }}
            style={{ transformOrigin: '0% 50%' }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#123D2A] via-[#4CAF50] to-[#8BC34A]"
          />
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-4 sm:gap-2 relative">
          {stages.map((stage, idx) => {
            const done =
              idx < stepIndex || (idx === 4 && bothReviewed);
            const active = idx === stepIndex && !done;
            const timeLabel = idx <= stepIndex ? formatShortDate(stage.timestamp) : null;
            const StageIcon = stage.Icon;

            return (
              <motion.li
                key={stage.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06, duration: 0.3, ease: EASE_EDITORIAL }}
                className="flex sm:flex-col items-start sm:items-center gap-3 sm:gap-2.5 text-left sm:text-center relative"
              >
                <motion.div
                  initial={false}
                  animate={{
                    scale: active ? [1, 1.08, 1] : 1,
                  }}
                  transition={{
                    duration: active ? 2.2 : 0.25,
                    repeat: active ? Infinity : 0,
                    ease: 'easeInOut',
                  }}
                  className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center border-2 shrink-0 transition-colors ${
                    done
                      ? 'bg-[#123D2A] border-[#123D2A] text-[#B7E36A]'
                      : active
                        ? 'bg-[#E9F6E8] border-[#4CAF50] text-[#123D2A] shadow-[0_0_0_5px_rgba(76,175,80,0.16)]'
                        : 'bg-white border-[#123D2A]/15 text-[#466052]/55'
                  }`}
                >
                  {done ? (
                    <Check className="w-4 h-4 stroke-[2.6]" />
                  ) : (
                    <StageIcon className="w-4 h-4" />
                  )}
                </motion.div>

                <div className="min-w-0">
                  <p
                    className={`text-xs font-bold leading-snug ${
                      done || active ? 'text-[#123D2A]' : 'text-[#466052]/70'
                    }`}
                  >
                    {stage.label}
                  </p>
                  <p className="text-[10px] text-[#466052] leading-snug mt-0.5">
                    {stage.sublabel}
                  </p>
                  {timeLabel && (
                    <p className="text-[9.5px] font-mono text-[#1E6B2E] mt-0.5">
                      {timeLabel}
                    </p>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
