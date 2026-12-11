import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase.ts';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import {
  BENIN_CITIES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../config/marketplace.ts';
import { checkoutSchema } from '../../validations/marketplace.ts';
import { computeCouponDiscount, placeTransactionalOrder } from '../../services/cartOrderService.ts';
import { resolveCommissionRule } from '../../services/commissionService.ts';
import { findCouponByCode } from '../../services/marketingService.ts';
import {
  confirmPaymentServerSide,
  createPaymentTransactionRecord,
  fetchConfiguredProviders,
  initiatePaymentOnServer,
  type PaymentInitiationResponse,
  type ProviderRuntimeStatus,
} from '../../services/paymentProvider.ts';
import { downloadCommercialReceiptHtml } from '../../services/documentService.ts';
import { computeOrderFinancials, formatFCFA } from '../../utils/format.ts';
import { buildOrderShareWhatsAppLink } from '../../utils/whatsapp.ts';
import type { Order, OrderItem, PaymentProviderCode, PromoCoupon } from '../../types/marketplace.ts';
import { AlertBanner, Button, FormField, inputClassName, Modal } from '../ui/Primitives.tsx';
import { ProductVisual } from '../ui/ProductCard.tsx';
import type { z } from 'zod';

type CheckoutForm = z.infer<typeof checkoutSchema>;

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    emptyCart,
    firebaseUser,
    profile,
    privateInfo,
    settings,
    stores,
    commissionRules,
    conflictPendingItem,
    clearConflictPendingItem,
    addToCart,
    products,
    refreshMarketplace,
    navigate,
    showToast,
  } = useMarketplace();

  const [step, setStep] = useState<'cart' | 'checkout' | 'online_payment' | 'confirmed'>('cart');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [confirmedItems, setConfirmedItems] = useState<OrderItem[]>([]);
  const [pendingInitiation, setPendingInitiation] = useState<PaymentInitiationResponse | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Promo coupon & delivery zone state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCoupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [selectedHandoverMode, setSelectedHandoverMode] = useState<string>('');
  const [providers, setProviders] = useState<ProviderRuntimeStatus[]>([]);

  const activeStore = stores.find((s) => s.id === cart.storeId);
  const activeZones = useMemo(
    () => (activeStore?.deliveryZones || []).filter((z) => z.isActive),
    [activeStore?.deliveryZones],
  );
  const selectedZone = activeZones.find((z) => z.id === selectedZoneId) || activeZones[0];

  useEffect(() => {
    if (cartDrawerOpen) {
      void fetchConfiguredProviders().then(setProviders);
    }
  }, [cartDrawerOpen]);

  useEffect(() => {
    if (activeZones.length > 0 && activeZones[0].id && !activeZones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(activeZones[0].id);
    }
    if (activeStore?.handoverModes?.length && !selectedHandoverMode) {
      setSelectedHandoverMode(activeStore.handoverModes[0]);
    }
  }, [activeStore?.handoverModes, activeZones, selectedHandoverMode, selectedZoneId]);

  const prelimSubtotal = cart.items.reduce((s, it) => s + it.unitPriceXof * it.quantity, 0);
  const couponEval = computeCouponDiscount({
    coupon: appliedCoupon,
    subtotalXof: prelimSubtotal,
    storeId: cart.storeId || '',
  });

  const resolvedCommission = resolveCommissionRule({
    storeId: activeStore?.id || cart.storeId || '',
    storeName: activeStore?.name,
    storeCommissionRate: activeStore?.commissionRate ?? settings.defaultCommissionRate,
    categoryIds: cart.items.map((it) => it.categoryId || '').filter(Boolean),
    rules: commissionRules,
    globalDefaultRate: settings.defaultCommissionRate,
  });

  const financials = computeOrderFinancials({
    items: cart.items,
    commissionRate: resolvedCommission.rate,
    defaultDeliveryFeeXof: settings.defaultDeliveryFeeXof,
    freeDeliveryThresholdXof: settings.freeDeliveryThresholdXof,
    discountXof: couponEval.valid ? couponEval.discountXof : 0,
    explicitDeliveryFeeXof: selectedZone ? selectedZone.feeXof : undefined,
  });

  const {
    register,
    watch,
    setValue,
    getValues,
    getFieldState,
    handleSubmit,
    formState: { errors },
  } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      buyerName: '',
      buyerPhone: '',
      deliveryCity: 'Cotonou',
      deliveryAddress: '',
      paymentMethod: 'cash_on_delivery',
      paymentProvider: 'cod',
      couponCode: '',
      notes: '',
    },
  });

  const defaultBuyerName = profile?.displayName || firebaseUser?.displayName || '';
  const defaultBuyerPhone = privateInfo?.phone || '';
  const defaultDeliveryCity = selectedZone?.cityOrZone || privateInfo?.city || 'Cotonou';
  const appliedCouponCode = appliedCoupon?.code || '';

  useEffect(() => {
    if (!getFieldState('buyerName').isDirty && getValues('buyerName') !== defaultBuyerName) {
      setValue('buyerName', defaultBuyerName);
    }
    if (!getFieldState('buyerPhone').isDirty && getValues('buyerPhone') !== defaultBuyerPhone) {
      setValue('buyerPhone', defaultBuyerPhone);
    }
    if (!getFieldState('deliveryCity').isDirty && getValues('deliveryCity') !== defaultDeliveryCity) {
      setValue('deliveryCity', defaultDeliveryCity);
    }
  }, [
    defaultBuyerName,
    defaultBuyerPhone,
    defaultDeliveryCity,
    getFieldState,
    getValues,
    setValue,
  ]);

  useEffect(() => {
    if (getValues('couponCode') !== appliedCouponCode) {
      setValue('couponCode', appliedCouponCode);
    }
  }, [appliedCouponCode, getValues, setValue]);

  const watchedMethod = watch('paymentMethod');

  const isOnlineMethod =
    watchedMethod === 'online_mobile_money' || watchedMethod === 'online_card';

  useEffect(() => {
    const currentProvider = getValues('paymentProvider');
    if (!isOnlineMethod && currentProvider !== 'cod') {
      setValue('paymentProvider', 'cod');
    } else if (isOnlineMethod && currentProvider === 'cod') {
      setValue(
        'paymentProvider',
        (settings.activePaymentProvider && settings.activePaymentProvider !== 'cod'
          ? settings.activePaymentProvider
          : 'fedapay') as PaymentProviderCode,
      );
    }
  }, [getValues, isOnlineMethod, setValue, settings.activePaymentProvider]);

  const handleApplyCoupon = async () => {
    setCouponFeedback(null);
    if (!couponInput.trim() || !cart.storeId) return;
    try {
      const found = await findCouponByCode(couponInput);
      if (!found) {
        setAppliedCoupon(null);
        setCouponFeedback('Code promo introuvable.');
        return;
      }
      const check = computeCouponDiscount({
        coupon: found,
        subtotalXof: prelimSubtotal,
        storeId: cart.storeId,
      });
      if (!check.valid) {
        setAppliedCoupon(null);
        setCouponFeedback(check.reason || 'Code promo non applicable.');
        return;
      }
      setAppliedCoupon(found);
      setCouponFeedback(`Code ${found.code} appliqué (-${formatFCFA(check.discountXof)}).`);
    } catch {
      setCouponFeedback('Impossible de vérifier le code promo.');
    }
  };

  const onSubmitOrder = async (data: CheckoutForm) => {
    if (!firebaseUser) return;
    setCheckoutError(null);
    setSubmitting(true);
    try {
      const snapshotItems: OrderItem[] = cart.items.map((it, idx) => ({
        id: `item_${idx + 1}`,
        orderId: 'pending',
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        categoryId: it.categoryId,
        variantLabel: it.variantLabel,
        quantity: it.quantity,
        unitPriceXof: it.unitPriceXof,
        lineTotalXof: it.unitPriceXof * it.quantity,
      }));

      const chosenProvider: PaymentProviderCode = isOnlineMethod ? data.paymentProvider : 'cod';

      const created = await placeTransactionalOrder({
        buyerUid: firebaseUser.uid,
        buyerName: data.buyerName,
        buyerPhone: data.buyerPhone,
        deliveryCity: data.deliveryCity,
        deliveryAddress: data.deliveryAddress,
        deliveryZoneLabel: selectedZone?.cityOrZone,
        deliveryDelayLabel: selectedZone?.estimatedDelay,
        deliveryHandoverMode: selectedHandoverMode || undefined,
        explicitDeliveryFeeXof: selectedZone ? selectedZone.feeXof : undefined,
        paymentMethod: data.paymentMethod,
        paymentProvider: chosenProvider,
        coupon: couponEval.valid ? appliedCoupon : null,
        commissionRules,
        notes: data.notes,
        cart,
      });

      setConfirmedOrder(created);
      setConfirmedItems(snapshotItems);
      await emptyCart();
      await refreshMarketplace();
      setAppliedCoupon(null);
      setCouponInput('');

      if (chosenProvider === 'cod') {
        await createPaymentTransactionRecord({
          orderId: created.id,
          orderNumber: created.orderNumber,
          buyerUid: firebaseUser.uid,
          storeId: created.storeId,
          provider: 'cod',
          method: data.paymentMethod,
          amountXof: created.totalXof,
          status: 'pending',
          isSimulation: false,
          verificationSource: 'cod_delivery',
        });
        setStep('confirmed');
        showToast(`Commande ${created.orderNumber} confirmée !`, 'success');
      } else {
        const initRes = await initiatePaymentOnServer({
          orderId: created.id,
          orderNumber: created.orderNumber,
          amountXof: created.totalXof,
          currency: 'XOF',
          buyerName: created.buyerName,
          buyerPhone: created.buyerPhone,
          provider: chosenProvider,
          method: data.paymentMethod,
        });
        setPendingInitiation(initRes);
        setStep('online_payment');
      }
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : 'Impossible de finaliser la commande pour le moment.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleServerPaymentVerification = async (outcome: 'paid' | 'failed') => {
    if (!confirmedOrder || !pendingInitiation || !firebaseUser) return;
    setSubmitting(true);
    try {
      const verif = await confirmPaymentServerSide({
        orderId: confirmedOrder.id,
        orderNumber: confirmedOrder.orderNumber,
        provider: pendingInitiation.provider,
        transactionRef: pendingInitiation.transactionRef,
        amountXof: confirmedOrder.totalXof,
        simulateOutcome: outcome,
        challengeSignature: pendingInitiation.challengeSignature,
      });

      await updateDoc(doc(db, 'orders', confirmedOrder.id), {
        paymentStatus: verif.status,
        paymentReference: verif.transactionRef,
        updatedAt: serverTimestamp(),
      });

      await createPaymentTransactionRecord({
        orderId: confirmedOrder.id,
        orderNumber: confirmedOrder.orderNumber,
        buyerUid: firebaseUser.uid,
        storeId: confirmedOrder.storeId,
        provider: verif.provider,
        method: confirmedOrder.paymentMethod,
        amountXof: confirmedOrder.totalXof,
        status: verif.status,
        externalRef: verif.transactionRef,
        isSimulation: verif.isSimulation,
        verificationSource: verif.verificationSource,
        failureReason: verif.status === 'failed' ? verif.message : undefined,
      });

      setConfirmedOrder({
        ...confirmedOrder,
        paymentStatus: verif.status,
        paymentReference: verif.transactionRef,
      });
      setStep('confirmed');
      showToast(
        verif.verified ? 'Paiement confirmé par le serveur !' : 'Paiement marqué en échec.',
        verif.verified ? 'success' : 'error',
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Erreur de vérification serveur.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplaceStore = async () => {
    if (!conflictPendingItem) return;
    const targetProduct = products.find((p) => p.id === conflictPendingItem.item.productId);
    if (!targetProduct) {
      clearConflictPendingItem();
      return;
    }
    await addToCart(
      targetProduct,
      conflictPendingItem.item.quantity,
      conflictPendingItem.item.variantLabel,
      true,
    );
  };

  return (
    <>
      <Modal
        open={Boolean(conflictPendingItem)}
        onClose={clearConflictPendingItem}
        title="Panier mono-vendeur"
      >
        {conflictPendingItem && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              Votre panier contient actuellement des articles de{' '}
              <strong className="text-[#10243A]">{conflictPendingItem.currentStoreName}</strong>.
              Sur cette version, chaque commande est traitée directement par une seule boutique à
              la fois.
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  clearConflictPendingItem();
                  setCartDrawerOpen(true);
                }}
              >
                Finaliser le panier actuel
              </Button>
              <Button variant="primary" onClick={handleReplaceStore}>
                Vider et ajouter cet article
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#10243A]/45 backdrop-blur-[2px]">
          <div
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Votre panier"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#10243A]">
                  {step === 'cart'
                    ? 'Mon Panier'
                    : step === 'checkout'
                      ? 'Validation de commande'
                      : step === 'online_payment'
                        ? 'Paiement sécurisé en ligne'
                        : 'Commande enregistrée'}
                </h2>
                {cart.storeName && step !== 'confirmed' && step !== 'online_payment' && (
                  <p className="text-xs text-slate-500">Boutique : {cart.storeName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  if (step === 'confirmed' || step === 'online_payment') setStep('cart');
                }}
                aria-label="Fermer le panier"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#10243A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {step === 'online_payment' && confirmedOrder && pendingInitiation ? (
                <div className="space-y-5">
                  <AlertBanner
                    tone={pendingInitiation.isSimulation ? 'warning' : 'info'}
                    title={
                      pendingInitiation.isSimulation
                        ? 'Mode Simulation Test (Développement)'
                        : `Passerelle ${pendingInitiation.provider.toUpperCase()}`
                    }
                    message={pendingInitiation.message}
                  />

                  <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Référence transaction</span>
                      <span className="font-mono font-semibold text-[#10243A]">
                        {pendingInitiation.transactionRef}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Commande</span>
                      <span className="font-mono font-semibold text-[#10243A]">
                        {confirmedOrder.orderNumber}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Montant XOF</span>
                      <span className="font-mono font-bold text-[#10243A] tabular-nums">
                        {formatFCFA(confirmedOrder.totalXof)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Conformément aux règles de sécurité, une redirection navigateur n&apos;est
                    jamais considérée comme preuve de paiement : la validation passe par{' '}
                    <code className="font-mono">/api/payments/verify</code> et signature HMAC
                    côté serveur.
                  </p>

                  <div className="space-y-2.5">
                    <Button
                      variant="primary"
                      className="w-full"
                      disabled={submitting}
                      onClick={() => void handleServerPaymentVerification('paid')}
                    >
                      {submitting
                        ? 'Vérification serveur...'
                        : 'Confirmer le paiement (Vérification serveur)'}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={submitting}
                      onClick={() => void handleServerPaymentVerification('failed')}
                    >
                      <ShieldAlert className="h-4 w-4 text-red-600" />
                      Simuler un échec / annuler le paiement
                    </Button>
                  </div>
                </div>
              ) : step === 'confirmed' && confirmedOrder ? (
                <div className="space-y-5">
                  <div
                    className={`rounded-xl border p-5 ${
                      confirmedOrder.paymentStatus === 'failed'
                        ? 'border-red-200 bg-red-50 text-red-950'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2
                        className={`h-5 w-5 ${
                          confirmedOrder.paymentStatus === 'failed'
                            ? 'text-red-600'
                            : 'text-[#16A36A]'
                        }`}
                      />
                      <span className="font-semibold">
                        Commande {confirmedOrder.orderNumber} enregistrée
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed">
                      Transmise à <strong>{confirmedOrder.storeName}</strong>. Suivez chaque étape
                      depuis votre espace client.
                    </p>
                  </div>

                  <dl className="space-y-2.5 rounded-xl border border-slate-200 p-4 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Destinataire</dt>
                      <dd className="font-medium text-[#10243A]">{confirmedOrder.buyerName}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Livraison</dt>
                      <dd className="text-right font-medium text-[#10243A]">
                        {confirmedOrder.deliveryCity} · {confirmedOrder.deliveryAddress}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Règlement</dt>
                      <dd className="text-right font-medium text-[#10243A]">
                        {PAYMENT_METHOD_LABELS[confirmedOrder.paymentMethod]} (
                        {PAYMENT_STATUS_LABELS[confirmedOrder.paymentStatus]})
                      </dd>
                    </div>
                    {confirmedOrder.discountXof ? (
                      <div className="flex justify-between text-[#16A36A]">
                        <dt>Remise coupon ({confirmedOrder.couponCode})</dt>
                        <dd className="font-mono tabular-nums">
                          -{formatFCFA(confirmedOrder.discountXof)}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex justify-between border-t border-slate-100 pt-2.5 font-semibold">
                      <dt>Total</dt>
                      <dd className="font-mono text-[#10243A] tabular-nums">
                        {formatFCFA(confirmedOrder.totalXof)}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-col gap-2.5">
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={() => {
                        setCartDrawerOpen(false);
                        setStep('cart');
                        navigate({ name: 'workspace', space: 'CUSTOMER' });
                      }}
                    >
                      Suivre ma commande
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => downloadCommercialReceiptHtml(confirmedOrder, confirmedItems)}
                    >
                      <Download className="h-4 w-4" />
                      Télécharger le reçu (HTML / PDF)
                    </Button>
                    <a
                      href={buildOrderShareWhatsAppLink(confirmedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-[#16A36A] hover:bg-emerald-50"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Partager sur WhatsApp
                    </a>
                  </div>
                </div>
              ) : cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F7FA] text-[#10243A]">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <p className="text-base font-semibold text-[#10243A]">Votre panier est vide</p>
                  <p className="mt-1.5 max-w-xs text-sm text-slate-500">
                    Explorez le catalogue des boutiques vérifiées au Bénin pour ajouter vos
                    articles.
                  </p>
                  <Button
                    variant="primary"
                    className="mt-6"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate({ name: 'catalog' });
                    }}
                  >
                    Parcourir le catalogue
                  </Button>
                </div>
              ) : step === 'cart' ? (
                <div className="space-y-4">
                  <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-slate-600">
                    Livraison offerte dès{' '}
                    <strong className="text-[#10243A]">
                      {formatFCFA(settings.freeDeliveryThresholdXof)}
                    </strong>{' '}
                    chez cette boutique (hors zone spécifique).
                  </div>

                  {cart.items.map((item) => (
                    <div
                      key={`${item.productId}_${item.variantLabel || 'std'}`}
                      className="flex gap-3.5 border-b border-slate-100 pb-4"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#F5F7FA]">
                        <ProductVisual imageUrl={item.imageUrl} title={item.productName} />
                      </div>
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <p className="text-sm font-semibold text-[#10243A] line-clamp-1">
                            {item.productName}
                          </p>
                          <p className="text-xs text-slate-500">
                            Réf. {item.sku}
                            {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                          </p>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-lg border border-slate-200">
                            <button
                              type="button"
                              aria-label="Diminuer la quantité"
                              onClick={() =>
                                updateCartQuantity(
                                  item.productId,
                                  item.variantLabel,
                                  item.quantity - 1,
                                )
                              }
                              className="p-1.5 text-slate-600 hover:text-[#10243A]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="px-2.5 font-mono text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Augmenter la quantité"
                              onClick={() =>
                                updateCartQuantity(
                                  item.productId,
                                  item.variantLabel,
                                  item.quantity + 1,
                                )
                              }
                              className="p-1.5 text-slate-600 hover:text-[#10243A]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="font-mono text-sm font-semibold text-[#10243A] tabular-nums">
                            {formatFCFA(item.unitPriceXof * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Promo Coupon Box */}
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#10243A]">
                      <Tag className="h-3.5 w-3.5 text-[#F28C28]" />
                      Code promo / Coupon
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Ex: COTONOU10"
                        className={inputClassName}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={handleApplyCoupon}>
                        Appliquer
                      </Button>
                    </div>
                    {couponFeedback && (
                      <p
                        className={`text-xs ${
                          appliedCoupon ? 'text-[#16A36A]' : 'text-red-600'
                        }`}
                      >
                        {couponFeedback}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleSubmit(onSubmitOrder)} className="space-y-4">
                  {checkoutError && <AlertBanner tone="error" message={checkoutError} />}

                  <FormField label="Nom du destinataire" error={errors.buyerName?.message}>
                    <input {...register('buyerName')} className={inputClassName} />
                  </FormField>

                  <FormField
                    label="Téléphone (Bénin / Afrique de l'Ouest)"
                    error={errors.buyerPhone?.message}
                  >
                    <input
                      {...register('buyerPhone')}
                      placeholder="+229 01 97 00 00 00"
                      className={inputClassName}
                    />
                  </FormField>

                  {activeZones.length > 0 && (
                    <FormField label="Zone et tarif de livraison boutique">
                      <select
                        value={selectedZone?.id || ''}
                        onChange={(e) => {
                          setSelectedZoneId(e.target.value);
                          const zObj = activeZones.find((item) => item.id === e.target.value);
                          if (zObj) setValue('deliveryCity', zObj.cityOrZone);
                        }}
                        className={inputClassName}
                      >
                        {activeZones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.cityOrZone} — {formatFCFA(z.feeXof)} ({z.estimatedDelay})
                          </option>
                        ))}
                      </select>
                    </FormField>
                  )}

                  <FormField label="Ville de livraison" error={errors.deliveryCity?.message}>
                    <select {...register('deliveryCity')} className={inputClassName}>
                      {BENIN_CITIES.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {activeStore?.handoverModes?.length ? (
                    <FormField label="Modalité de remise">
                      <select
                        value={selectedHandoverMode}
                        onChange={(e) => setSelectedHandoverMode(e.target.value)}
                        className={inputClassName}
                      >
                        {activeStore.handoverModes.map((mode) => (
                          <option key={mode} value={mode}>
                            {mode}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  ) : null}

                  <FormField
                    label="Quartier, rue et repère précis"
                    error={errors.deliveryAddress?.message}
                  >
                    <textarea
                      {...register('deliveryAddress')}
                      rows={2}
                      placeholder="Ex: Haie Vive, Rue 312, face à la pharmacie..."
                      className={inputClassName}
                    />
                  </FormField>

                  <FormField label="Mode de règlement" error={errors.paymentMethod?.message}>
                    <select {...register('paymentMethod')} className={inputClassName}>
                      <option value="cash_on_delivery">Espèces à la livraison</option>
                      <option value="mobile_money_on_delivery">
                        Mobile Money (MTN / Moov) à la livraison
                      </option>
                      <option value="online_mobile_money">
                        Mobile Money en ligne (MTN / Moov / Celtiis)
                      </option>
                      <option value="online_card">Carte bancaire en ligne (Visa / Mastercard)</option>
                    </select>
                  </FormField>

                  {isOnlineMethod && (
                    <FormField label="Passerelle de paiement (Bénin)">
                      <select {...register('paymentProvider')} className={inputClassName}>
                        {providers
                          .filter((p) => p.code !== 'cod')
                          .map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.name} {p.simulationMode ? '(Simulation Test)' : '(Actif)'}
                            </option>
                          ))}
                        {providers.length === 0 && (
                          <>
                            <option value="fedapay">FedaPay Bénin (Simulation Test)</option>
                            <option value="kkiapay">KKiaPay (Simulation Test)</option>
                            <option value="cinetpay">CinetPay UEMOA (Simulation Test)</option>
                            <option value="dev_simulation">Mode Simulation Test</option>
                          </>
                        )}
                      </select>
                    </FormField>
                  )}

                  <FormField
                    label="Instructions pour le livreur (optionnel)"
                    error={errors.notes?.message}
                  >
                    <input {...register('notes')} className={inputClassName} />
                  </FormField>
                </form>
              )}
            </div>

            {cart.items.length > 0 && step !== 'confirmed' && step !== 'online_payment' && (
              <div className="border-t border-slate-200 bg-[#F5F7FA] p-6 space-y-3">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Sous-total articles</span>
                    <span className="font-mono tabular-nums">
                      {formatFCFA(financials.subtotalXof)}
                    </span>
                  </div>
                  {financials.discountXof > 0 && (
                    <div className="flex justify-between text-[#16A36A]">
                      <span>Remise ({appliedCoupon?.code})</span>
                      <span className="font-mono tabular-nums">
                        -{formatFCFA(financials.discountXof)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Livraison {selectedZone ? `(${selectedZone.estimatedDelay})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {financials.deliveryFeeXof === 0
                        ? 'Offerte'
                        : formatFCFA(financials.deliveryFeeXof)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-[#10243A]">
                    <span>Total TTC</span>
                    <span className="font-mono tabular-nums">
                      {formatFCFA(financials.totalXof)}
                    </span>
                  </div>
                </div>

                {step === 'cart' ? (
                  <div className="flex gap-2.5 pt-1">
                    <Button
                      variant="outline"
                      onClick={emptyCart}
                      aria-label="Vider le panier"
                      className="px-3"
                    >
                      <Trash2 className="h-4 w-4 text-slate-600" />
                    </Button>
                    <Button
                      variant="primary"
                      className="flex-1"
                      onClick={() => setStep('checkout')}
                    >
                      Passer la commande
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2.5 pt-1">
                    <Button variant="outline" onClick={() => setStep('cart')}>
                      Retour
                    </Button>
                    <Button
                      type="submit"
                      form="checkout-form"
                      variant="primary"
                      className="flex-1"
                      disabled={submitting}
                    >
                      {submitting ? 'Validation en cours...' : 'Confirmer la commande'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
