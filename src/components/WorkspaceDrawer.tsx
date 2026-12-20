import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  Send,
  Shield,
  Sprout,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CropCategory, QualityGrade } from '../data/farmData';
import {
  activateStarterSubscription,
  adminFetchAllCropListings,
  adminListUsers,
  adminUpdateUser,
  ConversationRecord,
  createCropListing,
  CropListingInput,
  CropListingRecord,
  deleteCropListing,
  fetchConversationsForUser,
  fetchFarmerCropListings,
  fetchMessagesForConversation,
  fetchNotificationsForUser,
  fetchOffersForUser,
  fetchOrdersForUser,
  fetchSubscriptionForUser,
  getDisplayOrderId,
  ListingStatus,
  MarketplaceRole,
  MessageRecord,
  markNotificationRead,
  NotificationRecord,
  OfferRecord,
  OrderRecord,
  seedSampleListingsForFarmer,
  sendMessage,
  SubscriptionRecord,
  updateCropListing,
  updateOfferStatus,
  updateSubscriptionCycle,
  updateUserProfile,
  UserProfile,
} from '../lib/farmFirestore';
import { useFirebaseAuth } from './FirebaseProvider';
import { EASE_EDITORIAL } from './MotionPrimitives';
import { OrderDetailModal } from './orders/OrderDetailModal';
import { OrderTrackingTimeline } from './orders/OrderTrackingTimeline';

type WorkspaceTab =
  | 'profile'
  | 'listings'
  | 'offers'
  | 'messages'
  | 'notifications'
  | 'subscription'
  | 'admin';

interface WorkspaceDrawerProps {
  open: boolean;
  onClose: () => void;
  onListingsChanged: () => void;
}

const EMPTY_FORM: CropListingInput = {
  name: '',
  variety: '',
  category: 'Vegetables',
  grade: 'Grade A+',
  pricePerKg: 28,
  mandiBenchmarkPerKg: 36,
  quantityTons: 5,
  minOrderKg: 200,
  harvestDate: 'Harvested today',
  location: '',
  state: 'Maharashtra',
  moistureOrBrix: '5.2 Brix',
  shelfLifeDays: 10,
  description: '',
  image: '',
  status: 'published',
};

export function WorkspaceDrawer({
  open,
  onClose,
  onListingsChanged,
}: WorkspaceDrawerProps) {
  const { user, profile, isAdmin, refreshProfile, signOutUser } = useFirebaseAuth();
  const [tab, setTab] = useState<WorkspaceTab>('profile');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Profile form state
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pOrg, setPOrg] = useState('');
  const [pLoc, setPLoc] = useState('');
  const [pState, setPState] = useState('');

  // Listings state
  const [myListings, setMyListings] = useState<CropListingRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [listingForm, setListingForm] = useState<CropListingInput>(EMPTY_FORM);

  // Offers, Orders, Conversations, Messages, Notifications, Subscriptions
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draftMsg, setDraftMsg] = useState('');
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);

  // Admin state
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminListings, setAdminListings] = useState<CropListingRecord[]>([]);

  const isFarmerOrAdmin = profile?.role === 'farmer' || isAdmin;

  const flashSuccess = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  useEffect(() => {
    if (profile) {
      setPName(profile.displayName);
      setPPhone(profile.phone ?? '');
      setPOrg(profile.organizationName ?? '');
      setPLoc(profile.location ?? '');
      setPState(profile.state ?? '');
    }
  }, [profile]);

  const loadTabData = useCallback(async () => {
    if (!user || !profile) return;
    setErrorMsg('');
    try {
      if (tab === 'listings' && isFarmerOrAdmin) {
        const rows = isAdmin
          ? await adminFetchAllCropListings()
          : await fetchFarmerCropListings(user.uid);
        setMyListings(rows);
      } else if (tab === 'offers') {
        const [off, ord] = await Promise.all([
          fetchOffersForUser(user.uid, profile.role),
          fetchOrdersForUser(user.uid, profile.role),
        ]);
        setOffers(off);
        setOrders(ord);
      } else if (tab === 'messages') {
        const convs = await fetchConversationsForUser(user.uid);
        setConversations(convs);
        if (convs.length > 0 && !activeConv) {
          setActiveConv(convs[0]);
        }
      } else if (tab === 'notifications') {
        const rows = await fetchNotificationsForUser(user.uid);
        setNotifications(rows);
      } else if (tab === 'subscription') {
        const sub = await fetchSubscriptionForUser(user.uid);
        setSubscription(sub);
      } else if (tab === 'admin' && isAdmin) {
        const [u, l] = await Promise.all([
          adminListUsers(),
          adminFetchAllCropListings(),
        ]);
        setAdminUsers(u);
        setAdminListings(l);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load data.');
    }
  }, [user, profile, tab, isFarmerOrAdmin, isAdmin, activeConv]);

  useEffect(() => {
    if (open && user && profile) {
      void loadTabData();
    }
  }, [open, user, profile, tab, loadTabData]);

  useEffect(() => {
    if (!open || tab !== 'messages' || !activeConv || !user) return;
    void fetchMessagesForConversation(activeConv.id, user.uid)
      .then(setMessages)
      .catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load messages.')
      );
  }, [open, tab, activeConv, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: pName,
        phone: pPhone,
        organizationName: pOrg,
        location: pLoc,
        state: pState,
      });
      await refreshProfile();
      flashSuccess('Profile updated in Firestore.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (listingForm.description.trim().length < 10) {
      setErrorMsg('Please write at least 10 characters in the description.');
      return;
    }
    setBusy(true);
    try {
      if (editingId) {
        await updateCropListing(editingId, listingForm);
        flashSuccess('Crop listing updated.');
      } else {
        await createCropListing(profile, listingForm);
        flashSuccess('New crop listing published to Firestore.');
      }
      setFormOpen(false);
      setEditingId(null);
      setListingForm(EMPTY_FORM);
      await loadTabData();
      onListingsChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save listing.');
    } finally {
      setBusy(false);
    }
  };

  const handleEditListing = (item: CropListingRecord) => {
    setEditingId(item.id);
    setListingForm({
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
  };

  const handleDeleteListing = async (id: string) => {
    setBusy(true);
    try {
      await deleteCropListing(id);
      flashSuccess('Listing deleted permanently.');
      await loadTabData();
      onListingsChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSamples = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const count = await seedSampleListingsForFarmer(profile);
      flashSuccess(`Published ${count} starter harvest lots to Firestore.`);
      await loadTabData();
      onListingsChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to seed lots.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !user || !draftMsg.trim()) return;
    setBusy(true);
    try {
      await sendMessage(activeConv, user.uid, draftMsg);
      setDraftMsg('');
      const next = await fetchMessagesForConversation(activeConv.id, user.uid);
      setMessages(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: WorkspaceTab; label: string; icon: typeof User }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    ...(isFarmerOrAdmin
      ? [{ id: 'listings' as WorkspaceTab, label: 'My Crops', icon: Sprout }]
      : []),
    { id: 'offers', label: 'Offers', icon: Package },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'notifications', label: 'Alerts', icon: Bell },
    { id: 'subscription', label: 'Plan', icon: CheckCircle2 },
    ...(isAdmin ? [{ id: 'admin' as WorkspaceTab, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <AnimatePresence>
      {open && user && profile && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Farm2Connect account workspace"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B261A]/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.34, ease: EASE_EDITORIAL }}
            className="relative z-10 w-full max-w-2xl bg-[#F8FAF5] text-[#123D2A] h-full flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="bg-[#123D2A] text-white px-6 py-5 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#B7E36A] capitalize">
                  {profile.role} account {isAdmin ? '· Administrator' : ''}
                </p>
                <h2 className="font-display text-xl font-bold truncate">
                  {profile.displayName}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await signOutUser();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close workspace"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="bg-white border-b border-[#123D2A]/10 px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#123D2A] text-[#F8FAF5]'
                        : 'text-[#466052] hover:bg-[#EFF4E9]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Status Banners */}
            {(statusMsg || errorMsg) && (
              <div className="px-6 pt-4 shrink-0">
                {statusMsg && (
                  <p className="rounded-xl bg-[#E5F5C2] text-[#123D2A] px-4 py-2.5 text-xs font-semibold">
                    {statusMsg}
                  </p>
                )}
                {errorMsg && (
                  <p className="rounded-xl bg-red-50 text-red-800 border border-red-200 px-4 py-2.5 text-xs font-medium break-words">
                    {errorMsg}
                  </p>
                )}
              </div>
            )}

            {/* Content Scroll Area */}
            <div className="p-6 flex-1 overflow-y-auto clean-scroll space-y-5">
              {/* TAB: PROFILE */}
              {tab === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-5 space-y-4">
                    <div className="flex items-center justify-between text-xs text-[#466052] pb-3 border-b border-[#123D2A]/8">
                      <span>{profile.email}</span>
                      <span className="font-mono capitalize text-[#123D2A] font-semibold">
                        Role: {profile.role}
                        {profile.verified ? ' · Verified' : ''}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#466052] mb-1">
                        Display name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#466052] mb-1">
                        {profile.role === 'farmer' ? 'Farm / FPO name' : 'Business name'}
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={pOrg}
                        onChange={(e) => setPOrg(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#466052] mb-1">
                          District / City
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={pLoc}
                          onChange={(e) => setPLoc(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#466052] mb-1">
                          State
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={pState}
                          onChange={(e) => setPState(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#466052] mb-1">
                        Private phone number
                      </label>
                      <input
                        type="tel"
                        maxLength={24}
                        value={pPhone}
                        onChange={(e) => setPPhone(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Save Profile</span>
                    </button>
                  </div>
                </form>
              )}

              {/* TAB: CROP LISTINGS CRUD */}
              {tab === 'listings' && isFarmerOrAdmin && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold">
                        {isAdmin ? 'All Crop Listings' : 'Your Crop Listings'}
                      </h3>
                      <p className="text-xs text-[#466052]">
                        Saved permanently to Cloud Firestore.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {myListings.length === 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleSeedSamples}
                          className="px-4 py-2 rounded-full border border-[#123D2A]/20 text-xs font-semibold text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
                        >
                          Publish 4 Sample Lots
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setListingForm({
                            ...EMPTY_FORM,
                            location: profile.location || 'Nashik',
                            state: profile.state || 'Maharashtra',
                          });
                          setFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Listing</span>
                      </button>
                    </div>
                  </div>

                  {formOpen && (
                    <form
                      onSubmit={handleSaveListing}
                      className="rounded-2xl bg-white border border-[#123D2A]/12 p-5 space-y-3.5"
                    >
                      <h4 className="font-display text-base font-bold">
                        {editingId ? 'Edit Crop Listing' : 'Create Crop Listing'}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          maxLength={80}
                          placeholder="Crop name (e.g. Heirloom Tomatoes)"
                          value={listingForm.name}
                          onChange={(e) =>
                            setListingForm((p) => ({ ...p, name: e.target.value }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        />
                        <input
                          required
                          maxLength={80}
                          placeholder="Variety (e.g. Abhinav)"
                          value={listingForm.variety}
                          onChange={(e) =>
                            setListingForm((p) => ({ ...p, variety: e.target.value }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        />
                        <select
                          value={listingForm.category}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              category: e.target.value as CropCategory,
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        >
                          <option value="Vegetables">Vegetables</option>
                          <option value="Grains">Grains</option>
                          <option value="Fruits">Fruits</option>
                          <option value="Spices">Spices</option>
                        </select>
                        <select
                          value={listingForm.grade}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              grade: e.target.value as QualityGrade,
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        >
                          <option value="Grade A+">Grade A+</option>
                          <option value="Grade A">Grade A</option>
                          <option value="Grade B+">Grade B+</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="Direct price (₹/kg)"
                          value={listingForm.pricePerKg}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              pricePerKg: Number(e.target.value),
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="Mandi avg. (₹/kg)"
                          value={listingForm.mandiBenchmarkPerKg}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              mandiBenchmarkPerKg: Number(e.target.value),
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm font-mono"
                        />
                        <input
                          type="number"
                          step="0.1"
                          min={0.1}
                          required
                          placeholder="Quantity (tons)"
                          value={listingForm.quantityTons}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              quantityTons: Number(e.target.value),
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="Min order (kg)"
                          value={listingForm.minOrderKg}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              minOrderKg: Number(e.target.value),
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm font-mono"
                        />
                        <input
                          required
                          maxLength={100}
                          placeholder="Location / District"
                          value={listingForm.location}
                          onChange={(e) =>
                            setListingForm((p) => ({ ...p, location: e.target.value }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        />
                        <input
                          required
                          maxLength={60}
                          placeholder="State"
                          value={listingForm.state}
                          onChange={(e) =>
                            setListingForm((p) => ({ ...p, state: e.target.value }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        />
                        <input
                          required
                          maxLength={60}
                          placeholder="Quality spec (e.g. 5.4 Brix)"
                          value={listingForm.moistureOrBrix}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              moistureOrBrix: e.target.value,
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        />
                        <select
                          value={listingForm.status}
                          onChange={(e) =>
                            setListingForm((p) => ({
                              ...p,
                              status: e.target.value as ListingStatus,
                            }))
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                        >
                          <option value="published">Published</option>
                          <option value="draft">Draft</option>
                          <option value="paused">Paused</option>
                          <option value="sold">Sold</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        required
                        maxLength={1000}
                        placeholder="Describe harvest freshness, packing, and grading..."
                        value={listingForm.description}
                        onChange={(e) =>
                          setListingForm((p) => ({ ...p, description: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                      />
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-5 py-2 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer"
                        >
                          {editingId ? 'Save Changes' : 'Publish Listing'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormOpen(false);
                            setEditingId(null);
                          }}
                          className="px-4 py-2 rounded-full border border-[#123D2A]/15 text-xs font-medium text-[#466052] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {myListings.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-8 text-center text-sm text-[#466052]">
                      No saved crop listings yet. Create your first harvest lot or
                      publish the 4 sample lots to test live persistence.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {myListings.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-xs text-[#466052]">
                              {item.category} · {item.grade} ·{' '}
                              <span className="capitalize font-semibold text-[#123D2A]">
                                {item.status}
                              </span>
                            </p>
                            <h4 className="font-display font-bold text-base text-[#123D2A] truncate">
                              {item.name} — ₹{item.pricePerKg}/kg
                            </h4>
                            <p className="text-xs text-[#466052]">
                              {item.quantityTons} tons · {item.location}, {item.state}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditListing(item)}
                              aria-label={`Edit ${item.name}`}
                              className="p-2 rounded-full border border-[#123D2A]/15 hover:bg-[#EFF4E9] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4 text-[#123D2A]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteListing(item.id)}
                              aria-label={`Delete ${item.name}`}
                              className="p-2 rounded-full border border-red-200 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 text-red-700" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: OFFERS & ORDERS */}
              {tab === 'offers' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-lg font-bold mb-3">
                      Direct Offers ({offers.length})
                    </h3>
                    {offers.length === 0 ? (
                      <p className="text-sm text-[#466052] rounded-2xl bg-white border border-[#123D2A]/10 p-6">
                        No offers yet. Buyers can send direct offers from any live
                        crop listing on the marketplace.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {offers.map((off) => (
                          <div
                            key={off.id}
                            className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 space-y-2.5"
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="font-display font-bold text-base">
                                {off.cropName}
                              </p>
                              <span className="font-mono text-xs font-semibold capitalize text-[#4CAF50]">
                                {off.status}
                              </span>
                            </div>
                            <p className="text-xs text-[#466052]">
                              {off.quantityKg.toLocaleString('en-IN')} kg @ ₹
                              {off.offeredPricePerKg}/kg · Total ₹
                              {off.totalValue.toLocaleString('en-IN')} ·{' '}
                              {off.pickupWindow}
                            </p>
                            {!['accepted', 'rejected', 'withdrawn'].includes(
                              off.status
                            ) && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {profile.role === 'farmer' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await updateOfferStatus(off, 'accepted');
                                        flashSuccess('Offer accepted and order created.');
                                        await loadTabData();
                                      }}
                                      className="px-3.5 py-1.5 rounded-full bg-[#123D2A] text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Accept & Create Order
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await updateOfferStatus(off, 'rejected');
                                        flashSuccess('Offer rejected.');
                                        await loadTabData();
                                      }}
                                      className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 text-xs font-medium cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                  </>
                                )}
                                {profile.role === 'retailer' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await updateOfferStatus(off, 'withdrawn');
                                      flashSuccess('Offer withdrawn.');
                                      await loadTabData();
                                    }}
                                    className="px-3.5 py-1.5 rounded-full border border-[#123D2A]/15 text-xs font-medium cursor-pointer"
                                  >
                                    Withdraw
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold mb-3">
                      Confirmed Orders ({orders.length})
                    </h3>
                    {orders.length === 0 ? (
                      <p className="text-sm text-[#466052] rounded-2xl bg-white border border-[#123D2A]/10 p-6">
                        Accepted offers automatically become tracked orders here.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {orders.map((ord) => (
                          <div
                            key={ord.id}
                            className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="font-mono text-[10px] font-bold text-[#466052]">
                                  {getDisplayOrderId(ord)}
                                </span>
                                <p className="font-display font-bold text-sm text-[#123D2A]">
                                  {ord.cropName} · ₹
                                  {ord.totalAmount.toLocaleString('en-IN')}
                                </p>
                                <p className="text-xs text-[#466052] capitalize">
                                  {(ord.quantityKg / 100).toFixed(2)} qtl · Status: {ord.status}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(ord)}
                                className="px-3.5 py-1.5 rounded-full bg-[#123D2A] text-white text-xs font-semibold hover:bg-[#1B4E37] cursor-pointer shrink-0"
                              >
                                Manage Order
                              </button>
                            </div>
                            <OrderTrackingTimeline order={ord} compact />
                          </div>
                        ))}
                      </div>
                    )}
                    <OrderDetailModal
                      order={selectedOrder}
                      actorProfile={profile}
                      actorRole={profile.role}
                      onClose={() => setSelectedOrder(null)}
                      onUpdated={() => void loadTabData()}
                      onToast={(type, msg) => {
                        if (type === 'error') setErrorMsg(msg);
                        else flashSuccess(msg);
                      }}
                    />
                  </div>
                </div>
              )}

              {/* TAB: MESSAGES */}
              {tab === 'messages' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#466052]">
                    Encrypted by Firestore rules: only authorized participants in
                    a conversation can view or send messages.
                  </p>
                  {conversations.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 text-sm text-[#466052]">
                      No direct conversations yet. Start a negotiation on any live
                      crop listing to open a thread.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      <div className="flex flex-wrap gap-2">
                        {conversations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setActiveConv(c)}
                            className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                              activeConv?.id === c.id
                                ? 'bg-[#123D2A] text-white'
                                : 'bg-white border border-[#123D2A]/12 text-[#123D2A]'
                            }`}
                          >
                            {c.cropName || 'Negotiation thread'}
                          </button>
                        ))}
                      </div>
                      {activeConv && (
                        <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 flex flex-col gap-3">
                          <div className="max-h-64 overflow-y-auto space-y-2.5 clean-scroll pr-1">
                            {messages.length === 0 ? (
                              <p className="text-xs text-[#466052]">
                                No messages in this thread yet.
                              </p>
                            ) : (
                              messages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                                    m.senderId === user.uid
                                      ? 'ml-auto bg-[#123D2A] text-white'
                                      : 'bg-[#EFF4E9] text-[#123D2A]'
                                  }`}
                                >
                                  {m.text}
                                </div>
                              ))
                            )}
                          </div>
                          <form onSubmit={handleSendMessage} className="flex gap-2">
                            <input
                              type="text"
                              maxLength={2000}
                              value={draftMsg}
                              onChange={(e) => setDraftMsg(e.target.value)}
                              placeholder="Type a direct message..."
                              className="flex-1 px-4 py-2 rounded-full bg-[#F8FAF5] border border-[#123D2A]/15 text-sm"
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              aria-label="Send message"
                              className="w-10 h-10 rounded-full bg-[#123D2A] text-[#B7E36A] flex items-center justify-center cursor-pointer"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: NOTIFICATIONS */}
              {tab === 'notifications' && (
                <div className="space-y-3">
                  {notifications.length === 0 ? (
                    <p className="text-sm text-[#466052] rounded-2xl bg-white border border-[#123D2A]/10 p-6">
                      You are all caught up.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#123D2A]">
                            {n.title}
                          </p>
                          <p className="text-xs text-[#466052] mt-1">{n.body}</p>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              await markNotificationRead(n.id);
                              await loadTabData();
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4CAF50] shrink-0 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark read</span>
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB: SUBSCRIPTION */}
              {tab === 'subscription' && (
                <div className="rounded-2xl bg-white border border-[#123D2A]/10 p-6 space-y-4">
                  <h3 className="font-display text-xl font-bold">
                    Farm2Connect Membership
                  </h3>
                  {!subscription ? (
                    <>
                      <p className="text-sm text-[#466052]">
                        Activate your free Starter plan to track direct listings
                        and offers permanently.
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          await activateStarterSubscription(user.uid, 'monthly');
                          flashSuccess('Starter plan activated.');
                          await loadTabData();
                        }}
                        className="px-5 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold cursor-pointer"
                      >
                        Activate Starter Plan
                      </button>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="text-sm">
                        <p>
                          Current plan:{' '}
                          <span className="font-semibold capitalize">
                            {subscription.plan}
                          </span>
                        </p>
                        <p className="text-[#466052] text-xs mt-1 capitalize">
                          Status: {subscription.status} · Billing:{' '}
                          {subscription.billingCycle}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSubscriptionCycle(
                              subscription.id,
                              subscription.billingCycle === 'monthly'
                                ? 'annual'
                                : 'monthly',
                              'active'
                            );
                            flashSuccess('Billing cycle updated.');
                            await loadTabData();
                          }}
                          className="px-4 py-2 rounded-full border border-[#123D2A]/18 text-xs font-semibold cursor-pointer"
                        >
                          Switch to{' '}
                          {subscription.billingCycle === 'monthly'
                            ? 'Annual'
                            : 'Monthly'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: ADMIN */}
              {tab === 'admin' && isAdmin && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-lg font-bold mb-3">
                      Registered Users ({adminUsers.length})
                    </h3>
                    <div className="space-y-2.5">
                      {adminUsers.map((u) => (
                        <div
                          key={u.uid}
                          className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#123D2A]">
                              {u.displayName}{' '}
                              <span className="text-xs font-normal text-[#466052]">
                                ({u.email})
                              </span>
                            </p>
                            <p className="text-xs text-[#466052] capitalize">
                              Role: {u.role} · {u.verified ? 'Verified' : 'Unverified'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await adminUpdateUser(u.uid, {
                                  verified: !u.verified,
                                });
                                flashSuccess('User verification updated.');
                                await loadTabData();
                              }}
                              className="px-3 py-1.5 rounded-full bg-[#EFF4E9] text-xs font-semibold text-[#123D2A] cursor-pointer"
                            >
                              {u.verified ? 'Unverify' : 'Verify'}
                            </button>
                            <select
                              value={u.role}
                              onChange={async (e) => {
                                await adminUpdateUser(u.uid, {
                                  role: e.target.value as MarketplaceRole,
                                });
                                flashSuccess('User role updated.');
                                await loadTabData();
                              }}
                              className="px-2.5 py-1.5 rounded-full border border-[#123D2A]/15 text-xs"
                            >
                              <option value="farmer">Farmer</option>
                              <option value="retailer">Retailer</option>
                              <option value="bulk_buyer">Restaurant / Bulk Buyer</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold mb-3">
                      All Marketplace Listings ({adminListings.length})
                    </h3>
                    <div className="space-y-2.5">
                      {adminListings.map((l) => (
                        <div
                          key={l.id}
                          className="rounded-2xl bg-white border border-[#123D2A]/10 p-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold">{l.name}</p>
                            <p className="text-xs text-[#466052]">
                              {l.farmerName} · ₹{l.pricePerKg}/kg · {l.status}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(l.id)}
                            className="p-2 rounded-full border border-red-200 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 text-red-700" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
