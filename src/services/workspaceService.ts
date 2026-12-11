import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import { MARKETPLACE_CONFIG } from '../config/marketplace.ts';
import type {
  AccountStatus,
  ActivityLog,
  Address,
  AppRole,
  Brand,
  Category,
  DeliveryPartner,
  DeliveryZone,
  Favorite,
  ModerationStatus,
  NotificationItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusHistory,
  PaymentProviderCode,
  Product,
  Publication,
  SellerDocument,
  SellerProfile,
  Store,
  SupportTicket,
  TicketMessage,
  TicketStatus,
  UserProfile,
  UserRoleDoc,
  VerificationStatus,
  WorkspaceSpace,
} from '../types/marketplace.ts';
import { computeRefundCommissionAdjustment } from './commissionService.ts';
import { generateId, slugify } from '../utils/format.ts';

// ---------------------------------------------------------------------------
// Customer Workspace Queries & Mutations
// ---------------------------------------------------------------------------
export async function fetchCustomerAddresses(userId: string): Promise<Address[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'addresses'), where('userId', '==', userId), limit(20)),
    );
    return snap.docs.map((d) => d.data() as Address);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'addresses');
  }
}

export async function createAddress(
  userId: string,
  payload: Omit<Address, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<Address> {
  const id = generateId('addr');
  const docData: Record<string, unknown> = {
    id,
    userId,
    label: payload.label.trim(),
    recipientName: payload.recipientName.trim(),
    phone: payload.phone.trim(),
    city: payload.city.trim(),
    district: payload.district.trim(),
    country: payload.country.trim(),
    isDefault: payload.isDefault,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.landmark?.trim()) {
    docData.landmark = payload.landmark.trim();
  }
  try {
    await setDoc(doc(db, 'addresses', id), docData);
    return { ...(docData as unknown as Address), createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `addresses/${id}`);
  }
}

export async function deleteAddress(addressId: string) {
  try {
    await deleteDoc(doc(db, 'addresses', addressId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `addresses/${addressId}`);
  }
}

export async function fetchFavorites(userId: string): Promise<Favorite[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'favorites'), where('userId', '==', userId), limit(50)),
    );
    return snap.docs.map((d) => d.data() as Favorite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'favorites');
  }
}

export async function toggleFavoriteProduct(params: {
  userId: string;
  product: Product;
  existingFav?: Favorite;
}): Promise<boolean> {
  if (params.existingFav) {
    try {
      await deleteDoc(doc(db, 'favorites', params.existingFav.id));
      return false;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `favorites/${params.existingFav.id}`);
    }
  }
  const id = `fav_${params.userId}_${params.product.id}`.slice(0, 128);
  const favData: Record<string, unknown> = {
    id,
    userId: params.userId,
    productId: params.product.id,
    storeId: params.product.storeId,
    productName: params.product.name,
    priceXof: params.product.priceXof,
    createdAt: serverTimestamp(),
  };
  if (params.product.images[0]) {
    favData.imageUrl = params.product.images[0];
  }
  try {
    await setDoc(doc(db, 'favorites', id), favData);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `favorites/${id}`);
  }
}

export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', userId), limit(40)),
    );
    return snap.docs.map((d) => d.data() as NotificationItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function fetchBuyerOrders(buyerUid: string): Promise<Order[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), where('buyerUid', '==', buyerUid), limit(50)),
    );
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchOrderDetails(orderId: string): Promise<{
  items: OrderItem[];
  history: OrderStatusHistory[];
}> {
  try {
    const [itemsSnap, historySnap] = await Promise.all([
      getDocs(query(collection(db, 'orders', orderId, 'items'), limit(50))),
      getDocs(
        query(
          collection(db, 'orders', orderId, 'status_history'),
          orderBy('createdAt', 'asc'),
          limit(30),
        ),
      ),
    ]);
    return {
      items: itemsSnap.docs.map((d) => d.data() as OrderItem),
      history: historySnap.docs.map((d) => d.data() as OrderStatusHistory),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `orders/${orderId}`);
  }
}

// ---------------------------------------------------------------------------
// Support Tickets & Messages
// ---------------------------------------------------------------------------
export async function createSupportTicket(params: {
  userId?: string;
  userName: string;
  userEmail: string;
  orderId?: string;
  subject: string;
  category: SupportTicket['category'];
  description: string;
  attachmentUrls?: string[];
}): Promise<SupportTicket> {
  const id = generateId('tkt');
  const ticketDoc: Record<string, unknown> = {
    id,
    userName: params.userName.trim(),
    userEmail: params.userEmail.trim(),
    subject: params.subject.trim(),
    category: params.category,
    description: params.description.trim(),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.userId) ticketDoc.userId = params.userId;
  if (params.orderId?.trim()) ticketDoc.orderId = params.orderId.trim();
  if (params.attachmentUrls?.length) ticketDoc.attachmentUrls = params.attachmentUrls.slice(0, 5);

  try {
    await setDoc(doc(db, 'support_tickets', id), ticketDoc);
    return {
      ...(ticketDoc as unknown as SupportTicket),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${id}`);
  }
}

export async function fetchSupportTickets(userId: string, isSupportOrAdmin: boolean): Promise<SupportTicket[]> {
  try {
    const q = isSupportOrAdmin
      ? query(collection(db, 'support_tickets'), limit(60))
      : query(collection(db, 'support_tickets'), where('userId', '==', userId), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'support_tickets');
  }
}

export async function fetchTicketMessages(ticketId: string): Promise<TicketMessage[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'support_tickets', ticketId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(50),
      ),
    );
    return snap.docs.map((d) => d.data() as TicketMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `support_tickets/${ticketId}/messages`);
  }
}

export async function sendTicketMessage(params: {
  ticketId: string;
  senderUid: string;
  senderName: string;
  senderRole: TicketMessage['senderRole'];
  body: string;
}): Promise<TicketMessage> {
  const id = generateId('msg');
  const msgDoc = {
    id,
    ticketId: params.ticketId,
    senderUid: params.senderUid,
    senderName: params.senderName.trim(),
    senderRole: params.senderRole,
    body: params.body.trim(),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'support_tickets', params.ticketId, 'messages', id), msgDoc);
    return { ...msgDoc, createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${params.ticketId}/messages/${id}`);
  }
}

export async function updateSupportTicketStatus(ticketId: string, status: TicketStatus) {
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
}

// ---------------------------------------------------------------------------
// Seller Onboarding, Store, Products & Orders
// ---------------------------------------------------------------------------
export async function fetchSellerWorkspace(ownerUid: string): Promise<{
  sellerProfile: SellerProfile | null;
  stores: Store[];
  documents: SellerDocument[];
  products: Product[];
  orders: Order[];
}> {
  try {
    const [spSnap, storesSnap, docsSnap, prodsSnap, ordersSnap] = await Promise.all([
      getDocs(query(collection(db, 'seller_profiles'), where('uid', '==', ownerUid), limit(5))),
      getDocs(query(collection(db, 'stores'), where('ownerUid', '==', ownerUid), limit(10))),
      getDocs(query(collection(db, 'seller_documents'), where('ownerUid', '==', ownerUid), limit(20))),
      getDocs(query(collection(db, 'products'), where('ownerUid', '==', ownerUid), limit(80))),
      getDocs(query(collection(db, 'orders'), where('storeOwnerUid', '==', ownerUid), limit(60))),
    ]);

    return {
      sellerProfile: spSnap.docs[0] ? (spSnap.docs[0].data() as SellerProfile) : null,
      stores: storesSnap.docs.map((d) => d.data() as Store),
      documents: docsSnap.docs.map((d) => d.data() as SellerDocument),
      products: prodsSnap.docs.map((d) => d.data() as Product),
      orders: ordersSnap.docs.map((d) => d.data() as Order),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'seller_workspace');
  }
}

export async function registerSellerAndStore(
  uid: string,
  payload: {
    businessName: string;
    ifuNumber?: string;
    phone: string;
    city: string;
    storeName: string;
    storeSlug: string;
    description: string;
    deliveryInfo?: string;
    docType: SellerDocument['docType'];
    docReference: string;
  },
) {
  const storeId = generateId('str');
  const docId = generateId('kyc');
  const batch = writeBatch(db);

  const sellerProfileDoc: Record<string, unknown> = {
    uid,
    businessName: payload.businessName.trim(),
    phone: payload.phone.trim(),
    city: payload.city.trim(),
    verificationStatus: 'pending',
    commissionRate: MARKETPLACE_CONFIG.defaultCommissionRate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.ifuNumber?.trim()) sellerProfileDoc.ifuNumber = payload.ifuNumber.trim();

  const storeDoc: Record<string, unknown> = {
    id: storeId,
    ownerUid: uid,
    name: payload.storeName.trim(),
    slug: slugify(payload.storeSlug || payload.storeName),
    description: payload.description.trim(),
    city: payload.city.trim(),
    country: 'Bénin',
    phone: payload.phone.trim(),
    commissionRate: MARKETPLACE_CONFIG.defaultCommissionRate,
    verificationStatus: 'pending',
    isActive: true,
    ratingAvg: 5,
    reviewCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.deliveryInfo?.trim()) storeDoc.deliveryInfo = payload.deliveryInfo.trim();

  const kycDoc = {
    id: docId,
    storeId,
    ownerUid: uid,
    docType: payload.docType,
    docReference: payload.docReference.trim(),
    status: 'pending',
    createdAt: serverTimestamp(),
  };

  batch.set(doc(db, 'seller_profiles', uid), sellerProfileDoc);
  batch.set(doc(db, 'stores', storeId), storeDoc);
  batch.set(doc(db, 'seller_documents', docId), kycDoc);
  batch.set(doc(db, 'user_roles', uid), {
    uid,
    roles: ['CUSTOMER', 'SELLER'],
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${storeId}`);
  }
}

export async function updateSellerStore(
  storeId: string,
  payload: {
    name: string;
    description: string;
    city: string;
    country: string;
    phone: string;
    whatsappPhone?: string;
    deliveryInfo?: string;
    logoUrl?: string;
    bannerUrl?: string;
    isActive: boolean;
  },
) {
  const patch: Record<string, unknown> = {
    name: payload.name.trim(),
    slug: slugify(payload.name),
    description: payload.description.trim(),
    city: payload.city.trim(),
    country: payload.country.trim(),
    phone: payload.phone.trim(),
    isActive: payload.isActive,
    updatedAt: serverTimestamp(),
  };
  if (payload.whatsappPhone !== undefined && payload.whatsappPhone.trim()) {
    patch.whatsappPhone = payload.whatsappPhone.trim();
  }
  if (payload.deliveryInfo !== undefined) patch.deliveryInfo = payload.deliveryInfo.trim();
  if (payload.logoUrl !== undefined && payload.logoUrl.trim()) patch.logoUrl = payload.logoUrl.trim();
  if (payload.bannerUrl !== undefined && payload.bannerUrl.trim()) patch.bannerUrl = payload.bannerUrl.trim();

  try {
    await updateDoc(doc(db, 'stores', storeId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}`);
  }
}

export async function updateSellerDeliveryConfig(
  storeId: string,
  payload: {
    whatsappPhone?: string;
    deliveryInfo?: string;
    deliveryZones: DeliveryZone[];
    deliveryPartners: DeliveryPartner[];
    handoverModes: string[];
  },
) {
  const patch: Record<string, unknown> = {
    deliveryZones: payload.deliveryZones.slice(0, 25),
    deliveryPartners: payload.deliveryPartners.slice(0, 15),
    handoverModes: payload.handoverModes.slice(0, 8),
    updatedAt: serverTimestamp(),
  };
  if (payload.whatsappPhone !== undefined && payload.whatsappPhone.trim()) {
    patch.whatsappPhone = payload.whatsappPhone.trim();
  }
  if (payload.deliveryInfo !== undefined) {
    patch.deliveryInfo = payload.deliveryInfo.trim();
  }
  try {
    await updateDoc(doc(db, 'stores', storeId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}`);
  }
}

export async function upsertSellerProduct(params: {
  existingId?: string;
  store: Store;
  ownerUid: string;
  categoryName: string;
  payload: {
    name: string;
    sku: string;
    shortDescription: string;
    description: string;
    categoryId: string;
    subCategoryName?: string;
    brandName?: string;
    priceXof: number;
    oldPriceXof?: number;
    stockQuantity: number;
    condition: Product['condition'];
    images: string[];
    variants?: Product['variants'];
    attributes?: Product['attributes'];
    status: Product['status'];
  };
}): Promise<string> {
  const id = params.existingId || generateId('prod');
  const productData: Record<string, unknown> = {
    id,
    storeId: params.store.id,
    storeName: params.store.name,
    ownerUid: params.ownerUid,
    name: params.payload.name.trim(),
    sku: params.payload.sku.trim().toUpperCase(),
    shortDescription: params.payload.shortDescription.trim(),
    description: params.payload.description.trim(),
    categoryId: params.payload.categoryId,
    categoryName: params.categoryName,
    priceXof: Math.round(params.payload.priceXof),
    stockQuantity: Math.round(params.payload.stockQuantity),
    condition: params.payload.condition,
    images: params.payload.images.slice(0, 6),
    variants: (params.payload.variants || []).slice(0, 12),
    attributes: (params.payload.attributes || []).slice(0, 15),
    status: params.payload.status,
    updatedAt: serverTimestamp(),
  };
  if (params.payload.subCategoryName?.trim()) {
    productData.subCategoryName = params.payload.subCategoryName.trim();
  }
  if (params.payload.brandName?.trim()) {
    productData.brandName = params.payload.brandName.trim();
  }
  if (params.payload.oldPriceXof && params.payload.oldPriceXof > 0) {
    productData.oldPriceXof = Math.round(params.payload.oldPriceXof);
  }

  try {
    if (params.existingId) {
      const { id: _i, storeId: _s, storeName: _sn, ownerUid: _o, ...updateFields } = productData;
      await updateDoc(doc(db, 'products', id), updateFields);
    } else {
      await setDoc(doc(db, 'products', id), {
        ...productData,
        salesCount: 0,
        ratingAvg: 5,
        reviewCount: 0,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function deleteSellerProduct(productId: string) {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function transitionOrderStatus(params: {
  order: Order;
  nextStatus: OrderStatus;
  actorUid: string;
  actorRole: WorkspaceSpace;
  note?: string;
  markPaid?: boolean;
}) {
  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', params.order.id);
  const historyId = generateId('hist');
  const historyRef = doc(db, 'orders', params.order.id, 'status_history', historyId);

  const orderPatch: Record<string, unknown> = {
    status: params.nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (params.actorRole === 'DELIVERY_AGENT') {
    orderPatch.assignedDeliveryUid = params.actorUid;
    if (params.markPaid || params.nextStatus === 'delivered') {
      orderPatch.paymentStatus = 'paid';
    }
  }

  batch.update(orderRef, orderPatch);
  batch.set(historyRef, {
    id: historyId,
    orderId: params.order.id,
    status: params.nextStatus,
    note: params.note || `Statut mis à jour : ${params.nextStatus}`,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    createdAt: serverTimestamp(),
  });

  const notifId = generateId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.order.buyerUid,
    title: `Commande ${params.order.orderNumber}`,
    body: `Nouvel état de votre commande : ${params.nextStatus}`,
    type: 'order',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

// ---------------------------------------------------------------------------
// Admin & Delivery Agent Operations
// ---------------------------------------------------------------------------
export async function fetchAdminOverview(): Promise<{
  stores: Store[];
  sellerProfiles: SellerProfile[];
  documents: SellerDocument[];
  orders: Order[];
  products: Product[];
}> {
  try {
    const [storesSnap, spSnap, docsSnap, ordersSnap, prodsSnap] = await Promise.all([
      getDocs(query(collection(db, 'stores'), limit(50))),
      getDocs(query(collection(db, 'seller_profiles'), limit(50))),
      getDocs(query(collection(db, 'seller_documents'), limit(50))),
      getDocs(query(collection(db, 'orders'), limit(60))),
      getDocs(query(collection(db, 'products'), limit(80))),
    ]);

    return {
      stores: storesSnap.docs.map((d) => d.data() as Store),
      sellerProfiles: spSnap.docs.map((d) => d.data() as SellerProfile),
      documents: docsSnap.docs.map((d) => d.data() as SellerDocument),
      orders: ordersSnap.docs.map((d) => d.data() as Order),
      products: prodsSnap.docs.map((d) => d.data() as Product),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_overview');
  }
}

export async function adminVerifyStore(params: {
  store: Store;
  decision: VerificationStatus;
  commissionRate: number;
  rejectionReason?: string;
}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'stores', params.store.id), {
    verificationStatus: params.decision,
    commissionRate: params.commissionRate,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'seller_profiles', params.store.ownerUid), {
    verificationStatus: params.decision,
    commissionRate: params.commissionRate,
    ...(params.rejectionReason ? { rejectionReason: params.rejectionReason.trim() } : {}),
    updatedAt: serverTimestamp(),
  });

  const notifId = generateId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.store.ownerUid,
    title:
      params.decision === 'approved'
        ? `Boutique "${params.store.name}" approuvée`
        : `Dossier boutique "${params.store.name}" mis à jour`,
    body:
      params.decision === 'approved'
        ? 'Vous pouvez désormais publier vos produits sur ED-COMMERCE.'
        : params.rejectionReason || 'Veuillez vérifier vos justificatifs vendeur.',
    type: 'seller',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.store.id}`);
  }
}

export async function adminSaveSystemSettings(params: {
  defaultCommissionRate: number;
  defaultDeliveryFeeXof: number;
  freeDeliveryThresholdXof: number;
  activePaymentProvider?: PaymentProviderCode;
  whatsappSupportNumber?: string;
  whatsappApiConfigured?: boolean;
}) {
  const docData: Record<string, unknown> = {
    id: 'marketplace_global',
    defaultCommissionRate: params.defaultCommissionRate,
    defaultDeliveryFeeXof: Math.round(params.defaultDeliveryFeeXof),
    freeDeliveryThresholdXof: Math.round(params.freeDeliveryThresholdXof),
    currency: 'XOF',
    updatedAt: serverTimestamp(),
  };
  if (params.activePaymentProvider) docData.activePaymentProvider = params.activePaymentProvider;
  if (params.whatsappSupportNumber?.trim()) {
    docData.whatsappSupportNumber = params.whatsappSupportNumber.trim();
  }
  if (typeof params.whatsappApiConfigured === 'boolean') {
    docData.whatsappApiConfigured = params.whatsappApiConfigured;
  }
  try {
    await setDoc(doc(db, 'system_settings', 'marketplace_global'), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system_settings/marketplace_global');
  }
}

export async function adminGrantUserRoles(targetUid: string, roles: AppRole[], adminUid: string) {
  try {
    await setDoc(doc(db, 'user_roles', targetUid), {
      uid: targetUid,
      roles,
      updatedAt: serverTimestamp(),
      updatedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_roles/${targetUid}`);
  }
}

export async function fetchDeliveryQueue(): Promise<Order[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'orders'),
        where('status', 'in', ['confirmed', 'preparing', 'shipped']),
        limit(50),
      ),
    );
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

// ---------------------------------------------------------------------------
// Part 2 Governance: Users, Moderation, Content CRUD, Refunds & Audit Logs
// ---------------------------------------------------------------------------
export async function fetchAdminUsers(): Promise<{
  profiles: UserProfile[];
  roleDocs: UserRoleDoc[];
}> {
  try {
    const [pSnap, rSnap] = await Promise.all([
      getDocs(query(collection(db, 'profiles'), limit(80))),
      getDocs(query(collection(db, 'user_roles'), limit(80))),
    ]);
    return {
      profiles: pSnap.docs.map((d) => d.data() as UserProfile),
      roleDocs: rSnap.docs.map((d) => d.data() as UserRoleDoc),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function adminSetUserStatus(
  targetUid: string,
  accountStatus: AccountStatus,
  adminUid: string,
) {
  try {
    await updateDoc(doc(db, 'profiles', targetUid), {
      accountStatus,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'user_roles', targetUid), {
      accountStatus,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${targetUid}`);
  }
}

export async function adminToggleStoreActive(storeId: string, isActive: boolean) {
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}`);
  }
}

export async function adminModerateProduct(params: {
  productId: string;
  status: Product['status'];
  moderationStatus: ModerationStatus;
  moderationReason?: string;
}) {
  const patch: Record<string, unknown> = {
    status: params.status,
    moderationStatus: params.moderationStatus,
    updatedAt: serverTimestamp(),
  };
  if (params.moderationReason !== undefined) {
    patch.moderationReason = params.moderationReason.trim();
  }
  try {
    await updateDoc(doc(db, 'products', params.productId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${params.productId}`);
  }
}

export async function adminSaveCategory(category: Omit<Category, 'id'> & { id?: string }) {
  const id = category.id || generateId('cat');
  const payload: Category = {
    id,
    name: category.name.trim(),
    slug: slugify(category.slug || category.name),
    ...(category.parentId ? { parentId: category.parentId } : {}),
    ...(category.description ? { description: category.description.trim() } : {}),
    sortOrder: Math.round(category.sortOrder || 10),
    isActive: category.isActive,
  };
  try {
    await setDoc(doc(db, 'categories', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function adminDeleteCategory(id: string) {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

export async function adminSaveBrand(brand: Omit<Brand, 'id'> & { id?: string }) {
  const id = brand.id || generateId('brand');
  const payload: Brand = {
    id,
    name: brand.name.trim(),
    slug: slugify(brand.slug || brand.name),
    ...(brand.country ? { country: brand.country.trim() } : {}),
    isActive: brand.isActive,
  };
  try {
    await setDoc(doc(db, 'brands', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `brands/${id}`);
  }
}

export async function adminDeleteBrand(id: string) {
  try {
    await deleteDoc(doc(db, 'brands', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${id}`);
  }
}

export async function adminSavePublication(
  pub: Omit<Publication, 'id' | 'createdAt'> & { id?: string },
) {
  const id = pub.id || generateId('pub');
  const payload: Record<string, unknown> = {
    id,
    title: pub.title.trim(),
    body: pub.body.trim(),
    category: pub.category,
    isPublished: pub.isPublished,
    createdAt: serverTimestamp(),
  };
  if (pub.subtitle?.trim()) payload.subtitle = pub.subtitle.trim();
  try {
    await setDoc(doc(db, 'publications', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publications/${id}`);
  }
}

export async function adminDeletePublication(id: string) {
  try {
    await deleteDoc(doc(db, 'publications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publications/${id}`);
  }
}

export async function adminProcessOrderRefund(params: {
  order: Order;
  refundProductsXof: number;
  actorUid: string;
  reason: string;
}) {
  const adj = computeRefundCommissionAdjustment(params.order, params.refundProductsXof);
  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', params.order.id);
  const historyId = generateId('hist');
  const ledgerId = generateId('led');
  const notifId = generateId('notif');

  const isFullRefund = adj.refundProductsXof >= Math.max(0, params.order.subtotalXof - (params.order.discountXof || 0));

  batch.update(orderRef, {
    status: 'refunded',
    paymentStatus: isFullRefund ? 'refunded' : 'partially_refunded',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'orders', params.order.id, 'status_history', historyId), {
    id: historyId,
    orderId: params.order.id,
    status: 'refunded',
    note: `Remboursement (${adj.refundProductsXof} FCFA) : ${params.reason}`,
    actorUid: params.actorUid,
    actorRole: 'ADMIN',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'wallet_ledger', ledgerId), {
    id: ledgerId,
    storeId: params.order.storeId,
    ownerUid: params.order.storeOwnerUid,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    entryType: 'refund',
    amountXof: adj.sellerDebitXof,
    direction: 'debit',
    description: `Remboursement ${params.order.orderNumber} (commission rétrocédée : ${adj.commissionReversedXof} FCFA)`,
    status: 'settled',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.order.buyerUid,
    title: `Remboursement commande ${params.order.orderNumber}`,
    body: `Un remboursement de ${adj.refundProductsXof} FCFA a été enregistré (${params.reason}).`,
    type: 'order',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return adj;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function recordActivityLog(params: {
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}) {
  const id = generateId('log');
  const entry: Record<string, unknown> = {
    id,
    actorUid: params.actorUid,
    action: params.action.slice(0, 120),
    targetType: params.targetType.slice(0, 60),
    targetId: params.targetId.slice(0, 128),
    details: params.details.slice(0, 400),
    createdAt: serverTimestamp(),
  };
  if (params.actorEmail) entry.actorEmail = params.actorEmail;

  try {
    await setDoc(doc(db, 'activity_logs', id), entry);
  } catch {
    // Non-blocking audit trail write
  }
}

export async function fetchActivityLogs(): Promise<ActivityLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(80)),
    );
    return snap.docs.map((d) => d.data() as ActivityLog);
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'activity_logs'), limit(80)));
      return snap.docs.map((d) => d.data() as ActivityLog);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'activity_logs');
    }
  }
}

export async function assignSupportTicketAgent(ticketId: string, assignedAgentUid: string) {
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      assignedAgentUid: assignedAgentUid.trim(),
      status: 'in_progress',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
}

