import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import { MARKETPLACE_CONFIG } from '../config/marketplace.ts';
import type {
  Cart,
  CartItem,
  CommissionRule,
  Order,
  ParentOrderGroup,
  PaymentMethod,
  PaymentProviderCode,
  PaymentStatus,
  Product,
  PromoCoupon,
  Store,
  SystemSetting,
} from '../types/marketplace.ts';
import { computeOrderFinancials, generateId } from '../utils/format.ts';
import { resolveCommissionRule } from './commissionService.ts';

export class SingleVendorCartConflictError extends Error {
  currentStoreName: string;
  newStoreName: string;
  constructor(currentStoreName: string, newStoreName: string) {
    super(
      `Votre panier contient déjà des articles de "${currentStoreName}". Finalisez ou videz votre panier avant de commander chez "${newStoreName}".`,
    );
    this.name = 'SingleVendorCartConflictError';
    this.currentStoreName = currentStoreName;
    this.newStoreName = newStoreName;
  }
}

export async function fetchUserCart(uid: string): Promise<Cart> {
  try {
    const snap = await getDoc(doc(db, 'carts', uid));
    if (!snap.exists()) {
      return { userId: uid, items: [], updatedAt: new Date() };
    }
    return snap.data() as Cart;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `carts/${uid}`);
  }
}

export async function saveUserCart(
  uid: string,
  cart: Omit<Cart, 'userId' | 'updatedAt'>,
): Promise<Cart> {
  const payload: Record<string, unknown> = {
    userId: uid,
    items: cart.items.slice(0, 30),
    updatedAt: serverTimestamp(),
  };
  if (cart.storeId && cart.items.length > 0) {
    payload.storeId = cart.storeId;
  }
  if (cart.storeName && cart.items.length > 0) {
    payload.storeName = cart.storeName;
  }
  try {
    await setDoc(doc(db, 'carts', uid), payload);
    return {
      userId: uid,
      storeId: cart.items.length > 0 ? cart.storeId : undefined,
      storeName: cart.items.length > 0 ? cart.storeName : undefined,
      items: cart.items,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `carts/${uid}`);
  }
}

export async function clearUserCart(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'carts', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `carts/${uid}`);
  }
}

export async function addItemToSingleVendorCart(params: {
  uid: string;
  currentCart: Cart;
  item: CartItem;
  replaceIfDifferentStore?: boolean;
}): Promise<Cart> {
  const { uid, currentCart, item, replaceIfDifferentStore = false } = params;

  if (
    currentCart.items.length > 0 &&
    currentCart.storeId &&
    currentCart.storeId !== item.storeId &&
    !replaceIfDifferentStore
  ) {
    throw new SingleVendorCartConflictError(
      currentCart.storeName || 'une autre boutique',
      item.storeName,
    );
  }

  const baseItems =
    currentCart.storeId && currentCart.storeId !== item.storeId ? [] : [...currentCart.items];

  const existingIndex = baseItems.findIndex(
    (entry) =>
      entry.productId === item.productId &&
      (entry.variantLabel || '') === (item.variantLabel || ''),
  );

  if (existingIndex >= 0) {
    const existing = baseItems[existingIndex];
    baseItems[existingIndex] = {
      ...existing,
      quantity: Math.min(100, existing.quantity + item.quantity),
      unitPriceXof: item.unitPriceXof,
    };
  } else {
    baseItems.push(item);
  }

  return saveUserCart(uid, {
    storeId: item.storeId,
    storeName: item.storeName,
    items: baseItems,
  });
}

export function computeCouponDiscount(params: {
  coupon: PromoCoupon | null;
  subtotalXof: number;
  storeId: string;
}): { discountXof: number; valid: boolean; reason?: string } {
  const { coupon, subtotalXof, storeId } = params;
  if (!coupon) return { discountXof: 0, valid: false };
  if (!coupon.isActive) return { discountXof: 0, valid: false, reason: 'Code promo inactif.' };
  if (coupon.scope === 'store' && coupon.storeId !== storeId) {
    return {
      discountXof: 0,
      valid: false,
      reason: 'Ce code promo est réservé à une autre boutique.',
    };
  }
  const now = Date.now();
  if (new Date(coupon.startsAt).getTime() > now || new Date(coupon.endsAt).getTime() < now) {
    return { discountXof: 0, valid: false, reason: 'Code promo expiré ou pas encore actif.' };
  }
  if (coupon.usedCount >= coupon.maxUses) {
    return { discountXof: 0, valid: false, reason: "Limite d'utilisation atteinte." };
  }
  if (subtotalXof < coupon.minOrderXof) {
    return {
      discountXof: 0,
      valid: false,
      reason: `Montant minimum requis : ${coupon.minOrderXof} FCFA.`,
    };
  }
  const rawDiscount =
    coupon.discountType === 'percent'
      ? Math.round((subtotalXof * coupon.discountValue) / 100)
      : Math.round(coupon.discountValue);

  return {
    discountXof: Math.min(subtotalXof, Math.max(0, rawDiscount)),
    valid: true,
  };
}

export async function placeTransactionalOrder(params: {
  buyerUid: string;
  buyerName: string;
  buyerPhone: string;
  deliveryCity: string;
  deliveryAddress: string;
  deliveryZoneLabel?: string;
  deliveryDelayLabel?: string;
  deliveryHandoverMode?: string;
  explicitDeliveryFeeXof?: number;
  paymentMethod: PaymentMethod;
  paymentProvider?: PaymentProviderCode;
  paymentStatus?: PaymentStatus;
  paymentReference?: string;
  coupon?: PromoCoupon | null;
  commissionRules?: CommissionRule[];
  notes?: string;
  cart: Cart;
  parentGroupId?: string;
}): Promise<Order> {
  if (!params.cart.storeId || params.cart.items.length === 0) {
    throw new Error('Votre panier est vide.');
  }

  const orderId = generateId('ord');
  const orderNumber = `ED-${Date.now().toString().slice(-6)}`;
  const storeRef = doc(db, 'stores', params.cart.storeId);
  const settingsRef = doc(db, 'system_settings', 'marketplace_global');
  const orderRef = doc(db, 'orders', orderId);
  const cartRef = doc(db, 'carts', params.buyerUid);

  // Pre-fetch active commission rules outside tx if not provided
  let commissionRules = params.commissionRules;
  if (!commissionRules) {
    try {
      const rulesSnap = await getDocs(
        query(collection(db, 'commission_rules'), where('isActive', '==', true), limit(50)),
      );
      commissionRules = rulesSnap.docs.map((d) => d.data() as CommissionRule);
    } catch {
      commissionRules = [];
    }
  }

  try {
    const createdOrder = await runTransaction(db, async (tx) => {
      const storeSnap = await tx.get(storeRef);
      if (!storeSnap.exists()) {
        throw new Error(
          "Cette boutique n'est pas encore enregistrée en base active. Connectez-vous en administrateur pour initialiser le catalogue.",
        );
      }
      const storeData = storeSnap.data() as Store;
      if (storeData.verificationStatus !== 'approved' || !storeData.isActive) {
        throw new Error('Cette boutique est actuellement suspendue ou non approuvée.');
      }

      const settingsSnap = await tx.get(settingsRef);
      const settings = settingsSnap.exists()
        ? (settingsSnap.data() as SystemSetting)
        : {
            defaultCommissionRate: MARKETPLACE_CONFIG.defaultCommissionRate,
            defaultDeliveryFeeXof: MARKETPLACE_CONFIG.defaultDeliveryFeeXof,
            freeDeliveryThresholdXof: MARKETPLACE_CONFIG.freeDeliveryThresholdXof,
          };

      let authoritativeCoupon: PromoCoupon | null = null;
      const couponRef = params.coupon ? doc(db, 'coupons', params.coupon.id) : null;
      if (couponRef) {
        const couponSnap = await tx.get(couponRef);
        if (couponSnap.exists()) {
          authoritativeCoupon = couponSnap.data() as PromoCoupon;
        }
      }

      const verifiedItems: Array<{
        productRef: ReturnType<typeof doc>;
        product: Product;
        cartItem: CartItem;
        unitPriceXof: number;
      }> = [];

      for (const cartItem of params.cart.items) {
        if (cartItem.storeId !== storeData.id) {
          throw new Error(
            'Le panier mono-vendeur ne peut contenir que des articles de la même boutique.',
          );
        }
        const productRef = doc(db, 'products', cartItem.productId);
        const prodSnap = await tx.get(productRef);
        if (!prodSnap.exists()) {
          throw new Error(`Produit introuvable : ${cartItem.productName}`);
        }
        const product = prodSnap.data() as Product;
        if (product.status !== 'published' || product.moderationStatus === 'removed') {
          throw new Error(`Le produit "${product.name}" n'est plus disponible.`);
        }
        if (product.stockQuantity < cartItem.quantity) {
          throw new Error(
            `Stock insuffisant pour "${product.name}" (${product.stockQuantity} disponible(s)).`,
          );
        }

        // Authoritative price from Firestore (never trust client cart cached price)
        let authoritativePrice = product.priceXof;
        if (cartItem.variantLabel && product.variants?.length) {
          const matchedVariant = product.variants.find((v) => v.label === cartItem.variantLabel);
          if (matchedVariant?.priceOverrideXof) {
            authoritativePrice = matchedVariant.priceOverrideXof;
          }
        }

        verifiedItems.push({
          productRef,
          product,
          cartItem,
          unitPriceXof: authoritativePrice,
        });
      }

      const preliminarySubtotal = verifiedItems.reduce(
        (sum, v) => sum + v.unitPriceXof * v.cartItem.quantity,
        0,
      );

      let discountXof = 0;
      let appliedCouponCode: string | undefined;
      if (authoritativeCoupon && couponRef) {
        const couponEval = computeCouponDiscount({
          coupon: authoritativeCoupon,
          subtotalXof: preliminarySubtotal,
          storeId: storeData.id,
        });
        if (couponEval.valid) {
          discountXof = couponEval.discountXof;
          appliedCouponCode = authoritativeCoupon.code;
          tx.update(couponRef, { usedCount: authoritativeCoupon.usedCount + 1 });
        }
      }

      const categoryIds = Array.from(
        new Set(verifiedItems.map((v) => v.product.categoryId)),
      );
      const commissionResolution = resolveCommissionRule({
        storeId: storeData.id,
        storeName: storeData.name,
        storeCommissionRate: storeData.commissionRate,
        categoryIds,
        rules: commissionRules || [],
        globalDefaultRate: settings.defaultCommissionRate,
      });

      const financials = computeOrderFinancials({
        items: verifiedItems.map((v) => ({
          unitPriceXof: v.unitPriceXof,
          quantity: v.cartItem.quantity,
        })),
        commissionRate: commissionResolution.rate,
        defaultDeliveryFeeXof: settings.defaultDeliveryFeeXof,
        freeDeliveryThresholdXof: settings.freeDeliveryThresholdXof,
        discountXof,
        explicitDeliveryFeeXof: params.explicitDeliveryFeeXof,
      });

      const resolvedProvider: PaymentProviderCode = params.paymentProvider || 'cod';
      const resolvedPaymentStatus: PaymentStatus = params.paymentStatus || 'pending';

      const orderDoc: Record<string, unknown> = {
        id: orderId,
        orderNumber,
        buyerUid: params.buyerUid,
        buyerName: params.buyerName.trim(),
        buyerPhone: params.buyerPhone.trim(),
        storeId: storeData.id,
        storeName: storeData.name,
        storeOwnerUid: storeData.ownerUid,
        deliveryCity: params.deliveryCity.trim(),
        deliveryAddress: params.deliveryAddress.trim(),
        paymentMethod: params.paymentMethod,
        paymentProvider: resolvedProvider,
        paymentStatus: resolvedPaymentStatus,
        status: 'pending',
        subtotalXof: financials.subtotalXof,
        discountXof: financials.discountXof,
        deliveryFeeXof: financials.deliveryFeeXof,
        commissionRate: financials.commissionRate,
        commissionScope: commissionResolution.appliedScope,
        commissionRuleLabel: commissionResolution.appliedLabel,
        commissionXof: financials.commissionXof,
        sellerNetXof: financials.sellerNetXof,
        totalXof: financials.totalXof,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.parentGroupId) orderDoc.parentGroupId = params.parentGroupId;
      if (appliedCouponCode) orderDoc.couponCode = appliedCouponCode;
      if (params.deliveryZoneLabel) orderDoc.deliveryZoneLabel = params.deliveryZoneLabel;
      if (params.deliveryDelayLabel) orderDoc.deliveryDelayLabel = params.deliveryDelayLabel;
      if (params.deliveryHandoverMode) orderDoc.deliveryHandoverMode = params.deliveryHandoverMode;
      if (params.paymentReference) orderDoc.paymentReference = params.paymentReference;
      if (params.notes?.trim()) orderDoc.notes = params.notes.trim();

      tx.set(orderRef, orderDoc);

      verifiedItems.forEach((entry, index) => {
        const itemId = `${orderId}_item_${index + 1}`;
        tx.set(doc(db, 'orders', orderId, 'items', itemId), {
          id: itemId,
          orderId,
          productId: entry.product.id,
          productName: entry.product.name,
          sku: entry.product.sku,
          categoryId: entry.product.categoryId,
          ...(entry.cartItem.variantLabel ? { variantLabel: entry.cartItem.variantLabel } : {}),
          quantity: entry.cartItem.quantity,
          unitPriceXof: entry.unitPriceXof,
          lineTotalXof: entry.unitPriceXof * entry.cartItem.quantity,
        });

        tx.update(entry.productRef, {
          stockQuantity: entry.product.stockQuantity - entry.cartItem.quantity,
          salesCount: (entry.product.salesCount || 0) + entry.cartItem.quantity,
          updatedAt: serverTimestamp(),
        });
      });

      const historyId = `${orderId}_hist_init`;
      tx.set(doc(db, 'orders', orderId, 'status_history', historyId), {
        id: historyId,
        orderId,
        status: 'pending',
        note: `Commande enregistrée (${resolvedProvider === 'cod' ? 'paiement à la livraison' : resolvedProvider}).`,
        actorUid: params.buyerUid,
        actorRole: 'CUSTOMER',
        createdAt: serverTimestamp(),
      });

      // Internal accounting wallet ledger entry (non-bank ledger)
      const ledgerId = generateId('led');
      tx.set(doc(db, 'wallet_ledger', ledgerId), {
        id: ledgerId,
        storeId: storeData.id,
        ownerUid: storeData.ownerUid,
        orderId,
        orderNumber,
        entryType: 'sale_pending',
        amountXof: financials.sellerNetXof,
        direction: 'credit',
        description: `Vente en attente (${orderNumber}) — Net après ${(financials.commissionRate * 100).toFixed(1)}% de commission`,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      // Notify seller
      const notifId = generateId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: storeData.ownerUid,
        title: `Nouvelle commande ${orderNumber}`,
        body: `Montant : ${financials.totalXof} FCFA · Net vendeur : ${financials.sellerNetXof} FCFA (${params.deliveryCity})`,
        type: 'order',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      if (!params.parentGroupId) {
        tx.delete(cartRef);
      }

      return {
        ...(orderDoc as unknown as Order),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    return createdOrder;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

/**
 * Architecture V2 Multi-Vendeurs :
 * Regroupe un panier multi-boutiques par vendeur pour calculer des sous-commandes
 * indépendantes (frais de livraison, délais et commissions propres à chaque boutique).
 */
export function splitCartByVendor(items: CartItem[]): Array<{
  storeId: string;
  storeName: string;
  items: CartItem[];
  subtotalXof: number;
}> {
  const grouped = new Map<
    string,
    { storeId: string; storeName: string; items: CartItem[]; subtotalXof: number }
  >();
  for (const item of items) {
    const existing = grouped.get(item.storeId);
    const line = Math.round(item.unitPriceXof) * Math.round(item.quantity);
    if (existing) {
      existing.items.push(item);
      existing.subtotalXof += line;
    } else {
      grouped.set(item.storeId, {
        storeId: item.storeId,
        storeName: item.storeName,
        items: [item],
        subtotalXof: line,
      });
    }
  }
  return Array.from(grouped.values());
}

export function buildParentOrderGroupSummary(params: {
  buyerUid: string;
  subOrders: Order[];
  paymentProvider: PaymentProviderCode;
}): ParentOrderGroup {
  const id = generateId('grp');
  const totalItemsXof = params.subOrders.reduce((s, o) => s + o.subtotalXof, 0);
  const totalDeliveryXof = params.subOrders.reduce((s, o) => s + o.deliveryFeeXof, 0);
  const totalDiscountXof = params.subOrders.reduce((s, o) => s + (o.discountXof || 0), 0);
  const grandTotalXof = params.subOrders.reduce((s, o) => s + o.totalXof, 0);

  return {
    id,
    groupNumber: `GRP-${Date.now().toString().slice(-6)}`,
    buyerUid: params.buyerUid,
    totalItemsXof,
    totalDeliveryXof,
    totalDiscountXof,
    grandTotalXof,
    subOrderIds: params.subOrders.map((o) => o.id),
    paymentProvider: params.paymentProvider,
    paymentStatus: 'pending',
    createdAt: new Date(),
  };
}
