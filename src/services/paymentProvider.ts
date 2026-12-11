import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import type {
  PaymentMethod,
  PaymentProviderCode,
  PaymentStatus,
  PaymentTransaction,
} from '../types/marketplace.ts';
import { generateId } from '../utils/format.ts';

export interface PaymentInitiationRequest {
  orderId: string;
  orderNumber: string;
  amountXof: number;
  currency: 'XOF';
  buyerName: string;
  buyerPhone: string;
  provider: PaymentProviderCode;
  method: PaymentMethod;
}

export interface PaymentInitiationResponse {
  transactionRef: string;
  provider: PaymentProviderCode;
  status: PaymentStatus;
  isSimulation: boolean;
  checkoutUrl?: string;
  message: string;
  challengeSignature?: string;
}

export interface PaymentVerificationResponse {
  verified: boolean;
  provider: PaymentProviderCode;
  transactionRef: string;
  status: PaymentStatus;
  isSimulation: boolean;
  verificationSource: 'server_webhook' | 'server_verify' | 'cod_delivery' | 'simulation';
  message: string;
}

export interface ProviderRuntimeStatus {
  code: PaymentProviderCode;
  name: string;
  configuredLive: boolean;
  simulationMode: boolean;
  supportedMethods: PaymentMethod[];
}

export interface IPaymentProviderAdapter {
  readonly code: PaymentProviderCode;
  readonly displayName: string;
  supports(method: PaymentMethod): boolean;
  describe(): string;
}

export const PAYMENT_ADAPTERS: Record<PaymentProviderCode, IPaymentProviderAdapter> = {
  cod: {
    code: 'cod',
    displayName: 'Paiement à la livraison (Bénin)',
    supports: (m) => m === 'cash_on_delivery' || m === 'mobile_money_on_delivery',
    describe: () => 'Encaissement à la remise du colis par le livreur partenaire.',
  },
  fedapay: {
    code: 'fedapay',
    displayName: 'FedaPay Bénin',
    supports: (m) => m === 'online_mobile_money' || m === 'online_card',
    describe: () => 'Passerelle béninoise MTN MoMo, Moov Money, Celtiis & Visa/Mastercard.',
  },
  kkiapay: {
    code: 'kkiapay',
    displayName: 'KKiaPay',
    supports: (m) => m === 'online_mobile_money' || m === 'online_card',
    describe: () => 'Agrégateur béninois avec vérification serveur par transactionId.',
  },
  cinetpay: {
    code: 'cinetpay',
    displayName: 'CinetPay UEMOA',
    supports: (m) => m === 'online_mobile_money' || m === 'online_card',
    describe: () => 'Couverture Bénin & Afrique de l’Ouest (MTN, Moov, Wave, Cartes).',
  },
  dev_simulation: {
    code: 'dev_simulation',
    displayName: 'Mode Simulation Test (Développement)',
    supports: () => true,
    describe: () => 'Simulation serveur avec signature HMAC-SHA256 sans débit financier réel.',
  },
};

export interface IntegrationEnvCheck {
  name: string;
  set: boolean;
  required: boolean;
}

export interface IntegrationStatusItem {
  id: string;
  label: string;
  category: string;
  configured: boolean;
  environment: string;
  webhookUrl: string;
  requiredEnvVars: IntegrationEnvCheck[];
}

export interface IntegrationsStatusReport {
  webhookSecretConfigured: boolean;
  appUrlConfigured: boolean;
  integrations: IntegrationStatusItem[];
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatusReport | null> {
  try {
    const res = await fetch('/api/system/integrations-status');
    if (!res.ok) return null;
    return (await res.json()) as IntegrationsStatusReport;
  } catch {
    return null;
  }
}

export async function fetchConfiguredProviders(): Promise<ProviderRuntimeStatus[]> {
  try {
    const res = await fetch('/api/payments/providers');
    if (!res.ok) throw new Error('Erreur lecture prestataires');
    const data = (await res.json()) as { providers: ProviderRuntimeStatus[] };
    return data.providers;
  } catch {
    return [
      {
        code: 'cod',
        name: 'Paiement à la livraison',
        configuredLive: true,
        simulationMode: false,
        supportedMethods: ['cash_on_delivery', 'mobile_money_on_delivery'],
      },
      {
        code: 'dev_simulation',
        name: 'Mode Simulation Test (Développement)',
        configuredLive: false,
        simulationMode: true,
        supportedMethods: ['online_mobile_money', 'online_card'],
      },
    ];
  }
}

export async function initiatePaymentOnServer(
  req: PaymentInitiationRequest,
): Promise<PaymentInitiationResponse> {
  if (req.provider === 'cod') {
    return {
      transactionRef: `COD_${req.orderNumber}`,
      provider: 'cod',
      status: 'pending',
      isSimulation: false,
      message: 'Paiement prévu à la remise du colis.',
    };
  }

  const res = await fetch('/api/payments/initiate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  const body = (await res.json()) as PaymentInitiationResponse & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || 'Échec de l’initialisation du paiement côté serveur.');
  }
  return body;
}

export async function confirmPaymentServerSide(params: {
  orderId: string;
  orderNumber: string;
  provider: PaymentProviderCode;
  transactionRef: string;
  amountXof: number;
  simulateOutcome?: 'paid' | 'failed';
  challengeSignature?: string;
}): Promise<PaymentVerificationResponse> {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = (await res.json()) as PaymentVerificationResponse & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || 'Confirmation de paiement refusée par le serveur.');
  }
  return body;
}

export async function createPaymentTransactionRecord(params: {
  orderId: string;
  orderNumber: string;
  buyerUid: string;
  storeId: string;
  provider: PaymentProviderCode;
  method: PaymentMethod;
  amountXof: number;
  status: PaymentStatus;
  externalRef?: string;
  isSimulation: boolean;
  verificationSource: PaymentTransaction['verificationSource'];
  failureReason?: string;
}): Promise<PaymentTransaction> {
  const id = generateId('ptx');
  const docData: Record<string, unknown> = {
    id,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    buyerUid: params.buyerUid,
    storeId: params.storeId,
    provider: params.provider,
    method: params.method,
    amountXof: Math.round(params.amountXof),
    currency: 'XOF',
    status: params.status,
    isSimulation: params.isSimulation,
    verificationSource: params.verificationSource,
    refundedXof: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.externalRef) docData.externalRef = params.externalRef;
  if (params.failureReason) docData.failureReason = params.failureReason;

  try {
    await setDoc(doc(db, 'payment_transactions', id), docData);
    return {
      ...(docData as unknown as PaymentTransaction),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payment_transactions/${id}`);
  }
}

export async function updatePaymentTransactionStatus(params: {
  txId: string;
  status: PaymentStatus;
  verificationSource?: PaymentTransaction['verificationSource'];
  failureReason?: string;
  refundedXof?: number;
}) {
  const patch: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.verificationSource) patch.verificationSource = params.verificationSource;
  if (params.failureReason !== undefined) patch.failureReason = params.failureReason;
  if (typeof params.refundedXof === 'number') patch.refundedXof = Math.round(params.refundedXof);

  try {
    await updateDoc(doc(db, 'payment_transactions', params.txId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payment_transactions/${params.txId}`);
  }
}

export async function fetchPaymentTransactions(params: {
  buyerUid?: string;
  isAdminOrSupport?: boolean;
}): Promise<PaymentTransaction[]> {
  try {
    const q = params.isAdminOrSupport
      ? query(collection(db, 'payment_transactions'), limit(80))
      : query(
          collection(db, 'payment_transactions'),
          where('buyerUid', '==', params.buyerUid || ''),
          limit(50),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentTransaction);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payment_transactions');
  }
}
