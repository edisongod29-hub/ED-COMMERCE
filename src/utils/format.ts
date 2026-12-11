export function formatFCFA(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('fr-FR').format(safe)} FCFA`;
}

export function formatDateFr(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeFr(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function slugify(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'boutique'
  );
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Calcul financier d'une commande en FCFA (XOF).
 * Règle métier documentée :
 * 1. La commission est calculée exclusivement sur les produits après remise commerciale
 *    (hors frais de livraison).
 * 2. Le FCFA (XOF) étant sans sous-unité courante en vente au détail, les montants sont
 *    arrondis à l'entier le plus proche (Math.round).
 * 3. sellerNetXof = commissionBaseXof - commissionXof, garantissant l'équilibre comptable strict.
 */
export function computeOrderFinancials(params: {
  items: Array<{ unitPriceXof: number; quantity: number }>;
  commissionRate: number;
  defaultDeliveryFeeXof: number;
  freeDeliveryThresholdXof: number;
  discountXof?: number;
  explicitDeliveryFeeXof?: number;
}) {
  const subtotalXof = params.items.reduce(
    (sum, item) => sum + Math.round(item.unitPriceXof) * Math.round(item.quantity),
    0,
  );
  const discountXof = Math.min(subtotalXof, Math.max(0, Math.round(params.discountXof || 0)));
  const commissionBaseXof = Math.max(0, subtotalXof - discountXof);

  const deliveryFeeXof =
    typeof params.explicitDeliveryFeeXof === 'number'
      ? commissionBaseXof >= params.freeDeliveryThresholdXof
        ? 0
        : Math.max(0, Math.round(params.explicitDeliveryFeeXof))
      : commissionBaseXof >= params.freeDeliveryThresholdXof
        ? 0
        : Math.round(params.defaultDeliveryFeeXof);

  const clampedRate = Math.min(0.4, Math.max(0, params.commissionRate));
  const commissionXof = Math.round(commissionBaseXof * clampedRate);
  const sellerNetXof = commissionBaseXof - commissionXof;
  const totalXof = commissionBaseXof + deliveryFeeXof;

  return {
    subtotalXof,
    discountXof,
    commissionBaseXof,
    deliveryFeeXof,
    commissionRate: clampedRate,
    commissionXof,
    sellerNetXof,
    totalXof,
  };
}
