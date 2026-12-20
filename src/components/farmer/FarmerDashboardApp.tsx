import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Handshake,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailWarning,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Plus,
  PlusCircle,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Sprout,
  Trash2,
  TrendingUp,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  activateStarterSubscription,
  ConversationRecord,
  createCropListing,
  CropListingInput,
  CropListingRecord,
  deleteCropListing,
  fetchFarmerCropListings,
  fetchOrdersForUser,
  fetchSubscriptionForUser,
  getDisplayOrderId,
  ListingStatus,
  markNotificationRead,
  NotificationRecord,
  OfferRecord,
  OrderRecord,
  seedSampleListingsForFarmer,
  sendMessage,
  subscribeToConversations,
  subscribeToNotifications,
  subscribeToOffers,
  subscribeToOrdersForUser,
  SubscriptionRecord,
  updateCropListing,
  updateOfferStatus,
  updateSubscriptionCycle,
  updateUserProfile,
} from '../../lib/farmFirestore';
import { useFirebaseAuth } from '../FirebaseProvider';
import { Logo } from '../Logo';
import {
  DEMO_MARKETPLACE_ITEMS,
  mapLiveToMarketplaceItem,
} from '../../data/demoMarketplace';
import { AiAssistantHub } from '../ai/AiAssistantHub';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { NegotiationHub } from '../negotiation/NegotiationHub';
import { OrderManagementHub } from '../orders/OrderManagementHub';
import { ToastTone } from '../ToastBanner';
import { CropFormFields, CropFormModal } from './CropFormModal';
import { FarmerAnalytics } from './FarmerAnalytics';

export type FarmerSection =
  | 'overview'
  | 'crops'
  | 'add-crop'
  | 'requests'
  | 'negotiations'
  | 'assistant'
  | 'orders'
  | 'earnings'
  | 'profile'
  | 'settings';

interface FarmerDashboardAppProps {
  onNavigate: (path: string) => void;
  onListingsChanged: () => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}

const SIDEBAR_ITEMS: {
  id: FarmerSection;
  label: string;
  Icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'crops', label: 'My Crops', Icon: Sprout },
  { id: 'add-crop', label: 'Add New Crop', Icon: PlusCircle },
  { id: 'requests', label: 'Buyer Requests', Icon: Handshake },
  { id: 'negotiations', label: 'Negotiations', Icon: MessageSquare },
  { id: 'assistant', label: 'AI Assistant', Icon: Sparkles },
  { id: 'orders', label: 'Orders', Icon: ShoppingBag },
  { id: 'earnings', label: 'Earnings', Icon: Wallet },
  { id: 'profile', label: 'My Profile', Icon: UserIcon },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

const STATUS_STYLE: Record<
  ListingStatus,
  { label: string; dot: string; text: string; bg: string }
> = {
  published: {
    label: 'Published',
    dot: 'bg-[#4CAF50]',
    text: 'text-[#1E6B2E]',
    bg: 'bg-[#E9F6E8]',
  },
  draft: {
    label: 'Draft',
    dot: 'bg-amber-500',
    text: 'text-amber-800',
    bg: 'bg-amber-50',
  },
  paused: {
    label: 'Unpublished',
    dot: 'bg-slate-400',
    text: 'text-slate-700',
    bg: 'bg-slate-100',
  },
  sold: {
    label: 'Sold Out',
    dot: 'bg-[#123D2A]',
    text: 'text-[#123D2A]',
    bg: 'bg-[#EFF4E9]',
  },
};

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function FarmerDashboardApp({
  onNavigate,
  onListingsChanged,
  onToast,
}: FarmerDashboardAppProps) {
  const {
    user,
    profile,
    signOutUser,
    resendVerificationEmail,
    refreshProfile,
  } = useFirebaseAuth();

  const [section, setSection] = useState<FarmerSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ListingStatus>('all');
  const [notifOpen, setNotifOpen] = useState(false);

  // Live Firestore collections
  const [listings, setListings] = useState<CropListingRecord[]>([]);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(
    null
  );

  // Modals
  const [editingListing, setEditingListing] = useState<CropListingRecord | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<CropListingRecord | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [counterTarget, setCounterTarget] = useState<OfferRecord | null>(null);
  const [counterPricePerKg, setCounterPricePerKg] = useState<string>('');
  const [counterQtyQuintals, setCounterQtyQuintals] = useState<string>('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Active thread shortcut when jumping from Buyer Requests -> Negotiations
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  // Profile form state
  const [pName, setPName] = useState(profile?.displayName ?? '');
  const [pPhone, setPPhone] = useState(profile?.phone ?? '');
  const [pOrg, setPOrg] = useState(profile?.organizationName ?? '');
  const [pVillage, setPVillage] = useState(profile?.village ?? '');
  const [pDistrict, setPDistrict] = useState(profile?.district ?? '');
  const [pState, setPState] = useState(profile?.state ?? 'Maharashtra');
  const [savingProfile, setSavingProfile] = useState(false);

  // Settings preferences (persisted in localStorage)
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = window.localStorage.getItem('f2c_farmer_prefs');
      if (saved) return JSON.parse(saved) as {
        smsAlerts: boolean;
        offerAlerts: boolean;
        weeklySummary: boolean;
      };
    } catch {
      // ignore storage errors
    }
    return { smsAlerts: true, offerAlerts: true, weeklySummary: false };
  });
  const [resendingEmail, setResendingEmail] = useState(false);
  const [refreshingAuth, setRefreshingAuth] = useState(false);

  useEffect(() => {
    setPName(profile?.displayName ?? '');
    setPPhone(profile?.phone ?? '');
    setPOrg(profile?.organizationName ?? '');
    setPVillage(profile?.village ?? '');
    setPDistrict(profile?.district ?? '');
    setPState(profile?.state ?? 'Maharashtra');
  }, [profile]);

  const togglePref = (key: keyof typeof prefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem('f2c_farmer_prefs', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const loadAll = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);
    try {
      const [l, ord, s] = await Promise.allSettled([
        fetchFarmerCropListings(user.uid),
        fetchOrdersForUser(user.uid, 'farmer'),
        fetchSubscriptionForUser(user.uid),
      ]);
      if (l.status === 'fulfilled') setListings(l.value);
      if (ord.status === 'fulfilled') setOrders(ord.value);
      if (s.status === 'fulfilled') setSubscription(s.value);
    } finally {
      setLoading(false);
    }
  }, [user, profile]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time listeners for conversations, offers, and notifications
  useEffect(() => {
    if (!user || !profile) return;
    seenNotifIdsRef.current = null;

    const unsubOffers = subscribeToOffers(user.uid, 'farmer', (rows) => {
      setOffers(rows);
    });
    const unsubOrders = subscribeToOrdersForUser(user.uid, 'farmer', (rows) => {
      setOrders(rows);
    });
    const unsubConvs = subscribeToConversations(user.uid, (rows) => {
      setConversations(rows);
    });
    const unsubNotifs = subscribeToNotifications(user.uid, (rows) => {
      setNotifications(rows);
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(rows.map((r) => r.id));
        return;
      }
      const fresh = rows.find(
        (r) => !r.read && !seenNotifIdsRef.current?.has(r.id)
      );
      seenNotifIdsRef.current = new Set(rows.map((r) => r.id));
      if (fresh) {
        onToast(
          fresh.type === 'order' ? 'success' : 'info',
          fresh.title,
          fresh.body
        );
      }
    });

    return () => {
      unsubOffers();
      unsubOrders();
      unsubConvs();
      unsubNotifs();
    };
  }, [user, profile, onToast]);

  // Derived KPI metrics
  const activeListings = useMemo(
    () => listings.filter((l) => l.status === 'published'),
    [listings]
  );
  const totalAvailableQuintals = useMemo(
    () =>
      Math.round(
        activeListings.reduce((sum, l) => sum + l.quantityQuintals, 0) * 10
      ) / 10,
    [activeListings]
  );
  const incomingRequests = useMemo(
    () => offers.filter((o) => o.status === 'pending'),
    [offers]
  );
  const counteredOffers = useMemo(
    () => offers.filter((o) => o.status === 'countered'),
    [offers]
  );
  const completedOrders = useMemo(
    () =>
      orders.filter((o) => o.status === 'completed' || o.status === 'delivered'),
    [orders]
  );
  const estimatedEarnings = useMemo(() => {
    const orderRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    if (orderRevenue > 0) return orderRevenue;
    return activeListings.reduce(
      (sum, l) => sum + l.quantityQuintals * l.pricePerQuintal,
      0
    );
  }, [orders, activeListings]);

  const completedRevenue = useMemo(
    () => completedOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    [completedOrders]
  );
  const confirmedRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'confirmed' || o.status === 'dispatched')
        .reduce((sum, o) => sum + o.totalAmount, 0),
    [orders]
  );
  const unsoldCatalogValue = useMemo(
    () =>
      activeListings.reduce(
        (sum, l) => sum + l.quantityQuintals * l.pricePerQuintal,
        0
      ),
    [activeListings]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.village ?? '').toLowerCase().includes(q) ||
        (item.district ?? '').toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [listings, statusFilter, searchQuery]);

  // Handlers
  const handleSaveListing = async (
    input: CropListingInput,
    existingId?: string
  ) => {
    if (!profile) return;
    try {
      if (existingId) {
        await updateCropListing(existingId, input);
        onToast('success', 'Crop listing updated', `${input.name} has been saved.`);
      } else {
        await createCropListing(profile, input);
        onToast(
          'success',
          input.status === 'published'
            ? 'Crop published live'
            : 'Crop saved as draft',
          `${input.name} (${input.quantityQuintals} quintals)`
        );
        setSection('crops');
      }
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Could not save crop listing',
        err instanceof Error ? err.message : 'Please check your input and retry.'
      );
      throw err;
    }
  };

  const handleTogglePublish = async (listing: CropListingRecord) => {
    if (listing.farmerId !== user?.uid) return;
    const nextStatus: ListingStatus =
      listing.status === 'published' ? 'paused' : 'published';
    setBusyActionId(listing.id);
    try {
      await updateCropListing(listing.id, { status: nextStatus });
      onToast(
        'success',
        nextStatus === 'published' ? 'Listing published' : 'Listing unpublished',
        nextStatus === 'published'
          ? `${listing.name} is now visible to buyers.`
          : `${listing.name} is now hidden from the marketplace.`
      );
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Status update failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.farmerId !== user?.uid) return;
    setDeleting(true);
    try {
      await deleteCropListing(deleteTarget.id);
      onToast('success', 'Crop listing deleted', `${deleteTarget.name} removed.`);
      setDeleteTarget(null);
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSeedLots = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const count = await seedSampleListingsForFarmer(profile);
      onToast(
        'success',
        `Published ${count} starter crop lots`,
        'You can edit, unpublish, or delete them anytime.'
      );
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Could not seed sample lots',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleOfferAction = async (
    offer: OfferRecord,
    nextStatus: 'accepted' | 'rejected'
  ) => {
    setBusyActionId(offer.id);
    try {
      await updateOfferStatus(offer, nextStatus, { actorRole: 'farmer' });
      const linkedConv = conversations.find(
        (c) =>
          c.id === offer.conversationId ||
          (c.cropListingId === offer.cropListingId &&
            c.retailerId === offer.retailerId)
      );
      if (linkedConv && user) {
        const msg =
          nextStatus === 'accepted'
            ? `Offer accepted! Order confirmed for ${(offer.quantityKg / 100).toFixed(2)} qtl of ${offer.cropName} at ${formatINR(offer.offeredPricePerKg * 100)}/qtl (Total ${formatINR(offer.totalValue)}).`
            : `Offer for ${(offer.quantityKg / 100).toFixed(2)} qtl of ${offer.cropName} was declined. Feel free to send a revised offer.`;
        await sendMessage(linkedConv, user.uid, msg).catch(() => undefined);
      }
      onToast(
        nextStatus === 'accepted' ? 'success' : 'info',
        nextStatus === 'accepted'
          ? 'Buyer request accepted & order confirmed'
          : 'Buyer request declined'
      );
      if (nextStatus === 'accepted') await loadAll();
    } catch (err) {
      onToast(
        'error',
        'Action failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSubmitCounter = async (e: FormEvent) => {
    e.preventDefault();
    if (!counterTarget) return;
    const price = Number(counterPricePerKg);
    const qtyQtl = Number(counterQtyQuintals);
    if (!Number.isFinite(price) || price <= 0) {
      onToast('error', 'Enter a valid counter price per kg.');
      return;
    }
    if (!Number.isFinite(qtyQtl) || qtyQtl <= 0) {
      onToast('error', 'Enter a valid quantity in quintals.');
      return;
    }
    const qtyKg = Math.round(qtyQtl * 100);
    setBusyActionId(counterTarget.id);
    try {
      await updateOfferStatus(counterTarget, 'countered', {
        pricePerKg: price,
        quantityKg: qtyKg,
        actorRole: 'farmer',
      });
      const linkedConv = conversations.find(
        (c) =>
          c.id === counterTarget.conversationId ||
          (c.cropListingId === counterTarget.cropListingId &&
            c.retailerId === counterTarget.retailerId)
      );
      if (linkedConv && user) {
        await sendMessage(
          linkedConv,
          user.uid,
          `Counteroffer sent: ${qtyQtl.toFixed(2)} qtl of ${counterTarget.cropName} at ${formatINR(price * 100)}/qtl (₹${price}/kg · Total ${formatINR(price * qtyKg)}).`
        ).catch(() => undefined);
      }
      onToast(
        'success',
        'Counter offer sent',
        `Proposed ${formatINR(price * 100)}/qtl for ${qtyQtl.toFixed(2)} qtl to ${counterTarget.retailerName}.`
      );
      setCounterTarget(null);
      setCounterPricePerKg('');
      setCounterQtyQuintals('');
    } catch (err) {
      onToast(
        'error',
        'Could not send counter offer',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const openNegotiationForOffer = (offer: OfferRecord) => {
    const linked = conversations.find(
      (c) =>
        c.id === offer.conversationId ||
        (c.cropListingId === offer.cropListingId &&
          c.retailerId === offer.retailerId)
    );
    setActiveThreadId(linked?.id ?? null);
    goSection('negotiations');
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (pName.trim().length < 2) {
      onToast('error', 'Please enter your full name.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: pName.trim(),
        phone: pPhone.trim(),
        organizationName: pOrg.trim(),
        village: pVillage.trim(),
        district: pDistrict.trim(),
        location: [pVillage.trim(), pDistrict.trim()].filter(Boolean).join(', '),
        state: pState.trim(),
      });
      await refreshProfile();
      onToast('success', 'Profile saved', 'Your farm details are updated.');
    } catch (err) {
      onToast(
        'error',
        'Could not update profile',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const activeNavMeta =
    SIDEBAR_ITEMS.find((i) => i.id === section) ?? SIDEBAR_ITEMS[0];

  const getBadgeForSection = (id: FarmerSection): number | undefined => {
    if (id === 'crops') return listings.length || undefined;
    if (id === 'requests') return incomingRequests.length || undefined;
    if (id === 'negotiations') return conversations.length || undefined;
    if (id === 'orders') return orders.length || undefined;
    return undefined;
  };

  const goSection = (next: FarmerSection) => {
    setSection(next);
    setSidebarOpen(false);
  };

  const renderSidebarContent = (onClose?: () => void) => (
    <div className="flex flex-col h-full bg-[#123D2A] text-[#F8FAF5]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] rounded-lg"
        >
          <Logo tone="light" />
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Farmer summary chip */}
      <div className="px-4 py-4 border-b border-white/10">
        <div className="rounded-2xl bg-white/[0.06] p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#B7E36A] text-[#123D2A] flex items-center justify-center font-display font-bold text-base shrink-0">
            {(profile?.displayName || 'F').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {profile?.displayName || 'Farmer Account'}
            </p>
            <p className="text-[11px] text-[#B7E36A] truncate">
              {profile?.organizationName ||
                [profile?.village, profile?.district].filter(Boolean).join(', ') ||
                'Verified Grower'}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation items */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1 clean-scroll"
        aria-label="Farmer dashboard navigation"
      >
        {SIDEBAR_ITEMS.map(({ id, label, Icon }) => {
          const active = section === id;
          const badge = getBadgeForSection(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => goSection(id)}
              className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#123D2A]'
                  : 'text-white/78 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="farmer-sidebar-active"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#B7E36A]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              {badge !== undefined && (
                <span
                  className={`relative z-10 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full ${
                    active
                      ? 'bg-[#123D2A] text-[#B7E36A]'
                      : 'bg-white/12 text-white/90'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom links */}
      <div className="p-4 border-t border-white/10 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white/75 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Marketplace</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            await signOutUser();
            onToast('info', 'Signed out');
            onNavigate('/');
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-200 hover:bg-red-500/15 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  const renderCropCard = (item: CropListingRecord, idx: number) => {
    const st = STATUS_STYLE[item.status] ?? STATUS_STYLE.draft;
    const isBusy = busyActionId === item.id;
    const lotValue = item.quantityQuintals * item.pricePerQuintal;
    return (
      <motion.article
        key={item.id}
        layout
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(idx * 0.04, 0.25), duration: 0.3, ease: EASE_EDITORIAL }}
        className="group rounded-3xl bg-white border border-[#123D2A]/10 overflow-hidden shadow-card hover:shadow-card-hover hover:border-[#4CAF50]/42 transition-all duration-300 flex flex-col"
      >
        {/* Photo */}
        <div className="relative aspect-[16/10] bg-[#EFF4E9] overflow-hidden">
          {item.image ? (
            <img
              src={item.image}
              alt={item.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#123D2A] to-[#2B6E41] text-[#B7E36A]">
              <Sprout className="w-9 h-9 opacity-85" />
              <span className="mt-1.5 text-[11px] font-mono text-white/75 uppercase">
                {item.category}
              </span>
            </div>
          )}

          <div
            className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shadow-sm ${st.bg} ${st.text}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            <span>{st.label}</span>
          </div>

          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#123D2A]/88 text-[#B7E36A] text-[11px] font-mono font-semibold backdrop-blur-sm">
            Grade {item.grade.replace(/^Grade\s*/i, '')}
          </div>
        </div>

        {/* Details */}
        <div className="p-5 flex-1 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[#123D2A] leading-snug">
                {item.name}
              </h3>
              <p className="text-xs text-[#466052]">{item.category}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-display text-lg font-bold text-[#123D2A] tabular-nums">
                {formatINR(item.pricePerQuintal)}
              </p>
              <p className="text-[10px] font-mono text-[#466052]">per quintal</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs text-[#466052]">
            <div className="flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="font-semibold text-[#123D2A] tabular-nums">
                {item.quantityQuintals} qtl
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="tabular-nums">{formatINR(lotValue)}</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="truncate">
                {[item.village, item.district].filter(Boolean).join(', ') ||
                  item.location}
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <Calendar className="w-3.5 h-3.5 text-[#4CAF50] shrink-0" />
              <span className="truncate">{item.harvestDate}</span>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#466052] line-clamp-2 leading-relaxed">
            {item.description}
          </p>

          {/* Actions */}
          <div className="mt-auto pt-4 border-t border-[#123D2A]/8 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleTogglePublish(item)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                item.status === 'published'
                  ? 'bg-[#EFF4E9] text-[#123D2A] hover:bg-[#E1EBD8]'
                  : 'bg-[#123D2A] text-[#F8FAF5] hover:bg-[#1B4E37]'
              }`}
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : item.status === 'published' ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>
                {item.status === 'published' ? 'Unpublish' : 'Publish'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setEditingListing(item)}
              aria-label={`Edit ${item.name}`}
              className="p-2 rounded-full border border-[#123D2A]/14 text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(item)}
              aria-label={`Delete ${item.name}`}
              className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 xl:w-72 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-30 border-r border-[#123D2A]/10">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
              className="relative z-10 w-72 max-w-[84vw] h-full shadow-2xl"
            >
              {renderSidebarContent(() => setSidebarOpen(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 xl:pl-72 flex flex-col min-w-0">
        {/* Sticky Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 glass-light border-b border-[#123D2A]/10 px-4 sm:px-7 flex items-center justify-between gap-4 shadow-[0_2px_12px_-6px_rgba(18,61,42,0.08)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden w-10 h-10 rounded-xl border border-[#123D2A]/12 bg-white flex items-center justify-center text-[#123D2A] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#123D2A] truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Search input */}
            <div className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-[#466052]/70 absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (section !== 'crops' && e.target.value.trim()) {
                    setSection('crops');
                  }
                }}
                placeholder="Search my crops..."
                className="w-48 xl:w-60 pl-9 pr-3.5 py-2 rounded-full bg-white border border-[#123D2A]/12 text-xs text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative w-10 h-10 rounded-full bg-white border border-[#123D2A]/12 hover:bg-[#EFF4E9] flex items-center justify-center text-[#123D2A] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4CAF50] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    className="absolute right-0 mt-2 w-80 max-w-[88vw] rounded-2xl bg-white border border-[#123D2A]/12 shadow-2xl p-4 z-50"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#123D2A]/10">
                      <p className="text-xs font-bold text-[#123D2A]">
                        Notifications ({unreadCount} unread)
                      </p>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[#466052] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2.5 max-h-64 overflow-y-auto space-y-2 clean-scroll">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#466052] py-4 text-center">
                          All caught up!
                        </p>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded-xl text-xs ${
                              n.read ? 'bg-[#F8FAF5]' : 'bg-[#EFF4E9]'
                            }`}
                          >
                            <p className="font-semibold text-[#123D2A]">
                              {n.title}
                            </p>
                            <p className="text-[#466052] mt-0.5 leading-snug">
                              {n.body}
                            </p>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await markNotificationRead(n.id);
                                }}
                                className="mt-1 text-[11px] font-semibold text-[#4CAF50] cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                            {(n.type === 'offer' || n.type === 'message') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  void markNotificationRead(n.id).catch(
                                    () => undefined
                                  );
                                  if (n.type === 'message' && n.linkId) {
                                    setActiveThreadId(n.linkId);
                                  }
                                  goSection('negotiations');
                                }}
                                className="mt-1 ml-3 text-[11px] font-semibold text-[#123D2A] underline cursor-pointer"
                              >
                                Open thread
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Primary Add Crop CTA */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => goSection('add-crop')}
              className="px-4 py-2 rounded-full bg-[#123D2A] text-[#F8FAF5] text-xs font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#B7E36A]" />
              <span className="hidden sm:inline">Add New Crop</span>
              <span className="sm:hidden">Add</span>
            </motion.button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 p-4 sm:p-7 xl:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Email Verification Banner */}
          {user && !user.emailVerified && (
            <div className="rounded-2xl bg-[#FFFBEB] border border-amber-300/70 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <MailWarning className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#123D2A]">
                    Verify your email to build buyer trust
                  </p>
                  <p className="text-xs text-[#466052]">
                    Confirm {user.email} from your inbox.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={async () => {
                    setResendingEmail(true);
                    try {
                      await resendVerificationEmail();
                      onToast('success', 'Verification link resent');
                    } catch (err) {
                      onToast(
                        'error',
                        'Could not resend email',
                        err instanceof Error ? err.message : undefined
                      );
                    } finally {
                      setResendingEmail(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#123D2A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {resendingEmail ? 'Sending...' : 'Resend Link'}
                </button>
                <button
                  type="button"
                  disabled={refreshingAuth}
                  onClick={async () => {
                    setRefreshingAuth(true);
                    await refreshProfile();
                    setRefreshingAuth(false);
                  }}
                  className="px-3 py-1.5 rounded-full border border-[#123D2A]/16 text-xs font-semibold text-[#123D2A] cursor-pointer inline-flex items-center gap-1"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${refreshingAuth ? 'animate-spin' : ''}`}
                  />
                  <span>Check</span>
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading farmer workspace">
              <div className="h-36 rounded-3xl shimmer-surface" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-white border border-[#123D2A]/10 p-5 space-y-3 shadow-card">
                    <div className="h-3 w-2/3 rounded shimmer-surface" />
                    <div className="h-7 w-1/2 rounded-lg shimmer-surface" />
                    <div className="h-2.5 w-3/4 rounded shimmer-surface" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 h-72 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-card">
                  <div className="h-full rounded-2xl shimmer-surface" />
                </div>
                <div className="lg:col-span-5 h-72 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-card">
                  <div className="h-full rounded-2xl shimmer-surface" />
                </div>
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                className="space-y-6"
              >
                {/* --------------------------------------------------------- */}
                {/* 1. OVERVIEW                                               */}
                {/* --------------------------------------------------------- */}
                {section === 'overview' && (
                  <>
                    {/* Greeting Banner */}
                    <div className="rounded-3xl bg-gradient-to-br from-[#123D2A] via-[#174A33] to-[#0E3121] text-[#F8FAF5] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 overflow-hidden relative shadow-elevated">
                      <div
                        aria-hidden="true"
                        className="ambient-drift pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#B7E36A]/18 blur-3xl"
                      />
                      <div className="relative z-10">
                        <p className="text-xs font-semibold text-[#B7E36A]">
                          Farmer Workspace
                        </p>
                        <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight">
                          Good day, {profile?.displayName?.split(' ')[0] || 'Farmer'}
                        </h2>
                        <p className="mt-1.5 text-sm text-white/76 max-w-[52ch]">
                          Manage your live harvests, review direct offers from
                          verified retailers, and track estimated farm-gate
                          earnings without middlemen.
                        </p>
                      </div>
                      <div className="relative z-10 flex flex-wrap items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => goSection('add-crop')}
                          className="px-5 py-2.5 rounded-full bg-[#B7E36A] text-[#123D2A] text-sm font-semibold hover:bg-[#c8ed82] transition-colors cursor-pointer inline-flex items-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add New Crop</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goSection('requests')}
                          className="px-5 py-2.5 rounded-full border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          Buyer Requests ({incomingRequests.length})
                        </button>
                      </div>
                    </div>

                    {/* 5 KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                      {[
                        {
                          label: 'Active Crop Listings',
                          value: String(activeListings.length),
                          sub: `${listings.length} total saved`,
                          Icon: Sprout,
                        },
                        {
                          label: 'Total Available Qty',
                          value: `${totalAvailableQuintals} qtl`,
                          sub: `${(totalAvailableQuintals / 10).toFixed(1)} metric tons`,
                          Icon: Scale,
                        },
                        {
                          label: 'Incoming Requests',
                          value: String(incomingRequests.length),
                          sub: `${counteredOffers.length} countered`,
                          Icon: Handshake,
                        },
                        {
                          label: 'Completed Deals',
                          value: String(completedOrders.length),
                          sub: `${orders.length} total orders`,
                          Icon: CheckCircle2,
                        },
                        {
                          label: 'Estimated Earnings',
                          value: formatINR(estimatedEarnings),
                          sub: orders.length > 0 ? 'From live orders' : 'Published lot value',
                          Icon: TrendingUp,
                        },
                      ].map((kpi, idx) => {
                        const KIcon = kpi.Icon;
                        return (
                          <motion.div
                            key={kpi.label}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05, duration: 0.3, ease: EASE_EDITORIAL }}
                            whileHover={{ y: -3 }}
                            className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 shadow-card hover:shadow-card-hover hover:border-[#4CAF50]/45 transition-all duration-300"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-[#466052]">
                                {kpi.label}
                              </span>
                              <span className="w-8 h-8 rounded-xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center">
                                <KIcon className="w-4 h-4" />
                              </span>
                            </div>
                            <p className="mt-3 font-display text-2xl font-bold text-[#123D2A] tabular-nums">
                              {kpi.value}
                            </p>
                            <p className="mt-1 text-[11px] text-[#466052]/85">
                              {kpi.sub}
                            </p>
                          </motion.div>
                        );
                      })}
                    </div>

                    {/* Charts */}
                    <FarmerAnalytics listings={listings} orders={orders} />

                    {/* Recent Crops & Buyer Requests Split */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <div className="lg:col-span-7 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-card">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-display text-lg font-bold text-[#123D2A]">
                            Recent Crop Listings
                          </h3>
                          <button
                            type="button"
                            onClick={() => goSection('crops')}
                            className="text-xs font-semibold text-[#4CAF50] hover:text-[#123D2A] cursor-pointer"
                          >
                            View All →
                          </button>
                        </div>
                        {listings.length === 0 ? (
                          <div className="rounded-2xl bg-[#F8FAF5] p-6 text-center">
                            <p className="text-sm text-[#466052]">
                              You have not listed any crops yet.
                            </p>
                            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => goSection('add-crop')}
                                className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold cursor-pointer"
                              >
                                Add First Crop
                              </button>
                              <button
                                type="button"
                                disabled={seeding}
                                onClick={() => void handleSeedLots()}
                                className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] cursor-pointer"
                              >
                                {seeding ? 'Seeding...' : 'Load 4 Sample Lots'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="divide-y divide-[#123D2A]/8">
                            {listings.slice(0, 4).map((l) => {
                              const st = STATUS_STYLE[l.status] ?? STATUS_STYLE.draft;
                              return (
                                <div
                                  key={l.id}
                                  className="py-3 flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-11 h-11 rounded-xl bg-[#EFF4E9] overflow-hidden shrink-0">
                                      {l.image ? (
                                        <img
                                          src={l.image}
                                          alt={l.name}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-[#123D2A]">
                                          <Sprout className="w-5 h-5" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-[#123D2A] truncate">
                                        {l.name}
                                      </p>
                                      <p className="text-xs text-[#466052] truncate">
                                        {l.quantityQuintals} qtl · Grade{' '}
                                        {l.grade.replace(/^Grade\s*/i, '')} ·{' '}
                                        {formatINR(l.pricePerQuintal)}/qtl
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${st.bg} ${st.text}`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-5 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-display text-lg font-bold text-[#123D2A]">
                            Buyer Requests
                          </h3>
                          <button
                            type="button"
                            onClick={() => goSection('requests')}
                            className="text-xs font-semibold text-[#4CAF50] hover:text-[#123D2A] cursor-pointer"
                          >
                            Manage →
                          </button>
                        </div>
                        {incomingRequests.length === 0 ? (
                          <div className="rounded-2xl bg-[#F8FAF5] p-6 text-center text-xs text-[#466052] leading-relaxed">
                            No pending offers right now. Keep your crop listings
                            published with clear harvest photos to attract direct
                            buyers.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {incomingRequests.slice(0, 3).map((offer) => (
                              <div
                                key={offer.id}
                                className="rounded-2xl bg-[#F8FAF5] p-3.5 border border-[#123D2A]/8"
                              >
                                <p className="text-sm font-bold text-[#123D2A]">
                                  {offer.cropName}
                                </p>
                                <p className="text-xs text-[#466052] mt-0.5">
                                  {offer.retailerName} ·{' '}
                                  {(offer.quantityKg / 100).toFixed(1)} qtl ·{' '}
                                  {formatINR(offer.totalValue)}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* --------------------------------------------------------- */}
                {/* 2. MY CROPS                                               */}
                {/* --------------------------------------------------------- */}
                {section === 'crops' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            ['all', 'All'],
                            ['published', 'Published'],
                            ['draft', 'Draft'],
                            ['paused', 'Unpublished'],
                            ['sold', 'Sold'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setStatusFilter(id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                              statusFilter === id
                                ? 'bg-[#123D2A] text-[#F8FAF5]'
                                : 'bg-white border border-[#123D2A]/12 text-[#466052] hover:bg-[#EFF4E9]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        {listings.length === 0 && (
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={() => void handleSeedLots()}
                            className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] cursor-pointer"
                          >
                            {seeding ? 'Adding...' : 'Publish 4 Sample Lots'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => goSection('add-crop')}
                          className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#B7E36A]" />
                          <span>Add New Crop</span>
                        </button>
                      </div>
                    </div>

                    {filteredListings.length === 0 ? (
                      <div className="rounded-3xl bg-white border border-dashed border-[#123D2A]/20 p-12 text-center">
                        <Sprout className="w-10 h-10 text-[#4CAF50] mx-auto mb-3" />
                        <h3 className="font-display text-lg font-bold text-[#123D2A]">
                          No crop listings match your view
                        </h3>
                        <p className="mt-1 text-sm text-[#466052]">
                          Add a new harvest lot or adjust your status filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => goSection('add-crop')}
                          className="mt-5 px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] cursor-pointer"
                        >
                          Add New Crop
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {filteredListings.map((item, idx) =>
                          renderCropCard(item, idx)
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 3. ADD NEW CROP                                           */}
                {/* --------------------------------------------------------- */}
                {section === 'add-crop' && user && (
                  <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-8 shadow-sm">
                    <div className="pb-5 mb-6 border-b border-[#123D2A]/10">
                      <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
                        Create Listing
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#123D2A]">
                        Publish a New Harvest Lot
                      </h2>
                      <p className="mt-1 text-sm text-[#466052]">
                        Enter accurate weight in quintals, INR price per quintal,
                        grade, and a clear photo so buyers can make fair direct
                        offers.
                      </p>
                    </div>
                    <CropFormFields
                      farmerId={user.uid}
                      defaultVillage={profile?.village}
                      defaultDistrict={profile?.district || profile?.location}
                      defaultState={profile?.state || 'Maharashtra'}
                      onSave={handleSaveListing}
                    />
                  </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 4. BUYER REQUESTS                                         */}
                {/* --------------------------------------------------------- */}
                {section === 'requests' && (
                  <div className="space-y-4">
                    <h2 className="font-display text-xl font-bold text-[#123D2A]">
                      Incoming Buyer Requests ({offers.length})
                    </h2>
                    {offers.length === 0 ? (
                      <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-10 text-center text-sm text-[#466052]">
                        No buyer requests yet. Published crop listings appear
                        immediately on the Farm2Connect marketplace.
                      </div>
                    ) : (
                      offers.map((offer) => {
                        const isBusy = busyActionId === offer.id;
                        return (
                          <div
                            key={offer.id}
                            className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            <div>
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <h3 className="font-display text-base font-bold text-[#123D2A]">
                                  {offer.cropName}
                                </h3>
                                <span className="text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-[#EFF4E9] text-[#123D2A]">
                                  {offer.status}
                                </span>
                              </div>
                              <p className="text-xs text-[#466052] mt-1">
                                Buyer:{' '}
                                <span className="font-semibold text-[#123D2A]">
                                  {offer.retailerName}
                                </span>{' '}
                                · Qty: {(offer.quantityKg / 100).toFixed(2)} qtl
                                ({offer.quantityKg} kg) · Offered:{' '}
                                {formatINR(offer.offeredPricePerKg * 100)}/qtl
                                (₹{offer.offeredPricePerKg}/kg) · Total:{' '}
                                <span className="font-semibold text-[#123D2A]">
                                  {formatINR(offer.totalValue)}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#466052] mt-0.5">
                                Pickup: {offer.pickupWindow}
                                {offer.note ? ` · Note: "${offer.note}"` : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openNegotiationForOffer(offer)}
                                className="px-4 py-2 rounded-full border border-[#123D2A]/16 text-[#123D2A] text-xs font-semibold hover:bg-[#EFF4E9] cursor-pointer inline-flex items-center gap-1.5"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-[#4CAF50]" />
                                <span>Negotiate</span>
                              </button>
                              {offer.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleOfferAction(offer, 'accepted')
                                    }
                                    className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Accept</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setCounterTarget(offer);
                                      setCounterPricePerKg(
                                        String(offer.offeredPricePerKg + 2)
                                      );
                                      setCounterQtyQuintals(
                                        (offer.quantityKg / 100).toFixed(2)
                                      );
                                    }}
                                    className="px-4 py-2 rounded-full bg-[#EFF4E9] text-[#123D2A] text-xs font-semibold hover:bg-[#DFE9D6] cursor-pointer"
                                  >
                                    Counter
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleOfferAction(offer, 'rejected')
                                    }
                                    className="px-4 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 5. NEGOTIATIONS (Real-Time Firestore Hub)                 */}
                {/* --------------------------------------------------------- */}
                {section === 'negotiations' && (
                  <NegotiationHub
                    onToast={onToast}
                    onOrderCreated={() => void loadAll()}
                    initialConversationId={activeThreadId}
                  />
                )}

                {/* --------------------------------------------------------- */}
                {/* 5b. AI AGRICULTURAL ASSISTANT                             */}
                {/* --------------------------------------------------------- */}
                {section === 'assistant' && (
                  <AiAssistantHub
                    embedded
                    defaultTab="price"
                    defaultLocation={[profile?.village, profile?.district]
                      .filter(Boolean)
                      .join(', ')}
                    listings={[
                      ...listings
                        .filter((l) => l.status === 'published')
                        .map(mapLiveToMarketplaceItem),
                      ...DEMO_MARKETPLACE_ITEMS,
                    ]}
                    onSelectListing={() => onNavigate('/marketplace')}
                  />
                )}

                {/* --------------------------------------------------------- */}
                {/* 6. ORDERS                                                 */}
                {/* --------------------------------------------------------- */}
                {section === 'orders' && (
                  <OrderManagementHub
                    orders={orders}
                    actorProfile={profile}
                    actorRole="farmer"
                    onRefresh={loadAll}
                    onToast={onToast}
                    title="Order Management"
                    subtitle="Schedule farm pickups or deliveries, mark dispatches, review transaction history, and rate completed buyers."
                  />
                )}

                {/* --------------------------------------------------------- */}
                {/* 7. EARNINGS                                               */}
                {/* --------------------------------------------------------- */}
                {section === 'earnings' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {[
                        {
                          label: 'Completed Earnings',
                          value: formatINR(completedRevenue),
                          sub: `${completedOrders.length} completed deals`,
                        },
                        {
                          label: 'In-Transit / Confirmed',
                          value: formatINR(confirmedRevenue),
                          sub: 'Awaiting delivery confirmation',
                        },
                        {
                          label: 'Unsold Active Inventory',
                          value: formatINR(unsoldCatalogValue),
                          sub: `${totalAvailableQuintals} qtl published`,
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 shadow-sm"
                        >
                          <p className="text-xs font-semibold text-[#466052]">
                            {item.label}
                          </p>
                          <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                            {item.value}
                          </p>
                          <p className="mt-1 text-xs text-[#466052]">
                            {item.sub}
                          </p>
                        </div>
                      ))}
                    </div>

                    <FarmerAnalytics listings={listings} orders={orders} />

                    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-sm">
                      <h3 className="font-display text-lg font-bold text-[#123D2A] mb-4">
                        Order Ledger
                      </h3>
                      {orders.length === 0 ? (
                        <p className="text-sm text-[#466052] py-4">
                          No earnings entries yet. Accept a buyer offer to create
                          your first order record.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[#123D2A]/10 text-[#466052]">
                                <th className="py-2.5 pr-4 font-semibold">Order ID</th>
                                <th className="py-2.5 pr-4 font-semibold">Crop</th>
                                <th className="py-2.5 pr-4 font-semibold">Quantity</th>
                                <th className="py-2.5 pr-4 font-semibold">Rate / qtl</th>
                                <th className="py-2.5 pr-4 font-semibold">Status</th>
                                <th className="py-2.5 text-right font-semibold">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#123D2A]/8">
                              {orders.map((ord) => (
                                <tr key={ord.id}>
                                  <td className="py-3 pr-4 font-mono text-[11px] text-[#466052]">
                                    {getDisplayOrderId(ord)}
                                  </td>
                                  <td className="py-3 pr-4 font-semibold text-[#123D2A]">
                                    {ord.cropName}
                                  </td>
                                  <td className="py-3 pr-4 tabular-nums">
                                    {(ord.quantityKg / 100).toFixed(2)} qtl
                                  </td>
                                  <td className="py-3 pr-4 tabular-nums">
                                    {formatINR(ord.agreedPricePerKg * 100)}
                                  </td>
                                  <td className="py-3 pr-4 capitalize">
                                    {ord.status}
                                  </td>
                                  <td className="py-3 text-right font-bold text-[#123D2A] tabular-nums">
                                    {formatINR(ord.totalAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 8. MY PROFILE                                             */}
                {/* --------------------------------------------------------- */}
                {section === 'profile' && (
                  <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-8 shadow-sm max-w-3xl">
                    <h2 className="font-display text-2xl font-bold text-[#123D2A]">
                      My Farmer Profile
                    </h2>
                    <p className="mt-1 text-sm text-[#466052]">
                      Account email: <strong className="text-[#123D2A]">{user?.email}</strong>
                    </p>

                    <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                            Full name
                          </label>
                          <input
                            type="text"
                            required
                            value={pName}
                            onChange={(e) => setPName(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                            Mobile number
                          </label>
                          <input
                            type="tel"
                            value={pPhone}
                            onChange={(e) => setPPhone(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                          Farm or FPO Name
                        </label>
                        <input
                          type="text"
                          value={pOrg}
                          onChange={(e) => setPOrg(e.target.value)}
                          placeholder="e.g. Sahyadri Ridge Farms"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                            Village
                          </label>
                          <input
                            type="text"
                            value={pVillage}
                            onChange={(e) => setPVillage(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                            District
                          </label>
                          <input
                            type="text"
                            value={pDistrict}
                            onChange={(e) => setPDistrict(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                            State
                          </label>
                          <input
                            type="text"
                            value={pState}
                            onChange={(e) => setPState(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer inline-flex items-center gap-2"
                      >
                        {savingProfile && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>Save Profile</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 9. SETTINGS                                               */}
                {/* --------------------------------------------------------- */}
                {section === 'settings' && (
                  <div className="space-y-5 max-w-3xl">
                    {/* Notification Preferences */}
                    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm space-y-4">
                      <h2 className="font-display text-xl font-bold text-[#123D2A]">
                        Notification Preferences
                      </h2>
                      {(
                        [
                          {
                            key: 'offerAlerts',
                            title: 'Buyer offer alerts',
                            desc: 'Highlight new direct offers as soon as they arrive.',
                          },
                          {
                            key: 'smsAlerts',
                            title: 'Order dispatch reminders',
                            desc: 'Remind me about confirmed pickups and dispatch dates.',
                          },
                          {
                            key: 'weeklySummary',
                            title: 'Weekly earnings summary',
                            desc: 'Receive a concise overview of completed deals.',
                          },
                        ] as const
                      ).map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-4 py-2 border-b border-[#123D2A]/8 last:border-b-0"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#123D2A]">
                              {item.title}
                            </p>
                            <p className="text-xs text-[#466052]">{item.desc}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={prefs[item.key]}
                            onClick={() => togglePref(item.key)}
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                              prefs[item.key] ? 'bg-[#4CAF50]' : 'bg-[#123D2A]/20'
                            }`}
                          >
                            <span
                              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                prefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Plan */}
                    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm">
                      <h2 className="font-display text-xl font-bold text-[#123D2A]">
                        Marketplace Plan
                      </h2>
                      <p className="mt-1 text-sm text-[#466052]">
                        Current plan:{' '}
                        <strong className="capitalize text-[#123D2A]">
                          {subscription?.plan ?? 'Starter'}
                        </strong>{' '}
                        ({subscription?.billingCycle ?? 'monthly'})
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        {(['monthly', 'annual'] as const).map((cycle) => (
                          <button
                            key={cycle}
                            type="button"
                            onClick={async () => {
                              if (!user) return;
                              if (subscription) {
                                await updateSubscriptionCycle(
                                  subscription.id,
                                  cycle,
                                  'active'
                                );
                              } else {
                                await activateStarterSubscription(user.uid, cycle);
                              }
                              await loadAll();
                              onToast('success', `Plan updated to ${cycle}`);
                            }}
                            className={`px-5 py-2 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                              subscription?.billingCycle === cycle
                                ? 'bg-[#123D2A] text-white'
                                : 'border border-[#123D2A]/16 text-[#123D2A] hover:bg-[#EFF4E9]'
                            }`}
                          >
                            {cycle} Starter
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Account Sign Out */}
                    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#123D2A]">
                          Session & Security
                        </p>
                        <p className="text-xs text-[#466052] mt-0.5">
                          Signed in as {user?.email}. Only you can modify your
                          crop listings.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await signOutUser();
                          onToast('info', 'Signed out');
                          onNavigate('/');
                        }}
                        className="px-5 py-2.5 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Edit Crop Modal */}
      {user && (
        <CropFormModal
          open={Boolean(editingListing)}
          farmerId={user.uid}
          defaultVillage={profile?.village}
          defaultDistrict={profile?.district || profile?.location}
          defaultState={profile?.state || 'Maharashtra'}
          listing={editingListing}
          onClose={() => setEditingListing(null)}
          onSave={handleSaveListing}
        />
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deleting && setDeleteTarget(null)}
              className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative z-10 max-w-md w-full rounded-3xl bg-white p-6 shadow-2xl border border-[#123D2A]/10"
            >
              <h3 className="font-display text-xl font-bold text-[#123D2A]">
                Delete crop listing?
              </h3>
              <p className="mt-2 text-sm text-[#466052] leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <strong className="text-[#123D2A]">{deleteTarget.name}</strong>?
                Buyers will no longer see this lot.
              </p>
              <div className="mt-6 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="px-5 py-2 rounded-full bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Delete Permanently</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Counter Offer Modal */}
      <AnimatePresence>
        {counterTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCounterTarget(null)}
              className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
            />
            <motion.form
              onSubmit={handleSubmitCounter}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              className="relative z-10 max-w-md w-full rounded-3xl bg-white p-6 shadow-2xl border border-[#123D2A]/10 space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-[#123D2A]">
                Send Counter Offer
              </h3>
              <p className="text-xs text-[#466052]">
                {counterTarget.cropName} · Current buyer offer: ₹
                {counterTarget.offeredPricePerKg}/kg (
                {formatINR(counterTarget.offeredPricePerKg * 100)}/qtl)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                    Counter price (₹ / kg)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    required
                    value={counterPricePerKg}
                    onChange={(e) => setCounterPricePerKg(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123D2A] mb-1">
                    Quantity (quintals)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    step="0.1"
                    required
                    value={counterQtyQuintals}
                    onChange={(e) => setCounterQtyQuintals(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/16 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                  />
                </div>
              </div>
              {Number(counterPricePerKg) > 0 && Number(counterQtyQuintals) > 0 && (
                <p className="text-[11px] text-[#466052]">
                  = {formatINR(Number(counterPricePerKg) * 100)}/quintal · Total
                  deal:{' '}
                  <strong className="text-[#123D2A]">
                    {formatINR(
                      Number(counterPricePerKg) *
                        Math.round(Number(counterQtyQuintals) * 100)
                    )}
                  </strong>
                </p>
              )}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCounterTarget(null)}
                  className="px-4 py-2 rounded-full border border-[#123D2A]/16 text-xs font-semibold text-[#123D2A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyActionId === counterTarget.id}
                  className="px-5 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer"
                >
                  Send Counter
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
