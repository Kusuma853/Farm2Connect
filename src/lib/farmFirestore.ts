import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CROP_LISTINGS,
  CropCategory,
  CropListing,
  QualityGrade,
} from '../data/farmData';
import { db, handleFirestoreError, OperationType } from './firebase';

export type MarketplaceRole = 'farmer' | 'retailer' | 'bulk_buyer';
export type ListingStatus = 'published' | 'draft' | 'paused' | 'sold';
export type OfferStatus =
  | 'pending'
  | 'countered'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';
export type OrderStatus =
  | 'confirmed'
  | 'scheduled'
  | 'dispatched'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export type FulfillmentType = 'pickup' | 'delivery';

export function getRoleLabel(role: MarketplaceRole): string {
  if (role === 'farmer') return 'Farmer';
  if (role === 'bulk_buyer') return 'Restaurant / Bulk Buyer';
  return 'Retailer';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: MarketplaceRole;
  organizationName?: string;
  village?: string;
  district?: string;
  location?: string;
  state?: string;
  photoURL?: string;
  verified?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CropListingRecord extends CropListing {
  farmerId: string;
  pricePerQuintal: number;
  quantityQuintals: number;
  village?: string;
  district?: string;
  status: ListingStatus;
  isLive: true;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CropListingInput {
  name: string;
  variety: string;
  category: CropCategory;
  grade: QualityGrade;
  pricePerKg: number;
  pricePerQuintal?: number;
  mandiBenchmarkPerKg: number;
  quantityTons: number;
  quantityQuintals?: number;
  minOrderKg: number;
  harvestDate: string;
  village?: string;
  district?: string;
  location: string;
  state: string;
  distanceKm?: number;
  moistureOrBrix: string;
  shelfLifeDays: number;
  description: string;
  image?: string;
  status: ListingStatus;
}

export interface OfferRecord {
  id: string;
  cropListingId: string;
  cropName: string;
  farmerId: string;
  retailerId: string;
  retailerName: string;
  quantityKg: number;
  offeredPricePerKg: number;
  askingPricePerKg?: number;
  totalValue: number;
  lastActionBy?: 'farmer' | 'retailer';
  conversationId?: string;
  pickupWindow: string;
  note?: string;
  status: OfferStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConversationRecord {
  id: string;
  farmerId: string;
  retailerId: string;
  participantIds: string[];
  cropListingId: string;
  cropName?: string;
  lastMessageText?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  participantIds: string[];
  text: string;
  pending?: boolean;
  createdAt?: Timestamp;
}

export interface OrderRecord {
  id: string;
  orderNumber?: string;
  offerId: string;
  cropListingId: string;
  cropName: string;
  farmerId: string;
  farmerName?: string;
  farmerLocation?: string;
  retailerId: string;
  retailerName?: string;
  retailerLocation?: string;
  quantityKg: number;
  agreedPricePerKg: number;
  totalAmount: number;
  pickupWindow?: string;
  fulfillmentType?: FulfillmentType;
  scheduledDate?: string;
  scheduledTimeSlot?: string;
  fulfillmentAddress?: string;
  transporterName?: string;
  vehicleNumber?: string;
  fulfillmentNotes?: string;
  farmerReviewed?: boolean;
  retailerReviewed?: boolean;
  scheduledAt?: Timestamp;
  dispatchedAt?: Timestamp;
  deliveredAt?: Timestamp;
  completedAt?: Timestamp;
  cancelledAt?: Timestamp;
  status: OrderStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderScheduleInput {
  fulfillmentType: FulfillmentType;
  scheduledDate: string;
  scheduledTimeSlot: string;
  fulfillmentAddress: string;
  transporterName?: string;
  vehicleNumber?: string;
  fulfillmentNotes?: string;
}

export interface ReviewRecord {
  id: string;
  orderId: string;
  cropListingId: string;
  reviewerId: string;
  reviewerName?: string;
  reviewerRole?: MarketplaceRole;
  revieweeId: string;
  cropName?: string;
  rating: number;
  comment: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function generateOrderNumber(seed?: string): string {
  const year = new Date().getFullYear();
  const raw = (seed || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`)
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-6)
    .padStart(6, '0');
  return `F2C-${year}-${raw}`;
}

export function getDisplayOrderId(order: OrderRecord): string {
  return order.orderNumber || generateOrderNumber(order.id);
}

/**
 * Mirrors firestore.rules state machine validation on the client so
 * unauthorized or out-of-order transitions are prevented before hitting the wire.
 */
export function getAllowedNextStatuses(
  order: OrderRecord,
  actorRole: 'farmer' | 'retailer' | 'bulk_buyer' | 'admin'
): OrderStatus[] {
  if (order.status === 'completed' || order.status === 'cancelled') return [];
  if (actorRole === 'admin') {
    const all: OrderStatus[] = ['confirmed', 'scheduled', 'dispatched', 'delivered', 'completed', 'cancelled'];
    return all.filter((s) => s !== order.status);
  }
  const isFarmer = actorRole === 'farmer';
  if (isFarmer) {
    if (order.status === 'confirmed') return ['scheduled', 'dispatched', 'cancelled'];
    if (order.status === 'scheduled') return ['scheduled', 'dispatched', 'cancelled'];
    return [];
  }
  // Retailer / bulk buyer
  if (order.status === 'confirmed') return ['scheduled', 'cancelled'];
  if (order.status === 'scheduled') return ['scheduled', 'delivered', 'completed', 'cancelled'];
  if (order.status === 'dispatched') return ['delivered', 'completed'];
  if (order.status === 'delivered') return ['completed'];
  return [];
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'offer' | 'message' | 'order' | 'listing' | 'system';
  read: boolean;
  linkId?: string;
  createdAt?: Timestamp;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  plan: 'starter' | 'growth' | 'enterprise';
  status: 'active' | 'trialing' | 'cancelled';
  billingCycle: 'monthly' | 'annual';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const clampStr = (val: string, max: number) => val.trim().slice(0, max);

// ---------------------------------------------------------------------------
// 1. USERS
// ---------------------------------------------------------------------------
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkAdminDoc(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createUserProfile(input: {
  uid: string;
  displayName: string;
  email: string;
  role: MarketplaceRole;
  phone?: string;
  organizationName?: string;
  village?: string;
  district?: string;
  location?: string;
  state?: string;
  photoURL?: string;
}): Promise<void> {
  const path = `users/${input.uid}`;
  const locationSummary =
    input.location?.trim() ||
    [input.village?.trim(), input.district?.trim()].filter(Boolean).join(', ');
  const payload: Record<string, unknown> = {
    uid: input.uid,
    displayName: clampStr(input.displayName || 'Farm2Connect Member', 80),
    email: clampStr(input.email, 160),
    role: input.role,
    phone: clampStr(input.phone ?? '', 24),
    organizationName: clampStr(input.organizationName ?? '', 100),
    village: clampStr(input.village ?? '', 80),
    district: clampStr(input.district ?? '', 80),
    location: clampStr(locationSummary, 100),
    state: clampStr(input.state ?? '', 60),
    photoURL: clampStr(input.photoURL ?? '', 500),
    verified: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', input.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    phone: string;
    organizationName: string;
    village?: string;
    district?: string;
    location: string;
    state: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const locationSummary =
    updates.location.trim() ||
    [updates.village?.trim(), updates.district?.trim()]
      .filter(Boolean)
      .join(', ');
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, 80),
      phone: clampStr(updates.phone, 24),
      organizationName: clampStr(updates.organizationName, 100),
      village: clampStr(updates.village ?? '', 80),
      district: clampStr(updates.district ?? '', 80),
      location: clampStr(locationSummary, 100),
      state: clampStr(updates.state, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminListUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUser(
  uid: string,
  patch: { verified?: boolean; role?: MarketplaceRole }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// 2. CROP LISTINGS
// ---------------------------------------------------------------------------
function mapListingDoc(id: string, data: Record<string, unknown>): CropListingRecord {
  const pricePerKg = Number(data.pricePerKg ?? 0);
  const quantityTons = Number(data.quantityTons ?? 0);
  const pricePerQuintal =
    data.pricePerQuintal !== undefined && Number(data.pricePerQuintal) > 0
      ? Number(data.pricePerQuintal)
      : Math.round(pricePerKg * 100);
  const quantityQuintals =
    data.quantityQuintals !== undefined && Number(data.quantityQuintals) > 0
      ? Number(data.quantityQuintals)
      : Math.round(quantityTons * 10 * 100) / 100;
  return {
    id,
    farmerId: String(data.farmerId ?? ''),
    farmerName: String(data.farmerName ?? ''),
    farmName: String(data.farmName ?? ''),
    name: String(data.name ?? ''),
    variety: String(data.variety ?? ''),
    category: (data.category as CropCategory) ?? 'Vegetables',
    grade: (data.grade as QualityGrade) ?? 'A',
    pricePerKg,
    pricePerQuintal,
    mandiBenchmarkPerKg: Number(data.mandiBenchmarkPerKg ?? 0),
    unit: 'kg',
    quantityTons,
    quantityQuintals,
    minOrderKg: Number(data.minOrderKg ?? 100),
    harvestDate: String(data.harvestDate ?? ''),
    village: data.village ? String(data.village) : undefined,
    district: data.district ? String(data.district) : undefined,
    location: String(data.location ?? ''),
    state: String(data.state ?? ''),
    distanceKm: Number(data.distanceKm ?? 150),
    moistureOrBrix: String(data.moistureOrBrix ?? ''),
    shelfLifeDays: Number(data.shelfLifeDays ?? 14),
    description: String(data.description ?? ''),
    image: data.image ? String(data.image) : undefined,
    status: (data.status as ListingStatus) ?? 'published',
    isLive: true,
    createdAt: data.createdAt as Timestamp | undefined,
    updatedAt: data.updatedAt as Timestamp | undefined,
  };
}

export async function fetchPublishedCropListings(): Promise<CropListingRecord[]> {
  const path = 'cropListings';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListingDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFarmerCropListings(
  farmerId: string
): Promise<CropListingRecord[]> {
  const path = 'cropListings';
  try {
    const q = query(
      collection(db, path),
      where('farmerId', '==', farmerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListingDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchAllCropListings(): Promise<CropListingRecord[]> {
  const path = 'cropListings';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListingDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCropListing(
  farmer: UserProfile,
  input: CropListingInput
): Promise<string> {
  const path = 'cropListings';
  const quantityQuintals =
    input.quantityQuintals && input.quantityQuintals > 0
      ? Number(input.quantityQuintals)
      : Math.max(0.1, Number(input.quantityTons)) * 10;
  const pricePerQuintal =
    input.pricePerQuintal && input.pricePerQuintal > 0
      ? Number(input.pricePerQuintal)
      : Math.max(1, Number(input.pricePerKg)) * 100;
  const pricePerKg = Math.max(
    1,
    Math.round((pricePerQuintal / 100) * 100) / 100
  );
  const quantityTons = Math.max(
    0.01,
    Math.round((quantityQuintals / 10) * 1000) / 1000
  );
  const locationSummary =
    clampStr(input.location, 100) ||
    [input.village?.trim(), input.district?.trim()].filter(Boolean).join(', ') ||
    'India';

  const payload = {
    farmerId: farmer.uid,
    farmerName: clampStr(farmer.displayName || 'Farm2Connect Grower', 80),
    farmName: clampStr(farmer.organizationName || `${farmer.displayName} Farms`, 100),
    name: clampStr(input.name, 80),
    variety: clampStr(input.variety || `${input.name} Standard`, 80),
    category: input.category,
    grade: input.grade,
    pricePerKg,
    pricePerQuintal,
    mandiBenchmarkPerKg: Math.max(1, Number(input.mandiBenchmarkPerKg || Math.round(pricePerKg * 1.24))),
    quantityTons,
    quantityQuintals,
    minOrderKg: Math.max(1, Number(input.minOrderKg || 100)),
    harvestDate: clampStr(input.harvestDate, 60),
    village: clampStr(input.village ?? '', 80),
    district: clampStr(input.district ?? '', 80),
    location: locationSummary,
    state: clampStr(input.state || 'Maharashtra', 60),
    distanceKm: Math.max(0, Math.min(5000, Number(input.distanceKm ?? 120))),
    moistureOrBrix: clampStr(input.moistureOrBrix || 'Field-graded lot', 60),
    shelfLifeDays: Math.max(1, Math.min(3650, Number(input.shelfLifeDays || 14))),
    description: clampStr(input.description, 1000),
    image: clampStr(input.image ?? '', 1500),
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCropListing(
  listingId: string,
  input: Partial<CropListingInput>
): Promise<void> {
  const path = `cropListings/${listingId}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (input.name !== undefined) patch.name = clampStr(input.name, 80);
  if (input.variety !== undefined) patch.variety = clampStr(input.variety, 80);
  if (input.category !== undefined) patch.category = input.category;
  if (input.grade !== undefined) patch.grade = input.grade;
  if (input.pricePerQuintal !== undefined) {
    const qPrice = Math.max(1, Number(input.pricePerQuintal));
    patch.pricePerQuintal = qPrice;
    patch.pricePerKg = Math.max(1, Math.round((qPrice / 100) * 100) / 100);
  } else if (input.pricePerKg !== undefined) {
    const kgPrice = Math.max(1, Number(input.pricePerKg));
    patch.pricePerKg = kgPrice;
    patch.pricePerQuintal = Math.round(kgPrice * 100);
  }
  if (input.mandiBenchmarkPerKg !== undefined)
    patch.mandiBenchmarkPerKg = Math.max(1, Number(input.mandiBenchmarkPerKg));
  if (input.quantityQuintals !== undefined) {
    const qQty = Math.max(0.1, Number(input.quantityQuintals));
    patch.quantityQuintals = qQty;
    patch.quantityTons = Math.max(0.01, Math.round((qQty / 10) * 1000) / 1000);
  } else if (input.quantityTons !== undefined) {
    const tQty = Math.max(0.1, Number(input.quantityTons));
    patch.quantityTons = tQty;
    patch.quantityQuintals = Math.round(tQty * 10 * 100) / 100;
  }
  if (input.minOrderKg !== undefined)
    patch.minOrderKg = Math.max(1, Number(input.minOrderKg));
  if (input.harvestDate !== undefined)
    patch.harvestDate = clampStr(input.harvestDate, 60);
  if (input.village !== undefined)
    patch.village = clampStr(input.village, 80);
  if (input.district !== undefined)
    patch.district = clampStr(input.district, 80);
  if (input.location !== undefined)
    patch.location = clampStr(input.location, 100);
  if (input.state !== undefined) patch.state = clampStr(input.state, 60);
  if (input.moistureOrBrix !== undefined)
    patch.moistureOrBrix = clampStr(input.moistureOrBrix, 60);
  if (input.shelfLifeDays !== undefined)
    patch.shelfLifeDays = Math.max(1, Number(input.shelfLifeDays));
  if (input.description !== undefined)
    patch.description = clampStr(input.description, 1000);
  if (input.image !== undefined) patch.image = clampStr(input.image, 1500);
  if (input.status !== undefined) patch.status = input.status;

  try {
    await updateDoc(doc(db, 'cropListings', listingId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCropListing(listingId: string): Promise<void> {
  const path = `cropListings/${listingId}`;
  try {
    await deleteDoc(doc(db, 'cropListings', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicitly triggered by an authenticated Farmer or Admin to seed 4 curated
 * starter harvest lots into Firestore (never runs automatically on mount).
 */
export async function seedSampleListingsForFarmer(
  farmer: UserProfile
): Promise<number> {
  const items = CROP_LISTINGS.slice(0, 4);
  for (const item of items) {
    await createCropListing(farmer, {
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
      status: 'published',
    });
  }
  return items.length;
}

// ---------------------------------------------------------------------------
// 3. CONVERSATIONS & 4. MESSAGES
// ---------------------------------------------------------------------------
export async function fetchConversationsForUser(
  uid: string
): Promise<ConversationRecord[]> {
  const path = 'conversations';
  try {
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConversationRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getOrCreateConversation(input: {
  farmerId: string;
  retailerId: string;
  cropListingId: string;
  cropName: string;
}): Promise<ConversationRecord> {
  const path = 'conversations';
  const existing = await fetchConversationsForUser(input.retailerId);
  const match = existing.find(
    (c) =>
      c.cropListingId === input.cropListingId &&
      c.farmerId === input.farmerId &&
      c.retailerId === input.retailerId
  );
  if (match) return match;

  try {
    const payload = {
      farmerId: input.farmerId,
      retailerId: input.retailerId,
      participantIds: [input.farmerId, input.retailerId],
      cropListingId: input.cropListingId,
      cropName: clampStr(input.cropName, 80),
      lastMessageText: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, path), payload);
    return {
      id: ref.id,
      farmerId: input.farmerId,
      retailerId: input.retailerId,
      participantIds: [input.farmerId, input.retailerId],
      cropListingId: input.cropListingId,
      cropName: input.cropName,
      lastMessageText: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMessagesForConversation(
  conversationId: string,
  uid: string
): Promise<MessageRecord[]> {
  const path = 'messages';
  try {
    const q = query(
      collection(db, path),
      where('conversationId', '==', conversationId),
      where('participantIds', 'array-contains', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MessageRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendMessage(
  conversation: ConversationRecord,
  senderId: string,
  text: string
): Promise<void> {
  const clean = clampStr(text, 2000);
  if (!clean) return;
  const path = 'messages';
  try {
    await addDoc(collection(db, path), {
      conversationId: conversation.id,
      senderId,
      participantIds: conversation.participantIds,
      text: clean,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'conversations', conversation.id), {
      lastMessageText: clean.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    const recipientId = conversation.participantIds.find((id) => id !== senderId);
    if (recipientId) {
      await createNotificationForMessageParty({
        recipientId,
        conversationId: conversation.id,
        title: `New message: ${conversation.cropName || 'Direct negotiation'}`,
        body: clean.slice(0, 140),
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// 5. OFFERS & 6. ORDERS
// ---------------------------------------------------------------------------
export async function createOffer(input: {
  cropListingId: string;
  cropName: string;
  farmerId: string;
  retailer: UserProfile;
  quantityKg: number;
  offeredPricePerKg: number;
  askingPricePerKg?: number;
  conversationId?: string;
  pickupWindow: string;
  note?: string;
}): Promise<string> {
  const path = 'offers';
  const qty = Math.max(1, Number(input.quantityKg));
  const price = Math.max(1, Number(input.offeredPricePerKg));
  const payload: Record<string, unknown> = {
    cropListingId: input.cropListingId,
    cropName: clampStr(input.cropName, 80),
    farmerId: input.farmerId,
    retailerId: input.retailer.uid,
    retailerName: clampStr(input.retailer.displayName || 'Buyer', 80),
    quantityKg: qty,
    offeredPricePerKg: price,
    totalValue: qty * price,
    lastActionBy: 'retailer',
    pickupWindow: clampStr(input.pickupWindow, 80),
    note: clampStr(input.note ?? '', 500),
    status: 'pending' as OfferStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.askingPricePerKg && input.askingPricePerKg > 0) {
    payload.askingPricePerKg = Number(input.askingPricePerKg);
  }
  if (input.conversationId) {
    payload.conversationId = input.conversationId;
  }

  try {
    const ref = await addDoc(collection(db, path), payload);
    // Notify the farmer (best-effort)
    await createNotificationForOfferParty({
      recipientId: input.farmerId,
      offerId: ref.id,
      title: `New offer on ${input.cropName}`,
      body: `${input.retailer.displayName || 'A buyer'} offered ₹${Math.round(price * 100)}/qtl for ${(qty / 100).toFixed(1)} qtl.`,
      type: 'offer',
    }).catch(() => undefined);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOffersForUser(
  uid: string,
  role: MarketplaceRole
): Promise<OfferRecord[]> {
  const path = 'offers';
  const field = role === 'farmer' ? 'farmerId' : 'retailerId';
  try {
    const q = query(collection(db, path), where(field, '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OfferRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOfferStatus(
  offer: OfferRecord,
  status: OfferStatus,
  counterPriceOrOpts?:
    | number
    | {
        pricePerKg?: number;
        quantityKg?: number;
        pickupWindow?: string;
        note?: string;
        actorRole?: 'farmer' | 'retailer';
      }
): Promise<void> {
  const path = `offers/${offer.id}`;
  const opts =
    typeof counterPriceOrOpts === 'number'
      ? { pricePerKg: counterPriceOrOpts, actorRole: 'farmer' as const }
      : counterPriceOrOpts ?? {};

  const nextPrice =
    opts.pricePerKg && opts.pricePerKg > 0
      ? Number(opts.pricePerKg)
      : offer.offeredPricePerKg;
  const nextQty =
    opts.quantityKg && opts.quantityKg > 0
      ? Number(opts.quantityKg)
      : offer.quantityKg;

  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };

  if (status === 'countered' || status === 'pending') {
    patch.offeredPricePerKg = nextPrice;
    patch.quantityKg = nextQty;
    patch.totalValue = Math.round(nextPrice * nextQty);
    patch.lastActionBy =
      opts.actorRole ?? (status === 'countered' ? 'farmer' : 'retailer');
    if (opts.pickupWindow !== undefined) {
      patch.pickupWindow = clampStr(opts.pickupWindow, 80);
    }
    if (opts.note !== undefined) {
      patch.note = clampStr(opts.note, 500);
    }
  } else if (opts.actorRole) {
    patch.lastActionBy = opts.actorRole;
  }

  try {
    await updateDoc(doc(db, 'offers', offer.id), patch);

    const actor = opts.actorRole ?? (status === 'countered' ? 'farmer' : 'retailer');
    const recipientId = actor === 'farmer' ? offer.retailerId : offer.farmerId;

    if (status === 'accepted') {
      // Pull public farmer display metadata from the crop listing (never reads private /users PII)
      let farmerName = 'Farm2Connect Farmer';
      let farmerLocation = '';
      try {
        const listingSnap = await getDoc(doc(db, 'cropListings', offer.cropListingId));
        if (listingSnap.exists()) {
          const ld = listingSnap.data() as Record<string, unknown>;
          if (typeof ld.farmerName === 'string' && ld.farmerName.trim()) {
            farmerName = ld.farmerName.trim();
          }
          farmerLocation = [
            typeof ld.village === 'string' ? ld.village.trim() : '',
            typeof ld.district === 'string' ? ld.district.trim() : '',
            typeof ld.location === 'string' ? ld.location.trim() : '',
            typeof ld.state === 'string' ? ld.state.trim() : '',
          ]
            .filter(Boolean)
            .filter((v, i, arr) => arr.indexOf(v) === i)
            .slice(0, 3)
            .join(', ');
        }
      } catch {
        // Non-fatal: continue order creation with safe defaults
      }

      const orderNumber = generateOrderNumber(offer.id);
      const orderRef = await addDoc(collection(db, 'orders'), {
        orderNumber,
        offerId: offer.id,
        cropListingId: offer.cropListingId,
        cropName: offer.cropName,
        farmerId: offer.farmerId,
        farmerName: clampStr(farmerName, 80),
        farmerLocation: clampStr(farmerLocation, 120),
        retailerId: offer.retailerId,
        retailerName: clampStr(offer.retailerName || 'Verified Buyer', 80),
        retailerLocation: '',
        quantityKg: offer.quantityKg,
        agreedPricePerKg: offer.offeredPricePerKg,
        totalAmount: offer.totalValue,
        pickupWindow: offer.pickupWindow,
        farmerReviewed: false,
        retailerReviewed: false,
        status: 'confirmed' as OrderStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await createNotificationForOfferParty({
        recipientId,
        offerId: offer.id,
        title: `Order ${orderNumber} confirmed: ${offer.cropName}`,
        body: `Deal accepted at ₹${Math.round(offer.offeredPricePerKg * 100)}/qtl for ${(offer.quantityKg / 100).toFixed(1)} qtl. Schedule pickup or delivery next.`,
        type: 'order',
      }).catch(() => undefined);
      void orderRef;
    } else if (status === 'countered' || status === 'pending') {
      await createNotificationForOfferParty({
        recipientId,
        offerId: offer.id,
        title:
          status === 'countered'
            ? `Counteroffer on ${offer.cropName}`
            : `Revised offer on ${offer.cropName}`,
        body: `New terms: ₹${Math.round(nextPrice * 100)}/qtl for ${(nextQty / 100).toFixed(1)} qtl.`,
        type: 'offer',
      }).catch(() => undefined);
    } else if (status === 'rejected') {
      await createNotificationForOfferParty({
        recipientId,
        offerId: offer.id,
        title: `Offer declined: ${offer.cropName}`,
        body: `The latest offer terms were declined. You can send a new proposal anytime.`,
        type: 'offer',
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNotificationForOfferParty(input: {
  recipientId: string;
  offerId: string;
  title: string;
  body: string;
  type: 'offer' | 'order';
}): Promise<void> {
  await addDoc(collection(db, 'notifications'), {
    userId: input.recipientId,
    title: clampStr(input.title, 120),
    body: clampStr(input.body, 400),
    type: input.type,
    read: false,
    linkId: input.offerId,
    createdAt: serverTimestamp(),
  });
}

export async function createNotificationForMessageParty(input: {
  recipientId: string;
  conversationId: string;
  title: string;
  body: string;
}): Promise<void> {
  await addDoc(collection(db, 'notifications'), {
    userId: input.recipientId,
    title: clampStr(input.title, 120),
    body: clampStr(input.body, 400),
    type: 'message',
    read: false,
    linkId: input.conversationId,
    createdAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// REAL-TIME ONSNAPSHOT SUBSCRIPTIONS
// ---------------------------------------------------------------------------
export function subscribeToConversations(
  uid: string,
  onData: (rows: ConversationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationRecord, 'id'>),
        }))
        .sort((a, b) => {
          const am = a.updatedAt?.toMillis?.() ?? 0;
          const bm = b.updatedAt?.toMillis?.() ?? 0;
          return bm - am;
        });
      onData(rows);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeToMessages(
  conversationId: string,
  uid: string,
  onData: (rows: MessageRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'messages'),
    where('conversationId', '==', conversationId),
    where('participantIds', 'array-contains', uid),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MessageRecord, 'id'>),
        pending: d.metadata.hasPendingWrites,
      }));
      onData(rows);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeToOffers(
  uid: string,
  role: MarketplaceRole,
  onData: (rows: OfferRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const field = role === 'farmer' ? 'farmerId' : 'retailerId';
  const q = query(collection(db, 'offers'), where(field, '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OfferRecord, 'id'>),
        }))
        .sort((a, b) => {
          const am = a.updatedAt?.toMillis?.() ?? 0;
          const bm = b.updatedAt?.toMillis?.() ?? 0;
          return bm - am;
        });
      onData(rows);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeToNotifications(
  uid: string,
  onData: (rows: NotificationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationRecord, 'id'>),
        }))
        .sort((a, b) => {
          const am = a.createdAt?.toMillis?.() ?? 0;
          const bm = b.createdAt?.toMillis?.() ?? 0;
          return bm - am;
        });
      onData(rows);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export async function fetchOrdersForUser(
  uid: string,
  role: MarketplaceRole
): Promise<OrderRecord[]> {
  const path = 'orders';
  const field = role === 'farmer' ? 'farmerId' : 'retailerId';
  try {
    const q = query(collection(db, path), where(field, '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }))
      .sort((a, b) => {
        const am = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const bm = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return bm - am;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchAllOrders(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }))
      .sort((a, b) => {
        const am = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const bm = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return bm - am;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToOrdersForUser(
  uid: string,
  role: MarketplaceRole | 'admin',
  onData: (rows: OrderRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    role === 'admin'
      ? query(collection(db, 'orders'), limit(80))
      : query(
          collection(db, 'orders'),
          where(role === 'farmer' ? 'farmerId' : 'retailerId', '==', uid),
          limit(60)
        );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
        .sort((a, b) => {
          const am = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
          const bm = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
          return bm - am;
        });
      onData(rows);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export async function createNotificationForOrderParty(input: {
  recipientId: string;
  orderId: string;
  title: string;
  body: string;
}): Promise<void> {
  await addDoc(collection(db, 'notifications'), {
    userId: input.recipientId,
    title: clampStr(input.title, 120),
    body: clampStr(input.body, 400),
    type: 'order',
    read: false,
    linkId: input.orderId,
    createdAt: serverTimestamp(),
  });
}

export async function scheduleOrderFulfillment(
  order: OrderRecord,
  actorRole: MarketplaceRole | 'admin',
  input: OrderScheduleInput
): Promise<void> {
  const allowed = getAllowedNextStatuses(order, actorRole);
  if (!allowed.includes('scheduled')) {
    throw new Error('This order cannot be scheduled in its current status.');
  }
  const path = `orders/${order.id}`;
  const pickupSummary = `${input.fulfillmentType === 'pickup' ? 'Pickup' : 'Delivery'} · ${input.scheduledDate} ${input.scheduledTimeSlot}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      fulfillmentType: input.fulfillmentType,
      scheduledDate: clampStr(input.scheduledDate, 40),
      scheduledTimeSlot: clampStr(input.scheduledTimeSlot, 60),
      fulfillmentAddress: clampStr(input.fulfillmentAddress, 200),
      transporterName: clampStr(input.transporterName ?? '', 80),
      vehicleNumber: clampStr(input.vehicleNumber ?? '', 40),
      fulfillmentNotes: clampStr(input.fulfillmentNotes ?? '', 300),
      pickupWindow: clampStr(pickupSummary, 80),
      status: 'scheduled' as OrderStatus,
      scheduledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const recipientId = actorRole === 'farmer' ? order.retailerId : order.farmerId;
    if (recipientId && actorRole !== 'admin') {
      await createNotificationForOrderParty({
        recipientId,
        orderId: order.id,
        title: `${input.fulfillmentType === 'pickup' ? 'Pickup' : 'Delivery'} scheduled · ${getDisplayOrderId(order)}`,
        body: `${order.cropName}: ${input.scheduledDate} (${input.scheduledTimeSlot}) at ${input.fulfillmentAddress.slice(0, 80)}.`,
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function advanceOrderStatus(
  order: OrderRecord,
  actorRole: MarketplaceRole | 'admin',
  nextStatus: OrderStatus,
  extras?: { transporterName?: string; vehicleNumber?: string }
): Promise<void> {
  const allowed = getAllowedNextStatuses(order, actorRole);
  if (!allowed.includes(nextStatus)) {
    throw new Error(
      `Action not allowed: cannot move order from "${order.status}" to "${nextStatus}" for your role.`
    );
  }
  const path = `orders/${order.id}`;
  const patch: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (nextStatus === 'dispatched') {
    patch.dispatchedAt = serverTimestamp();
    if (extras?.transporterName !== undefined) {
      patch.transporterName = clampStr(extras.transporterName, 80);
    }
    if (extras?.vehicleNumber !== undefined) {
      patch.vehicleNumber = clampStr(extras.vehicleNumber, 40);
    }
  } else if (nextStatus === 'delivered') {
    patch.deliveredAt = serverTimestamp();
  } else if (nextStatus === 'completed') {
    if (!order.deliveredAt) patch.deliveredAt = serverTimestamp();
    patch.completedAt = serverTimestamp();
  } else if (nextStatus === 'cancelled') {
    patch.cancelledAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, 'orders', order.id), patch);
    const recipientId = actorRole === 'farmer' ? order.retailerId : order.farmerId;
    if (recipientId && actorRole !== 'admin') {
      const labelMap: Record<OrderStatus, string> = {
        confirmed: 'Order confirmed',
        scheduled: 'Pickup / Delivery scheduled',
        dispatched: 'Harvest dispatched',
        delivered: 'Delivery confirmed',
        completed: 'Order completed — ready for review',
        cancelled: 'Order cancelled',
      };
      await createNotificationForOrderParty({
        recipientId,
        orderId: order.id,
        title: `${labelMap[nextStatus]} · ${getDisplayOrderId(order)}`,
        body: `${order.cropName} (${(order.quantityKg / 100).toFixed(2)} qtl) status updated to ${nextStatus}.`,
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (status === 'dispatched') patch.dispatchedAt = serverTimestamp();
  if (status === 'delivered') patch.deliveredAt = serverTimestamp();
  if (status === 'completed') patch.completedAt = serverTimestamp();
  if (status === 'cancelled') patch.cancelledAt = serverTimestamp();
  try {
    await updateDoc(doc(db, 'orders', orderId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// 7. REVIEWS (Strictly tied to completed orders)
// ---------------------------------------------------------------------------
export async function submitOrderReview(
  order: OrderRecord,
  reviewer: UserProfile,
  input: { rating: number; comment: string }
): Promise<string> {
  if (order.status !== 'completed') {
    throw new Error('Ratings and reviews can only be submitted after an order is completed.');
  }
  const isFarmerReviewer = reviewer.uid === order.farmerId;
  const isRetailerReviewer = reviewer.uid === order.retailerId;
  if (!isFarmerReviewer && !isRetailerReviewer) {
    throw new Error('Only participants of this order can submit a review.');
  }
  const cleanComment = clampStr(input.comment, 600);
  if (cleanComment.length < 4) {
    throw new Error('Please write at least 4 characters in your review.');
  }
  const rating = Math.max(1, Math.min(5, Math.round(Number(input.rating) || 0)));
  if (rating < 1 || rating > 5) {
    throw new Error('Please select a star rating from 1 to 5.');
  }

  const revieweeId = isFarmerReviewer ? order.retailerId : order.farmerId;
  // Deterministic doc ID guarantees at most one review per participant per order
  const reviewId = `${order.id}_${reviewer.uid}`;
  const path = `reviews/${reviewId}`;

  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      orderId: order.id,
      cropListingId: order.cropListingId,
      reviewerId: reviewer.uid,
      reviewerName: clampStr(reviewer.displayName || 'Farm2Connect Member', 80),
      reviewerRole: reviewer.role,
      revieweeId,
      cropName: clampStr(order.cropName, 80),
      rating,
      comment: cleanComment,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'orders', order.id), {
      ...(isFarmerReviewer ? { farmerReviewed: true } : { retailerReviewed: true }),
      updatedAt: serverTimestamp(),
    });

    await createNotificationForOrderParty({
      recipientId: revieweeId,
      orderId: order.id,
      title: `New ${rating}★ review · ${getDisplayOrderId(order)}`,
      body: `${reviewer.displayName || 'Your trade partner'} reviewed ${order.cropName}: "${cleanComment.slice(0, 90)}"`,
    }).catch(() => undefined);

    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchReviewsForOrder(orderId: string): Promise<ReviewRecord[]> {
  const path = 'reviews';
  try {
    const q = query(
      collection(db, path),
      where('orderId', '==', orderId),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ReviewRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchReviewsForUser(uid: string): Promise<{
  received: ReviewRecord[];
  submitted: ReviewRecord[];
}> {
  const path = 'reviews';
  try {
    const [recSnap, subSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('revieweeId', '==', uid), limit(50))),
      getDocs(query(collection(db, path), where('reviewerId', '==', uid), limit(50))),
    ]);
    return {
      received: recSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
      submitted: subSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// 8. NOTIFICATIONS
// ---------------------------------------------------------------------------
export async function fetchNotificationsForUser(
  uid: string
): Promise<NotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<NotificationRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSelfNotification(
  uid: string,
  title: string,
  body: string,
  type: NotificationRecord['type'] = 'system'
): Promise<void> {
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      title: clampStr(title, 120),
      body: clampStr(body, 400),
      type,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// 9. SUBSCRIPTIONS
// ---------------------------------------------------------------------------
export async function fetchSubscriptionForUser(
  uid: string
): Promise<SubscriptionRecord | null> {
  const path = 'subscriptions';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<SubscriptionRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function activateStarterSubscription(
  uid: string,
  billingCycle: 'monthly' | 'annual' = 'monthly'
): Promise<void> {
  const path = 'subscriptions';
  try {
    await addDoc(collection(db, path), {
      userId: uid,
      plan: 'starter',
      status: 'active',
      billingCycle,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubscriptionCycle(
  subscriptionId: string,
  billingCycle: 'monthly' | 'annual',
  status: 'active' | 'cancelled'
): Promise<void> {
  const path = `subscriptions/${subscriptionId}`;
  try {
    await updateDoc(doc(db, 'subscriptions', subscriptionId), {
      billingCycle,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
