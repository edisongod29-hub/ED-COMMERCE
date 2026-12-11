import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import type { Order, SellerWalletSummary, WalletLedgerEntry } from '../types/marketplace.ts';
import { generateId } from '../utils/format.ts';

/**
 * Calcule la synthèse du registre financier interne vendeur.
 * IMPORTANT : Ce registre est un outil comptable interne de suivi (et non un compte
 * bancaire, compte de paiement ou séquestre agréé BCEAO).
 */
export function computeSellerWalletSummary(
  storeId: string,
  orders: Order[],
  ledgerEntries: WalletLedgerEntry[],
): SellerWalletSummary {
  const storeOrders = orders.filter((o) => o.storeId === storeId);
  const storeEntries = ledgerEntries.filter((e) => e.storeId === storeId);

  let pendingXof = 0;
  let availableXof = 0;
  let blockedXof = 0;
  let withdrawnXof = 0;
  let totalSalesXof = 0;
  let totalCommissionsXof = 0;
  let totalRefundsXof = 0;

  for (const ord of storeOrders) {
    if (ord.status === 'cancelled') continue;
    const baseNet = ord.sellerNetXof;
    if (ord.status === 'refunded') {
      totalRefundsXof += baseNet;
      continue;
    }
    totalSalesXof += Math.max(0, ord.subtotalXof - (ord.discountXof || 0));
    totalCommissionsXof += ord.commissionXof;

    if (ord.status === 'delivered' && ord.paymentStatus === 'paid') {
      availableXof += baseNet;
    } else {
      pendingXof += baseNet;
    }
  }

  for (const entry of storeEntries) {
    if (entry.entryType === 'blocked') {
      blockedXof += entry.direction === 'credit' ? entry.amountXof : -entry.amountXof;
    } else if (entry.entryType === 'withdrawal') {
      withdrawnXof += entry.amountXof;
      availableXof = Math.max(0, availableXof - entry.amountXof);
    }
  }

  availableXof = Math.max(0, availableXof - Math.max(0, blockedXof));

  return {
    storeId,
    pendingXof: Math.max(0, pendingXof),
    availableXof: Math.max(0, availableXof),
    blockedXof: Math.max(0, blockedXof),
    withdrawnXof: Math.max(0, withdrawnXof),
    totalSalesXof,
    totalCommissionsXof,
    totalRefundsXof,
    isAccountingLedgerOnly: true,
  };
}

export async function fetchSellerLedger(ownerUid: string): Promise<WalletLedgerEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'wallet_ledger'), where('ownerUid', '==', ownerUid), limit(80)),
    );
    return snap.docs.map((d) => d.data() as WalletLedgerEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'wallet_ledger');
  }
}

export async function fetchAllLedgerEntries(): Promise<WalletLedgerEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'wallet_ledger'), limit(120)));
    return snap.docs.map((d) => d.data() as WalletLedgerEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'wallet_ledger');
  }
}

export async function recordLedgerEntry(params: {
  storeId: string;
  ownerUid: string;
  orderId?: string;
  orderNumber?: string;
  entryType: WalletLedgerEntry['entryType'];
  amountXof: number;
  direction: 'credit' | 'debit';
  description: string;
  status: WalletLedgerEntry['status'];
}): Promise<WalletLedgerEntry> {
  const id = generateId('led');
  const entry: Record<string, unknown> = {
    id,
    storeId: params.storeId,
    ownerUid: params.ownerUid,
    entryType: params.entryType,
    amountXof: Math.max(0, Math.round(params.amountXof)),
    direction: params.direction,
    description: params.description.slice(0, 240),
    status: params.status,
    createdAt: serverTimestamp(),
  };
  if (params.orderId) entry.orderId = params.orderId;
  if (params.orderNumber) entry.orderNumber = params.orderNumber;

  try {
    await setDoc(doc(db, 'wallet_ledger', id), entry);
    return { ...(entry as unknown as WalletLedgerEntry), createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `wallet_ledger/${id}`);
  }
}
