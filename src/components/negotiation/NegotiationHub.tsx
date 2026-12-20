import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Handshake,
  IndianRupee,
  Loader2,
  MessageSquare,
  Scale,
  Send,
  ShieldCheck,
  Sprout,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConversationRecord,
  createOffer,
  MessageRecord,
  OfferRecord,
  sendMessage,
  subscribeToConversations,
  subscribeToMessages,
  subscribeToOffers,
  updateOfferStatus,
} from '../../lib/farmFirestore';
import { useFirebaseAuth } from '../FirebaseProvider';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { ToastTone } from '../ToastBanner';

interface NegotiationHubProps {
  onToast: (tone: ToastTone, title: string, description?: string) => void;
  onOrderCreated?: () => void;
  onBrowseMarketplace?: () => void;
  initialConversationId?: string | null;
}

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function formatTime(ms: number): string {
  if (!ms) return 'Sending...';
  return new Date(ms).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDayHeading(ms: number): string {
  if (!ms) return 'Today';
  const d = new Date(ms);
  const now = new Date();
  const diffDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const OFFER_STATUS_META: Record<
  OfferRecord['status'],
  { label: string; badge: string }
> = {
  pending: {
    label: 'Pending Farmer Response',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  countered: {
    label: 'Counteroffer Active',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  accepted: {
    label: 'Accepted · Order Created',
    badge: 'bg-[#E9F6E8] text-[#1E6B2E] border-[#4CAF50]/35',
  },
  rejected: {
    label: 'Declined',
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
  withdrawn: {
    label: 'Withdrawn',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function NegotiationHub({
  onToast,
  onOrderCreated,
  onBrowseMarketplace,
  initialConversationId = null,
}: NegotiationHubProps) {
  const { user, profile } = useFirebaseAuth();
  const isFarmer = profile?.role === 'farmer';
  const roleKey: 'farmer' | 'retailer' = isFarmer ? 'farmer' : 'retailer';

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversationId
  );
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [draftMsg, setDraftMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  // Proposal / Counteroffer modal state
  const [proposalMode, setProposalMode] = useState<{
    kind: 'new' | 'counter' | 'revise';
    offer?: OfferRecord;
  } | null>(null);
  const [propPriceQtl, setPropPriceQtl] = useState('');
  const [propQtyQtl, setPropQtyQtl] = useState('');
  const [propPickup, setPropPickup] = useState('Within 48 hours');
  const [propNote, setPropNote] = useState('');
  const [submittingProp, setSubmittingProp] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const seenOfferUpdatesRef = useRef<Record<string, number>>({});
  const initializedOffersRef = useRef(false);

  // Subscribe to conversations in real time
  useEffect(() => {
    if (!user) return;
    setLoadingConvs(true);
    const unsub = subscribeToConversations(
      user.uid,
      (rows) => {
        setConversations(rows);
        setLoadingConvs(false);
        if (initialConversationId && rows.some((r) => r.id === initialConversationId)) {
          setActiveConvId(initialConversationId);
        }
      },
      (err) => {
        setLoadingConvs(false);
        onToast('error', 'Live inbox disconnected', err.message);
      }
    );
    return unsub;
  }, [user, initialConversationId, onToast]);

  // Subscribe to offers in real time with arrival notifications
  useEffect(() => {
    if (!user || !profile) return;
    const unsub = subscribeToOffers(user.uid, profile.role, (rows) => {
      if (initializedOffersRef.current) {
        rows.forEach((offer) => {
          const updatedMs = offer.updatedAt?.toMillis?.() ?? 0;
          const prevMs = seenOfferUpdatesRef.current[offer.id];
          const fromOtherParty = offer.lastActionBy !== roleKey;
          if (prevMs === undefined && fromOtherParty) {
            onToast(
              'info',
              `New offer: ${offer.cropName}`,
              `${formatINR(offer.offeredPricePerKg * 100)}/qtl for ${(offer.quantityKg / 100).toFixed(1)} qtl.`
            );
          } else if (prevMs !== undefined && updatedMs > prevMs && fromOtherParty) {
            const label =
              offer.status === 'countered'
                ? 'Counteroffer received'
                : offer.status === 'accepted'
                  ? 'Offer accepted — Order created!'
                  : offer.status === 'rejected'
                    ? 'Offer declined'
                    : 'Revised offer received';
            onToast('info', `${label}: ${offer.cropName}`);
          }
        });
      }
      const nextSeen: Record<string, number> = {};
      rows.forEach((o) => {
        nextSeen[o.id] = o.updatedAt?.toMillis?.() ?? 0;
      });
      seenOfferUpdatesRef.current = nextSeen;
      initializedOffersRef.current = true;
      setOffers(rows);
    });
    return unsub;
  }, [user, profile, roleKey, onToast]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  // Subscribe to active thread messages in real time
  useEffect(() => {
    if (!user || !activeConvId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    const unsub = subscribeToMessages(
      activeConvId,
      user.uid,
      (rows) => {
        setMessages(rows);
        setLoadingMsgs(false);
      },
      (err) => {
        setLoadingMsgs(false);
        onToast('error', 'Could not load messages', err.message);
      }
    );
    return unsub;
  }, [user, activeConvId, onToast]);

  // Smoothly scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  const activeOffers = useMemo(() => {
    if (!activeConv) return [];
    return offers.filter(
      (o) =>
        o.conversationId === activeConv.id ||
        (o.cropListingId === activeConv.cropListingId &&
          o.farmerId === activeConv.farmerId &&
          o.retailerId === activeConv.retailerId)
    );
  }, [offers, activeConv]);

  const latestActiveOffer = activeOffers[0] ?? null;

  const getOfferCountForConv = (conv: ConversationRecord) =>
    offers.filter(
      (o) =>
        (o.conversationId === conv.id ||
          (o.cropListingId === conv.cropListingId &&
            o.farmerId === conv.farmerId &&
            o.retailerId === conv.retailerId)) &&
        (o.status === 'pending' || o.status === 'countered')
    ).length;

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !activeConv || !draftMsg.trim()) return;
    const text = draftMsg.trim();
    setDraftMsg('');
    setSendingMsg(true);
    try {
      await sendMessage(activeConv, user.uid, text);
    } catch (err) {
      setDraftMsg(text);
      onToast(
        'error',
        'Message failed to send',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOfferDecision = async (
    offer: OfferRecord,
    decision: 'accepted' | 'rejected' | 'withdrawn'
  ) => {
    setBusyOfferId(offer.id);
    try {
      await updateOfferStatus(offer, decision, { actorRole: roleKey });
      if (activeConv && user) {
        const msg =
          decision === 'accepted'
            ? `Accepted the offer for ${offer.cropName}: ${(offer.quantityKg / 100).toFixed(1)} quintals at ${formatINR(offer.offeredPricePerKg * 100)}/qtl (Total ${formatINR(offer.totalValue)}). Order confirmed!`
            : decision === 'withdrawn'
              ? `Withdrew my previous offer for ${offer.cropName}.`
              : `Declined the latest terms for ${offer.cropName}. Feel free to share a new proposal.`;
        await sendMessage(activeConv, user.uid, msg).catch(() => undefined);
      }
      if (decision === 'accepted') {
        onToast(
          'success',
          'Deal agreed! Order confirmed',
          `${formatINR(offer.totalValue)} order created for ${offer.cropName}.`
        );
        onOrderCreated?.();
      } else {
        onToast(
          'info',
          decision === 'withdrawn' ? 'Offer withdrawn' : 'Offer declined'
        );
      }
    } catch (err) {
      onToast(
        'error',
        'Action failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyOfferId(null);
    }
  };

  const openProposal = (
    kind: 'new' | 'counter' | 'revise',
    offer?: OfferRecord
  ) => {
    setProposalMode({ kind, offer });
    if (offer) {
      setPropPriceQtl(String(Math.round(offer.offeredPricePerKg * 100)));
      setPropQtyQtl(String(Math.round((offer.quantityKg / 100) * 10) / 10));
      setPropPickup(offer.pickupWindow || 'Within 48 hours');
      setPropNote('');
    } else {
      setPropPriceQtl('2500');
      setPropQtyQtl('10');
      setPropPickup('Within 48 hours');
      setPropNote('');
    }
  };

  const handleSubmitProposal = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !activeConv || !proposalMode) return;
    const priceQtl = Number(propPriceQtl);
    const qtyQtl = Number(propQtyQtl);
    if (!Number.isFinite(priceQtl) || priceQtl <= 0) {
      onToast('error', 'Enter a valid price per quintal.');
      return;
    }
    if (!Number.isFinite(qtyQtl) || qtyQtl <= 0) {
      onToast('error', 'Enter a valid quantity in quintals.');
      return;
    }

    const priceKg = Math.max(1, Math.round((priceQtl / 100) * 100) / 100);
    const qtyKg = Math.round(qtyQtl * 100);
    const total = Math.round(priceQtl * qtyQtl);

    setSubmittingProp(true);
    try {
      if (proposalMode.kind === 'new') {
        await createOffer({
          cropListingId: activeConv.cropListingId,
          cropName: activeConv.cropName || 'Crop Lot',
          farmerId: activeConv.farmerId,
          retailer: profile,
          quantityKg: qtyKg,
          offeredPricePerKg: priceKg,
          askingPricePerKg: latestActiveOffer?.askingPricePerKg,
          conversationId: activeConv.id,
          pickupWindow: propPickup,
          note: propNote,
        });
        await sendMessage(
          activeConv,
          user.uid,
          `Submitted a new offer: ${qtyQtl} qtl at ${formatINR(priceQtl)}/qtl (Total ${formatINR(total)}). Pickup: ${propPickup}.${propNote ? ` Note: ${propNote}` : ''}`
        ).catch(() => undefined);
        onToast('success', 'Offer submitted in real time');
      } else if (proposalMode.offer) {
        const nextStatus =
          proposalMode.kind === 'counter' ? 'countered' : 'pending';
        await updateOfferStatus(proposalMode.offer, nextStatus, {
          pricePerKg: priceKg,
          quantityKg: qtyKg,
          pickupWindow: propPickup,
          note: propNote,
          actorRole: roleKey,
        });
        await sendMessage(
          activeConv,
          user.uid,
          `${proposalMode.kind === 'counter' ? 'Counteroffer' : 'Revised offer'}: ${qtyQtl} qtl at ${formatINR(priceQtl)}/qtl (Total ${formatINR(total)}). Pickup: ${propPickup}.${propNote ? ` Note: ${propNote}` : ''}`
        ).catch(() => undefined);
        onToast(
          'success',
          proposalMode.kind === 'counter'
            ? 'Counteroffer sent'
            : 'Revised offer sent'
        );
      }
      setProposalMode(null);
    } catch (err) {
      onToast(
        'error',
        'Could not save proposal',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSubmittingProp(false);
    }
  };

  // Group messages with day separators
  const groupedMessages = useMemo(() => {
    const out: { key: string; day: string; items: MessageRecord[] }[] = [];
    messages.forEach((msg) => {
      const ms = msg.createdAt?.toMillis?.() ?? Date.now();
      const day = formatDayHeading(ms);
      const last = out[out.length - 1];
      if (!last || last.day !== day) {
        out.push({ key: `${day}-${msg.id}`, day, items: [msg] });
      } else {
        last.items.push(msg);
      }
    });
    return out;
  }, [messages]);

  const renderSpecialOfferCard = (offer: OfferRecord) => {
    const meta = OFFER_STATUS_META[offer.status] ?? OFFER_STATUS_META.pending;
    const isBusy = busyOfferId === offer.id;
    const qtyQtl = Math.round((offer.quantityKg / 100) * 100) / 100;
    const offeredQtl = Math.round(offer.offeredPricePerKg * 100);
    const askingQtl = offer.askingPricePerKg
      ? Math.round(offer.askingPricePerKg * 100)
      : offeredQtl;

    const farmerTurn =
      isFarmer &&
      (offer.status === 'pending' ||
        (offer.status === 'countered' && offer.lastActionBy === 'retailer'));
    const retailerTurn =
      !isFarmer &&
      offer.status === 'countered' &&
      offer.lastActionBy !== 'retailer';
    const retailerCanRevise =
      !isFarmer && (offer.status === 'pending' || offer.status === 'countered');

    return (
      <motion.div
        key={offer.id}
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
        className="rounded-2xl bg-gradient-to-br from-[#F8FAF5] to-[#EFF4E9] border border-[#123D2A]/14 p-4 sm:p-5 shadow-sm space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#123D2A] text-[#B7E36A] flex items-center justify-center shrink-0">
              <Handshake className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#123D2A] truncate">
                {offer.cropName}
              </p>
              <p className="text-[11px] text-[#466052]">
                Buyer: {offer.retailerName} · Pickup: {offer.pickupWindow}
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border whitespace-nowrap ${meta.badge}`}
          >
            {meta.label}
          </span>
        </div>

        {/* Exact requested Offer Card figures */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-white p-2.5 border border-[#123D2A]/8">
            <p className="text-[10px] font-semibold text-[#466052]">
              Farmer Asking Price
            </p>
            <p className="mt-0.5 font-display text-sm font-bold text-[#123D2A] tabular-nums">
              {formatINR(askingQtl)}
              <span className="text-[10px] font-normal text-[#466052]">/qtl</span>
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-[#4CAF50]/30">
            <p className="text-[10px] font-semibold text-[#466052]">
              {offer.status === 'countered'
                ? 'Latest Counteroffer'
                : 'Retailer Offered'}
            </p>
            <p className="mt-0.5 font-display text-sm font-bold text-[#1E6B2E] tabular-nums">
              {formatINR(offeredQtl)}
              <span className="text-[10px] font-normal text-[#466052]">/qtl</span>
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-[#123D2A]/8">
            <p className="text-[10px] font-semibold text-[#466052]">Quantity</p>
            <p className="mt-0.5 font-display text-sm font-bold text-[#123D2A] tabular-nums">
              {qtyQtl} qtl
              <span className="text-[10px] font-normal text-[#466052]">
                {' '}
                ({offer.quantityKg} kg)
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#123D2A] text-[#F8FAF5] p-2.5">
            <p className="text-[10px] font-semibold text-[#B7E36A]">
              Total Deal Value
            </p>
            <p className="mt-0.5 font-display text-sm font-bold tabular-nums">
              {formatINR(offer.totalValue)}
            </p>
          </div>
        </div>

        {offer.note && (
          <p className="text-xs text-[#466052] italic bg-white/70 rounded-xl px-3 py-2 border border-[#123D2A]/6">
            "{offer.note}"
          </p>
        )}

        {/* Turn-based Actions */}
        {(farmerTurn || retailerTurn || retailerCanRevise) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {farmerTurn && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOfferDecision(offer, 'accepted')}
                  className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                  )}
                  <span>Accept & Create Order</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openProposal('counter', offer)}
                  className="px-4 py-2 rounded-full bg-white border border-[#123D2A]/20 text-[#123D2A] text-xs font-semibold hover:bg-[#EFF4E9] cursor-pointer"
                >
                  Counteroffer (Price / Qty)
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOfferDecision(offer, 'rejected')}
                  className="px-3.5 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer inline-flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              </>
            )}

            {retailerTurn && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOfferDecision(offer, 'accepted')}
                  className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#B7E36A]" />
                  )}
                  <span>Accept Counteroffer</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openProposal('revise', offer)}
                  className="px-4 py-2 rounded-full bg-white border border-[#123D2A]/20 text-[#123D2A] text-xs font-semibold hover:bg-[#EFF4E9] cursor-pointer"
                >
                  Revise Terms
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOfferDecision(offer, 'rejected')}
                  className="px-3.5 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                >
                  Reject
                </button>
              </>
            )}

            {!retailerTurn && !isFarmer && offer.status === 'pending' && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openProposal('revise', offer)}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#123D2A]/18 text-[#123D2A] text-xs font-semibold hover:bg-[#EFF4E9] cursor-pointer"
                >
                  Edit Price / Qty
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOfferDecision(offer, 'withdrawn')}
                  className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                >
                  Withdraw
                </button>
              </>
            )}
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="rounded-3xl bg-white border border-[#123D2A]/10 overflow-hidden shadow-sm grid grid-cols-1 md:grid-cols-12 min-h-[600px] max-h-[82vh]">
      {/* Left: Conversation List */}
      <aside
        className={`md:col-span-4 border-b md:border-b-0 md:border-r border-[#123D2A]/10 flex flex-col bg-[#F8FAF5]/60 ${
          activeConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#123D2A]/10 bg-white">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#123D2A]">
              Negotiations
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#1E6B2E]">
              <span className="w-2 h-2 rounded-full bg-[#4CAF50]" />
              Live
            </span>
          </div>
          <p className="text-[11px] text-[#466052] mt-0.5">
            Only conversation participants can read and send messages.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 clean-scroll">
          {loadingConvs ? (
            <div className="flex items-center justify-center py-10 gap-2 text-xs text-[#466052]">
              <Loader2 className="w-4 h-4 animate-spin text-[#4CAF50]" />
              <span>Syncing conversations...</span>
            </div>
          ) : conversations.length === 0 ? (
            <div className="text-center py-10 px-4 space-y-3">
              <MessageSquare className="w-8 h-8 text-[#4CAF50] mx-auto opacity-75" />
              <p className="text-sm font-semibold text-[#123D2A]">
                No conversations yet
              </p>
              <p className="text-xs text-[#466052] leading-relaxed">
                {isFarmer
                  ? 'When a retailer contacts you or submits an offer on a live crop lot, the thread appears here in real time.'
                  : 'Open any live Firestore crop listing and tap Contact Farmer or Negotiate Price to start a real conversation.'}
              </p>
              {!isFarmer && onBrowseMarketplace && (
                <button
                  type="button"
                  onClick={onBrowseMarketplace}
                  className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold cursor-pointer"
                >
                  Browse Marketplace
                </button>
              )}
            </div>
          ) : (
            conversations.map((conv) => {
              const active = activeConvId === conv.id;
              const pendingCount = getOfferCountForConv(conv);
              const updatedMs = conv.updatedAt?.toMillis?.() ?? 0;
              return (
                <motion.button
                  key={conv.id}
                  layout
                  type="button"
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full text-left p-3.5 rounded-2xl transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#123D2A] text-white border-[#123D2A] shadow-sm'
                      : 'bg-white border-[#123D2A]/8 hover:border-[#4CAF50]/45 text-[#123D2A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#B7E36A] text-[#123D2A]'
                            : 'bg-[#EFF4E9] text-[#123D2A]'
                        }`}
                      >
                        <Sprout className="w-4 h-4" />
                      </span>
                      <p className="text-xs font-bold truncate">
                        {conv.cropName || 'Harvest Negotiation'}
                      </p>
                    </div>
                    {updatedMs > 0 && (
                      <span
                        className={`text-[10px] shrink-0 ${
                          active ? 'text-white/68' : 'text-[#466052]/80'
                        }`}
                      >
                        {formatTime(updatedMs)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p
                      className={`text-[11px] truncate ${
                        active ? 'text-white/75' : 'text-[#466052]'
                      }`}
                    >
                      {conv.lastMessageText || 'Conversation opened'}
                    </p>
                    {pendingCount > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0 ${
                          active
                            ? 'bg-[#B7E36A] text-[#123D2A]'
                            : 'bg-[#4CAF50] text-white'
                        }`}
                      >
                        {pendingCount} offer{pendingCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Active Chat & Special Offer Cards */}
      <section
        className={`md:col-span-8 flex flex-col min-h-0 bg-white ${
          activeConvId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeConv ? (
          <>
            {/* Thread Header */}
            <header className="px-5 py-3.5 border-b border-[#123D2A]/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Back to threads"
                  className="md:hidden p-1.5 rounded-full hover:bg-[#EFF4E9] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#123D2A]" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#123D2A] truncate">
                    {activeConv.cropName || 'Crop Negotiation'}
                  </h3>
                  <p className="text-[11px] text-[#466052] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#4CAF50]" />
                    <span>Private participant-only Firestore thread</span>
                  </p>
                </div>
              </div>

              {!isFarmer && (
                <button
                  type="button"
                  onClick={() =>
                    openProposal(
                      latestActiveOffer ? 'revise' : 'new',
                      latestActiveOffer ?? undefined
                    )
                  }
                  className="px-3.5 py-2 rounded-full bg-[#EFF4E9] hover:bg-[#DFEBD5] text-[#123D2A] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                >
                  <Handshake className="w-3.5 h-3.5 text-[#4CAF50]" />
                  <span>{latestActiveOffer ? 'New Terms' : 'Send Offer'}</span>
                </button>
              )}
            </header>

            {/* Scrollable Offers + Messages Timeline */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 clean-scroll bg-[#F8FAF5]/45">
              {/* Pinned Active Offer Cards */}
              {activeOffers.length > 0 && (
                <div className="space-y-3">
                  {activeOffers.map((offer) => renderSpecialOfferCard(offer))}
                </div>
              )}

              {/* Message History */}
              {loadingMsgs ? (
                <div className="flex items-center justify-center py-8 gap-2 text-xs text-[#466052]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#4CAF50]" />
                  <span>Loading live messages...</span>
                </div>
              ) : groupedMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#466052]">
                  No messages yet. Say hello to start negotiating directly.
                </div>
              ) : (
                groupedMessages.map((group) => (
                  <div key={group.key} className="space-y-2.5">
                    <div className="flex items-center justify-center">
                      <span className="px-3 py-0.5 rounded-full bg-[#EFF4E9] text-[10px] font-semibold text-[#466052]">
                        {group.day}
                      </span>
                    </div>
                    <AnimatePresence initial={false}>
                      {group.items.map((msg) => {
                        const mine = msg.senderId === user?.uid;
                        const tsMs = msg.createdAt?.toMillis?.() ?? 0;
                        return (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                            className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 shadow-sm ${
                                mine
                                  ? 'bg-[#123D2A] text-[#F8FAF5] rounded-br-md'
                                  : 'bg-white border border-[#123D2A]/10 text-[#123D2A] rounded-bl-md'
                              }`}
                            >
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                              <div
                                className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                  mine ? 'text-white/68' : 'text-[#466052]/75'
                                }`}
                              >
                                <span>{formatTime(tsMs)}</span>
                                {mine && (
                                  <>
                                    {msg.pending ? (
                                      <Clock className="w-3 h-3" />
                                    ) : tsMs > 0 ? (
                                      <CheckCheck className="w-3.5 h-3.5 text-[#B7E36A]" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-3.5 sm:p-4 border-t border-[#123D2A]/10 bg-white flex items-center gap-2.5 shrink-0"
            >
              <input
                type="text"
                value={draftMsg}
                onChange={(e) => setDraftMsg(e.target.value)}
                placeholder="Write a message about price, grade, or pickup..."
                className="flex-1 px-4 py-2.5 rounded-full bg-[#F8FAF5] border border-[#123D2A]/14 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.94 }}
                disabled={sendingMsg || !draftMsg.trim()}
                className="px-5 py-2.5 rounded-full bg-[#123D2A] text-[#F8FAF5] hover:bg-[#1B4E37] disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                {sendingMsg ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#B7E36A]" />
                )}
                <span>Send</span>
              </motion.button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3 bg-[#F8FAF5]/40">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center">
              <Handshake className="w-7 h-7 text-[#4CAF50]" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#123D2A]">
              Real-Time Farm-to-Retailer Negotiations
            </h3>
            <p className="text-sm text-[#466052] max-w-[36ch] leading-relaxed">
              Select a conversation on the left to exchange live messages, review
              special offer cards, negotiate price and quantity, and confirm
              orders.
            </p>
          </div>
        )}
      </section>

      {/* Price & Quantity Proposal / Counteroffer Modal */}
      <AnimatePresence>
        {proposalMode && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setProposalMode(null)}
              className="absolute inset-0 bg-[#0B261A]/68 backdrop-blur-sm"
            />
            <motion.form
              onSubmit={handleSubmitProposal}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-[#123D2A]/10 space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#4CAF50]">
                    {proposalMode.kind === 'counter'
                      ? 'Farmer Counteroffer'
                      : proposalMode.kind === 'revise'
                        ? 'Revise Terms'
                        : 'New Price Offer'}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#123D2A]">
                    {activeConv?.cropName || 'Negotiate Offer'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setProposalMode(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full hover:bg-[#EFF4E9] cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#466052]" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                    Price (₹ / quintal)
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-3.5 h-3.5 text-[#466052] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="1"
                      required
                      value={propPriceQtl}
                      onChange={(e) => setPropPriceQtl(e.target.value)}
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                    Quantity (quintals)
                  </label>
                  <div className="relative">
                    <Scale className="w-3.5 h-3.5 text-[#466052] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      required
                      value={propQtyQtl}
                      onChange={(e) => setPropQtyQtl(e.target.value)}
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                  Pickup window
                </label>
                <select
                  value={propPickup}
                  onChange={(e) => setPropPickup(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-xs font-medium"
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
                <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                  Message note (optional)
                </label>
                <textarea
                  rows={2}
                  value={propNote}
                  onChange={(e) => setPropNote(e.target.value)}
                  placeholder="Share loading timing or quality notes..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#123D2A]/10 text-sm">
                <span className="text-[#466052]">Total Deal Value</span>
                <span className="font-display font-bold text-lg text-[#123D2A] tabular-nums">
                  {formatINR((Number(propPriceQtl) || 0) * (Number(propQtyQtl) || 0))}
                </span>
              </div>

              <button
                type="submit"
                disabled={submittingProp}
                className="w-full py-3 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submittingProp && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {proposalMode.kind === 'counter'
                    ? 'Send Counteroffer'
                    : proposalMode.kind === 'revise'
                      ? 'Send Revised Offer'
                      : 'Submit Offer'}
                </span>
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
