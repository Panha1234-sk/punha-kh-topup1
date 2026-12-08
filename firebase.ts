import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { GameId, PromoBanner, TopUpPackage } from '../data/catalog';

export const ADMIN_EMAIL = 'venpanha561@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isAdminUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified
  );
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

export type OrderStatus =
  | 'pending_payment'
  | 'verifying'
  | 'completed'
  | 'cancelled';

export interface FirestoreOrder {
  orderId: string;
  ownerUid: string;
  gameId: GameId;
  gameName: string;
  userId: string;
  zoneId?: string;
  packageId: string;
  packageLabel: string;
  priceUsd: number;
  priceKhr: number;
  paymentMethod: string;
  paymentRef?: string;
  status: OrderStatus;
  adminNote?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface FirestorePackage extends TopUpPackage {
  gameId: GameId;
  active: boolean;
  sortOrder: number;
}

export interface FirestorePromo extends PromoBanner {
  active: boolean;
  sortOrder: number;
}

export interface StoreSettings {
  siteName: string;
  heroBadgeKm: string;
  heroBadgeEn: string;
  heroTitleKm: string;
  heroTitleEn: string;
  announcementKm: string;
  announcementEn: string;
  footerNoteKm: string;
  footerNoteEn: string;
  merchantName: string;
  khqrAccount: string;
  khqrCity: string;
  telegramHandle: string;
  exchangeRateKhr: number;
}

export interface AdminCostItem {
  packageId: string;
  costUsd: number;
  supplierName?: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  siteName: 'PuNha KH',
  heroBadgeKm: 'បញ្ចូលភ្លាមៗ · គាំទ្រ KHQR ២៤/៧',
  heroBadgeEn: 'Instant Delivery · KHQR Supported 24/7',
  heroTitleKm: 'ជ្រើសរើសហ្គេមដើម្បីបញ្ចូល',
  heroTitleEn: 'Popular Games',
  announcementKm: '',
  announcementEn: '',
  footerNoteKm: '',
  footerNoteEn: '',
  merchantName: 'PuNha KH',
  khqrAccount: 'ven_panha@bkrt',
  khqrCity: 'Phnom Penh',
  telegramHandle: '@PuNha_KH',
  exchangeRateKhr: 4100,
};

function buildSettingsWritePayload(settings: StoreSettings): Record<string, unknown> {
  return {
    siteName: (settings.siteName || 'PuNha KH').trim().slice(0, 40),
    heroBadgeKm: (settings.heroBadgeKm ?? '').trim().slice(0, 120),
    heroBadgeEn: (settings.heroBadgeEn ?? '').trim().slice(0, 120),
    heroTitleKm: (settings.heroTitleKm ?? '').trim().slice(0, 120),
    heroTitleEn: (settings.heroTitleEn ?? '').trim().slice(0, 120),
    announcementKm: (settings.announcementKm ?? '').trim().slice(0, 200),
    announcementEn: (settings.announcementEn ?? '').trim().slice(0, 200),
    footerNoteKm: (settings.footerNoteKm ?? '').trim().slice(0, 160),
    footerNoteEn: (settings.footerNoteEn ?? '').trim().slice(0, 160),
    merchantName: (settings.merchantName || 'PuNha KH').trim().slice(0, 60),
    khqrAccount: (settings.khqrAccount || 'ven_panha@bkrt').trim().slice(0, 80),
    khqrCity: (settings.khqrCity || 'Phnom Penh').trim().slice(0, 40),
    telegramHandle: (settings.telegramHandle || '@PuNha_KH').trim().slice(0, 40),
    exchangeRateKhr: Number(settings.exchangeRateKhr) || 4100,
    updatedAt: serverTimestamp(),
  };
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const path = 'settings/storefront';
  try {
    const snap = await getDoc(doc(db, 'settings', 'storefront'));
    if (!snap.exists()) return DEFAULT_STORE_SETTINGS;
    const data = snap.data();
    return {
      siteName: String(data.siteName ?? DEFAULT_STORE_SETTINGS.siteName),
      heroBadgeKm: String(data.heroBadgeKm ?? DEFAULT_STORE_SETTINGS.heroBadgeKm),
      heroBadgeEn: String(data.heroBadgeEn ?? DEFAULT_STORE_SETTINGS.heroBadgeEn),
      heroTitleKm: String(data.heroTitleKm ?? DEFAULT_STORE_SETTINGS.heroTitleKm),
      heroTitleEn: String(data.heroTitleEn ?? DEFAULT_STORE_SETTINGS.heroTitleEn),
      announcementKm: String(data.announcementKm ?? DEFAULT_STORE_SETTINGS.announcementKm),
      announcementEn: String(data.announcementEn ?? DEFAULT_STORE_SETTINGS.announcementEn),
      footerNoteKm: String(data.footerNoteKm ?? DEFAULT_STORE_SETTINGS.footerNoteKm),
      footerNoteEn: String(data.footerNoteEn ?? DEFAULT_STORE_SETTINGS.footerNoteEn),
      merchantName: String(data.merchantName ?? DEFAULT_STORE_SETTINGS.merchantName),
      khqrAccount: String(data.khqrAccount ?? DEFAULT_STORE_SETTINGS.khqrAccount),
      khqrCity: String(data.khqrCity ?? DEFAULT_STORE_SETTINGS.khqrCity),
      telegramHandle: String(
        data.telegramHandle ?? DEFAULT_STORE_SETTINGS.telegramHandle
      ),
      exchangeRateKhr: Number(
        data.exchangeRateKhr ?? DEFAULT_STORE_SETTINGS.exchangeRateKhr
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const path = 'settings/storefront';
  try {
    await setDoc(doc(db, 'settings', 'storefront'), buildSettingsWritePayload(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPackages(): Promise<FirestorePackage[]> {
  const path = 'packages';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          gameId: data.gameId as GameId,
          label: String(data.label ?? ''),
          bonus: data.bonus ? String(data.bonus) : undefined,
          note: data.note ? String(data.note) : undefined,
          priceUsd: Number(data.priceUsd ?? 0),
          category: (data.category === 'pass' ? 'pass' : 'currency') as
            | 'currency'
            | 'pass',
          active: Boolean(data.active ?? true),
          sortOrder: Number(data.sortOrder ?? 0),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPromos(): Promise<FirestorePromo[]> {
  const path = 'promos';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          image: String(data.image ?? ''),
          altKm: String(data.altKm ?? ''),
          altEn: String(data.altEn ?? ''),
          targetGameId: data.targetGameId as GameId | undefined,
          active: Boolean(data.active ?? true),
          sortOrder: Number(data.sortOrder ?? 0),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePackageToFirestore(pkg: FirestorePackage): Promise<void> {
  const path = `packages/${pkg.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: pkg.id,
      gameId: pkg.gameId,
      label: pkg.label.trim().slice(0, 80),
      priceUsd: Number(pkg.priceUsd),
      category: pkg.category,
      active: Boolean(pkg.active),
      sortOrder: Number(pkg.sortOrder),
      updatedAt: serverTimestamp(),
    };
    if (pkg.bonus && pkg.bonus.trim()) {
      payload.bonus = pkg.bonus.trim().slice(0, 40);
    }
    if (pkg.note && pkg.note.trim()) {
      payload.note = pkg.note.trim().slice(0, 60);
    }
    await setDoc(doc(db, 'packages', pkg.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePackageFromFirestore(packageId: string): Promise<void> {
  const path = `packages/${packageId}`;
  try {
    await deleteDoc(doc(db, 'packages', packageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePromoToFirestore(promo: FirestorePromo): Promise<void> {
  const path = `promos/${promo.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: promo.id,
      image: promo.image.trim().slice(0, 300),
      altKm: promo.altKm.trim().slice(0, 160),
      altEn: promo.altEn.trim().slice(0, 160),
      active: Boolean(promo.active),
      sortOrder: Number(promo.sortOrder),
      updatedAt: serverTimestamp(),
    };
    if (promo.targetGameId) {
      payload.targetGameId = promo.targetGameId;
    }
    await setDoc(doc(db, 'promos', promo.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePromoFromFirestore(promoId: string): Promise<void> {
  const path = `promos/${promoId}`;
  try {
    await deleteDoc(doc(db, 'promos', promoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdminCosts(): Promise<Record<string, AdminCostItem>> {
  const path = 'adminConfig';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const map: Record<string, AdminCostItem> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const packageId = String(data.packageId ?? d.id);
      map[packageId] = {
        packageId,
        costUsd: Number(data.costUsd ?? 0),
        supplierName: data.supplierName ? String(data.supplierName) : undefined,
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAdminCostItem(item: AdminCostItem): Promise<void> {
  const path = `adminConfig/${item.packageId}`;
  try {
    const payload: Record<string, unknown> = {
      packageId: item.packageId,
      costUsd: Number(item.costUsd),
      updatedAt: serverTimestamp(),
    };
    if (item.supplierName && item.supplierName.trim()) {
      payload.supplierName = item.supplierName.trim().slice(0, 60);
    }
    await setDoc(doc(db, 'adminConfig', item.packageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCatalogToFirestore(
  packages: FirestorePackage[],
  promos: FirestorePromo[],
  settings: StoreSettings
): Promise<void> {
  const batch = writeBatch(db);
  for (const pkg of packages) {
    const payload: Record<string, unknown> = {
      id: pkg.id,
      gameId: pkg.gameId,
      label: pkg.label.trim().slice(0, 80),
      priceUsd: Number(pkg.priceUsd),
      category: pkg.category,
      active: pkg.active,
      sortOrder: pkg.sortOrder,
      updatedAt: serverTimestamp(),
    };
    if (pkg.bonus) payload.bonus = pkg.bonus.slice(0, 40);
    if (pkg.note) payload.note = pkg.note.slice(0, 60);
    batch.set(doc(db, 'packages', pkg.id), payload);
  }

  for (const promo of promos) {
    const payload: Record<string, unknown> = {
      id: promo.id,
      image: promo.image.slice(0, 300),
      altKm: promo.altKm.slice(0, 160),
      altEn: promo.altEn.slice(0, 160),
      active: promo.active,
      sortOrder: promo.sortOrder,
      updatedAt: serverTimestamp(),
    };
    if (promo.targetGameId) payload.targetGameId = promo.targetGameId;
    batch.set(doc(db, 'promos', promo.id), payload);
  }

  batch.set(doc(db, 'settings', 'storefront'), buildSettingsWritePayload(settings));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'packages');
  }
}

export async function createOrderInFirestore(input: {
  orderId: string;
  gameId: GameId;
  gameName: string;
  userId: string;
  zoneId?: string;
  packageId: string;
  packageLabel: string;
  priceUsd: number;
  priceKhr: number;
  paymentMethod: string;
}): Promise<FirestoreOrder> {
  const path = `orders/${input.orderId}`;
  const currentUser = auth.currentUser;
  const ownerUid =
    currentUser && currentUser.emailVerified ? currentUser.uid : 'guest';

  const payload: Record<string, unknown> = {
    orderId: input.orderId,
    ownerUid,
    gameId: input.gameId,
    gameName: input.gameName.trim().slice(0, 80),
    userId: input.userId.trim().slice(0, 20),
    packageId: input.packageId.trim().slice(0, 64),
    packageLabel: input.packageLabel.trim().slice(0, 80),
    priceUsd: Number(input.priceUsd),
    priceKhr: Number(input.priceKhr),
    paymentMethod: input.paymentMethod.trim().slice(0, 40),
    status: 'pending_payment',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.zoneId && input.zoneId.trim()) {
    payload.zoneId = input.zoneId.trim().slice(0, 10);
  }

  try {
    await setDoc(doc(db, 'orders', input.orderId), payload);
    return {
      orderId: input.orderId,
      ownerUid,
      gameId: input.gameId,
      gameName: input.gameName,
      userId: input.userId,
      zoneId: input.zoneId,
      packageId: input.packageId,
      packageLabel: input.packageLabel,
      priceUsd: input.priceUsd,
      priceKhr: input.priceKhr,
      paymentMethod: input.paymentMethod,
      status: 'pending_payment',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitOrderPaymentRef(
  orderId: string,
  paymentRef: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'verifying',
      paymentRef: paymentRef.trim().slice(0, 40) || 'KHQR_CONFIRMED',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupOrderById(
  orderId: string
): Promise<FirestoreOrder | null> {
  const cleanId = orderId.trim().toUpperCase();
  if (!/^PN-[0-9]{6}$/.test(cleanId)) return null;
  const path = `orders/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as FirestoreOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeOrderById(
  orderId: string,
  onOrder: (order: FirestoreOrder | null) => void
): () => void {
  const path = `orders/${orderId}`;
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      onOrder(snap.exists() ? (snap.data() as FirestoreOrder) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeUserOrders(
  uid: string,
  onOrders: (orders: FirestoreOrder[]) => void
): () => void {
  const path = 'orders';
  const q = query(
    collection(db, path),
    where('ownerUid', '==', uid),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      onOrders(snap.docs.map((d) => d.data() as FirestoreOrder));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAdminOrders(
  onOrders: (orders: FirestoreOrder[]) => void
): () => void {
  const path = 'orders';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onOrders(snap.docs.map((d) => d.data() as FirestoreOrder));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateAdminOrderStatus(
  orderId: string,
  status: OrderStatus,
  adminNote?: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      adminNote: (adminNote ?? '').trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
