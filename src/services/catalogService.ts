import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import type {
  BannerItem,
  Brand,
  Category,
  CommissionRule,
  MarketingCampaign,
  Order,
  Product,
  ProductReview,
  Publication,
  Store,
  SystemSetting,
} from '../types/marketplace.ts';
import { DEFAULT_SYSTEM_SETTINGS } from '../config/marketplace.ts';
import { generateId } from '../utils/format.ts';

export interface PublicMarketplaceSnapshot {
  categories: Category[];
  brands: Brand[];
  stores: Store[];
  products: Product[];
  publications: Publication[];
  banners: BannerItem[];
  commissionRules: CommissionRule[];
  campaigns: MarketingCampaign[];
  settings: SystemSetting;
}

export async function fetchPublicMarketplace(): Promise<PublicMarketplaceSnapshot> {
  try {
    const [
      catSnap,
      brandSnap,
      storeSnap,
      prodSnap,
      pubSnap,
      settingsSnap,
      rulesSnap,
      campSnap,
      bannerSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'categories'), where('isActive', '==', true), limit(40))),
      getDocs(query(collection(db, 'brands'), where('isActive', '==', true), limit(40))),
      getDocs(
        query(
          collection(db, 'stores'),
          where('verificationStatus', '==', 'approved'),
          where('isActive', '==', true),
          limit(40),
        ),
      ),
      getDocs(query(collection(db, 'products'), where('status', '==', 'published'), limit(80))),
      getDocs(query(collection(db, 'publications'), where('isPublished', '==', true), limit(15))),
      getDoc(doc(db, 'system_settings', 'marketplace_global')),
      getDocs(query(collection(db, 'commission_rules'), where('isActive', '==', true), limit(50))).catch(
        () => null,
      ),
      getDocs(
        query(
          collection(db, 'marketing_campaigns'),
          where('approvalStatus', '==', 'approved'),
          where('isActive', '==', true),
          limit(20),
        ),
      ).catch(() => null),
      getDocs(query(collection(db, 'banners'), where('isActive', '==', true), limit(10))).catch(
        () => null,
      ),
    ]);

    const liveProducts = prodSnap.docs
      .map((d) => d.data() as Product)
      .filter((p) => p.moderationStatus !== 'removed' && p.moderationStatus !== 'rejected');
    const liveStores = storeSnap.docs.map((d) => d.data() as Store);
    const liveCategories = catSnap.docs
      .map((d) => d.data() as Category)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const liveBrands = brandSnap.docs.map((d) => d.data() as Brand);
    const livePublications = pubSnap.docs.map((d) => d.data() as Publication);
    const settings: SystemSetting = settingsSnap.exists()
      ? (settingsSnap.data() as SystemSetting)
      : { ...DEFAULT_SYSTEM_SETTINGS, updatedAt: new Date() };
    const commissionRules = rulesSnap ? rulesSnap.docs.map((d) => d.data() as CommissionRule) : [];
    const campaigns = campSnap ? campSnap.docs.map((d) => d.data() as MarketingCampaign) : [];
    const banners = bannerSnap
      ? bannerSnap.docs.map((d) => d.data() as BannerItem).sort((a, b) => a.sortOrder - b.sortOrder)
      : [];

    return {
      categories: liveCategories,
      brands: liveBrands,
      stores: liveStores,
      products: liveProducts,
      publications: livePublications,
      banners,
      commissionRules,
      campaigns,
      settings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function checkUserVerifiedPurchase(
  buyerUid: string,
  productId: string,
): Promise<boolean> {
  try {
    const ordersSnap = await getDocs(
      query(
        collection(db, 'orders'),
        where('buyerUid', '==', buyerUid),
        where('status', '==', 'delivered'),
        limit(30),
      ),
    );
    const deliveredOrders = ordersSnap.docs.map((d) => d.data() as Order);
    for (const ord of deliveredOrders) {
      const itemsSnap = await getDocs(
        query(
          collection(db, 'orders', ord.id, 'items'),
          where('productId', '==', productId),
          limit(1),
        ),
      );
      if (!itemsSnap.empty) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function fetchProductReviews(productId: string): Promise<ProductReview[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'product_reviews'),
        where('productId', '==', productId),
        where('moderationStatus', 'in', ['visible', 'flagged']),
        limit(40),
      ),
    );
    return snap.docs
      .map((d) => d.data() as ProductReview)
      .sort((a, b) => {
        const ta =
          a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
            ? (a.createdAt as { toMillis: () => number }).toMillis()
            : new Date(a.createdAt as string | number | Date).getTime() || 0;
        const tb =
          b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
            ? (b.createdAt as { toMillis: () => number }).toMillis()
            : new Date(b.createdAt as string | number | Date).getTime() || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_reviews');
  }
}

export async function submitProductReview(params: {
  productId: string;
  storeId: string;
  authorUid: string;
  authorName: string;
  rating: number;
  comment: string;
  imageUrl?: string;
}): Promise<ProductReview> {
  const id = generateId('rev');
  const isVerifiedPurchase = await checkUserVerifiedPurchase(params.authorUid, params.productId);
  const reviewDoc: Record<string, unknown> = {
    id,
    productId: params.productId,
    storeId: params.storeId,
    authorUid: params.authorUid,
    authorName: params.authorName.trim(),
    rating: Math.round(params.rating),
    comment: params.comment.trim(),
    isVerifiedPurchase,
    reportCount: 0,
    moderationStatus: 'visible',
    createdAt: serverTimestamp(),
  };
  if (params.imageUrl?.trim()) reviewDoc.imageUrl = params.imageUrl.trim();

  try {
    await setDoc(doc(db, 'product_reviews', id), reviewDoc);
    return { ...(reviewDoc as unknown as ProductReview), createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `product_reviews/${id}`);
  }
}

export async function updateOwnProductReview(params: {
  reviewId: string;
  rating: number;
  comment: string;
  imageUrl?: string;
}) {
  const patch: Record<string, unknown> = {
    rating: Math.round(params.rating),
    comment: params.comment.trim(),
    updatedAt: serverTimestamp(),
  };
  if (params.imageUrl !== undefined) patch.imageUrl = params.imageUrl.trim();

  try {
    await updateDoc(doc(db, 'product_reviews', params.reviewId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_reviews/${params.reviewId}`);
  }
}

export async function deleteProductReview(reviewId: string) {
  try {
    await deleteDoc(doc(db, 'product_reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `product_reviews/${reviewId}`);
  }
}

export async function replyToProductReview(reviewId: string, sellerReply: string) {
  try {
    await updateDoc(doc(db, 'product_reviews', reviewId), {
      sellerReply: sellerReply.trim(),
      sellerReplyAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_reviews/${reviewId}`);
  }
}

export async function reportProductReview(reviewId: string, currentCount = 0) {
  try {
    await updateDoc(doc(db, 'product_reviews', reviewId), {
      reportCount: currentCount + 1,
      moderationStatus: currentCount + 1 >= 3 ? 'flagged' : 'visible',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_reviews/${reviewId}`);
  }
}

export async function adminModerateReview(
  reviewId: string,
  moderationStatus: 'visible' | 'flagged' | 'hidden',
) {
  try {
    await updateDoc(doc(db, 'product_reviews', reviewId), {
      moderationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_reviews/${reviewId}`);
  }
}

export async function fetchAllReviewsForModeration(): Promise<ProductReview[]> {
  try {
    const snap = await getDocs(query(collection(db, 'product_reviews'), limit(80)));
    return snap.docs.map((d) => d.data() as ProductReview);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_reviews');
  }
}
