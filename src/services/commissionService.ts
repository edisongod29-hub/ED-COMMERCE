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
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import type { CommissionResolution, CommissionRule, Order } from '../types/marketplace.ts';
import { generateId } from '../utils/format.ts';

/**
 * Résolution prioritaire des règles de commission ED-COMMERCE :
 * 1. Commission personnalisée du vendeur / boutique (scope === 'store')
 * 2. Commission de la catégorie principale (scope === 'category')
 * 3. Commission générale (scope === 'global' ou défaut système/boutique)
 */
export function resolveCommissionRule(params: {
  storeId: string;
  storeName?: string;
  storeCommissionRate: number;
  categoryIds: string[];
  rules: CommissionRule[];
  globalDefaultRate: number;
}): CommissionResolution {
  const activeRules = params.rules.filter((r) => r.isActive);

  const storeRule = activeRules.find(
    (r) => r.scope === 'store' && r.targetId === params.storeId,
  );
  if (storeRule) {
    return {
      appliedRuleId: storeRule.id,
      appliedScope: 'store',
      appliedLabel: storeRule.targetLabel,
      rate: Math.min(0.4, Math.max(0, storeRule.rate)),
    };
  }

  for (const catId of params.categoryIds) {
    const catRule = activeRules.find((r) => r.scope === 'category' && r.targetId === catId);
    if (catRule) {
      return {
        appliedRuleId: catRule.id,
        appliedScope: 'category',
        appliedLabel: catRule.targetLabel,
        rate: Math.min(0.4, Math.max(0, catRule.rate)),
      };
    }
  }

  const globalRule = activeRules.find((r) => r.scope === 'global');
  if (globalRule) {
    return {
      appliedRuleId: globalRule.id,
      appliedScope: 'global',
      appliedLabel: globalRule.targetLabel,
      rate: Math.min(0.4, Math.max(0, globalRule.rate)),
    };
  }

  const fallbackRate =
    typeof params.storeCommissionRate === 'number'
      ? params.storeCommissionRate
      : params.globalDefaultRate;

  return {
    appliedRuleId: 'default_system',
    appliedScope: 'global',
    appliedLabel: 'Commission standard plateforme',
    rate: Math.min(0.4, Math.max(0, fallbackRate)),
  };
}

/**
 * Calcul d'ajustement comptable en cas de remboursement partiel ou total.
 * Proportionnel au taux de commission historisé sur la commande d'origine.
 */
export function computeRefundCommissionAdjustment(order: Order, refundProductsXof: number) {
  const refundableBase = Math.max(0, order.subtotalXof - (order.discountXof || 0));
  const boundedRefund = Math.min(refundableBase, Math.max(0, Math.round(refundProductsXof)));
  const commissionReversedXof = Math.round(boundedRefund * order.commissionRate);
  const sellerDebitXof = boundedRefund - commissionReversedXof;

  return {
    refundProductsXof: boundedRefund,
    commissionReversedXof,
    sellerDebitXof,
  };
}

export async function fetchCommissionRules(): Promise<CommissionRule[]> {
  try {
    const snap = await getDocs(query(collection(db, 'commission_rules'), limit(100)));
    return snap.docs.map((d) => d.data() as CommissionRule);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'commission_rules');
  }
}

export async function saveCommissionRule(params: {
  existingId?: string;
  scope: CommissionRule['scope'];
  targetId?: string;
  targetLabel: string;
  rate: number;
  notes?: string;
  isActive: boolean;
  actorUid: string;
}): Promise<CommissionRule> {
  const id = params.existingId || generateId('comm');
  const clampedRate = Math.min(0.4, Math.max(0, Number(params.rate.toFixed(4))));
  const payload: Record<string, unknown> = {
    id,
    scope: params.scope,
    targetLabel: params.targetLabel.trim(),
    rate: clampedRate,
    isActive: params.isActive,
    updatedBy: params.actorUid,
    updatedAt: serverTimestamp(),
  };
  if (params.targetId?.trim()) payload.targetId = params.targetId.trim();
  if (params.notes?.trim()) payload.notes = params.notes.trim();

  try {
    if (params.existingId) {
      await updateDoc(doc(db, 'commission_rules', id), payload);
    } else {
      await setDoc(doc(db, 'commission_rules', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return {
      ...(payload as unknown as CommissionRule),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `commission_rules/${id}`);
  }
}

export async function toggleCommissionRuleActive(ruleId: string, isActive: boolean, actorUid: string) {
  try {
    await updateDoc(doc(db, 'commission_rules', ruleId), {
      isActive,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `commission_rules/${ruleId}`);
  }
}

export async function deleteCommissionRule(ruleId: string) {
  try {
    await deleteDoc(doc(db, 'commission_rules', ruleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `commission_rules/${ruleId}`);
  }
}
