import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  LogOut,
  MailWarning,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Shield,
  ShoppingBag,
  Sparkles,
  Sprout,
  Store,
  Trash2,
  User as UserIcon,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { CropCategory, QualityGrade } from '../data/farmData';
import {
  activateStarterSubscription,
  adminFetchAllCropListings,
  adminFetchAllOrders,
  adminListUsers,
  adminUpdateUser,
  ConversationRecord,
  createCropListing,
  createOffer,
  CropListingInput,
  CropListingRecord,
  deleteCropListing,
  fetchFarmerCropListings,
  fetchOrdersForUser,
  fetchPublishedCropListings,
  fetchSubscriptionForUser,
  getOrCreateConversation,
  getRoleLabel,
  ListingStatus,
  MarketplaceRole,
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
  UserProfile,
} from '../lib/farmFirestore';
import {
  DEMO_MARKETPLACE_ITEMS,
  mapLiveToMarketplaceItem,
} from '../data/demoMarketplace';
import { AiAssistantHub } from './ai/AiAssistantHub';
import { useFirebaseAuth } from './FirebaseProvider';
import { Logo } from './Logo';
import { EASE_EDITORIAL } from './MotionPrimitives';
import { NegotiationHub } from './negotiation/NegotiationHub';
import { OrderManagementHub } from './orders/OrderManagementHub';
import { ToastTone } from './ToastBanner';

type DashboardTab =
  | 'overview'
  | 'listings'
  | 'discover'
  | 'offers'
  | 'orders'
  | 'messages'
  | 'assistant'
  | 'notifications'
  | 'profile'
  | 'subscription'
  | 'users'
  | 'moderation';

interface SharedDashboardProps {
  onNavigate: (path: string) => void;
  onListingsChanged: () => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}

const EMPTY_LISTING: CropListingInput = {
  name: '',
  variety: '',
  category: 'Vegetables',
  grade: 'Grade A+',
  pricePerKg: 28,
  mandiBenchmarkPerKg: 36,
  quantityTons: 5,
  minOrderKg: 250,
  harvestDate: 'Available Now',
  location: '',
  state: 'Maharashtra',
  distanceKm: 120,
  moistureOrBrix: '12% moisture',
  shelfLifeDays: 14,
  description: '',
  image: '',
  status: 'published',
};

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function DashboardFrame({
  roleTitle,
  roleIcon,
  tabs,
  activeTab,
  onSelectTab,
  onNavigate,
  onSignOut,
  onToast,
  children,
}: {
  roleTitle: string;
  roleIcon: ReactNode;
  tabs: { id: DashboardTab; label: string; icon: ReactNode; badge?: number }[];
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
  children: ReactNode;
}) {
  const { user, profile, resendVerificationEmail, refreshProfile } =
    useFirebaseAuth();
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      onToast(
        'success',
        'Verification email sent',
        `We sent a fresh link to ${user?.email}.`
      );
    } catch (err) {
      onToast(
        'error',
        'Could not resend email',
        err instanceof Error ? err.message : 'Please wait a moment and try again.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleCheckVerified = async () => {
    setChecking(true);
    try {
      await refreshProfile();
      onToast('info', 'Account status refreshed');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 glass-dark text-[#F8FAF5] border-b border-white/12 shadow-card">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="shrink-0 cursor-pointer"
            >
              <Logo tone="light" />
            </button>
            <div className="hidden sm:flex items-center gap-2 pl-5 border-l border-white/15 text-xs font-semibold text-[#B7E36A] whitespace-nowrap">
              {roleIcon}
              <span>{roleTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white/88 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Site</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/18 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8">
        {/* Welcome bar */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#123D2A]/10">
          <div>
            <p className="text-xs font-semibold text-[#4CAF50]">
              {roleTitle}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#123D2A]">
              Welcome, {profile?.displayName || user?.displayName || 'Member'}
            </h1>
            <p className="mt-1 text-sm text-[#466052]">
              {[profile?.village, profile?.district, profile?.state]
                .filter(Boolean)
                .join(', ') ||
                profile?.location ||
                user?.email}
            </p>
          </div>
          {profile?.verified && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#123D2A]">
              <CheckCircle2 className="w-4 h-4 text-[#4CAF50]" />
              <span>Verified Marketplace Member</span>
            </div>
          )}
        </div>

        {/* Unverified email notice */}
        {user && !user.emailVerified && (
          <div className="mt-6 rounded-2xl bg-[#FFFBEB] border border-amber-300/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <MailWarning className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#123D2A]">
                  Verify your email address
                </p>
                <p className="text-xs text-[#466052] mt-0.5">
                  Confirm {user.email} from your inbox so buyers and farmers
                  know your contact is authentic.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resending}
                onClick={handleResend}
                className="px-3.5 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
              >
                {resending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Resend Email</span>
              </button>
              <button
                type="button"
                disabled={checking}
                onClick={handleCheckVerified}
                className="px-3.5 py-2 rounded-full border border-[#123D2A]/18 text-[#123D2A] text-xs font-semibold hover:bg-white disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        )}

        {/* Layout: Side tabs on desktop, horizontal scroll tabs on mobile */}
        <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7">
          <nav
            className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 clean-scroll"
            aria-label="Dashboard navigation"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#123D2A] text-[#F8FAF5]'
                      : 'text-[#466052] hover:bg-[#EFF4E9] hover:text-[#123D2A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                        active
                          ? 'bg-[#B7E36A] text-[#123D2A]'
                          : 'bg-[#123D2A]/10 text-[#123D2A]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <motion.main
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
            className="lg:col-span-9 min-w-0"
          >
            {children}
          </motion.main>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SHARED PROFILE PANEL
// ---------------------------------------------------------------------------
function ProfilePanel({
  onToast,
}: {
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}) {
  const { user, profile, refreshProfile } = useFirebaseAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [organizationName, setOrganizationName] = useState(
    profile?.organizationName ?? ''
  );
  const [village, setVillage] = useState(profile?.village ?? '');
  const [district, setDistrict] = useState(profile?.district ?? '');
  const [stateName, setStateName] = useState(profile?.state ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? '');
    setPhone(profile?.phone ?? '');
    setOrganizationName(profile?.organizationName ?? '');
    setVillage(profile?.village ?? '');
    setDistrict(profile?.district ?? '');
    setStateName(profile?.state ?? '');
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName,
        phone,
        organizationName,
        village,
        district,
        location: [village, district].filter(Boolean).join(', '),
        state: stateName,
      });
      await refreshProfile();
      onToast('success', 'Profile updated', 'Your details are saved to Cloud Firestore.');
    } catch (err) {
      onToast(
        'error',
        'Could not update profile',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-8 shadow-sm">
      <h2 className="font-display text-xl font-bold text-[#123D2A]">
        Profile Details
      </h2>
      <p className="mt-1 text-sm text-[#466052]">
        Role:{' '}
        <span className="font-semibold text-[#123D2A]">
          {profile ? getRoleLabel(profile.role) : 'Member'}
        </span>{' '}
        · Email: <span className="text-[#123D2A]">{user?.email}</span>
      </p>

      <form onSubmit={handleSave} className="mt-6 space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#466052] mb-1">
              Full name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#466052] mb-1">
              Mobile number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#466052] mb-1">
            {profile?.role === 'farmer'
              ? 'Farm or FPO Name'
              : profile?.role === 'bulk_buyer'
                ? 'Restaurant / Company Name'
                : 'Store / Business Name'}
          </label>
          <input
            type="text"
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#466052] mb-1">
              Village / Area
            </label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#466052] mb-1">
              District
            </label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#466052] mb-1">
              State
            </label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Save Profile</span>
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SHARED NOTIFICATIONS & SUBSCRIPTION PANELS
// ---------------------------------------------------------------------------
function NotificationsPanel({
  items,
  onMarkRead,
}: {
  items: NotificationRecord[];
  onMarkRead: (id: string) => Promise<void>;
}) {
  return (
    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-sm space-y-3">
      <h2 className="font-display text-xl font-bold text-[#123D2A]">
        Notifications
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-[#466052] py-6">You are all caught up.</p>
      ) : (
        items.map((n) => (
          <div
            key={n.id}
            className={`p-4 rounded-2xl border flex items-start justify-between gap-4 ${
              n.read
                ? 'bg-[#F8FAF5] border-[#123D2A]/8'
                : 'bg-[#EFF4E9] border-[#4CAF50]/30'
            }`}
          >
            <div>
              <p className="text-sm font-semibold text-[#123D2A]">{n.title}</p>
              <p className="text-xs text-[#466052] mt-1 leading-relaxed">
                {n.body}
              </p>
            </div>
            {!n.read && (
              <button
                type="button"
                onClick={() => void onMarkRead(n.id)}
                className="text-xs font-semibold text-[#123D2A] underline hover:text-[#4CAF50] shrink-0 cursor-pointer"
              >
                Mark read
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function SubscriptionPanel({
  subscription,
  onRefresh,
  onToast,
}: {
  subscription: SubscriptionRecord | null;
  onRefresh: () => Promise<void>;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}) {
  const { user } = useFirebaseAuth();
  const [busy, setBusy] = useState(false);

  const handleActivate = async (cycle: 'monthly' | 'annual') => {
    if (!user) return;
    setBusy(true);
    try {
      if (subscription) {
        await updateSubscriptionCycle(subscription.id, cycle, 'active');
      } else {
        await activateStarterSubscription(user.uid, cycle);
      }
      await onRefresh();
      onToast('success', 'Plan updated', `Billing cycle set to ${cycle}.`);
    } catch (err) {
      onToast(
        'error',
        'Could not update plan',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-6 sm:p-8 shadow-sm">
      <h2 className="font-display text-xl font-bold text-[#123D2A]">
        Marketplace Plan
      </h2>
      <p className="mt-1 text-sm text-[#466052]">
        Current tier:{' '}
        <span className="font-semibold text-[#123D2A] capitalize">
          {subscription?.plan ?? 'Starter'}
        </span>{' '}
        ({subscription?.status ?? 'active'} · {subscription?.billingCycle ?? 'monthly'})
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleActivate('monthly')}
          className={`px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer transition-colors ${
            subscription?.billingCycle === 'monthly'
              ? 'bg-[#123D2A] text-white'
              : 'border border-[#123D2A]/18 text-[#123D2A] hover:bg-[#EFF4E9]'
          }`}
        >
          Monthly Starter
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleActivate('annual')}
          className={`px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer transition-colors ${
            subscription?.billingCycle === 'annual'
              ? 'bg-[#123D2A] text-white'
              : 'border border-[#123D2A]/18 text-[#123D2A] hover:bg-[#EFF4E9]'
          }`}
        >
          Annual Starter
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. FARMER DASHBOARD
// ---------------------------------------------------------------------------
export function FarmerDashboard({
  onNavigate,
  onListingsChanged,
  onToast,
}: SharedDashboardProps) {
  const { user, profile, signOutUser } = useFirebaseAuth();
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [listings, setListings] = useState<CropListingRecord[]>([]);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(
    null
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CropListingInput>(EMPTY_LISTING);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user || !profile) return;
    const [l, ord, s] = await Promise.allSettled([
      fetchFarmerCropListings(user.uid),
      fetchOrdersForUser(user.uid, 'farmer'),
      fetchSubscriptionForUser(user.uid),
    ]);
    if (l.status === 'fulfilled') setListings(l.value);
    if (ord.status === 'fulfilled') setOrders(ord.value);
    if (s.status === 'fulfilled') setSubscription(s.value);
  }, [user, profile]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!user || !profile) return;
    const unsubOffers = subscribeToOffers(user.uid, 'farmer', setOffers);
    const unsubOrders = subscribeToOrdersForUser(user.uid, 'farmer', setOrders);
    const unsubConvs = subscribeToConversations(user.uid, setConversations);
    const unsubNotifs = subscribeToNotifications(user.uid, setNotifications);
    return () => {
      unsubOffers();
      unsubOrders();
      unsubConvs();
      unsubNotifs();
    };
  }, [user, profile]);

  const handleSaveListing = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    try {
      if (editingId) {
        await updateCropListing(editingId, form);
        onToast('success', 'Listing updated');
      } else {
        await createCropListing(profile, form);
        onToast('success', 'Harvest lot published');
      }
      setForm(EMPTY_LISTING);
      setEditingId(null);
      setFormOpen(false);
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Failed to save listing',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteListing = async (id: string) => {
    try {
      await deleteCropListing(id);
      onToast('success', 'Listing deleted');
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Could not delete listing',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSeedLots = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const count = await seedSampleListingsForFarmer(profile);
      onToast('success', `Published ${count} starter crop lots`);
      await loadAll();
      onListingsChanged();
    } catch (err) {
      onToast(
        'error',
        'Seeding failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingOffers = offers.filter((o) => o.status === 'pending').length;

  return (
    <DashboardFrame
      roleTitle="Farmer Dashboard"
      roleIcon={<Sprout className="w-3.5 h-3.5" />}
      activeTab={tab}
      onSelectTab={setTab}
      onNavigate={onNavigate}
      onSignOut={async () => {
        await signOutUser();
        onToast('info', 'Signed out');
        onNavigate('/');
      }}
      onToast={onToast}
      tabs={[
        { id: 'overview', label: 'Overview', icon: <Sprout className="w-4 h-4" /> },
        {
          id: 'listings',
          label: 'My Crop Lots',
          icon: <Package className="w-4 h-4" />,
          badge: listings.length,
        },
        {
          id: 'offers',
          label: 'Offers',
          icon: <Check className="w-4 h-4" />,
          badge: pendingOffers,
        },
        {
          id: 'orders',
          label: 'Orders',
          icon: <ShoppingBag className="w-4 h-4" />,
          badge: orders.length,
        },
        {
          id: 'messages',
          label: 'Messages',
          icon: <MessageSquare className="w-4 h-4" />,
          badge: conversations.length || undefined,
        },
        {
          id: 'notifications',
          label: 'Alerts',
          icon: <Bell className="w-4 h-4" />,
          badge: unreadCount,
        },
        { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
        {
          id: 'subscription',
          label: 'Plan',
          icon: <CheckCircle2 className="w-4 h-4" />,
        },
      ]}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Active Crop Lots', value: listings.length },
              { label: 'Pending Offers', value: pendingOffers },
              {
                label: 'Order Volume',
                value: formatINR(
                  orders.reduce((sum, ord) => sum + ord.totalAmount, 0)
                ),
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 shadow-sm"
              >
                <p className="text-xs font-semibold text-[#466052]">
                  {kpi.label}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-[#123D2A] text-[#F8FAF5] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold">
                Ready to list your next harvest?
              </h2>
              <p className="mt-1 text-sm text-white/75">
                Publish live lots directly to verified retailers and bulk buyers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('listings');
                setEditingId(null);
                setForm({
                  ...EMPTY_LISTING,
                  location: profile?.district || profile?.location || '',
                  state: profile?.state || 'Maharashtra',
                });
                setFormOpen(true);
              }}
              className="px-5 py-3 rounded-full bg-[#B7E36A] text-[#123D2A] text-sm font-semibold hover:bg-[#c8ed82] transition-colors cursor-pointer inline-flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Crop Lot</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'listings' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-[#123D2A]">
              My Crop Listings
            </h2>
            <div className="flex items-center gap-2">
              {listings.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedLots}
                  className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] cursor-pointer"
                >
                  Publish 4 Sample Lots
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm({
                    ...EMPTY_LISTING,
                    location: profile?.district || profile?.location || '',
                    state: profile?.state || 'Maharashtra',
                  });
                  setFormOpen((v) => !v);
                }}
                className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{formOpen ? 'Close Form' : 'New Crop Lot'}</span>
              </button>
            </div>
          </div>

          {formOpen && (
            <form
              onSubmit={handleSaveListing}
              className="rounded-3xl bg-white border border-[#123D2A]/12 p-6 space-y-4 shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  required
                  placeholder="Crop name (e.g. Roma Tomatoes)"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <input
                  required
                  placeholder="Variety (e.g. Hybrid Vaishali)"
                  value={form.variety}
                  onChange={(e) => setForm({ ...form, variety: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as CropCategory })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                >
                  <option value="Vegetables">Vegetables</option>
                  <option value="Fruits">Fruits</option>
                  <option value="Grains">Grains</option>
                  <option value="Spices">Spices</option>
                </select>
                <select
                  value={form.grade}
                  onChange={(e) =>
                    setForm({ ...form, grade: e.target.value as QualityGrade })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                >
                  <option value="Grade A+">Grade A+</option>
                  <option value="Grade A">Grade A</option>
                  <option value="Organic">Organic</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Direct Price (₹/kg)"
                  value={form.pricePerKg}
                  onChange={(e) =>
                    setForm({ ...form, pricePerKg: Number(e.target.value) })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  required
                  placeholder="Quantity (Tons)"
                  value={form.quantityTons}
                  onChange={(e) =>
                    setForm({ ...form, quantityTons: Number(e.target.value) })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <input
                  required
                  placeholder="District / Village"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as ListingStatus })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="paused">Paused</option>
                  <option value="sold">Sold</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Lot description, harvest condition, packaging..."
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 cursor-pointer"
              >
                {editingId ? 'Save Changes' : 'Publish Crop Lot'}
              </button>
            </form>
          )}

          <div className="space-y-3">
            {listings.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-8 text-center text-sm text-[#466052]">
                No harvest listings yet. Add your first lot or publish 4 starter
                samples.
              </div>
            ) : (
              listings.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-display text-base font-bold text-[#123D2A]">
                        {item.name}
                      </h3>
                      <span className="text-xs font-mono text-[#4CAF50] uppercase">
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#466052] mt-1">
                      {item.variety} · {item.grade} · ₹{item.pricePerKg}/kg ·{' '}
                      {item.quantityTons} tons · {item.location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setForm({
                          name: item.name,
                          variety: item.variety,
                          category: item.category,
                          grade: item.grade,
                          pricePerKg: item.pricePerKg,
                          mandiBenchmarkPerKg: item.mandiBenchmarkPerKg,
                          quantityTons: item.quantityTons,
                          minOrderKg: item.minOrderKg,
                          harvestDate: item.harvestDate,
                          location: item.location,
                          state: item.state,
                          distanceKm: item.distanceKm,
                          moistureOrBrix: item.moistureOrBrix,
                          shelfLifeDays: item.shelfLifeDays,
                          description: item.description,
                          image: item.image ?? '',
                          status: item.status,
                        });
                        setFormOpen(true);
                      }}
                      className="p-2 rounded-xl border border-[#123D2A]/14 hover:bg-[#EFF4E9] text-[#123D2A] cursor-pointer"
                      aria-label="Edit listing"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteListing(item.id)}
                      className="p-2 rounded-xl border border-red-200 hover:bg-red-50 text-red-700 cursor-pointer"
                      aria-label="Delete listing"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'offers' && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[#123D2A]">
            Incoming Offers ({offers.length})
          </h2>
          {offers.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-8 text-sm text-[#466052]">
              No buyer offers yet.
            </div>
          ) : (
            offers.map((offer) => (
              <div
                key={offer.id}
                className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-display text-base font-bold text-[#123D2A]">
                    {offer.cropName} — {offer.retailerName}
                  </p>
                  <p className="text-xs text-[#466052] mt-1">
                    {offer.quantityKg} kg at ₹{offer.offeredPricePerKg}/kg (
                    {formatINR(offer.totalValue)}) · Status:{' '}
                    <span className="font-semibold capitalize text-[#123D2A]">
                      {offer.status}
                    </span>
                  </p>
                </div>
                {offer.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateOfferStatus(offer, 'accepted');
                        onToast('success', 'Offer accepted & order confirmed');
                        await loadAll();
                      }}
                      className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateOfferStatus(offer, 'rejected');
                        onToast('info', 'Offer rejected');
                        await loadAll();
                      }}
                      className="px-4 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'orders' && (
        <OrderManagementHub
          orders={orders}
          actorProfile={profile}
          actorRole="farmer"
          onRefresh={loadAll}
          onToast={onToast}
          title="Farmer Order Management"
          subtitle="Track confirmed deals, schedule farm pickup or delivery, mark shipments dispatched, and submit buyer reviews."
        />
      )}

      {tab === 'messages' && (
        <NegotiationHub
          onToast={onToast}
          onOrderCreated={() => void loadAll()}
        />
      )}
      {tab === 'notifications' && (
        <NotificationsPanel
          items={notifications}
          onMarkRead={async (id) => {
            await markNotificationRead(id);
            await loadAll();
          }}
        />
      )}
      {tab === 'profile' && <ProfilePanel onToast={onToast} />}
      {tab === 'subscription' && (
        <SubscriptionPanel
          subscription={subscription}
          onRefresh={loadAll}
          onToast={onToast}
        />
      )}
    </DashboardFrame>
  );
}

// ---------------------------------------------------------------------------
// 2. RETAILER / RESTAURANT / BULK BUYER DASHBOARD
// ---------------------------------------------------------------------------
export function RetailerDashboard({
  onNavigate,
  onToast,
}: SharedDashboardProps) {
  const { user, profile, signOutUser } = useFirebaseAuth();
  const isBulk = profile?.role === 'bulk_buyer';
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [market, setMarket] = useState<CropListingRecord[]>([]);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(
    null
  );
  const [offerDraft, setOfferDraft] = useState<CropListingRecord | null>(null);
  const [qtyKg, setQtyKg] = useState(250);
  const [pricePerKg, setPricePerKg] = useState(30);
  const [pickupWindow, setPickupWindow] = useState('Within 48 hours');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || !profile) return;
    const [m, ord, s] = await Promise.allSettled([
      fetchPublishedCropListings(),
      fetchOrdersForUser(user.uid, profile.role),
      fetchSubscriptionForUser(user.uid),
    ]);
    if (m.status === 'fulfilled') setMarket(m.value);
    if (ord.status === 'fulfilled') setOrders(ord.value);
    if (s.status === 'fulfilled') setSubscription(s.value);
  }, [user, profile]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time listeners for retailer conversations, offers, and notifications
  useEffect(() => {
    if (!user || !profile) return;
    seenNotifIdsRef.current = null;

    const unsubOffers = subscribeToOffers(user.uid, profile.role, (rows) => {
      setOffers(rows);
    });
    const unsubOrders = subscribeToOrdersForUser(user.uid, profile.role, (rows) => {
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

  const handlePlaceOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !offerDraft) return;
    try {
      const conv = await getOrCreateConversation({
        farmerId: offerDraft.farmerId,
        retailerId: profile.uid,
        cropListingId: offerDraft.id,
        cropName: offerDraft.name,
      });
      await createOffer({
        cropListingId: offerDraft.id,
        cropName: offerDraft.name,
        farmerId: offerDraft.farmerId,
        retailer: profile,
        quantityKg: qtyKg,
        offeredPricePerKg: pricePerKg,
        askingPricePerKg: offerDraft.pricePerKg,
        conversationId: conv.id,
        pickupWindow,
      });
      await sendMessage(
        conv,
        profile.uid,
        `Submitted direct offer: ${(qtyKg / 100).toFixed(2)} qtl (${qtyKg} kg) of ${offerDraft.name} at ${formatINR(pricePerKg * 100)}/qtl (Total ${formatINR(qtyKg * pricePerKg)}). Pickup: ${pickupWindow}.`
      ).catch(() => undefined);
      setOfferDraft(null);
      setActiveThreadId(conv.id);
      onToast(
        'success',
        'Direct offer submitted to farmer',
        'Opened your live negotiation thread.'
      );
      setTab('messages');
    } catch (err) {
      onToast(
        'error',
        'Could not send offer',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  return (
    <DashboardFrame
      roleTitle={
        isBulk ? 'Restaurant / Bulk Buyer Dashboard' : 'Retailer Dashboard'
      }
      roleIcon={
        isBulk ? (
          <UtensilsCrossed className="w-3.5 h-3.5" />
        ) : (
          <Store className="w-3.5 h-3.5" />
        )
      }
      activeTab={tab}
      onSelectTab={setTab}
      onNavigate={onNavigate}
      onSignOut={async () => {
        await signOutUser();
        onToast('info', 'Signed out');
        onNavigate('/');
      }}
      onToast={onToast}
      tabs={[
        {
          id: 'overview',
          label: 'Overview',
          icon: isBulk ? (
            <UtensilsCrossed className="w-4 h-4" />
          ) : (
            <Store className="w-4 h-4" />
          ),
        },
        {
          id: 'discover',
          label: 'Live Harvest Lots',
          icon: <Sprout className="w-4 h-4" />,
          badge: market.length,
        },
        {
          id: 'offers',
          label: 'My Offers',
          icon: <Check className="w-4 h-4" />,
          badge: offers.length,
        },
        {
          id: 'orders',
          label: 'Orders',
          icon: <ShoppingBag className="w-4 h-4" />,
          badge: orders.length,
        },
        {
          id: 'messages',
          label: 'Negotiations',
          icon: <MessageSquare className="w-4 h-4" />,
          badge: conversations.length || undefined,
        },
        {
          id: 'assistant',
          label: 'AI Assistant',
          icon: <Sparkles className="w-4 h-4" />,
        },
        {
          id: 'notifications',
          label: 'Alerts',
          icon: <Bell className="w-4 h-4" />,
          badge: notifications.filter((n) => !n.read).length,
        },
        { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
        {
          id: 'subscription',
          label: 'Plan',
          icon: <CheckCircle2 className="w-4 h-4" />,
        },
      ]}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Published Harvest Lots', value: market.length },
              { label: 'Sent Offers', value: offers.length },
              {
                label: 'Order Spend',
                value: formatINR(
                  orders.reduce((sum, ord) => sum + ord.totalAmount, 0)
                ),
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 shadow-sm"
              >
                <p className="text-xs font-semibold text-[#466052]">
                  {kpi.label}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-[#123D2A] text-[#F8FAF5] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold">
                Source directly from verified Indian growers
              </h2>
              <p className="mt-1 text-sm text-white/75">
                Browse live harvest lots, submit direct offers, and lock pickup
                windows.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/marketplace')}
              className="px-5 py-3 rounded-full bg-[#B7E36A] text-[#123D2A] text-sm font-semibold hover:bg-[#c8ed82] cursor-pointer shrink-0"
            >
              Open Full Marketplace
            </button>
          </div>
        </div>
      )}

      {tab === 'discover' && (
        <div className="space-y-5">
          <h2 className="font-display text-xl font-bold text-[#123D2A]">
            Live Harvest Lots ({market.length})
          </h2>

          {offerDraft && (
            <form
              onSubmit={handlePlaceOffer}
              className="rounded-3xl bg-white border border-[#4CAF50]/40 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#123D2A]">
                  Make direct offer for {offerDraft.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setOfferDraft(null)}
                  className="text-xs font-semibold text-[#466052] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  min={1}
                  required
                  value={qtyKg}
                  onChange={(e) => setQtyKg(Number(e.target.value))}
                  placeholder="Quantity (kg)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={pricePerKg}
                  onChange={(e) => setPricePerKg(Number(e.target.value))}
                  placeholder="Offer (₹/kg)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
                <input
                  required
                  value={pickupWindow}
                  onChange={(e) => setPickupWindow(e.target.value)}
                  placeholder="Pickup window"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/14 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] cursor-pointer"
              >
                Submit Offer ({formatINR(qtyKg * pricePerKg)})
              </button>
            </form>
          )}

          <div className="space-y-3">
            {market.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-8 text-sm text-[#466052]">
                No live farmer listings published yet. Check back soon or explore
                the showcase on the homepage.
              </div>
            ) : (
              market.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-[#123D2A]">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#466052] mt-1">
                      {item.grade} · ₹{item.pricePerKg}/kg · {item.quantityTons}{' '}
                      tons · {item.location}, {item.state}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOfferDraft(item);
                      setQtyKg(item.minOrderKg || 250);
                      setPricePerKg(item.pricePerKg);
                    }}
                    className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer shrink-0"
                  >
                    Make Offer
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'offers' && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[#123D2A]">
            My Offers ({offers.length})
          </h2>
          {offers.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#123D2A]/10 p-8 text-sm text-[#466052]">
              You have not placed any offers yet.
            </div>
          ) : (
            offers.map((offer) => (
              <div
                key={offer.id}
                className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-display text-base font-bold text-[#123D2A]">
                    {offer.cropName}
                  </p>
                  <p className="text-xs text-[#466052] mt-1">
                    {offer.quantityKg} kg at ₹{offer.offeredPricePerKg}/kg (
                    {formatINR(offer.totalValue)}) · Status:{' '}
                    <span className="font-semibold capitalize text-[#123D2A]">
                      {offer.status}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const linked = conversations.find(
                        (c) =>
                          c.id === offer.conversationId ||
                          (c.cropListingId === offer.cropListingId &&
                            c.farmerId === offer.farmerId)
                      );
                      setActiveThreadId(linked?.id ?? null);
                      setTab('messages');
                    }}
                    className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#4CAF50]" />
                    <span>Open Chat</span>
                  </button>
                  {offer.status === 'countered' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateOfferStatus(offer, 'accepted', {
                            actorRole: 'retailer',
                          });
                          onToast(
                            'success',
                            'Counteroffer accepted & order confirmed'
                          );
                          await loadAll();
                        }}
                        className="px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer"
                      >
                        Accept Counteroffer
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateOfferStatus(offer, 'rejected', {
                            actorRole: 'retailer',
                          });
                          onToast('info', 'Counteroffer declined');
                        }}
                        className="px-4 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {offer.status === 'pending' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateOfferStatus(offer, 'withdrawn', {
                          actorRole: 'retailer',
                        });
                        onToast('info', 'Offer withdrawn');
                      }}
                      className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] cursor-pointer"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'orders' && (
        <OrderManagementHub
          orders={orders}
          actorProfile={profile}
          actorRole={profile?.role ?? 'retailer'}
          onRefresh={loadAll}
          onToast={onToast}
          title="Order Management & Tracking"
          subtitle="Schedule pickup or delivery, confirm receipt, view transaction history, and leave verified farmer ratings."
        />
      )}

      {tab === 'messages' && (
        <NegotiationHub
          onToast={onToast}
          onOrderCreated={() => void loadAll()}
          onBrowseMarketplace={() => onNavigate('/marketplace')}
          initialConversationId={activeThreadId}
        />
      )}
      {tab === 'assistant' && (
        <AiAssistantHub
          embedded
          defaultTab="recommendations"
          defaultLocation={[profile?.village, profile?.district]
            .filter(Boolean)
            .join(', ')}
          listings={[
            ...market.map(mapLiveToMarketplaceItem),
            ...DEMO_MARKETPLACE_ITEMS,
          ]}
          onSelectListing={(item) => {
            if (item.source === 'live') {
              const found = market.find((m) => m.id === item.id);
              if (found) {
                setOfferDraft(found);
                setQtyKg(found.minOrderKg || 250);
                setPricePerKg(found.pricePerKg);
                setTab('discover');
                return;
              }
            }
            onNavigate('/marketplace');
          }}
        />
      )}
      {tab === 'notifications' && (
        <NotificationsPanel
          items={notifications}
          onMarkRead={async (id) => {
            await markNotificationRead(id);
            await loadAll();
          }}
        />
      )}
      {tab === 'profile' && <ProfilePanel onToast={onToast} />}
      {tab === 'subscription' && (
        <SubscriptionPanel
          subscription={subscription}
          onRefresh={loadAll}
          onToast={onToast}
        />
      )}
    </DashboardFrame>
  );
}

// ---------------------------------------------------------------------------
// 3. ADMIN DASHBOARD
// ---------------------------------------------------------------------------
export function AdminDashboard({
  onNavigate,
  onListingsChanged,
  onToast,
}: SharedDashboardProps) {
  const { signOutUser, profile } = useFirebaseAuth();
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [listings, setListings] = useState<CropListingRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  const loadAll = useCallback(async () => {
    const [u, l, o] = await Promise.allSettled([
      adminListUsers(),
      adminFetchAllCropListings(),
      adminFetchAllOrders(),
    ]);
    if (u.status === 'fulfilled') setUsers(u.value);
    if (l.status === 'fulfilled') setListings(l.value);
    if (o.status === 'fulfilled') setOrders(o.value);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <DashboardFrame
      roleTitle="Admin Dashboard"
      roleIcon={<Shield className="w-3.5 h-3.5" />}
      activeTab={tab}
      onSelectTab={setTab}
      onNavigate={onNavigate}
      onSignOut={async () => {
        await signOutUser();
        onToast('info', 'Signed out');
        onNavigate('/');
      }}
      onToast={onToast}
      tabs={[
        { id: 'overview', label: 'Overview', icon: <Shield className="w-4 h-4" /> },
        {
          id: 'users',
          label: 'Users',
          icon: <Users className="w-4 h-4" />,
          badge: users.length,
        },
        {
          id: 'moderation',
          label: 'Crop Moderation',
          icon: <Package className="w-4 h-4" />,
          badge: listings.length,
        },
        {
          id: 'orders',
          label: 'All Orders',
          icon: <ShoppingBag className="w-4 h-4" />,
          badge: orders.length,
        },
        { id: 'profile', label: 'My Profile', icon: <UserIcon className="w-4 h-4" /> },
      ]}
    >
      {tab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: 'Registered Accounts', value: users.length },
            {
              label: 'Verified Accounts',
              value: users.filter((u) => u.verified).length,
            },
            { label: 'Total Crop Listings', value: listings.length },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 shadow-sm"
            >
              <p className="text-xs font-semibold text-[#466052]">{kpi.label}</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#123D2A] tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[#123D2A]">
            Registered Members ({users.length})
          </h2>
          {users.map((u) => (
            <div
              key={u.uid}
              className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <p className="font-display text-base font-bold text-[#123D2A]">
                  {u.displayName}
                </p>
                <p className="text-xs text-[#466052] mt-0.5">
                  {u.email} · {getRoleLabel(u.role)} ·{' '}
                  {u.verified ? 'Verified' : 'Unverified'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <select
                  value={u.role}
                  onChange={async (e) => {
                    await adminUpdateUser(u.uid, {
                      role: e.target.value as MarketplaceRole,
                    });
                    onToast('success', 'User role updated');
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F8FAF5] border border-[#123D2A]/16 text-xs font-medium"
                >
                  <option value="farmer">Farmer</option>
                  <option value="retailer">Retailer</option>
                  <option value="bulk_buyer">Restaurant / Bulk Buyer</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    await adminUpdateUser(u.uid, { verified: !u.verified });
                    onToast(
                      'success',
                      u.verified ? 'Verification removed' : 'Member verified'
                    );
                    await loadAll();
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    u.verified
                      ? 'border border-[#123D2A]/18 text-[#123D2A]'
                      : 'bg-[#123D2A] text-white'
                  }`}
                >
                  {u.verified ? 'Unverify' : 'Verify'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-[#123D2A]">
            All Marketplace Listings ({listings.length})
          </h2>
          {listings.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <p className="font-display text-base font-bold text-[#123D2A]">
                  {item.name} ({item.status})
                </p>
                <p className="text-xs text-[#466052] mt-0.5">
                  {item.farmerName} · ₹{item.pricePerKg}/kg · {item.quantityTons}{' '}
                  tons · {item.location}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteCropListing(item.id);
                  onToast('info', 'Listing removed');
                  await loadAll();
                  onListingsChanged();
                }}
                className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer shrink-0"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <OrderManagementHub
          orders={orders}
          actorProfile={profile}
          actorRole="admin"
          onRefresh={loadAll}
          onToast={onToast}
          title="Marketplace Orders Oversight"
          subtitle="Monitor active orders, fulfillment schedules, and completed transaction history across Farm2Connect."
        />
      )}

      {tab === 'profile' && <ProfilePanel onToast={onToast} />}
    </DashboardFrame>
  );
}
