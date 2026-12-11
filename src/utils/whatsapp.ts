import { MARKETPLACE_CONFIG } from '../config/marketplace.ts';
import type { Order, Product, Store } from '../types/marketplace.ts';
import { formatFCFA } from './format.ts';

/**
 * Normalise un numéro de téléphone béninois / ouest-africain pour WhatsApp (wa.me).
 */
export function normalizeWhatsAppDigits(rawPhone?: string): string {
  const digits = (rawPhone || MARKETPLACE_CONFIG.supportWhatsapp).replace(/[^\d]/g, '');
  if (!digits) return '2290197000000';
  if (digits.length === 8 || digits.length === 10) {
    return `229${digits}`;
  }
  return digits;
}

export function buildWhatsAppLink(phone: string | undefined, message: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildStoreWhatsAppLink(store: Store): string {
  const msg = `Bonjour ${store.name}, je vous contacte depuis votre vitrine ED-COMMERCE (${store.city}).`;
  return buildWhatsAppLink(store.whatsappPhone || store.phone, msg);
}

export function buildProductShareWhatsAppLink(product: Product): string {
  const msg = `Découvrez "${product.name}" (${formatFCFA(product.priceXof)}) vendu par ${product.storeName} sur ED-COMMERCE — Le commerce sans frontières.`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function buildProductSellerInquiryWhatsAppLink(store: Store | undefined, product: Product): string {
  const msg = `Bonjour ${product.storeName}, je souhaite des précisions sur l'article "${product.name}" (Réf. ${product.sku}, ${formatFCFA(product.priceXof)}) vu sur ED-COMMERCE.`;
  return buildWhatsAppLink(store?.whatsappPhone || store?.phone, msg);
}

export function buildOrderShareWhatsAppLink(order: Order): string {
  const msg = `Récapitulatif commande ED-COMMERCE ${order.orderNumber} chez ${order.storeName} — Total : ${formatFCFA(order.totalXof)} (${order.deliveryCity}).`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
