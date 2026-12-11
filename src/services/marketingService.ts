import {
  collection,
  deleteDoc,
  doc,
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
import type { BannerItem, MarketingCampaign, PromoCoupon } from '../types/marketplace.ts';
import { generateId } from '../utils/format.ts';

export async function fetchCoupons(storeId?: string): Promise<PromoCoupon[]> {
  try {
    const q = storeId
      ? query(collection(db, 'coupons'), where('storeId', '==', storeId), limit(40))
      : query(collection(db, 'coupons'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PromoCoupon);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coupons');
  }
}

export async function findCouponByCode(code: string): Promise<PromoCoupon | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'coupons'), where('code', '==', normalized), limit(1)),
    );
    return snap.docs[0] ? (snap.docs[0].data() as PromoCoupon) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `coupons/${normalized}`);
  }
}

export async function createPromoCoupon(params: {
  code: string;
  scope: 'platform' | 'store';
  storeId?: string;
  discountType: 'percent' | 'fixed_xof';
  discountValue: number;
  minOrderXof: number;
  maxUses: number;
  startsAt: string;
  endsAt: string;
  createdBy: string;
}): Promise<PromoCoupon> {
  const id = generateId('cpn');
  const couponData: Record<string, unknown> = {
    id,
    code: params.code.trim().toUpperCase(),
    scope: params.scope,
    discountType: params.discountType,
    discountValue: Math.round(params.discountValue),
    minOrderXof: Math.round(params.minOrderXof),
    maxUses: Math.round(params.maxUses),
    usedCount: 0,
    startsAt: params.startsAt,
    endsAt: params.endsAt,
    isActive: true,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  };
  if (params.storeId) couponData.storeId = params.storeId;

  try {
    await setDoc(doc(db, 'coupons', id), couponData);
    return { ...(couponData as unknown as PromoCoupon), createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `coupons/${id}`);
  }
}

export async function toggleCouponActive(couponId: string, isActive: boolean) {
  try {
    await updateDoc(doc(db, 'coupons', couponId), { isActive });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `coupons/${couponId}`);
  }
}

export async function fetchMarketingCampaigns(params?: {
  ownerUid?: string;
  onlyApprovedActive?: boolean;
}): Promise<MarketingCampaign[]> {
  try {
    let q = query(collection(db, 'marketing_campaigns'), limit(60));
    if (params?.ownerUid) {
      q = query(
        collection(db, 'marketing_campaigns'),
        where('ownerUid', '==', params.ownerUid),
        limit(40),
      );
    } else if (params?.onlyApprovedActive) {
      q = query(
        collection(db, 'marketing_campaigns'),
        where('approvalStatus', '==', 'approved'),
        where('isActive', '==', true),
        limit(25),
      );
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MarketingCampaign);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'marketing_campaigns');
  }
}

export async function createMarketingCampaign(params: {
  title: string;
  campaignType: MarketingCampaign['campaignType'];
  storeId?: string;
  storeName?: string;
  ownerUid: string;
  productId?: string;
  productName?: string;
  bannerImageUrl?: string;
  budgetXof: number;
  startsAt: string;
  endsAt: string;
  autoApproveAsAdmin?: boolean;
}): Promise<MarketingCampaign> {
  const id = generateId('camp');
  const data: Record<string, unknown> = {
    id,
    title: params.title.trim(),
    campaignType: params.campaignType,
    ownerUid: params.ownerUid,
    budgetXof: Math.round(params.budgetXof),
    impressions: 0,
    clicks: 0,
    startsAt: params.startsAt,
    endsAt: params.endsAt,
    approvalStatus: params.autoApproveAsAdmin ? 'approved' : 'pending',
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.storeId) data.storeId = params.storeId;
  if (params.storeName) data.storeName = params.storeName;
  if (params.productId) data.productId = params.productId;
  if (params.productName) data.productName = params.productName;
  if (params.bannerImageUrl?.trim()) data.bannerImageUrl = params.bannerImageUrl.trim();

  try {
    await setDoc(doc(db, 'marketing_campaigns', id), data);
    return {
      ...(data as unknown as MarketingCampaign),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `marketing_campaigns/${id}`);
  }
}

export async function adminReviewCampaign(
  campaignId: string,
  approvalStatus: 'approved' | 'rejected',
  productId?: string,
) {
  try {
    await updateDoc(doc(db, 'marketing_campaigns', campaignId), {
      approvalStatus,
      isActive: approvalStatus === 'approved',
      updatedAt: serverTimestamp(),
    });
    if (productId) {
      await updateDoc(doc(db, 'products', productId), {
        isSponsored: approvalStatus === 'approved',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `marketing_campaigns/${campaignId}`);
  }
}

export async function recordCampaignMetric(
  campaignId: string,
  field: 'impressions' | 'clicks',
  nextValue: number,
) {
  try {
    await updateDoc(doc(db, 'marketing_campaigns', campaignId), {
      [field]: Math.max(0, Math.round(nextValue)),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking analytics counter
  }
}

export async function fetchBanners(onlyActive = true): Promise<BannerItem[]> {
  try {
    const q = onlyActive
      ? query(collection(db, 'banners'), where('isActive', '==', true), limit(15))
      : query(collection(db, 'banners'), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as BannerItem)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function saveBanner(banner: Omit<BannerItem, 'id'> & { id?: string }): Promise<BannerItem> {
  const id = banner.id || generateId('ban');
  const payload: BannerItem = {
    id,
    title: banner.title.trim(),
    subtitle: banner.subtitle.trim(),
    ctaLabel: banner.ctaLabel.trim(),
    targetRoute: banner.targetRoute.trim() || 'catalog',
    ...(banner.imageUrl?.trim() ? { imageUrl: banner.imageUrl.trim() } : {}),
    isActive: banner.isActive,
    sortOrder: Math.round(banner.sortOrder || 1),
  };
  try {
    await setDoc(doc(db, 'banners', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${id}`);
  }
}

export async function deleteBanner(bannerId: string) {
  try {
    await deleteDoc(doc(db, 'banners', bannerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banners/${bannerId}`);
  }
}
