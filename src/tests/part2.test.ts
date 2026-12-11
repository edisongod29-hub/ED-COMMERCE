import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server.ts';
import { computeHmacSha256Hex, IdempotencyStore, verifyHmacSha256Signature } from '../lib/webhookCrypto.ts';
import { buildParentOrderGroupSummary, computeCouponDiscount, splitCartByVendor } from '../services/cartOrderService.ts';
import { computeRefundCommissionAdjustment, resolveCommissionRule } from '../services/commissionService.ts';
import { computeSellerWalletSummary } from '../services/walletService.ts';
import type { CartItem, CommissionRule, Order, PromoCoupon, WalletLedgerEntry } from '../types/marketplace.ts';
import { computeOrderFinancials } from '../utils/format.ts';
import {
  buildOrderShareWhatsAppLink,
  buildProductShareWhatsAppLink,
  buildStoreWhatsAppLink,
  normalizeWhatsAppDigits,
} from '../utils/whatsapp.ts';

describe('ED-COMMERCE Partie 2 — Commissions 3 niveaux & XOF', () => {
  const rules: CommissionRule[] = [
    {
      id: 'rule_global',
      scope: 'global',
      targetLabel: 'Commission globale',
      rate: 0.08,
      isActive: true,
      updatedBy: 'admin_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'rule_cat',
      scope: 'category',
      targetId: 'cat_elec',
      targetLabel: 'Électronique',
      rate: 0.06,
      isActive: true,
      updatedBy: 'admin_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'rule_store',
      scope: 'store',
      targetId: 'store_vip',
      targetLabel: 'Boutique VIP Cotonou',
      rate: 0.04,
      isActive: true,
      updatedBy: 'admin_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'rule_store_inactive',
      scope: 'store',
      targetId: 'store_elec_only',
      targetLabel: 'Boutique inactive',
      rate: 0.02,
      isActive: false,
      updatedBy: 'admin_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  it('applique la priorité stricte Boutique > Catégorie > Générale et ignore les règles inactives', () => {
    const storePriority = resolveCommissionRule({
      storeId: 'store_vip',
      storeCommissionRate: 0.1,
      categoryIds: ['cat_elec'],
      rules,
      globalDefaultRate: 0.08,
    });
    expect(storePriority.appliedScope).toBe('store');
    expect(storePriority.rate).toBe(0.04);

    const catPriority = resolveCommissionRule({
      storeId: 'store_elec_only',
      storeCommissionRate: 0.1,
      categoryIds: ['cat_elec'],
      rules,
      globalDefaultRate: 0.08,
    });
    expect(catPriority.appliedScope).toBe('category');
    expect(catPriority.rate).toBe(0.06);

    const globalPriority = resolveCommissionRule({
      storeId: 'store_standard',
      storeCommissionRate: 0.12,
      categoryIds: ['cat_mode'],
      rules,
      globalDefaultRate: 0.08,
    });
    expect(globalPriority.appliedScope).toBe('global');
    expect(globalPriority.rate).toBe(0.08);
  });

  it('calcule la commission hors livraison, après remise, avec arrondi XOF exact et remboursement proportionnel', () => {
    const financials = computeOrderFinancials({
      items: [{ unitPriceXof: 12345, quantity: 1 }],
      commissionRate: 0.075,
      defaultDeliveryFeeXof: 1500,
      freeDeliveryThresholdXof: 50000,
      discountXof: 1000,
      explicitDeliveryFeeXof: 2000,
    });

    // Net produits = 12345 - 1000 = 11345 ; commission = round(11345 * 0.075) = 851
    expect(financials.subtotalXof).toBe(12345);
    expect(financials.discountXof).toBe(1000);
    expect(financials.deliveryFeeXof).toBe(2000);
    expect(financials.commissionXof).toBe(851);
    expect(financials.sellerNetXof).toBe(11345 - 851);
    expect(financials.commissionXof + financials.sellerNetXof).toBe(11345);
    expect(financials.totalXof).toBe(11345 + 2000);

    const fakeOrder = {
      id: 'ord_1',
      subtotalXof: 12345,
      discountXof: 1000,
      commissionRate: 0.075,
    } as Order;
    const refundAdj = computeRefundCommissionAdjustment(fakeOrder, 5000);
    expect(refundAdj.refundProductsXof).toBe(5000);
    expect(refundAdj.commissionReversedXof).toBe(375);
    expect(refundAdj.sellerDebitXof).toBe(4625);
  });
});

describe('ED-COMMERCE Partie 2 — V2 Multi-Vendeurs, Coupons & Portefeuille', () => {
  it('regroupe un panier multi-boutiques en sous-commandes indépendantes et génère ParentOrderGroup', () => {
    const items: CartItem[] = [
      {
        productId: 'p1',
        productName: 'Tissu Wax',
        sku: 'WAX-001',
        storeId: 'store_a',
        storeName: 'Atelier Cotonou',
        unitPriceXof: 15000,
        quantity: 2,
      },
      {
        productId: 'p2',
        productName: 'Écouteurs USB-C',
        sku: 'ELC-002',
        storeId: 'store_b',
        storeName: 'Bénin Tech',
        unitPriceXof: 8500,
        quantity: 1,
      },
      {
        productId: 'p3',
        productName: 'Sac cuir',
        sku: 'SAC-003',
        storeId: 'store_a',
        storeName: 'Atelier Cotonou',
        unitPriceXof: 12000,
        quantity: 1,
      },
    ];

    const splits = splitCartByVendor(items);
    expect(splits).toHaveLength(2);
    expect(splits[0].storeId).toBe('store_a');
    expect(splits[0].subtotalXof).toBe(42000);
    expect(splits[1].storeId).toBe('store_b');
    expect(splits[1].subtotalXof).toBe(8500);

    const subOrders = [
      {
        id: 'ord_a',
        subtotalXof: 42000,
        deliveryFeeXof: 1500,
        discountXof: 2000,
        totalXof: 41500,
      } as Order,
      {
        id: 'ord_b',
        subtotalXof: 8500,
        deliveryFeeXof: 1000,
        discountXof: 0,
        totalXof: 9500,
      } as Order,
    ];

    const parent = buildParentOrderGroupSummary({
      buyerUid: 'uid_buyer',
      subOrders,
      paymentProvider: 'fedapay',
    });
    expect(parent.totalItemsXof).toBe(50500);
    expect(parent.totalDeliveryXof).toBe(2500);
    expect(parent.totalDiscountXof).toBe(2000);
    expect(parent.grandTotalXof).toBe(51000);
    expect(parent.subOrderIds).toEqual(['ord_a', 'ord_b']);
  });

  it('valide les coupons promotionnels (pourcentage, montant fixe, boutique, expiration, quota)', () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const baseCoupon: PromoCoupon = {
      id: 'cpn_1',
      code: 'BENIN10',
      scope: 'store',
      storeId: 'store_a',
      discountType: 'percent',
      discountValue: 10,
      minOrderXof: 10000,
      maxUses: 5,
      usedCount: 1,
      startsAt: past,
      endsAt: future,
      isActive: true,
      createdBy: 'seller_1',
      createdAt: new Date(),
    };

    expect(
      computeCouponDiscount({ coupon: baseCoupon, subtotalXof: 25000, storeId: 'store_a' }),
    ).toEqual({ discountXof: 2500, valid: true });

    expect(
      computeCouponDiscount({ coupon: baseCoupon, subtotalXof: 25000, storeId: 'store_b' }).valid,
    ).toBe(false);

    expect(
      computeCouponDiscount({ coupon: baseCoupon, subtotalXof: 5000, storeId: 'store_a' }).valid,
    ).toBe(false);

    expect(
      computeCouponDiscount({
        coupon: { ...baseCoupon, usedCount: 5 },
        subtotalXof: 25000,
        storeId: 'store_a',
      }).valid,
    ).toBe(false);

    expect(
      computeCouponDiscount({
        coupon: { ...baseCoupon, endsAt: past },
        subtotalXof: 25000,
        storeId: 'store_a',
      }).valid,
    ).toBe(false);
  });

  it('calcule fidèlement le registre comptable vendeur (en attente, disponible, bloqué, retiré, remboursements)', () => {
    const orders: Order[] = [
      {
        id: 'o1',
        storeId: 's1',
        status: 'delivered',
        paymentStatus: 'paid',
        subtotalXof: 50000,
        discountXof: 0,
        commissionXof: 4000,
        sellerNetXof: 46000,
      } as unknown as Order,
      {
        id: 'o2',
        storeId: 's1',
        status: 'processing',
        paymentStatus: 'pending',
        subtotalXof: 20000,
        discountXof: 0,
        commissionXof: 1600,
        sellerNetXof: 18400,
      } as unknown as Order,
      {
        id: 'o3',
        storeId: 's1',
        status: 'refunded',
        paymentStatus: 'refunded',
        subtotalXof: 10000,
        discountXof: 0,
        commissionXof: 800,
        sellerNetXof: 9200,
      } as unknown as Order,
    ];
    const ledger: WalletLedgerEntry[] = [
      {
        id: 'l1',
        storeId: 's1',
        ownerUid: 'u1',
        entryType: 'blocked',
        amountXof: 5000,
        direction: 'credit',
        description: 'Litige en cours',
        status: 'blocked',
        createdAt: new Date(),
      },
      {
        id: 'l2',
        storeId: 's1',
        ownerUid: 'u1',
        entryType: 'withdrawal',
        amountXof: 10000,
        direction: 'debit',
        description: 'Reversement Mobile Money',
        status: 'settled',
        createdAt: new Date(),
      },
    ];

    const wallet = computeSellerWalletSummary('s1', orders, ledger);
    expect(wallet.isAccountingLedgerOnly).toBe(true);
    expect(wallet.pendingXof).toBe(18400);
    expect(wallet.blockedXof).toBe(5000);
    expect(wallet.withdrawnXof).toBe(10000);
    // 46000 available - 10000 withdrawn - 5000 blocked = 31000
    expect(wallet.availableXof).toBe(31000);
    expect(wallet.totalCommissionsXof).toBe(5600);
    expect(wallet.totalRefundsXof).toBe(9200);
  });
});

describe('ED-COMMERCE Partie 2 — Webhooks HMAC-SHA256, Serveur Express & WhatsApp Bénin', () => {
  let server: Server;
  let baseUrl: string;
  const webhookSecret =
    process.env.PAYMENT_WEBHOOK_SECRET || 'edcommerce_dev_simulation_secret_key_benin';

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('vérifie les signatures HMAC-SHA256 et rejette les signatures altérées', () => {
    const raw = JSON.stringify({ eventId: 'evt_1', amountXof: 25000 });
    const sig = computeHmacSha256Hex(raw, 'super_secret_key_1234');

    expect(
      verifyHmacSha256Signature({
        rawBody: raw,
        signatureHeader: `sha256=${sig}`,
        secret: 'super_secret_key_1234',
      }).valid,
    ).toBe(true);

    expect(
      verifyHmacSha256Signature({
        rawBody: raw,
        signatureHeader: `sha256=${'0'.repeat(64)}`,
        secret: 'super_secret_key_1234',
      }).valid,
    ).toBe(false);

    const store = new IdempotencyStore(10);
    expect(store.has('k1')).toBe(false);
    store.record('k1', { ok: true });
    expect(store.has('k1')).toBe(true);
  });

  it('expose /api/health, /api/payments/providers, /robots.txt et /sitemap.xml', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; currency: string };
    expect(health.ok).toBe(true);
    expect(health.currency).toBe('XOF');

    const provRes = await fetch(`${baseUrl}/api/payments/providers`);
    expect(provRes.status).toBe(200);
    const provData = (await provRes.json()) as { providers: Array<{ code: string }> };
    expect(provData.providers.map((p) => p.code)).toEqual(
      expect.arrayContaining(['cod', 'fedapay', 'kkiapay', 'cinetpay', 'dev_simulation']),
    );

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    expect(robotsRes.status).toBe(200);
    expect(await robotsRes.text()).toContain('Sitemap:');

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    expect(sitemapRes.status).toBe(200);
    expect(await sitemapRes.text()).toContain('<urlset');

    const statusRes = await fetch(`${baseUrl}/api/system/integrations-status`);
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as {
      webhookSecretConfigured: boolean;
      integrations: Array<{ id: string; configured: boolean; requiredEnvVars: Array<{ name: string; set: boolean }> }>;
    };
    expect(statusJson.integrations.map((i) => i.id)).toEqual(
      expect.arrayContaining(['fedapay', 'kkiapay', 'cinetpay', 'webhooks_security']),
    );
    expect(JSON.stringify(statusJson)).not.toContain('edcommerce_dev_simulation_secret_key_benin');
  });

  it('initie et vérifie les paiements côté serveur en rejetant toute signature falsifiée', async () => {
    const initRes = await fetch(`${baseUrl}/api/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 'ord_test_1',
        orderNumber: 'ED-100200',
        amountXof: 35000,
        currency: 'XOF',
        provider: 'fedapay',
      }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      transactionRef: string;
      challengeSignature: string;
      isSimulation: boolean;
    };
    expect(initJson.transactionRef).toContain('TX_FEDAPAY_');
    expect(initJson.challengeSignature).toHaveLength(64);

    // Tampered signature must fail with 401
    const badVerify = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 'ord_test_1',
        orderNumber: 'ED-100200',
        provider: 'fedapay',
        transactionRef: initJson.transactionRef,
        amountXof: 35000,
        challengeSignature: 'a'.repeat(64),
      }),
    });
    expect(badVerify.status).toBe(401);

    // Valid signature confirms paid
    const okVerify = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 'ord_test_1',
        orderNumber: 'ED-100200',
        provider: 'fedapay',
        transactionRef: initJson.transactionRef,
        amountXof: 35000,
        challengeSignature: initJson.challengeSignature,
      }),
    });
    expect(okVerify.status).toBe(200);
    const okJson = (await okVerify.json()) as { verified: boolean; status: string };
    expect(okJson.verified).toBe(true);
    expect(okJson.status).toBe('paid');

    // Simulated failure returns status=failed without throwing 500
    const failVerify = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: 'ord_test_1',
        orderNumber: 'ED-100200',
        provider: 'fedapay',
        transactionRef: initJson.transactionRef,
        amountXof: 35000,
        simulateOutcome: 'failed',
        challengeSignature: initJson.challengeSignature,
      }),
    });
    expect(failVerify.status).toBe(200);
    const failJson = (await failVerify.json()) as { verified: boolean; status: string };
    expect(failJson.verified).toBe(false);
    expect(failJson.status).toBe('failed');
  });

  it('protège /api/webhooks/:provider par signature HMAC et déduplique par idempotence', async () => {
    const rawBody = JSON.stringify({
      eventId: 'evt_benin_999',
      orderId: 'ord_999',
      status: 'paid',
    });

    const missingSig = await fetch(`${baseUrl}/api/webhooks/kkiapay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: rawBody,
    });
    expect(missingSig.status).toBe(401);

    const sig = computeHmacSha256Hex(rawBody, webhookSecret);
    const first = await fetch(`${baseUrl}/api/webhooks/kkiapay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-kkiapay-signature': `sha256=${sig}`,
        'x-idempotency-key': 'kkiapay:evt_benin_999',
      },
      body: rawBody,
    });
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as { signatureValid: boolean; idempotentDuplicate: boolean };
    expect(firstJson.signatureValid).toBe(true);
    expect(firstJson.idempotentDuplicate).toBe(false);

    const second = await fetch(`${baseUrl}/api/webhooks/kkiapay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-kkiapay-signature': `sha256=${sig}`,
        'x-idempotency-key': 'kkiapay:evt_benin_999',
      },
      body: rawBody,
    });
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as { idempotentDuplicate: boolean };
    expect(secondJson.idempotentDuplicate).toBe(true);
  });

  it('normalise les numéros béninois +229 et génère des liens WhatsApp wa.me valides', () => {
    expect(normalizeWhatsAppDigits('01 97 12 34 56')).toBe('2290197123456');
    expect(normalizeWhatsAppDigits('+229 96 11 22 33')).toBe('22996112233');

    const storeLink = buildStoreWhatsAppLink({
      name: 'Atelier Cotonou',
      city: 'Cotonou',
      phone: '0197001122',
    } as never);
    expect(storeLink.startsWith('https://wa.me/2290197001122?text=')).toBe(true);

    const prodLink = buildProductShareWhatsAppLink({
      name: 'Robe Wax',
      priceXof: 25000,
      storeName: 'Atelier Cotonou',
    } as never);
    expect(prodLink).toContain('https://wa.me/?text=');

    const ordLink = buildOrderShareWhatsAppLink({
      orderNumber: 'ED-112233',
      storeName: 'Atelier Cotonou',
      totalXof: 26500,
      deliveryCity: 'Porto-Novo',
    } as never);
    expect(ordLink).toContain('ED-112233');
  });
});
