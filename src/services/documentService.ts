import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from '../config/marketplace.ts';
import type { Order, OrderItem, SellerWalletSummary } from '../types/marketplace.ts';
import { formatDateFr, formatFCFA } from '../utils/format.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Génère un reçu commercial téléchargeable (HTML imprimable en PDF via le navigateur).
 * Précise explicitement la distinction réglementaire béninoise vis-à-vis de la facture
 * normalisée DGI e-MECeF.
 */
export function downloadCommercialReceiptHtml(order: Order, items: OrderItem[]) {
  const rows = items
    .map(
      (it) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(it.productName)}${it.variantLabel ? ` (${escapeHtml(it.variantLabel)})` : ''}<br><small style="color:#64748b">Réf. ${escapeHtml(it.sku)}</small></td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(formatFCFA(it.unitPriceXof))}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(formatFCFA(it.lineTotalXof))}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Reçu commercial ${escapeHtml(order.orderNumber)} — ED-COMMERCE</title>
</head>
<body style="font-family:Arial,sans-serif;color:#10243A;max-width:780px;margin:32px auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #10243A;padding-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:22px;color:#10243A;">ED-COMMERCE</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#64748b;">Le commerce sans frontières · Bénin (Devise XOF)</p>
    </div>
    <div style="text-align:right;">
      <p style="margin:0;font-size:14px;font-weight:bold;">REÇU COMMERCIAL DE COMMANDE</p>
      <p style="margin:4px 0 0;font-family:monospace;font-size:13px;">N° ${escapeHtml(order.orderNumber)}</p>
      <p style="margin:2px 0 0;font-size:12px;color:#64748b;">Date : ${escapeHtml(formatDateFr(order.createdAt))}</p>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:20px 0;font-size:13px;">
    <div>
      <p style="margin:0 0 4px;font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Acheteur &amp; Livraison</p>
      <p style="margin:2px 0;"><strong>${escapeHtml(order.buyerName)}</strong></p>
      <p style="margin:2px 0;">Tél : ${escapeHtml(order.buyerPhone)}</p>
      <p style="margin:2px 0;">${escapeHtml(order.deliveryCity)} — ${escapeHtml(order.deliveryAddress)}</p>
    </div>
    <div>
      <p style="margin:0 0 4px;font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Boutique vendeuse &amp; Règlement</p>
      <p style="margin:2px 0;"><strong>${escapeHtml(order.storeName)}</strong></p>
      <p style="margin:2px 0;">Mode : ${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod)}</p>
      <p style="margin:2px 0;">Statut paiement : ${escapeHtml(PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus)}</p>
      <p style="margin:2px 0;">État commande : ${escapeHtml(ORDER_STATUS_LABELS[order.status] || order.status)}</p>
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px;">
    <thead>
      <tr style="background:#F5F7FA;text-align:left;">
        <th style="padding:10px 8px;border-bottom:1px solid #cbd5e1;">Article</th>
        <th style="padding:10px 8px;border-bottom:1px solid #cbd5e1;text-align:right;">Qté</th>
        <th style="padding:10px 8px;border-bottom:1px solid #cbd5e1;text-align:right;">Prix unit.</th>
        <th style="padding:10px 8px;border-bottom:1px solid #cbd5e1;text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div style="margin-top:20px;margin-left:auto;max-width:320px;font-size:13px;">
    <div style="display:flex;justify-content:space-between;padding:4px 0;">
      <span>Sous-total articles</span>
      <strong style="font-family:monospace;">${escapeHtml(formatFCFA(order.subtotalXof))}</strong>
    </div>
    ${
      order.discountXof
        ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#16A36A;">
            <span>Remise coupon (${escapeHtml(order.couponCode || '')})</span>
            <strong style="font-family:monospace;">-${escapeHtml(formatFCFA(order.discountXof))}</strong>
          </div>`
        : ''
    }
    <div style="display:flex;justify-content:space-between;padding:4px 0;">
      <span>Frais de livraison</span>
      <strong style="font-family:monospace;">${order.deliveryFeeXof === 0 ? 'Offerte' : escapeHtml(formatFCFA(order.deliveryFeeXof))}</strong>
    </div>
    <div style="display:flex;justify-content:space-between;padding:10px 0 0;margin-top:8px;border-top:2px solid #10243A;font-size:15px;">
      <strong>Total TTC (XOF)</strong>
      <strong style="font-family:monospace;">${escapeHtml(formatFCFA(order.totalXof))}</strong>
    </div>
  </div>

  <div style="margin-top:28px;padding:12px;background:#F5F7FA;border-radius:8px;font-size:11px;color:#475569;line-height:1.5;">
    <strong>Mention réglementaire (République du Bénin) :</strong> Ce document est un <strong>reçu commercial et récapitulatif de paiement plateforme</strong> généré par ED-COMMERCE. Il ne remplace pas une facture normalisée DGI délivrée via un système certifié <strong>e-MECeF / MECeF</strong> avec code QR fiscal et Numéro d'Identification Machine (NIM) lorsque le vendeur y est assujetti.
  </div>
</body>
</html>`;

  triggerFileDownload(`recu-${order.orderNumber}.html`, html, 'text/html;charset=utf-8');
}

export function downloadSellerStatementCsv(
  storeName: string,
  orders: Order[],
  summary: SellerWalletSummary,
) {
  const header = [
    'Commande',
    'Date',
    'Statut',
    'Paiement',
    'Sous-total (XOF)',
    'Remise (XOF)',
    'Taux Commission',
    'Commission (XOF)',
    'Net Vendeur (XOF)',
  ].join(';');

  const lines = orders.map((o) =>
    [
      o.orderNumber,
      formatDateFr(o.createdAt),
      ORDER_STATUS_LABELS[o.status] || o.status,
      PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus,
      o.subtotalXof,
      o.discountXof || 0,
      `${(o.commissionRate * 100).toFixed(2)}%`,
      o.commissionXof,
      o.sellerNetXof,
    ].join(';'),
  );

  const footer = [
    '',
    `Boutique;${storeName}`,
    `Ventes brutes cumulees;${summary.totalSalesXof} XOF`,
    `Commissions cumulees;${summary.totalCommissionsXof} XOF`,
    `Disponible (registre interne);${summary.availableXof} XOF`,
    `En attente;${summary.pendingXof} XOF`,
    `Note;Releve comptable interne non bancaire - ne remplace pas une facture normalisee e-MECeF`,
  ].join('\n');

  triggerFileDownload(
    `releve-vendeur-${storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
    `${header}\n${lines.join('\n')}\n${footer}`,
    'text/csv;charset=utf-8',
  );
}

export function downloadFinancialReportCsv(orders: Order[]) {
  const header = [
    'N° Commande',
    'Boutique',
    'Ville',
    'Mode Paiement',
    'Prestataire',
    'Statut Paiement',
    'Statut Commande',
    'Sous-total (XOF)',
    'Remise (XOF)',
    'Livraison (XOF)',
    'Taux Commission',
    'Regle Appliquee',
    'Commission Plateforme (XOF)',
    'Net Vendeur (XOF)',
    'Total Client (XOF)',
  ].join(';');

  const rows = orders.map((o) =>
    [
      o.orderNumber,
      o.storeName,
      o.deliveryCity,
      o.paymentMethod,
      o.paymentProvider || 'cod',
      o.paymentStatus,
      o.status,
      o.subtotalXof,
      o.discountXof || 0,
      o.deliveryFeeXof,
      `${(o.commissionRate * 100).toFixed(2)}%`,
      o.commissionRuleLabel || 'Standard',
      o.commissionXof,
      o.sellerNetXof,
      o.totalXof,
    ].join(';'),
  );

  triggerFileDownload(
    `rapport-financier-ed-commerce-${new Date().toISOString().slice(0, 10)}.csv`,
    `${header}\n${rows.join('\n')}`,
    'text/csv;charset=utf-8',
  );
}
