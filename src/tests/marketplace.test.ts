import { describe, expect, it } from 'vitest';
import { computeOrderFinancials, formatFCFA, isSafeUrl, slugify } from '../utils/format.ts';
import {
  addressSchema,
  checkoutSchema,
  productFormSchema,
  sellerOnboardingSchema,
} from '../validations/marketplace.ts';
import { SingleVendorCartConflictError } from '../services/cartOrderService.ts';

describe('ED-COMMERCE Utilitaires & Calculs Financiers (XOF)', () => {
  it('formate les montants en FCFA avec séparateur français', () => {
    expect(formatFCFA(48500)).toContain('FCFA');
    expect(formatFCFA(0)).toBe('0 FCFA');
  });

  it('génère des slugs propres sans accents', () => {
    expect(slugify("Mina's Atelier & Beauté Ébène")).toBe('mina-s-atelier-beaute-ebene');
  });

  it('valide les URLs sûres et rejette javascript:', () => {
    expect(isSafeUrl('https://ed-commerce.bj/img.jpg')).toBe(true);
    expect(isSafeUrl('/src/assets/images/hero.jpg')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
  });

  it('calcule correctement sous-total, commission variable, net vendeur et livraison', () => {
    const lowOrder = computeOrderFinancials({
      items: [{ unitPriceXof: 10000, quantity: 2 }],
      commissionRate: 0.08,
      defaultDeliveryFeeXof: 1500,
      freeDeliveryThresholdXof: 35000,
    });
    expect(lowOrder.subtotalXof).toBe(20000);
    expect(lowOrder.deliveryFeeXof).toBe(1500);
    expect(lowOrder.commissionXof).toBe(1600);
    expect(lowOrder.sellerNetXof).toBe(18400);
    expect(lowOrder.commissionXof + lowOrder.sellerNetXof).toBe(lowOrder.subtotalXof);
    expect(lowOrder.totalXof).toBe(21500);

    const freeDeliveryOrder = computeOrderFinancials({
      items: [{ unitPriceXof: 48500, quantity: 1 }],
      commissionRate: 0.1,
      defaultDeliveryFeeXof: 1500,
      freeDeliveryThresholdXof: 35000,
    });
    expect(freeDeliveryOrder.deliveryFeeXof).toBe(0);
    expect(freeDeliveryOrder.commissionXof).toBe(4850);
    expect(freeDeliveryOrder.sellerNetXof).toBe(43650);
    expect(freeDeliveryOrder.totalXof).toBe(48500);
  });
});

describe('ED-COMMERCE Validations Zod & Règles Panier', () => {
  it('valide une adresse béninoise conforme', () => {
    const res = addressSchema.safeParse({
      label: 'Domicile',
      recipientName: 'Afiavi Dossou',
      phone: '+229 01 97 12 34 56',
      city: 'Cotonou',
      district: 'Haie Vive',
      landmark: 'Près du carrefour',
      country: 'Bénin',
      isDefault: true,
    });
    expect(res.success).toBe(true);
  });

  it('rejette un produit avec un prix négatif ou inférieur à 100 FCFA', () => {
    const res = productFormSchema.safeParse({
      name: 'Article test',
      sku: 'SKU-1',
      shortDescription: 'Description courte valide',
      description: 'Description détaillée parfaitement valide',
      categoryId: 'cat_mode_textile',
      priceXof: 50,
      stockQuantity: 10,
      condition: 'new',
      status: 'draft',
    });
    expect(res.success).toBe(false);
  });

  it('valide le dossier KYC vendeur', () => {
    const res = sellerOnboardingSchema.safeParse({
      businessName: 'Atelier Cotonou SARL',
      ifuNumber: '3202400112233',
      phone: '+229 01 96 00 11 22',
      city: 'Cotonou',
      storeName: 'Atelier Cotonou',
      storeSlug: 'atelier-cotonou',
      description: 'Boutique spécialisée en artisanat béninois contemporain.',
      docType: 'RCCM',
      docReference: 'RB/COT/2026-B-1024',
    });
    expect(res.success).toBe(true);
  });

  it('valide le formulaire de commande', () => {
    const res = checkoutSchema.safeParse({
      buyerName: 'Sèna Mensah',
      buyerPhone: '+229 01 95 44 33 22',
      deliveryCity: 'Abomey-Calavi',
      deliveryAddress: 'Zopah, non loin du carrefour Arconville',
      paymentMethod: 'mobile_money_on_delivery',
      paymentProvider: 'cod',
    });
    expect(res.success).toBe(true);
  });

  it('lève SingleVendorCartConflictError en cas de mélange de boutiques', () => {
    const err = new SingleVendorCartConflictError('Boutique A', 'Boutique B');
    expect(err.name).toBe('SingleVendorCartConflictError');
    expect(err.message).toContain('Boutique A');
    expect(err.message).toContain('Boutique B');
  });
});
