import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Archive,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import {
  BENIN_CITIES,
  DELIVERY_HANDOVER_MODES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
} from '../../config/marketplace.ts';
import { fetchProductReviews, replyToProductReview } from '../../services/catalogService.ts';
import { downloadSellerStatementCsv } from '../../services/documentService.ts';
import {
  createMarketingCampaign,
  createPromoCoupon,
  fetchCoupons,
  fetchMarketingCampaigns,
  toggleCouponActive,
} from '../../services/marketingService.ts';
import { computeSellerWalletSummary, fetchSellerLedger } from '../../services/walletService.ts';
import {
  deleteSellerProduct,
  fetchSellerWorkspace,
  registerSellerAndStore,
  transitionOrderStatus,
  updateSellerDeliveryConfig,
  updateSellerStore,
  upsertSellerProduct,
} from '../../services/workspaceService.ts';
import {
  productFormSchema,
  sellerOnboardingSchema,
  storeUpdateSchema,
} from '../../validations/marketplace.ts';
import type {
  DeliveryPartner,
  DeliveryZone,
  MarketingCampaign,
  Order,
  OrderStatus,
  Product,
  ProductReview,
  PromoCoupon,
  SellerProfile,
  Store,
  WalletLedgerEntry,
} from '../../types/marketplace.ts';
import { formatDateFr, formatFCFA, generateId, slugify } from '../../utils/format.ts';
import { DirectMessagesPanel } from '../../components/messaging/DirectMessagesPanel.tsx';
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  inputClassName,
  Modal,
} from '../../components/ui/Primitives.tsx';
import type { z } from 'zod';

type OnboardingForm = z.infer<typeof sellerOnboardingSchema>;
type StoreForm = z.infer<typeof storeUpdateSchema>;
type ProductForm = z.infer<typeof productFormSchema>;

export function SellerWorkspace() {
  const { firebaseUser, categories, refreshMarketplace, showToast } = useMarketplace();

  const [tab, setTab] = useState<
    'overview' | 'products' | 'orders' | 'delivery' | 'finance' | 'marketing' | 'messaging' | 'store'
  >('overview');
  const [sellerProfile, setSellerProfile] = useState<SellerProfile | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [storeReviews, setStoreReviews] = useState<ProductReview[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Delivery config local editor state
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [handoverModes, setHandoverModes] = useState<string[]>([]);
  const [newZoneCity, setNewZoneCity] = useState('Cotonou');
  const [newZoneFee, setNewZoneFee] = useState(1500);
  const [newZoneDelay, setNewZoneDelay] = useState('24h');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerPhone, setNewPartnerPhone] = useState('');
  const [newPartnerCov, setNewPartnerCov] = useState('Grand Cotonou');

  // Marketing coupon & campaign creation state
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed_xof'>('percent');
  const [couponValue, setCouponValue] = useState(10);
  const [couponMinOrder, setCouponMinOrder] = useState(10000);
  const [campTitle, setCampTitle] = useState('');
  const [campProductId, setCampProductId] = useState('');
  const [campBudget, setCampBudget] = useState(15000);

  const loadSeller = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const ws = await fetchSellerWorkspace(firebaseUser.uid);
      setSellerProfile(ws.sellerProfile);
      setStores(ws.stores);
      setProducts(ws.products);
      setOrders(ws.orders);

      const firstStore = ws.stores[0];
      if (firstStore) {
        setZones(firstStore.deliveryZones || []);
        setPartners(firstStore.deliveryPartners || []);
        setHandoverModes(
          firstStore.handoverModes || [DELIVERY_HANDOVER_MODES[0]],
        );
        const [led, cpns, camps] = await Promise.all([
          fetchSellerLedger(firebaseUser.uid),
          fetchCoupons(firstStore.id),
          fetchMarketingCampaigns({ ownerUid: firebaseUser.uid }),
        ]);
        setLedger(led);
        setCoupons(cpns);
        setCampaigns(camps);
        if (ws.products.length > 0) {
          setCampProductId(ws.products[0].id);
          const revGroups = await Promise.all(
            ws.products.slice(0, 6).map((p) => fetchProductReviews(p.id).catch(() => [])),
          );
          setStoreReviews(revGroups.flat());
        }
      }
    } catch (error) {
      console.error('Seller workspace error:', error);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadSeller();
  }, [loadSeller]);

  const activeStore = stores[0] || null;
  const isApproved = activeStore?.verificationStatus === 'approved';

  const onboardingForm = useForm<OnboardingForm>({
    resolver: zodResolver(sellerOnboardingSchema),
    defaultValues: {
      businessName: '',
      ifuNumber: '',
      phone: '+229 01 ',
      city: 'Cotonou',
      storeName: '',
      storeSlug: '',
      description: '',
      deliveryInfo: 'Livraison 24h-48h au Bénin',
      docType: 'CNI',
      docReference: '',
    },
  });

  const onOnboardingSubmit = async (data: OnboardingForm) => {
    if (!firebaseUser) return;
    try {
      await registerSellerAndStore(firebaseUser.uid, data);
      showToast('Dossier vendeur et boutique soumis pour validation.', 'success');
      await loadSeller();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Erreur lors de la création de la boutique.',
        'error',
      );
    }
  };

  const storeForm = useForm<StoreForm>({
    resolver: zodResolver(storeUpdateSchema),
    defaultValues: {
      name: '',
      description: '',
      city: 'Cotonou',
      country: 'Bénin',
      phone: '',
      whatsappPhone: '',
      deliveryInfo: '',
      logoUrl: '',
      bannerUrl: '',
      isActive: true,
    },
  });
  const { reset: resetStoreForm } = storeForm;

  useEffect(() => {
    if (!activeStore) return;
    resetStoreForm({
      name: activeStore.name,
      description: activeStore.description,
      city: activeStore.city,
      country: activeStore.country,
      phone: activeStore.phone,
      whatsappPhone: activeStore.whatsappPhone || '',
      deliveryInfo: activeStore.deliveryInfo || '',
      logoUrl: activeStore.logoUrl || '',
      bannerUrl: activeStore.bannerUrl || '',
      isActive: activeStore.isActive,
    });
  }, [activeStore, resetStoreForm]);

  const onSaveStore = async (data: StoreForm) => {
    if (!activeStore) return;
    await updateSellerStore(activeStore.id, data);
    await loadSeller();
    await refreshMarketplace();
    showToast('Informations de la boutique enregistrées.', 'success');
  };

  const defaultCategoryId = categories[0]?.id || '';
  const productForm = useForm<ProductForm>({
    resolver: zodResolver(productFormSchema) as never,
    defaultValues: {
      name: '',
      sku: 'ED-1000',
      shortDescription: '',
      description: '',
      categoryId: defaultCategoryId,
      subCategoryName: '',
      brandName: '',
      priceXof: 10000,
      oldPriceXof: 0,
      stockQuantity: 10,
      condition: 'new',
      imageUrl: '',
      status: isApproved ? 'published' : 'draft',
    },
  });
  const { reset: resetProductForm } = productForm;

  useEffect(() => {
    if (!productModalOpen) return;
    if (editingProduct) {
      resetProductForm({
        name: editingProduct.name,
        sku: editingProduct.sku,
        shortDescription: editingProduct.shortDescription,
        description: editingProduct.description,
        categoryId: editingProduct.categoryId,
        subCategoryName: editingProduct.subCategoryName || '',
        brandName: editingProduct.brandName || '',
        priceXof: editingProduct.priceXof,
        oldPriceXof: editingProduct.oldPriceXof || 0,
        stockQuantity: editingProduct.stockQuantity,
        condition: editingProduct.condition,
        imageUrl: editingProduct.images[0] || '',
        status: editingProduct.status,
      });
    } else {
      resetProductForm({
        name: '',
        sku: `ED-${Date.now().toString().slice(-4)}`,
        shortDescription: '',
        description: '',
        categoryId: defaultCategoryId,
        subCategoryName: '',
        brandName: '',
        priceXof: 10000,
        oldPriceXof: 0,
        stockQuantity: 10,
        condition: 'new',
        imageUrl: '',
        status: isApproved ? 'published' : 'draft',
      });
    }
  }, [defaultCategoryId, editingProduct, isApproved, productModalOpen, resetProductForm]);

  const onSaveProduct = async (data: ProductForm) => {
    if (!firebaseUser || !activeStore) return;
    if (data.status === 'published' && !isApproved) {
      showToast(
        "Votre boutique doit d'abord être approuvée par l'administrateur pour publier un article.",
        'error',
      );
      return;
    }
    const categoryName =
      categories.find((c) => c.id === data.categoryId)?.name || 'Catalogue général';
    await upsertSellerProduct({
      existingId: editingProduct?.id,
      store: activeStore,
      ownerUid: firebaseUser.uid,
      categoryName,
      payload: {
        ...data,
        images: data.imageUrl?.trim() ? [data.imageUrl.trim()] : [],
      },
    });
    setProductModalOpen(false);
    setEditingProduct(null);
    await loadSeller();
    await refreshMarketplace();
    showToast('Produit enregistré.', 'success');
  };

  const handleOrderTransition = async (order: Order, nextStatus: OrderStatus) => {
    if (!firebaseUser) return;
    await transitionOrderStatus({
      order,
      nextStatus,
      actorUid: firebaseUser.uid,
      actorRole: 'SELLER',
      note: `Mise à jour boutique : ${ORDER_STATUS_LABELS[nextStatus]}`,
    });
    await loadSeller();
    showToast(`Commande ${order.orderNumber} : ${ORDER_STATUS_LABELS[nextStatus]}`, 'success');
  };

  const handleSaveDelivery = async () => {
    if (!activeStore) return;
    await updateSellerDeliveryConfig(activeStore.id, {
      deliveryZones: zones,
      deliveryPartners: partners,
      handoverModes,
    });
    await loadSeller();
    await refreshMarketplace();
    showToast('Configuration de livraison boutique enregistrée.', 'success');
  };

  const handleCreateCoupon = async () => {
    if (!firebaseUser || !activeStore || !couponCode.trim()) return;
    const today = new Date();
    const nextMonth = new Date(today.getTime() + 30 * 86400 * 1000);
    await createPromoCoupon({
      code: couponCode,
      scope: 'store',
      storeId: activeStore.id,
      discountType: couponType,
      discountValue: couponValue,
      minOrderXof: couponMinOrder,
      maxUses: 200,
      startsAt: today.toISOString(),
      endsAt: nextMonth.toISOString(),
      createdBy: firebaseUser.uid,
    });
    setCouponCode('');
    await loadSeller();
    showToast('Coupon boutique créé.', 'success');
  };

  const handleCreateCampaign = async () => {
    if (!firebaseUser || !activeStore || !campTitle.trim()) return;
    const prod = products.find((p) => p.id === campProductId);
    const today = new Date();
    const end = new Date(today.getTime() + 14 * 86400 * 1000);
    await createMarketingCampaign({
      title: campTitle,
      campaignType: 'sponsored_product',
      storeId: activeStore.id,
      storeName: activeStore.name,
      ownerUid: firebaseUser.uid,
      productId: prod?.id,
      productName: prod?.name,
      budgetXof: campBudget,
      startsAt: today.toISOString(),
      endsAt: end.toISOString(),
      autoApproveAsAdmin: false,
    });
    setCampTitle('');
    await loadSeller();
    showToast('Campagne soumise pour validation administrateur.', 'success');
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Chargement de votre espace vendeur...</p>;
  }

  // Onboarding Flow if no store yet
  if (!activeStore) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="font-display text-2xl font-bold text-[#10243A]">
          Créer ma boutique partenaire ED-COMMERCE
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Un même compte vous permet d&apos;acheter et de vendre. Soumettez vos informations
          commerciales et un justificatif d&apos;identité : votre dossier sera examiné par un
          administrateur avant la mise en ligne publique.
        </p>

        <form
          onSubmit={onboardingForm.handleSubmit(onOnboardingSubmit)}
          className="mt-6 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Raison sociale / Nom commercial"
              error={onboardingForm.formState.errors.businessName?.message}
            >
              <input {...onboardingForm.register('businessName')} className={inputClassName} />
            </FormField>
            <FormField
              label="Numéro IFU (optionnel)"
              error={onboardingForm.formState.errors.ifuNumber?.message}
            >
              <input {...onboardingForm.register('ifuNumber')} className={inputClassName} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Nom public de la boutique"
              error={onboardingForm.formState.errors.storeName?.message}
            >
              <input
                {...onboardingForm.register('storeName', {
                  onChange: (e) => {
                    onboardingForm.setValue('storeSlug', slugify(e.target.value));
                  },
                })}
                className={inputClassName}
              />
            </FormField>
            <FormField
              label="Identifiant URL (slug)"
              error={onboardingForm.formState.errors.storeSlug?.message}
            >
              <input {...onboardingForm.register('storeSlug')} className={inputClassName} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Téléphone professionnel"
              error={onboardingForm.formState.errors.phone?.message}
            >
              <input {...onboardingForm.register('phone')} className={inputClassName} />
            </FormField>
            <FormField label="Ville" error={onboardingForm.formState.errors.city?.message}>
              <select {...onboardingForm.register('city')} className={inputClassName}>
                {BENIN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField
            label="Présentation de votre boutique"
            error={onboardingForm.formState.errors.description?.message}
          >
            <textarea {...onboardingForm.register('description')} rows={3} className={inputClassName} />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Type de justificatif KYC">
              <select {...onboardingForm.register('docType')} className={inputClassName}>
                <option value="CNI">Carte Nationale d&apos;Identité (CNI / CIP)</option>
                <option value="RCCM">Registre de Commerce (RCCM)</option>
                <option value="IFU">Attestation IFU</option>
                <option value="PASSEPORT">Passeport</option>
              </select>
            </FormField>
            <FormField
              label="Référence du justificatif"
              error={onboardingForm.formState.errors.docReference?.message}
            >
              <input
                {...onboardingForm.register('docReference')}
                placeholder="Ex: BJ-CIP-2026-00912"
                className={inputClassName}
              />
            </FormField>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={onboardingForm.formState.isSubmitting}
          >
            Soumettre mon dossier vendeur
          </Button>
        </form>
      </div>
    );
  }

  const wallet = computeSellerWalletSummary(activeStore.id, orders, ledger);

  return (
    <div className="space-y-8">
      {activeStore.verificationStatus === 'pending' && (
        <AlertBanner
          tone="warning"
          title={VERIFICATION_STATUS_LABELS.pending}
          message="Votre dossier est en cours d'examen par l'administration ED-COMMERCE. Vous pouvez préparer vos fiches produits en brouillon dès maintenant."
        />
      )}
      {activeStore.verificationStatus === 'rejected' && (
        <AlertBanner
          tone="error"
          title={VERIFICATION_STATUS_LABELS.rejected}
          message={
            sellerProfile?.rejectionReason ||
            'Contactez le support pour mettre à jour vos justificatifs.'
          }
        />
      )}
      {isApproved && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 text-sm text-emerald-950">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#16A36A]" />
            <span>
              <strong>{activeStore.name}</strong> · Boutique vérifiée (taux boutique{' '}
              {(activeStore.commissionRate * 100).toFixed(1)}%)
            </span>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nouveau produit
          </Button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'overview', label: 'Tableau de bord' },
          { id: 'products', label: `Produits (${products.length})` },
          { id: 'orders', label: `Commandes (${orders.length})` },
          { id: 'delivery', label: 'Livraison' },
          { id: 'finance', label: 'Portefeuille & Finances' },
          { id: 'marketing', label: 'Marketing & Pubs' },
          { id: 'messaging', label: 'Messagerie & Avis' },
          { id: 'store', label: 'Ma Boutique' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-[#10243A] text-white'
                : 'text-slate-600 hover:bg-[#F5F7FA]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Ventes brutes cumulées</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
              {formatFCFA(wallet.totalSalesXof)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Commissions plateforme</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-600 tabular-nums">
              {formatFCFA(wallet.totalCommissionsXof)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Disponible (registre interne)</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#16A36A] tabular-nums">
              {formatFCFA(wallet.availableXof)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">En attente de livraison</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#F28C28] tabular-nums">
              {formatFCFA(wallet.pendingXof)}
            </p>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#10243A]">
              Gestion du catalogue &amp; des stocks
            </h2>
            <Button
              variant="primary"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Ajouter un produit
            </Button>
          </div>

          {products.length === 0 ? (
            <EmptyState
              title="Aucun produit enregistré"
              description="Ajoutez votre premier article (en brouillon ou publié si votre boutique est vérifiée)."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F5F7FA] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Produit</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Prix</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium text-[#10243A]">{p.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{formatFCFA(p.priceXof)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{p.stockQuantity}</td>
                      <td className="px-4 py-3 text-xs font-medium">
                        {p.moderationStatus === 'removed' ? (
                          <span className="text-red-600">Retiré (modération)</span>
                        ) : p.status === 'published' ? (
                          <span className="text-[#16A36A]">Publié</span>
                        ) : p.status === 'draft' ? (
                          <span className="text-amber-700">Brouillon</span>
                        ) : (
                          <span className="text-slate-500">Archivé</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Modifier"
                            onClick={() => {
                              setEditingProduct(p);
                              setProductModalOpen(true);
                            }}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#10243A]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Archiver"
                            onClick={async () => {
                              await upsertSellerProduct({
                                existingId: p.id,
                                store: activeStore,
                                ownerUid: firebaseUser!.uid,
                                categoryName: p.categoryName,
                                payload: {
                                  ...p,
                                  status: p.status === 'archived' ? 'draft' : 'archived',
                                },
                              });
                              await loadSeller();
                              await refreshMarketplace();
                              showToast('Statut du produit mis à jour.', 'info');
                            }}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Supprimer"
                            onClick={async () => {
                              await deleteSellerProduct(p.id);
                              await loadSeller();
                              await refreshMarketplace();
                              showToast('Produit supprimé.', 'info');
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[#10243A]">
            Commandes reçues ({orders.length})
          </h2>
          {orders.length === 0 ? (
            <EmptyState
              title="Aucune commande reçue"
              description="Les commandes passées sur vos articles apparaîtront ici."
            />
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-[#10243A]">
                      {ord.orderNumber} · {formatFCFA(ord.subtotalXof)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Client : {ord.buyerName} ({ord.buyerPhone}) · {ord.deliveryCity},{' '}
                      {ord.deliveryAddress}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#16A36A]">
                      État : {ORDER_STATUS_LABELS[ord.status]} · Paiement :{' '}
                      {PAYMENT_STATUS_LABELS[ord.paymentStatus]} · Net vendeur :{' '}
                      {formatFCFA(ord.sellerNetXof)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ord.status === 'pending' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleOrderTransition(ord, 'confirmed')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmer
                      </Button>
                    )}
                    {ord.status === 'confirmed' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOrderTransition(ord, 'preparing')}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Préparer
                      </Button>
                    )}
                    {ord.status === 'preparing' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleOrderTransition(ord, 'shipped')}
                      >
                        <Truck className="h-3.5 w-3.5" />
                        Expédier
                      </Button>
                    )}
                    {ord.status === 'shipped' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOrderTransition(ord, 'delivered')}
                      >
                        Marquer livrée
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'delivery' && (
        <div className="space-y-6">
          <AlertBanner
            tone="info"
            title="Livraison organisée par la boutique"
            message="Vous définissez vos zones, tarifs, délais, livreurs partenaires et modalités de remise. ED-COMMERCE centralise ces informations pour l'acheteur sans opérer directement votre flotte."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#10243A]">
                Zones &amp; tarifs de livraison
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={newZoneCity}
                  onChange={(e) => setNewZoneCity(e.target.value)}
                  placeholder="Zone / Ville"
                  className={inputClassName}
                />
                <input
                  type="number"
                  min={0}
                  value={newZoneFee}
                  onChange={(e) => setNewZoneFee(Number(e.target.value))}
                  placeholder="Tarif FCFA"
                  className={inputClassName}
                />
                <input
                  value={newZoneDelay}
                  onChange={(e) => setNewZoneDelay(e.target.value)}
                  placeholder="Délai (ex: 24h)"
                  className={inputClassName}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newZoneCity.trim()) return;
                  setZones((prev) => [
                    ...prev,
                    {
                      id: generateId('zone'),
                      cityOrZone: newZoneCity.trim(),
                      feeXof: Math.max(0, Math.round(newZoneFee)),
                      estimatedDelay: newZoneDelay.trim() || '24h-48h',
                      isActive: true,
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter une zone
              </Button>

              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {zones.map((z) => (
                  <div key={z.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-semibold text-[#10243A]">{z.cityOrZone}</span>
                      <span className="ml-2 text-xs text-slate-500">({z.estimatedDelay})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-nums">
                        {formatFCFA(z.feeXof)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setZones((prev) => prev.filter((item) => item.id !== z.id))}
                        className="text-red-500 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#10243A]">
                Livreurs partenaires &amp; modalités de remise
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  placeholder="Nom livreur / société"
                  className={inputClassName}
                />
                <input
                  value={newPartnerPhone}
                  onChange={(e) => setNewPartnerPhone(e.target.value)}
                  placeholder="+229 01 ..."
                  className={inputClassName}
                />
                <input
                  value={newPartnerCov}
                  onChange={(e) => setNewPartnerCov(e.target.value)}
                  placeholder="Couverture"
                  className={inputClassName}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newPartnerName.trim() || !newPartnerPhone.trim()) return;
                  setPartners((prev) => [
                    ...prev,
                    {
                      id: generateId('dp'),
                      name: newPartnerName.trim(),
                      phone: newPartnerPhone.trim(),
                      coverage: newPartnerCov.trim() || 'Cotonou',
                    },
                  ]);
                  setNewPartnerName('');
                  setNewPartnerPhone('');
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un partenaire
              </Button>

              <div className="space-y-1.5 border-t border-slate-100 pt-3">
                {partners.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span>
                      <strong>{p.name}</strong> ({p.phone}) — {p.coverage}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPartners((prev) => prev.filter((it) => it.id !== p.id))}
                      className="text-red-500 cursor-pointer"
                    >
                      Retirer
                    </button>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Modalités de remise proposées
                </p>
                {DELIVERY_HANDOVER_MODES.map((mode) => (
                  <label key={mode} className="flex items-center gap-2 text-xs text-[#10243A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={handoverModes.includes(mode)}
                      onChange={(e) =>
                        setHandoverModes((prev) =>
                          e.target.checked ? [...prev, mode] : prev.filter((m) => m !== mode),
                        )
                      }
                    />
                    {mode}
                  </label>
                ))}
              </div>

              <Button variant="primary" onClick={handleSaveDelivery}>
                Enregistrer la configuration livraison
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === 'finance' && (
        <div className="space-y-6">
          <AlertBanner
            tone="warning"
            title="Registre comptable interne vendeur (non bancaire)"
            message="Ce portefeuille constitue un journal comptable interne de suivi des ventes, commissions et remboursements en FCFA. Il ne s'agit pas d'un compte bancaire ni d'un séquestre agréé BCEAO. Les demandes de reversement automatisé sont en attente de validation juridique avec le prestataire de paiement."
          />

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">En attente</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#F28C28] tabular-nums">
                {formatFCFA(wallet.pendingXof)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Disponible</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#16A36A] tabular-nums">
                {formatFCFA(wallet.availableXof)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Bloqué</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-700 tabular-nums">
                {formatFCFA(wallet.blockedXof)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Retiré</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#10243A] tabular-nums">
                {formatFCFA(wallet.withdrawnXof)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Commissions</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-600 tabular-nums">
                {formatFCFA(wallet.totalCommissionsXof)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Remboursements</p>
              <p className="mt-1 font-mono text-lg font-bold text-red-600 tabular-nums">
                {formatFCFA(wallet.totalRefundsXof)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Journal des transactions &amp; commissions
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadSellerStatementCsv(activeStore.name, orders, wallet)}
            >
              <Download className="h-4 w-4" />
              Exporter relevé CSV
            </Button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F5F7FA] text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Commande</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Brut</th>
                  <th className="px-4 py-3">Commission historisée</th>
                  <th className="px-4 py-3">Net vendeur</th>
                  <th className="px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#10243A]">
                      {ord.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateFr(ord.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {formatFCFA(ord.subtotalXof)}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                      -{formatFCFA(ord.commissionXof)} ({(ord.commissionRate * 100).toFixed(1)}% ·{' '}
                      {ord.commissionRuleLabel || 'Standard'})
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#16A36A] tabular-nums">
                      {formatFCFA(ord.sellerNetXof)}
                    </td>
                    <td className="px-4 py-3 text-xs">{ORDER_STATUS_LABELS[ord.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {ledger.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Écriture registre</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Montant</th>
                    <th className="px-4 py-2.5">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 text-[#10243A]">{e.description}</td>
                      <td className="px-4 py-2.5 font-mono">{e.entryType}</td>
                      <td
                        className={`px-4 py-2.5 font-mono font-semibold tabular-nums ${
                          e.direction === 'debit' ? 'text-red-600' : 'text-[#16A36A]'
                        }`}
                      >
                        {e.direction === 'debit' ? '-' : '+'}
                        {formatFCFA(e.amountXof)}
                      </td>
                      <td className="px-4 py-2.5">{e.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'marketing' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Codes promotionnels boutique
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Code promo (majuscules)">
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="EX: BENIN10"
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Type de remise">
                <select
                  value={couponType}
                  onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed_xof')}
                  className={inputClassName}
                >
                  <option value="percent">Pourcentage (%)</option>
                  <option value="fixed_xof">Montant fixe (FCFA)</option>
                </select>
              </FormField>
              <FormField label="Valeur">
                <input
                  type="number"
                  value={couponValue}
                  onChange={(e) => setCouponValue(Number(e.target.value))}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Commande min. (FCFA)">
                <input
                  type="number"
                  value={couponMinOrder}
                  onChange={(e) => setCouponMinOrder(Number(e.target.value))}
                  className={inputClassName}
                />
              </FormField>
            </div>
            <Button variant="primary" size="sm" onClick={handleCreateCoupon}>
              Créer le coupon
            </Button>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-3">
              {coupons.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#10243A]">{c.code}</span>
                    <span className="ml-2 text-slate-500">
                      {c.discountType === 'percent'
                        ? `-${c.discountValue}%`
                        : `-${formatFCFA(c.discountValue)}`}{' '}
                      · {c.usedCount}/{c.maxUses} util.
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await toggleCouponActive(c.id, !c.isActive);
                      await loadSeller();
                    }}
                  >
                    {c.isActive ? 'Désactiver' : 'Activer'}
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Produits sponsorisés (validation admin)
            </h2>
            <p className="text-xs text-slate-500">
              Les campagnes sponsorisées validées par l&apos;administration affichent la mention
              « Contenu sponsorisé » dans le catalogue.
            </p>
            <FormField label="Titre de la campagne">
              <input
                value={campTitle}
                onChange={(e) => setCampTitle(e.target.value)}
                placeholder="Ex: Mise en avant collection coton bio"
                className={inputClassName}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Produit à sponsoriser">
                <select
                  value={campProductId}
                  onChange={(e) => setCampProductId(e.target.value)}
                  className={inputClassName}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Budget indicatif (FCFA)">
                <input
                  type="number"
                  value={campBudget}
                  onChange={(e) => setCampBudget(Number(e.target.value))}
                  className={inputClassName}
                />
              </FormField>
            </div>
            <Button variant="secondary" size="sm" onClick={handleCreateCampaign}>
              Soumettre la campagne
            </Button>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-3">
              {campaigns.map((camp) => (
                <div key={camp.id} className="py-2.5 text-xs">
                  <div className="flex justify-between font-semibold text-[#10243A]">
                    <span>{camp.title}</span>
                    <span className="uppercase">{camp.approvalStatus}</span>
                  </div>
                  <p className="text-slate-500">
                    {camp.impressions} vue(s) · {camp.clicks} clic(s)
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'messaging' && (
        <div className="space-y-8">
          <DirectMessagesPanel role="SELLER" />

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Avis clients sur vos produits ({storeReviews.length})
            </h2>
            {storeReviews.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun avis reçu pour le moment.</p>
            ) : (
              <div className="space-y-4">
                {storeReviews.map((rev) => (
                  <div key={rev.id} className="rounded-lg border border-slate-100 p-4 text-sm">
                    <p className="text-xs font-semibold text-[#10243A]">
                      {rev.authorName} · {rev.rating}/5 {rev.isVerifiedPurchase ? '(Achat vérifié)' : ''}
                    </p>
                    <p className="mt-1 text-slate-600">{rev.comment}</p>
                    {rev.sellerReply ? (
                      <p className="mt-2 text-xs text-[#16A36A]">
                        Votre réponse : {rev.sellerReply}
                      </p>
                    ) : (
                      <div className="mt-2 flex gap-2">
                        <input
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Répondre publiquement au client..."
                          className={inputClassName}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const txt = replyDrafts[rev.id];
                            if (!txt?.trim()) return;
                            await replyToProductReview(rev.id, txt);
                            await loadSeller();
                            showToast('Réponse publiée.', 'success');
                          }}
                        >
                          Répondre
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'store' && (
        <form
          onSubmit={storeForm.handleSubmit(onSaveStore)}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-[#10243A]">
            Paramètres de votre boutique
          </h2>
          <FormField label="Nom de la boutique" error={storeForm.formState.errors.name?.message}>
            <input {...storeForm.register('name')} className={inputClassName} />
          </FormField>
          <FormField label="Description" error={storeForm.formState.errors.description?.message}>
            <textarea {...storeForm.register('description')} rows={3} className={inputClassName} />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Ville" error={storeForm.formState.errors.city?.message}>
              <select {...storeForm.register('city')} className={inputClassName}>
                {BENIN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Téléphone" error={storeForm.formState.errors.phone?.message}>
              <input {...storeForm.register('phone')} className={inputClassName} />
            </FormField>
          </div>
          <FormField label="Numéro WhatsApp boutique (Bénin +229...)">
            <input
              {...storeForm.register('whatsappPhone')}
              placeholder="+229 01 97 00 00 00"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Informations de livraison">
            <input {...storeForm.register('deliveryInfo')} className={inputClassName} />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="URL Logo (optionnel)">
              <input {...storeForm.register('logoUrl')} className={inputClassName} />
            </FormField>
            <FormField label="URL Bannière (optionnel)">
              <input {...storeForm.register('bannerUrl')} className={inputClassName} />
            </FormField>
          </div>
          <Button type="submit" variant="primary">
            Enregistrer les modifications
          </Button>
        </form>
      )}

      {/* Product Create/Edit Modal — CRITICAL: valueAsNumber: true on numeric fields */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? 'Modifier le produit' : 'Ajouter un produit'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={productForm.handleSubmit(onSaveProduct)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Nom du produit" error={productForm.formState.errors.name?.message}>
              <input {...productForm.register('name')} className={inputClassName} />
            </FormField>
            <FormField label="Référence SKU" error={productForm.formState.errors.sku?.message}>
              <input {...productForm.register('sku')} className={inputClassName} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Catégorie"
              error={productForm.formState.errors.categoryId?.message}
            >
              <select {...productForm.register('categoryId')} className={inputClassName}>
                {categories.length === 0 && (
                  <option value="">Aucune catégorie créée pour le moment</option>
                )}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Marque (optionnel)">
              <input {...productForm.register('brandName')} className={inputClassName} />
            </FormField>
          </div>

          <FormField
            label="Résumé court"
            error={productForm.formState.errors.shortDescription?.message}
          >
            <input {...productForm.register('shortDescription')} className={inputClassName} />
          </FormField>

          <FormField
            label="Description complète"
            error={productForm.formState.errors.description?.message}
          >
            <textarea {...productForm.register('description')} rows={3} className={inputClassName} />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              label="Prix (FCFA)"
              error={productForm.formState.errors.priceXof?.message}
            >
              <input
                type="number"
                {...productForm.register('priceXof', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
            <FormField
              label="Ancien prix promo (FCFA)"
              error={productForm.formState.errors.oldPriceXof?.message}
            >
              <input
                type="number"
                {...productForm.register('oldPriceXof', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
            <FormField
              label="Stock disponible"
              error={productForm.formState.errors.stockQuantity?.message}
            >
              <input
                type="number"
                {...productForm.register('stockQuantity', { valueAsNumber: true })}
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="État du produit">
              <select {...productForm.register('condition')} className={inputClassName}>
                <option value="new">Neuf</option>
                <option value="used">Occasion</option>
                <option value="refurbished">Reconditionné</option>
              </select>
            </FormField>
            <FormField label="Statut de publication">
              <select {...productForm.register('status')} className={inputClassName}>
                <option value="draft">Brouillon</option>
                <option value="published" disabled={!isApproved}>
                  Publié {!isApproved ? '(Validation boutique requise)' : ''}
                </option>
                <option value="archived">Archivé</option>
              </select>
            </FormField>
          </div>

          <FormField label="Image produit (URL https:// ou /src/assets/...)">
            <input {...productForm.register('imageUrl')} className={inputClassName} />
          </FormField>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setProductModalOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={productForm.formState.isSubmitting}
            >
              Enregistrer le produit
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
