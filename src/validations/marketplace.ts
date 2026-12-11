import { z } from 'zod';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const SLUG_PATTERN = /^[a-z0-9-]+$/;

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères.')
    .max(80, 'Le nom ne peut pas dépasser 80 caractères.'),
  phone: z
    .string()
    .trim()
    .max(32, 'Numéro de téléphone trop long.')
    .optional()
    .or(z.literal('')),
  city: z
    .string()
    .trim()
    .max(80, 'Nom de ville trop long.')
    .optional()
    .or(z.literal('')),
  avatarUrl: z
    .string()
    .trim()
    .max(500, "L'URL de l'avatar est trop longue.")
    .refine((val) => !val || val.startsWith('https://') || val.startsWith('/'), {
      message: "L'URL doit commencer par https:// ou /.",
    })
    .optional()
    .or(z.literal('')),
});

export const addressSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, 'Libellé requis (ex: Domicile, Bureau).')
    .max(50, 'Libellé trop long.'),
  recipientName: z
    .string()
    .trim()
    .min(2, 'Nom du destinataire requis.')
    .max(80, 'Nom trop long.'),
  phone: z
    .string()
    .trim()
    .min(6, 'Téléphone requis (ex: +229 01 97 00 00 00).')
    .max(32, 'Numéro de téléphone trop long.'),
  city: z.string().trim().min(2, 'Ville requise.').max(80),
  district: z.string().trim().min(2, 'Quartier requis.').max(100),
  landmark: z.string().trim().max(200, 'Repère trop long.').optional().or(z.literal('')),
  country: z.string().trim().min(2).max(80),
  isDefault: z.boolean(),
});

export const sellerOnboardingSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Nom commercial requis (min. 2 caractères).')
    .max(120, 'Nom commercial trop long.'),
  ifuNumber: z.string().trim().max(40, 'Numéro IFU trop long.').optional().or(z.literal('')),
  phone: z.string().trim().min(6, 'Numéro professionnel requis.').max(32),
  city: z.string().trim().min(2, 'Ville requise.').max(80),
  storeName: z
    .string()
    .trim()
    .min(2, 'Nom de la boutique requis.')
    .max(100, 'Nom de boutique trop long.'),
  storeSlug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(SLUG_PATTERN, 'Slug invalide (lettres minuscules, chiffres et tirets).'),
  description: z
    .string()
    .trim()
    .min(10, 'Décrivez votre boutique (min. 10 caractères).')
    .max(1200, 'Description limitée à 1200 caractères.'),
  deliveryInfo: z.string().trim().max(400).optional().or(z.literal('')),
  docType: z.enum(['CNI', 'RCCM', 'IFU', 'PASSEPORT']),
  docReference: z
    .string()
    .trim()
    .min(3, 'Référence du justificatif requise.')
    .max(80, 'Référence trop longue.'),
});

export const storeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(1200),
  city: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(32),
  whatsappPhone: z.string().trim().max(32).optional().or(z.literal('')),
  deliveryInfo: z.string().trim().max(400).optional().or(z.literal('')),
  logoUrl: z.string().trim().max(500).optional().or(z.literal('')),
  bannerUrl: z.string().trim().max(500).optional().or(z.literal('')),
  isActive: z.boolean(),
});

export const productFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Nom du produit requis (min. 3 caractères).')
    .max(140, 'Nom trop long (max. 140).'),
  sku: z
    .string()
    .trim()
    .min(2, 'Référence SKU requise.')
    .max(50, 'Référence SKU trop longue.'),
  shortDescription: z
    .string()
    .trim()
    .min(5, 'Résumé court requis (min. 5 caractères).')
    .max(240, 'Résumé limité à 240 caractères.'),
  description: z
    .string()
    .trim()
    .min(10, 'Description détaillée requise (min. 10 caractères).')
    .max(3000, 'Description limitée à 3000 caractères.'),
  categoryId: z.string().trim().min(1, 'Catégorie requise.').regex(ID_PATTERN),
  subCategoryName: z.string().trim().max(80).optional().or(z.literal('')),
  brandName: z.string().trim().max(80).optional().or(z.literal('')),
  priceXof: z
    .number()
    .int('Le prix doit être un entier en FCFA.')
    .min(100, 'Prix minimum : 100 FCFA.')
    .max(50000000, 'Prix maximum dépassé.'),
  oldPriceXof: z.number().int().min(0).max(50000000).optional(),
  stockQuantity: z
    .number()
    .int('Le stock doit être un entier.')
    .min(0, 'Le stock ne peut pas être négatif.')
    .max(100000),
  condition: z.enum(['new', 'used', 'refurbished']),
  imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['draft', 'published', 'archived']),
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .min(5, 'Votre avis doit comporter au moins 5 caractères.')
    .max(1000, 'Avis limité à 1000 caractères.'),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith('https://') || v.startsWith('/'), {
      message: "L'URL d'image doit commencer par https:// ou /.",
    })
    .optional()
    .or(z.literal('')),
});

export const checkoutSchema = z.object({
  buyerName: z.string().trim().min(2, 'Nom complet requis.').max(80),
  buyerPhone: z.string().trim().min(6, 'Téléphone requis pour le livreur.').max(32),
  deliveryCity: z.string().trim().min(2, 'Ville requise.').max(80),
  deliveryAddress: z
    .string()
    .trim()
    .min(5, 'Adresse détaillée requise (quartier, rue, repère).')
    .max(300),
  paymentMethod: z.enum([
    'cash_on_delivery',
    'mobile_money_on_delivery',
    'online_mobile_money',
    'online_card',
  ]),
  paymentProvider: z.enum(['cod', 'fedapay', 'kkiapay', 'cinetpay', 'dev_simulation']),
  couponCode: z.string().trim().max(32).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export const supportTicketSchema = z.object({
  userName: z.string().trim().min(2, 'Nom requis.').max(80),
  userEmail: z.string().trim().email('Adresse e-mail invalide.').max(254),
  orderId: z.string().trim().max(128).optional().or(z.literal('')),
  subject: z.string().trim().min(4, 'Objet requis (min. 4 caractères).').max(150),
  category: z.enum([
    'payment',
    'delivery',
    'product',
    'seller',
    'refund',
    'account',
    'other',
    'order_issue',
    'seller_inquiry',
    'technical',
    'general',
  ]),
  description: z
    .string()
    .trim()
    .min(10, 'Veuillez détailler votre demande (min. 10 caractères).')
    .max(2000),
  attachmentUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith('https://') || v.startsWith('/'), {
      message: 'Lien de pièce jointe invalide (https:// ou /).',
    })
    .optional()
    .or(z.literal('')),
});

export const ticketMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Le message ne peut pas être vide.')
    .max(1500, 'Message limité à 1500 caractères.'),
});

export const commissionRuleSchema = z.object({
  scope: z.enum(['global', 'category', 'store']),
  targetId: z.string().trim().max(128).optional().or(z.literal('')),
  targetLabel: z.string().trim().min(2, 'Libellé requis.').max(120),
  ratePercent: z.number().min(0, 'Min 0%').max(40, 'Max 40%'),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
  isActive: z.boolean(),
});

export const deliveryZoneSchema = z.object({
  cityOrZone: z.string().trim().min(2, 'Zone requise.').max(80),
  feeXof: z.number().int().min(0).max(500000),
  estimatedDelay: z.string().trim().min(2, 'Délai requis.').max(80),
});

export const promoCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Code promo requis (3 à 24 caractères).')
    .max(24)
    .regex(/^[A-Z0-9_-]+$/, 'Lettres majuscules, chiffres et tirets uniquement.'),
  discountType: z.enum(['percent', 'fixed_xof']),
  discountValue: z.number().int().min(1),
  minOrderXof: z.number().int().min(0),
  maxUses: z.number().int().min(1).max(100000),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
});

export const marketingCampaignSchema = z.object({
  title: z.string().trim().min(4).max(120),
  campaignType: z.enum(['sponsored_product', 'banner', 'official_promo']),
  productId: z.string().trim().max(128).optional().or(z.literal('')),
  budgetXof: z.number().int().min(0).max(50000000),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
});
