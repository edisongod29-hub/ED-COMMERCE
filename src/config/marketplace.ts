import type { PaymentProviderCode, SupportTicketCategory } from '../types/marketplace.ts';

export const MARKETPLACE_CONFIG = {
  brandName: 'ED-COMMERCE',
  slogan: 'Le commerce sans frontières.',
  initialMarket: 'Bénin',
  currency: 'XOF' as const,
  currencyLabel: 'FCFA',
  defaultCommissionRate: 0.08,
  defaultDeliveryFeeXof: 1500,
  freeDeliveryThresholdXof: 35000,
  adminBootstrapEmail: 'edisongod29@gmail.com',
  supportWhatsapp: '+2290197000000',
};

export const DEFAULT_SYSTEM_SETTINGS = {
  id: 'marketplace_global',
  defaultCommissionRate: 0.08,
  defaultDeliveryFeeXof: 1500,
  freeDeliveryThresholdXof: 35000,
  currency: 'XOF' as const,
};

export const BENIN_CITIES = [
  'Cotonou',
  'Abomey-Calavi',
  'Porto-Novo',
  'Parakou',
  'Bohicon',
  'Ouidah',
  'Natitingou',
  'Lokossa',
  'Djougou',
  'Kandi',
];

export const WEST_AFRICA_COUNTRIES = [
  'Bénin',
  'Togo',
  "Côte d'Ivoire",
  'Sénégal',
  'Burkina Faso',
  'Niger',
  'Mali',
  'Ghana',
];

export const ORDER_STATUS_LABELS: Record<
  'pending' | 'confirmed' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded',
  string
> = {
  pending: 'En attente de confirmation',
  confirmed: 'Confirmée par le vendeur',
  preparing: 'En préparation',
  shipped: 'En cours de livraison',
  delivered: 'Livrée',
  cancelled: 'Annulée',
  refunded: 'Remboursée',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  authorized: 'Autorisé',
  paid: 'Payé',
  failed: 'Échec',
  refunded: 'Remboursé',
  partially_refunded: 'Remboursé partiellement',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash_on_delivery: 'Espèces à la livraison',
  mobile_money_on_delivery: 'Mobile Money à la livraison',
  online_mobile_money: 'Mobile Money en ligne (MTN MoMo / Moov / Celtiis)',
  online_card: 'Carte bancaire en ligne (Visa / Mastercard)',
};

export const PAYMENT_PROVIDER_CATALOG: Array<{
  code: PaymentProviderCode;
  name: string;
  methods: string[];
  beninAvailability: string;
  feesSummary: string;
  payoutDelay: string;
  notes: string;
}> = [
  {
    code: 'fedapay',
    name: 'FedaPay',
    methods: ['MTN MoMo', 'Moov Money', 'Celtiis Cash', 'Visa / Mastercard'],
    beninAvailability: 'Native (siège au Bénin)',
    feesSummary: 'Mobile Money ~1,5%–2% · Cartes ~3,2%',
    payoutDelay: 'Instantané à 24h (MoMo) · 72h (Cartes)',
    notes: 'Webhooks signés X-FedaPay-Signature, SDK JS/Node officiel.',
  },
  {
    code: 'kkiapay',
    name: 'KKiaPay',
    methods: ['MTN MoMo', 'Moov Money', 'Celtiis Cash', 'Visa / Mastercard'],
    beninAvailability: 'Native (Cotonou, Bénin)',
    feesSummary: 'Mobile Money ~1,9% · Cartes ~3,5%',
    payoutDelay: 'J+1 ouvré vers MoMo / compte bancaire',
    notes: 'Widget embarqué, vérification serveur transactionId obligatoire.',
  },
  {
    code: 'cinetpay',
    name: 'CinetPay',
    methods: ['MTN MoMo', 'Moov Money', 'Wave (UEMOA)', 'Visa / Mastercard'],
    beninAvailability: 'Multi-pays UEMOA dont Bénin',
    feesSummary: 'Mobile Money ~2%–2,5% · Cartes ~3,6%',
    payoutDelay: '24h à 72h selon niveau KYC marchand',
    notes: 'Couverture régionale CEDEAO idéale pour l’expansion.',
  },
  {
    code: 'cod',
    name: 'Paiement à la livraison',
    methods: ['Espèces XOF', 'MoMo au livreur'],
    beninAvailability: 'Tout le Bénin',
    feesSummary: '0% frais passerelle',
    payoutDelay: 'Selon remise livreur / vendeur',
    notes: 'Mode majoritaire au démarrage sur le Grand Cotonou.',
  },
  {
    code: 'dev_simulation',
    name: 'Simulation Test (Développement)',
    methods: ['MTN MoMo Simulé', 'Moov Simulé', 'Carte Test'],
    beninAvailability: 'Environnement de test uniquement',
    feesSummary: '0 FCFA (aucun débit réel)',
    payoutDelay: 'Immédiat (simulation)',
    notes: 'Utilise la signature HMAC serveur pour valider le flux de webhook sans fonds réels.',
  },
];

export const VERIFICATION_STATUS_LABELS: Record<'pending' | 'approved' | 'rejected', string> = {
  pending: 'En attente de validation',
  approved: 'Boutique vérifiée',
  rejected: 'Dossier refusé',
};

export const PRODUCT_CONDITION_LABELS: Record<'new' | 'used' | 'refurbished', string> = {
  new: 'Neuf',
  used: 'Occasion vérifiée',
  refurbished: 'Reconditionné',
};

export const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'Client',
  SELLER: 'Vendeur',
  DELIVERY_AGENT: 'Livreur',
  SUPPORT_AGENT: 'Support client',
  ADMIN: 'Administrateur',
  SUPER_ADMIN: 'Super Administrateur',
};

export const TICKET_CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  payment: 'Paiement',
  delivery: 'Livraison',
  product: 'Produit',
  seller: 'Vendeur',
  refund: 'Remboursement',
  account: 'Compte',
  other: 'Autre',
  order_issue: 'Problème de commande',
  seller_inquiry: 'Demande vendeur',
  technical: 'Support technique',
  general: 'Question générale',
};

export const DELIVERY_HANDOVER_MODES = [
  'Remise directe à domicile par livreur partenaire',
  'Retrait en boutique (Click & Collect)',
  'Expédition interurbaine (gare routière / transporteur)',
];
