export type AppRole =
  | 'CUSTOMER'
  | 'SELLER'
  | 'DELIVERY_AGENT'
  | 'SUPPORT_AGENT'
  | 'ADMIN'
  | 'SUPER_ADMIN';

export type WorkspaceSpace =
  | 'CUSTOMER'
  | 'SELLER'
  | 'DELIVERY_AGENT'
  | 'SUPPORT_AGENT'
  | 'ADMIN';

export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type AccountStatus = 'active' | 'suspended';
export type ProductCondition = 'new' | 'used' | 'refurbished';
export type ProductStatus = 'draft' | 'published' | 'archived';
export type ModerationStatus = 'approved' | 'pending' | 'rejected' | 'removed';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentMethod =
  | 'cash_on_delivery'
  | 'mobile_money_on_delivery'
  | 'online_mobile_money'
  | 'online_card';

export type PaymentProviderCode =
  | 'cod'
  | 'fedapay'
  | 'kkiapay'
  | 'cinetpay'
  | 'dev_simulation';

export type PaymentStatus =
  | 'pending'
  | 'authorized'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export type SupportTicketCategory =
  | 'payment'
  | 'delivery'
  | 'product'
  | 'seller'
  | 'refund'
  | 'account'
  | 'other'
  | 'order_issue'
  | 'seller_inquiry'
  | 'technical'
  | 'general';

export interface UserProfile {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  activeSpace: WorkspaceSpace;
  accountStatus?: AccountStatus;
  notificationPrefs?: {
    inApp: boolean;
    emailSummary: boolean;
    whatsappUpdates: boolean;
  };
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  city?: string;
  emailVerified: boolean;
  updatedAt: unknown;
}

export interface UserRoleDoc {
  uid: string;
  roles: AppRole[];
  accountStatus?: AccountStatus;
  updatedAt: unknown;
  updatedBy: string;
}

export interface SellerProfile {
  uid: string;
  businessName: string;
  ifuNumber?: string;
  phone: string;
  city: string;
  verificationStatus: VerificationStatus;
  rejectionReason?: string;
  commissionRate: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface DeliveryZone {
  id: string;
  cityOrZone: string;
  feeXof: number;
  estimatedDelay: string;
  isActive: boolean;
}

export interface DeliveryPartner {
  id: string;
  name: string;
  phone: string;
  coverage: string;
}

export interface Store {
  id: string;
  ownerUid: string;
  name: string;
  slug: string;
  description: string;
  logoUrl?: string;
  bannerUrl?: string;
  city: string;
  country: string;
  phone: string;
  whatsappPhone?: string;
  deliveryInfo?: string;
  deliveryZones?: DeliveryZone[];
  deliveryPartners?: DeliveryPartner[];
  handoverModes?: string[];
  commissionRate: number;
  verificationStatus: VerificationStatus;
  isActive: boolean;
  ratingAvg?: number;
  reviewCount?: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SellerDocument {
  id: string;
  storeId: string;
  ownerUid: string;
  docType: 'CNI' | 'RCCM' | 'IFU' | 'PASSEPORT';
  docReference: string;
  status: VerificationStatus;
  createdAt: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  country?: string;
  isActive: boolean;
}

export interface ProductVariant {
  id: string;
  label: string;
  priceOverrideXof?: number;
  stockQuantity: number;
}

export interface ProductAttribute {
  key: string;
  value: string;
}

export interface Product {
  id: string;
  storeId: string;
  storeName: string;
  ownerUid: string;
  name: string;
  sku: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  categoryName: string;
  subCategoryName?: string;
  brandName?: string;
  priceXof: number;
  oldPriceXof?: number;
  stockQuantity: number;
  condition: ProductCondition;
  images: string[];
  variants?: ProductVariant[];
  attributes?: ProductAttribute[];
  status: ProductStatus;
  moderationStatus?: ModerationStatus;
  moderationReason?: string;
  isFeatured?: boolean;
  isSponsored?: boolean;
  salesCount?: number;
  ratingAvg?: number;
  reviewCount?: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  storeId: string;
  authorUid: string;
  authorName: string;
  rating: number;
  comment: string;
  imageUrl?: string;
  isVerifiedPurchase?: boolean;
  sellerReply?: string;
  sellerReplyAt?: unknown;
  reportCount?: number;
  moderationStatus?: 'visible' | 'flagged' | 'hidden';
  createdAt: unknown;
  updatedAt?: unknown;
}

export interface Address {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  district: string;
  landmark?: string;
  country: string;
  isDefault: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  sku: string;
  storeId: string;
  storeName: string;
  categoryId?: string;
  variantLabel?: string;
  unitPriceXof: number;
  quantity: number;
  imageUrl?: string;
}

export interface Cart {
  userId: string;
  storeId?: string;
  storeName?: string;
  items: CartItem[];
  updatedAt: unknown;
}

export interface CommissionRule {
  id: string;
  scope: 'global' | 'category' | 'store';
  targetId?: string;
  targetLabel: string;
  rate: number;
  isActive: boolean;
  notes?: string;
  updatedBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CommissionResolution {
  appliedRuleId: string;
  appliedScope: 'store' | 'category' | 'global';
  appliedLabel: string;
  rate: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  parentGroupId?: string;
  buyerUid: string;
  buyerName: string;
  buyerPhone: string;
  storeId: string;
  storeName: string;
  storeOwnerUid: string;
  deliveryCity: string;
  deliveryAddress: string;
  deliveryZoneLabel?: string;
  deliveryDelayLabel?: string;
  deliveryPartnerName?: string;
  deliveryHandoverMode?: string;
  paymentMethod: PaymentMethod;
  paymentProvider?: PaymentProviderCode;
  paymentReference?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotalXof: number;
  discountXof?: number;
  couponCode?: string;
  deliveryFeeXof: number;
  commissionRate: number;
  commissionScope?: 'store' | 'category' | 'global';
  commissionRuleLabel?: string;
  commissionXof: number;
  sellerNetXof: number;
  totalXof: number;
  notes?: string;
  assignedDeliveryUid?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  sku: string;
  categoryId?: string;
  variantLabel?: string;
  quantity: number;
  unitPriceXof: number;
  lineTotalXof: number;
}

export interface OrderStatusHistory {
  id: string;
  orderId: string;
  status: OrderStatus;
  note?: string;
  actorUid: string;
  actorRole: WorkspaceSpace;
  createdAt: unknown;
}

export interface PaymentTransaction {
  id: string;
  orderId: string;
  orderNumber: string;
  buyerUid: string;
  storeId: string;
  provider: PaymentProviderCode;
  method: PaymentMethod;
  amountXof: number;
  currency: 'XOF';
  status: PaymentStatus;
  externalRef?: string;
  isSimulation: boolean;
  verificationSource: 'server_webhook' | 'server_verify' | 'cod_delivery' | 'simulation';
  failureReason?: string;
  refundedXof?: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WalletLedgerEntry {
  id: string;
  storeId: string;
  ownerUid: string;
  orderId?: string;
  orderNumber?: string;
  entryType: 'sale_pending' | 'sale_available' | 'commission' | 'refund' | 'blocked' | 'withdrawal';
  amountXof: number;
  direction: 'credit' | 'debit';
  description: string;
  status: 'pending' | 'available' | 'blocked' | 'settled';
  createdAt: unknown;
}

export interface SellerWalletSummary {
  storeId: string;
  pendingXof: number;
  availableXof: number;
  blockedXof: number;
  withdrawnXof: number;
  totalSalesXof: number;
  totalCommissionsXof: number;
  totalRefundsXof: number;
  isAccountingLedgerOnly: true;
}

export interface PromoCoupon {
  id: string;
  code: string;
  scope: 'platform' | 'store';
  storeId?: string;
  discountType: 'percent' | 'fixed_xof';
  discountValue: number;
  minOrderXof: number;
  maxUses: number;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  createdBy: string;
  createdAt: unknown;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  campaignType: 'sponsored_product' | 'banner' | 'official_promo';
  storeId?: string;
  storeName?: string;
  ownerUid: string;
  productId?: string;
  productName?: string;
  bannerImageUrl?: string;
  targetUrl?: string;
  budgetXof: number;
  impressions: number;
  clicks: number;
  startsAt: string;
  endsAt: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  isActive: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Conversation {
  id: string;
  participantUids: string[];
  channelType: 'buyer_seller' | 'buyer_support' | 'seller_support';
  storeId?: string;
  storeName?: string;
  orderId?: string;
  subject: string;
  lastMessagePreview: string;
  unreadByUids: string[];
  isBlocked?: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderRole: WorkspaceSpace;
  body: string;
  readByUids: string[];
  createdAt: unknown;
}

export interface Favorite {
  id: string;
  userId: string;
  productId: string;
  storeId: string;
  productName: string;
  priceXof: number;
  imageUrl?: string;
  createdAt: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'order' | 'seller' | 'support' | 'system' | 'marketing' | 'message';
  isRead: boolean;
  createdAt: unknown;
}

export interface SupportTicket {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  orderId?: string;
  subject: string;
  category: SupportTicketCategory;
  description: string;
  attachmentUrls?: string[];
  assignedAgentUid?: string;
  status: TicketStatus;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'CUSTOMER' | 'SELLER' | 'SUPPORT_AGENT' | 'ADMIN';
  body: string;
  createdAt: unknown;
}

export interface Publication {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  category: 'announcement' | 'promotion' | 'seller_spotlight';
  isPublished: boolean;
  createdAt: unknown;
}

export interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetRoute: string;
  imageUrl?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface SystemSetting {
  id: string;
  defaultCommissionRate: number;
  defaultDeliveryFeeXof: number;
  freeDeliveryThresholdXof: number;
  currency: 'XOF';
  activePaymentProvider?: PaymentProviderCode;
  whatsappSupportNumber?: string;
  whatsappApiConfigured?: boolean;
  updatedAt: unknown;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: unknown;
}

// V2 Multi-vendor cart & split order architecture types
export interface ParentOrderGroup {
  id: string;
  groupNumber: string;
  buyerUid: string;
  totalItemsXof: number;
  totalDeliveryXof: number;
  totalDiscountXof: number;
  grandTotalXof: number;
  subOrderIds: string[];
  paymentProvider: PaymentProviderCode;
  paymentStatus: PaymentStatus;
  createdAt: unknown;
}
