import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Download, KeyRound, RefreshCw, ShieldCheck, Trash2, Truck, XCircle } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_PROVIDER_CATALOG,
  PAYMENT_STATUS_LABELS,
  TICKET_CATEGORY_LABELS,
  VERIFICATION_STATUS_LABELS,
} from '../../config/marketplace.ts';
import {
  adminModerateReview,
  fetchAllReviewsForModeration,
} from '../../services/catalogService.ts';
import {
  deleteCommissionRule,
  fetchCommissionRules,
  saveCommissionRule,
  toggleCommissionRuleActive,
} from '../../services/commissionService.ts';
import { downloadFinancialReportCsv } from '../../services/documentService.ts';
import {
  adminReviewCampaign,
  createPromoCoupon,
  deleteBanner,
  fetchBanners,
  fetchCoupons,
  fetchMarketingCampaigns,
  saveBanner,
  toggleCouponActive,
} from '../../services/marketingService.ts';
import {
  fetchIntegrationsStatus,
  fetchPaymentTransactions,
  type IntegrationsStatusReport,
} from '../../services/paymentProvider.ts';
import {
  adminDeleteBrand,
  adminDeleteCategory,
  adminDeletePublication,
  adminGrantUserRoles,
  adminModerateProduct,
  adminProcessOrderRefund,
  adminSaveBrand,
  adminSaveCategory,
  adminSavePublication,
  adminSaveSystemSettings,
  adminSetUserStatus,
  adminToggleStoreActive,
  adminVerifyStore,
  assignSupportTicketAgent,
  fetchActivityLogs,
  fetchAdminOverview,
  fetchAdminUsers,
  fetchDeliveryQueue,
  fetchSupportTickets,
  fetchTicketMessages,
  recordActivityLog,
  sendTicketMessage,
  transitionOrderStatus,
  updateSupportTicketStatus,
} from '../../services/workspaceService.ts';
import type {
  ActivityLog,
  AppRole,
  BannerItem,
  CommissionRule,
  MarketingCampaign,
  Order,
  PaymentProviderCode,
  PaymentTransaction,
  Product,
  ProductReview,
  PromoCoupon,
  SellerDocument,
  Store,
  SupportTicket,
  TicketMessage,
  TicketStatus,
  UserProfile,
  UserRoleDoc,
} from '../../types/marketplace.ts';
import { formatDateFr, formatDateTimeFr, formatFCFA, isSafeUrl } from '../../utils/format.ts';
import { DirectMessagesPanel } from '../../components/messaging/DirectMessagesPanel.tsx';
import { AlertBanner, Button, EmptyState, FormField, inputClassName } from '../../components/ui/Primitives.tsx';

export function AdminSpace() {
  const {
    firebaseUser,
    settings,
    categories,
    brands,
    publications,
    refreshMarketplace,
    showToast,
  } = useMarketplace();

  const [tab, setTab] = useState<
    | 'overview'
    | 'users'
    | 'sellers'
    | 'catalog'
    | 'orders'
    | 'commissions'
    | 'marketing'
    | 'integrations'
    | 'settings'
  >('overview');

  const [stores, setStores] = useState<Store[]>([]);
  const [documents, setDocuments] = useState<SellerDocument[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<{ profiles: UserProfile[]; roleDocs: UserRoleDoc[] }>({
    profiles: [],
    roleDocs: [],
  });
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [commRules, setCommRules] = useState<CommissionRule[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [integrationsReport, setIntegrationsReport] = useState<IntegrationsStatusReport | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters & Forms
  const [userSearch, setUserSearch] = useState('');
  const [rejectReason, setRejectReason] = useState('Justificatifs incomplets ou illisibles.');
  const [commissionPct, setCommissionPct] = useState(
    Math.round(settings.defaultCommissionRate * 100),
  );
  const [deliveryFee, setDeliveryFee] = useState(settings.defaultDeliveryFeeXof);
  const [freeThreshold, setFreeThreshold] = useState(settings.freeDeliveryThresholdXof);
  const [activeProvider, setActiveProvider] = useState<PaymentProviderCode>(
    settings.activePaymentProvider || 'fedapay',
  );
  const [whatsappSupport, setWhatsappSupport] = useState(
    settings.whatsappSupportNumber || '+2290197000000',
  );
  const [whatsappApiOk, setWhatsappApiOk] = useState(Boolean(settings.whatsappApiConfigured));

  const [roleTargetUid, setRoleTargetUid] = useState('');
  const [selectedRole, setSelectedRole] = useState<AppRole>('DELIVERY_AGENT');

  // New Commission Rule state
  const [ruleScope, setRuleScope] = useState<CommissionRule['scope']>('category');
  const [ruleTargetId, setRuleTargetId] = useState('');
  const [ruleLabel, setRuleLabel] = useState('');
  const [rulePct, setRulePct] = useState(8);

  // Content CRUD inputs
  const [catName, setCatName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [pubTitle, setPubTitle] = useState('');
  const [pubBody, setPubBody] = useState('');
  const [banTitle, setBanTitle] = useState('');
  const [banSubtitle, setBanSubtitle] = useState('');
  const [platCouponCode, setPlatCouponCode] = useState('');
  const [platCouponPct, setPlatCouponPct] = useState(10);

  // Refund input
  const [refundOrder, setRefundOrder] = useState<Order | null>(null);
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundReason, setRefundReason] = useState('Article non conforme ou annulé');

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, usr, revs, txs, rules, camps, bans, cpns, auditLogs, intStatus] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers().catch(() => ({ profiles: [], roleDocs: [] })),
        fetchAllReviewsForModeration().catch(() => []),
        fetchPaymentTransactions({ isAdminOrSupport: true }).catch(() => []),
        fetchCommissionRules().catch(() => []),
        fetchMarketingCampaigns({}).catch(() => []),
        fetchBanners(false).catch(() => []),
        fetchCoupons().catch(() => []),
        fetchActivityLogs().catch(() => []),
        fetchIntegrationsStatus().catch(() => null),
      ]);
      setStores(overview.stores);
      setDocuments(overview.documents);
      setOrders(overview.orders);
      setProducts(overview.products);
      setUsers(usr);
      setReviews(revs);
      setTransactions(txs);
      setCommRules(rules);
      setCampaigns(camps);
      setBanners(bans);
      setCoupons(cpns);
      setLogs(auditLogs);
      setIntegrationsReport(intStatus);
    } catch (error) {
      console.error('Admin load error:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const logAction = async (action: string, targetType: string, targetId: string, details: string) => {
    if (!firebaseUser) return;
    await recordActivityLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action,
      targetType,
      targetId,
      details,
    });
  };

  const handleVerify = async (store: Store, decision: 'approved' | 'rejected') => {
    await adminVerifyStore({
      store,
      decision,
      commissionRate: store.commissionRate || commissionPct / 100,
      rejectionReason: decision === 'rejected' ? rejectReason : undefined,
    });
    await logAction('KYC_DECISION', 'store', store.id, `Statut ${decision} pour ${store.name}`);
    await loadAdmin();
    await refreshMarketplace();
    showToast(
      decision === 'approved' ? `Boutique "${store.name}" approuvée.` : `Boutique refusée.`,
      'success',
    );
  };

  const handleSaveSettings = async () => {
    await adminSaveSystemSettings({
      defaultCommissionRate: Math.min(0.4, Math.max(0, commissionPct / 100)),
      defaultDeliveryFeeXof: Number(deliveryFee) || 1500,
      freeDeliveryThresholdXof: Number(freeThreshold) || 35000,
      activePaymentProvider: activeProvider,
      whatsappSupportNumber: whatsappSupport,
      whatsappApiConfigured: whatsappApiOk,
    });
    await logAction('SETTINGS_UPDATED', 'system_settings', 'marketplace_global', `Commission ${commissionPct}%, Provider ${activeProvider}`);
    await refreshMarketplace();
    await loadAdmin();
    showToast('Paramètres globaux enregistrés.', 'success');
  };

  const handleGrantRole = async () => {
    if (!firebaseUser || !roleTargetUid.trim()) return;
    await adminGrantUserRoles(roleTargetUid.trim(), ['CUSTOMER', selectedRole], firebaseUser.uid);
    await logAction('GRANT_ROLE', 'user', roleTargetUid.trim(), `Rôle attribué : ${selectedRole}`);
    setRoleTargetUid('');
    await loadAdmin();
    showToast(`Rôle ${selectedRole} attribué.`, 'success');
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Chargement de l&apos;administration...</p>;
  }

  const filteredUsers = users.profiles.filter((u) =>
    `${u.displayName} ${u.uid}`.toLowerCase().includes(userSearch.trim().toLowerCase()),
  );

  return (
    <div className="space-y-8">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'overview', label: 'Vue d’ensemble' },
          { id: 'users', label: `Utilisateurs (${users.profiles.length})` },
          { id: 'sellers', label: `Vendeurs & KYC (${stores.length})` },
          { id: 'catalog', label: `Catalogue & Avis (${products.length})` },
          { id: 'orders', label: `Commandes & Paiements (${orders.length})` },
          { id: 'commissions', label: `Commissions (${commRules.length})` },
          { id: 'marketing', label: 'Contenu & Pubs' },
          { id: 'integrations', label: 'Passerelles & Clés serveur' },
          { id: 'settings', label: 'Paramètres & Audit' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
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
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Boutiques enregistrées</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {stores.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Produits en base</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {products.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Volume d&apos;affaires</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {formatFCFA(orders.reduce((s, o) => s + o.totalXof, 0))}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Commissions générées</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#16A36A] tabular-nums">
                {formatFCFA(orders.reduce((s, o) => s + o.commissionXof, 0))}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => downloadFinancialReportCsv(orders)}>
              <Download className="h-4 w-4" />
              Exporter rapport financier CSV (XOF)
            </Button>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#10243A]">
                Comptes utilisateurs ({filteredUsers.length})
              </h2>
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Rechercher par nom ou UID..."
                className={`${inputClassName} max-w-xs`}
              />
            </div>

            <div className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const rDoc = users.roleDocs.find((r) => r.uid === u.uid);
                const isSuspended = u.accountStatus === 'suspended';
                return (
                  <div
                    key={u.uid}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#10243A]">
                        {u.displayName}{' '}
                        <span className="font-mono text-xs text-slate-400">({u.uid})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Rôles : {(rDoc?.roles || ['CUSTOMER']).join(', ')} · Statut :{' '}
                        <span className={isSuspended ? 'text-red-600 font-semibold' : 'text-[#16A36A]'}>
                          {isSuspended ? 'Suspendu' : 'Actif'}
                        </span>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant={isSuspended ? 'secondary' : 'danger'}
                        size="sm"
                        onClick={async () => {
                          if (!firebaseUser) return;
                          const next = isSuspended ? 'active' : 'suspended';
                          await adminSetUserStatus(u.uid, next, firebaseUser.uid);
                          await logAction('USER_STATUS', 'user', u.uid, `Compte -> ${next}`);
                          await loadAdmin();
                          showToast(`Compte ${next}.`, 'info');
                        }}
                      >
                        {isSuspended ? 'Réactiver' : 'Suspendre'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#10243A]">
              Attribution des rôles
            </h3>
            <FormField label="UID utilisateur">
              <input
                value={roleTargetUid}
                onChange={(e) => setRoleTargetUid(e.target.value)}
                placeholder="Firebase UID"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Rôle opérationnel">
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as AppRole)}
                className={inputClassName}
              >
                <option value="DELIVERY_AGENT">DELIVERY_AGENT (Livreur)</option>
                <option value="SUPPORT_AGENT">SUPPORT_AGENT (Support)</option>
                <option value="ADMIN">ADMIN (Administrateur)</option>
              </select>
            </FormField>
            <Button variant="primary" onClick={handleGrantRole}>
              <ShieldCheck className="h-4 w-4" />
              Attribuer le rôle
            </Button>
          </div>
        </div>
      )}

      {tab === 'sellers' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#10243A]">
                Vérification KYC &amp; performance boutiques
              </h2>
              <p className="text-xs text-slate-500">
                Approuvez, refusez avec motif ou suspendez une boutique.
              </p>
            </div>
            <input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Motif en cas de refus KYC"
              className={`${inputClassName} max-w-xs`}
            />
          </div>

          <div className="space-y-3">
            {stores.length === 0 ? (
              <EmptyState title="Aucune boutique" description="Aucune demande en cours." />
            ) : (
              stores.map((st) => {
                const kyc = documents.find((d) => d.storeId === st.id);
                const storeOrders = orders.filter((o) => o.storeId === st.id && o.status !== 'cancelled');
                const storeVol = storeOrders.reduce((s, o) => s + o.subtotalXof, 0);
                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#10243A]">
                        {st.name} · {st.city} ({st.isActive ? 'Active' : 'Suspendue'})
                      </p>
                      <p className="text-xs text-slate-500">
                        {VERIFICATION_STATUS_LABELS[st.verificationStatus]} · Commission{' '}
                        {(st.commissionRate * 100).toFixed(1)}% · {storeOrders.length} cmd ({formatFCFA(storeVol)})
                      </p>
                      {kyc && (
                        <p className="mt-1 font-mono text-xs text-slate-600">
                          Pièce {kyc.docType} : {kyc.docReference}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {st.verificationStatus !== 'approved' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void handleVerify(st, 'approved')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approuver
                        </Button>
                      )}
                      {st.verificationStatus !== 'rejected' && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void handleVerify(st, 'rejected')}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Refuser
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          await adminToggleStoreActive(st.id, !st.isActive);
                          await logAction('STORE_ACTIVE', 'store', st.id, `isActive=${!st.isActive}`);
                          await loadAdmin();
                          await refreshMarketplace();
                        }}
                      >
                        {st.isActive ? 'Suspendre' : 'Réactiver'}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {tab === 'catalog' && (
        <div className="space-y-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Modération du catalogue produits ({products.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Produit</th>
                    <th className="px-3 py-2">Boutique</th>
                    <th className="px-3 py-2">Prix</th>
                    <th className="px-3 py-2">Modération</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5 font-medium text-[#10243A]">{p.name}</td>
                      <td className="px-3 py-2.5">{p.storeName}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {formatFCFA(p.priceXof)}
                      </td>
                      <td className="px-3 py-2.5">
                        {p.moderationStatus || 'approved'} ({p.status})
                      </td>
                      <td className="px-3 py-2.5 text-right space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const remove = p.moderationStatus !== 'removed';
                            await adminModerateProduct({
                              productId: p.id,
                              status: remove ? 'archived' : 'published',
                              moderationStatus: remove ? 'removed' : 'approved',
                              moderationReason: remove ? 'Retiré par modération admin' : '',
                            });
                            await logAction('PRODUCT_MODERATION', 'product', p.id, remove ? 'removed' : 'approved');
                            await loadAdmin();
                            await refreshMarketplace();
                          }}
                        >
                          {p.moderationStatus === 'removed' ? 'Rétablir' : 'Retirer'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Modération des avis clients ({reviews.length})
            </h2>
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3 text-xs sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold text-[#10243A]">
                    {rev.authorName} ({rev.rating}/5) · Signalements : {rev.reportCount || 0} ·{' '}
                    <span className="uppercase">{rev.moderationStatus || 'visible'}</span>
                  </p>
                  <p className="text-slate-600">{rev.comment}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const next = rev.moderationStatus === 'hidden' ? 'visible' : 'hidden';
                      await adminModerateReview(rev.id, next);
                      await loadAdmin();
                    }}
                  >
                    {rev.moderationStatus === 'hidden' ? 'Rendre visible' : 'Masquer'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#10243A]">
                Commandes &amp; Remboursements
              </h2>
              <Button variant="outline" size="sm" onClick={() => downloadFinancialReportCsv(orders)}>
                <Download className="h-3.5 w-3.5" />
                Exporter CSV
              </Button>
            </div>

            {refundOrder && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                <p className="text-sm font-bold text-[#10243A]">
                  Remboursement commande {refundOrder.orderNumber} (max articles :{' '}
                  {formatFCFA(Math.max(0, refundOrder.subtotalXof - (refundOrder.discountXof || 0)))})
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="number"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(Number(e.target.value))}
                    className={inputClassName}
                  />
                  <input
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      if (!firebaseUser) return;
                      await adminProcessOrderRefund({
                        order: refundOrder,
                        refundProductsXof: refundAmount,
                        actorUid: firebaseUser.uid,
                        reason: refundReason,
                      });
                      await logAction('ORDER_REFUND', 'order', refundOrder.id, `Remboursement ${refundAmount} FCFA`);
                      setRefundOrder(null);
                      await loadAdmin();
                      showToast('Remboursement enregistré avec ajustement commission.', 'success');
                    }}
                  >
                    Valider le remboursement
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setRefundOrder(null)}>
                    Annuler
                  </Button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Commande</th>
                    <th className="px-3 py-2">Boutique</th>
                    <th className="px-3 py-2">Paiement</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Commission</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2.5 font-mono font-semibold text-[#10243A]">
                        {o.orderNumber}
                      </td>
                      <td className="px-3 py-2.5">{o.storeName}</td>
                      <td className="px-3 py-2.5">
                        {o.paymentProvider || 'cod'} · {PAYMENT_STATUS_LABELS[o.paymentStatus]}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {formatFCFA(o.totalXof)}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#16A36A]">
                        {formatFCFA(o.commissionXof)} ({(o.commissionRate * 100).toFixed(1)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {o.status !== 'refunded' && o.status !== 'cancelled' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setRefundOrder(o);
                              setRefundAmount(Math.max(0, o.subtotalXof - (o.discountXof || 0)));
                            }}
                          >
                            Rembourser
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#10243A]">
              Journal des transactions de paiement ({transactions.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Réf.</th>
                    <th className="px-3 py-2">Commande</th>
                    <th className="px-3 py-2">Prestataire</th>
                    <th className="px-3 py-2">Montant</th>
                    <th className="px-3 py-2">Source vérification</th>
                    <th className="px-3 py-2">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2 font-mono">{tx.externalRef || tx.id}</td>
                      <td className="px-3 py-2 font-mono">{tx.orderNumber}</td>
                      <td className="px-3 py-2">
                        {tx.provider} {tx.isSimulation ? '(Simu)' : ''}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums">
                        {formatFCFA(tx.amountXof)}
                      </td>
                      <td className="px-3 py-2">{tx.verificationSource}</td>
                      <td className="px-3 py-2 font-semibold">{tx.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'commissions' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Nouvelle règle de commission
            </h2>
            <p className="text-xs text-slate-500">
              Priorité : 1. Boutique personnalisée &gt; 2. Catégorie &gt; 3. Règle globale. Les
              anciennes commandes gardent leur taux historisé.
            </p>
            <FormField label="Portée">
              <select
                value={ruleScope}
                onChange={(e) => setRuleScope(e.target.value as CommissionRule['scope'])}
                className={inputClassName}
              >
                <option value="store">1. Boutique spécifique (priorité max)</option>
                <option value="category">2. Catégorie de produits</option>
                <option value="global">3. Commission générale</option>
              </select>
            </FormField>

            {ruleScope === 'store' && (
              <FormField label="Boutique cible">
                <select
                  value={ruleTargetId}
                  onChange={(e) => {
                    setRuleTargetId(e.target.value);
                    const st = stores.find((s) => s.id === e.target.value);
                    if (st) setRuleLabel(`Commission ${st.name}`);
                  }}
                  className={inputClassName}
                >
                  <option value="">Choisir une boutique</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            {ruleScope === 'category' && (
              <FormField label="Catégorie cible">
                <select
                  value={ruleTargetId}
                  onChange={(e) => {
                    setRuleTargetId(e.target.value);
                    const c = categories.find((cat) => cat.id === e.target.value);
                    if (c) setRuleLabel(`Catégorie ${c.name}`);
                  }}
                  className={inputClassName}
                >
                  <option value="">Choisir une catégorie</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Libellé de la règle">
              <input
                value={ruleLabel}
                onChange={(e) => setRuleLabel(e.target.value)}
                placeholder="Ex: Commission spéciale Électronique"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Taux (%)">
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={rulePct}
                onChange={(e) => setRulePct(Number(e.target.value))}
                className={inputClassName}
              />
            </FormField>
            <Button
              variant="primary"
              onClick={async () => {
                if (!firebaseUser || !ruleLabel.trim()) return;
                await saveCommissionRule({
                  scope: ruleScope,
                  targetId: ruleScope === 'global' ? undefined : ruleTargetId,
                  targetLabel: ruleLabel,
                  rate: rulePct / 100,
                  isActive: true,
                  actorUid: firebaseUser.uid,
                });
                await logAction('COMMISSION_RULE', 'commission_rules', ruleLabel, `${ruleScope} ${rulePct}%`);
                setRuleLabel('');
                await loadAdmin();
                await refreshMarketplace();
                showToast('Règle de commission enregistrée.', 'success');
              }}
            >
              Enregistrer la règle
            </Button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Règles actives &amp; configurées ({commRules.length})
            </h2>
            {commRules.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucune règle spécifique. Le taux général système ({(settings.defaultCommissionRate * 100).toFixed(1)}%) est appliqué.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {commRules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#10243A]">
                        [{r.scope.toUpperCase()}] {r.targetLabel} — {(r.rate * 100).toFixed(1)}%
                      </p>
                      <p className="text-slate-500">
                        {r.isActive ? 'Règle active' : 'Désactivée'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (!firebaseUser) return;
                          await toggleCommissionRuleActive(r.id, !r.isActive, firebaseUser.uid);
                          await loadAdmin();
                          await refreshMarketplace();
                        }}
                      >
                        {r.isActive ? 'Désactiver' : 'Activer'}
                      </Button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCommissionRule(r.id);
                          await loadAdmin();
                          await refreshMarketplace();
                        }}
                        className="text-red-500 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'marketing' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Campagnes vendeurs à approuver ({campaigns.length})
            </h2>
            {campaigns.map((camp) => (
              <div key={camp.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2">
                <div className="flex justify-between font-semibold text-[#10243A]">
                  <span>
                    {camp.title} ({camp.storeName || 'Plateforme'})
                  </span>
                  <span className="uppercase">{camp.approvalStatus}</span>
                </div>
                <p className="text-slate-500">
                  Budget : {formatFCFA(camp.budgetXof)} · {camp.impressions} vue(s) · {camp.clicks} clic(s)
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      await adminReviewCampaign(camp.id, 'approved', camp.productId);
                      await loadAdmin();
                      await refreshMarketplace();
                    }}
                  >
                    Approuver
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await adminReviewCampaign(camp.id, 'rejected', camp.productId);
                      await loadAdmin();
                      await refreshMarketplace();
                    }}
                  >
                    Rejeter
                  </Button>
                </div>
              </div>
            ))}

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-[#10243A]">Bannières officielles</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={banTitle}
                  onChange={(e) => setBanTitle(e.target.value)}
                  placeholder="Titre bannière"
                  className={inputClassName}
                />
                <input
                  value={banSubtitle}
                  onChange={(e) => setBanSubtitle(e.target.value)}
                  placeholder="Sous-titre"
                  className={inputClassName}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if (!banTitle.trim()) return;
                  await saveBanner({
                    title: banTitle,
                    subtitle: banSubtitle || 'Sélection vérifiée au Bénin',
                    ctaLabel: 'Découvrir',
                    targetRoute: 'promotions',
                    isActive: true,
                    sortOrder: banners.length + 1,
                  });
                  setBanTitle('');
                  setBanSubtitle('');
                  await loadAdmin();
                  await refreshMarketplace();
                }}
              >
                Publier bannière
              </Button>
              {banners.map((b) => (
                <div key={b.id} className="flex items-center justify-between text-xs">
                  <span>{b.title}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteBanner(b.id);
                      await loadAdmin();
                      await refreshMarketplace();
                    }}
                    className="text-red-500 cursor-pointer"
                  >
                    Supprimer
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Catégories, Marques, Publications &amp; Coupons
            </h2>

            <div className="flex gap-2">
              <input
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Nouvelle catégorie..."
                className={inputClassName}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!catName.trim()) return;
                  await adminSaveCategory({
                    name: catName,
                    slug: catName,
                    sortOrder: categories.length + 1,
                    isActive: true,
                  });
                  setCatName('');
                  await refreshMarketplace();
                }}
              >
                Ajouter catégorie
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {categories.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1">
                  {c.name}
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteCategory(c.id);
                      await refreshMarketplace();
                    }}
                    className="text-red-500 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2 border-t border-slate-100 pt-3">
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Nouvelle marque..."
                className={inputClassName}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!brandName.trim()) return;
                  await adminSaveBrand({ name: brandName, slug: brandName, country: 'Bénin', isActive: true });
                  setBrandName('');
                  await refreshMarketplace();
                }}
              >
                Ajouter marque
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {brands.map((b) => (
                <span key={b.id} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1">
                  {b.name}
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteBrand(b.id);
                      await refreshMarketplace();
                    }}
                    className="text-red-500 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <input
                value={pubTitle}
                onChange={(e) => setPubTitle(e.target.value)}
                placeholder="Titre publication officielle..."
                className={inputClassName}
              />
              <textarea
                rows={2}
                value={pubBody}
                onChange={(e) => setPubBody(e.target.value)}
                placeholder="Contenu communiqué..."
                className={inputClassName}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!pubTitle.trim() || !pubBody.trim()) return;
                  await adminSavePublication({
                    title: pubTitle,
                    body: pubBody,
                    category: 'announcement',
                    isPublished: true,
                  });
                  setPubTitle('');
                  setPubBody('');
                  await refreshMarketplace();
                }}
              >
                Publier communiqué
              </Button>
              {publications.map((pub) => (
                <div key={pub.id} className="flex items-center justify-between text-xs">
                  <span className="truncate">{pub.title}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeletePublication(pub.id);
                      await refreshMarketplace();
                    }}
                    className="text-red-500 cursor-pointer"
                  >
                    Supprimer
                  </button>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <p className="text-xs font-bold text-[#10243A]">Coupon plateforme</p>
              <div className="flex gap-2">
                <input
                  value={platCouponCode}
                  onChange={(e) => setPlatCouponCode(e.target.value.toUpperCase())}
                  placeholder="EX: COTONOU10"
                  className={inputClassName}
                />
                <input
                  type="number"
                  value={platCouponPct}
                  onChange={(e) => setPlatCouponPct(Number(e.target.value))}
                  className={`${inputClassName} w-24`}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    if (!firebaseUser || !platCouponCode.trim()) return;
                    const now = new Date();
                    await createPromoCoupon({
                      code: platCouponCode,
                      scope: 'platform',
                      discountType: 'percent',
                      discountValue: platCouponPct,
                      minOrderXof: 5000,
                      maxUses: 500,
                      startsAt: now.toISOString(),
                      endsAt: new Date(now.getTime() + 60 * 86400 * 1000).toISOString(),
                      createdBy: firebaseUser.uid,
                    });
                    setPlatCouponCode('');
                    await loadAdmin();
                  }}
                >
                  Créer
                </Button>
              </div>
              {coupons.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-xs">
                  <span>
                    {c.code} ({c.scope}) · {c.isActive ? 'Actif' : 'Inactif'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleCouponActive(c.id, !c.isActive);
                      await loadAdmin();
                    }}
                    className="text-[#F28C28] underline cursor-pointer"
                  >
                    {c.isActive ? 'Désactiver' : 'Activer'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#10243A]/15 bg-white p-6">
            <div className="max-w-2xl space-y-1">
              <div className="flex items-center gap-2 text-[#10243A]">
                <KeyRound className="h-5 w-5 text-[#F28C28]" />
                <h2 className="font-display text-lg font-bold">
                  Diagnostic serveur des clés marchands &amp; webhooks (Bénin)
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Par sécurité, aucune clé secrète API ne doit être saisie ni enregistrée depuis le
                navigateur. Ajoutez vos clés marchands dans les variables d&apos;environnement du
                serveur (panneau <strong>Secrets</strong> ou fichier <code>.env</code>), puis
                actualisez cet écran pour vérifier l&apos;activation en temps réel.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const fresh = await fetchIntegrationsStatus();
                  setIntegrationsReport(fresh);
                  showToast('Diagnostic serveur actualisé.', 'info');
                }}
              >
                <RefreshCw className="h-4 w-4" />
                Actualiser l&apos;état serveur
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setTab('settings')}>
                Choisir la passerelle prioritaire
              </Button>
            </div>
          </div>

          {!integrationsReport ? (
            <AlertBanner
              tone="warning"
              title="Diagnostic serveur indisponible"
              message="Impossible de joindre /api/system/integrations-status. Vérifiez que le serveur Express est actif."
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {integrationsReport.integrations.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {item.category} · {item.environment}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#10243A]">
                        {item.label}
                      </h3>
                    </div>
                    <span
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        item.configured
                          ? 'bg-[#16A36A]/10 text-[#16A36A]'
                          : 'bg-[#F28C28]/15 text-[#b55e09]'
                      }`}
                    >
                      {item.configured ? 'Configuré côté serveur' : 'En attente (Simulation)'}
                    </span>
                  </div>

                  <div className="space-y-2 rounded-xl border border-slate-100 bg-[#F5F7FA] p-3">
                    {item.requiredEnvVars.map((envVar) => (
                      <div
                        key={envVar.name}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <code className="font-mono text-[11px] font-semibold text-[#10243A]">
                          {envVar.name}
                          {!envVar.required && (
                            <span className="ml-1.5 font-sans font-normal text-slate-400">
                              (optionnel)
                            </span>
                          )}
                        </code>
                        <span
                          className={`font-medium ${
                            envVar.set ? 'text-[#16A36A]' : 'text-slate-500'
                          }`}
                        >
                          {envVar.set ? 'Définie' : 'Manquante'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {item.webhookUrl && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px]">
                      <div className="min-w-0">
                        <span className="block text-slate-400">URL Webhook à déclarer :</span>
                        <code className="block truncate font-mono text-[#10243A]">
                          {item.webhookUrl}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard?.writeText(item.webhookUrl);
                          showToast('URL webhook copiée.', 'success');
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-[#10243A] hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copier
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Paramètres généraux, Paiements &amp; WhatsApp
            </h2>
            <FormField label="Commission générale par défaut (%)">
              <input
                type="number"
                min={0}
                max={40}
                value={commissionPct}
                onChange={(e) => setCommissionPct(Number(e.target.value))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Frais de livraison standard (FCFA)">
              <input
                type="number"
                min={0}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(Number(e.target.value))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Seuil de livraison offerte (FCFA)">
              <input
                type="number"
                min={0}
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(Number(e.target.value))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Passerelle de paiement en ligne prioritaire">
              <select
                value={activeProvider}
                onChange={(e) => setActiveProvider(e.target.value as PaymentProviderCode)}
                className={inputClassName}
              >
                {PAYMENT_PROVIDER_CATALOG.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} — {p.beninAvailability}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Numéro WhatsApp officiel support (Bénin)">
              <input
                value={whatsappSupport}
                onChange={(e) => setWhatsappSupport(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <label className="flex items-center gap-2 text-xs text-[#10243A] cursor-pointer">
              <input
                type="checkbox"
                checked={whatsappApiOk}
                onChange={(e) => setWhatsappApiOk(e.target.checked)}
              />
              API officielle WhatsApp Business Cloud configurée côté serveur (optionnel ; sinon
              liens directs wa.me)
            </label>
            <Button variant="primary" onClick={handleSaveSettings}>
              Enregistrer les paramètres
            </Button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Journal d&apos;audit administratif ({logs.length})
            </h2>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune action journalisée pour l&apos;instant.</p>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 text-xs">
                {logs.map((l) => (
                  <div key={l.id} className="rounded-lg border border-slate-100 bg-[#F5F7FA] p-3">
                    <div className="flex justify-between font-semibold text-[#10243A]">
                      <span>{l.action}</span>
                      <span className="text-slate-400">{formatDateTimeFr(l.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{l.details}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {l.actorEmail || l.actorUid} · {l.targetType}/{l.targetId}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SupportSpace() {
  const { firebaseUser, profile, showToast } = useMarketplace();
  const [subTab, setSubTab] = useState<'tickets' | 'messages'>('tickets');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [reply, setReply] = useState('');

  const loadTickets = useCallback(async () => {
    if (!firebaseUser) return;
    const list = await fetchSupportTickets(firebaseUser.uid, true);
    setTickets(list);
  }, [firebaseUser]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = async (t: SupportTicket) => {
    setSelected(t);
    setMessages(await fetchTicketMessages(t.id));
  };

  const handleStatus = async (status: TicketStatus) => {
    if (!selected) return;
    await updateSupportTicketStatus(selected.id, status);
    setSelected({ ...selected, status });
    await loadTickets();
    showToast('Statut du ticket mis à jour.', 'success');
  };

  const handleSend = async () => {
    if (!firebaseUser || !selected || !reply.trim()) return;
    const msg = await sendTicketMessage({
      ticketId: selected.id,
      senderUid: firebaseUser.uid,
      senderName: profile?.displayName || 'Agent Support',
      senderRole: 'SUPPORT_AGENT',
      body: reply,
    });
    setMessages((prev) => [...prev, msg]);
    setReply('');
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <Button
          variant={subTab === 'tickets' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setSubTab('tickets')}
        >
          Tickets &amp; Litiges ({tickets.length})
        </Button>
        <Button
          variant={subTab === 'messages' ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setSubTab('messages')}
        >
          Messagerie directe
        </Button>
      </div>

      {subTab === 'messages' ? (
        <DirectMessagesPanel role="SUPPORT_AGENT" allowCreateToSupport={false} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-xl font-bold text-[#10243A]">
              Tickets &amp; Réclamations ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <EmptyState
                title="Aucun ticket"
                description="Les demandes soumises via Contact ou l'espace client apparaîtront ici."
              />
            ) : (
              tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void openTicket(t)}
                  className={`w-full rounded-xl border p-4 text-left cursor-pointer ${
                    selected?.id === t.id
                      ? 'border-[#10243A] bg-white ring-1 ring-[#10243A]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>
                      {TICKET_CATEGORY_LABELS[t.category] || t.category} · {t.status}
                    </span>
                    <span>{formatDateFr(t.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#10243A]">{t.subject}</p>
                  <p className="text-xs text-slate-500">
                    {t.userName} · {t.userEmail}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7">
            {selected ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#10243A]">
                      {selected.subject}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selected.userName} ({selected.userEmail}) ·{' '}
                      {selected.assignedAgentUid ? 'Pris en charge' : 'Non assigné'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!selected.assignedAgentUid && firebaseUser && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          await assignSupportTicketAgent(selected.id, firebaseUser.uid);
                          setSelected({ ...selected, assignedAgentUid: firebaseUser.uid, status: 'in_progress' });
                          await loadTickets();
                          showToast('Ticket assigné à votre session.', 'success');
                        }}
                      >
                        M&apos;assigner
                      </Button>
                    )}
                    <select
                      value={selected.status}
                      onChange={(e) => void handleStatus(e.target.value as TicketStatus)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                    >
                      <option value="open">Ouvert</option>
                      <option value="in_progress">En cours</option>
                      <option value="resolved">Résolu</option>
                      <option value="closed">Clôturé</option>
                    </select>
                  </div>
                </div>
                <p className="text-sm text-slate-700">{selected.description}</p>
                {selected.attachmentUrls?.length ? (
                  <div className="text-xs">
                    {selected.attachmentUrls
                      .filter((u) => isSafeUrl(u))
                      .map((u, idx) => (
                        <a
                          key={u + idx}
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#F28C28] underline"
                        >
                          Consulter pièce jointe #{idx + 1}
                        </a>
                      ))}
                  </div>
                ) : null}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  {messages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-[#F5F7FA] p-3 text-xs">
                      <p className="font-semibold text-[#10243A]">
                        {m.senderName} ({m.senderRole})
                      </p>
                      <p className="mt-1 text-slate-700">{m.body}</p>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Répondre au client..."
                    className={inputClassName}
                  />
                  <Button variant="primary" onClick={handleSend}>
                    Répondre
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Sélectionnez un ticket pour consulter et traiter la demande.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function DeliverySpace() {
  const { firebaseUser, showToast } = useMarketplace();
  const [queue, setQueue] = useState<Order[]>([]);

  const loadQueue = useCallback(async () => {
    const list = await fetchDeliveryQueue();
    setQueue(list);
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleAdvance = async (order: Order, nextStatus: 'shipped' | 'delivered') => {
    if (!firebaseUser) return;
    await transitionOrderStatus({
      order,
      nextStatus,
      actorUid: firebaseUser.uid,
      actorRole: 'DELIVERY_AGENT',
      note:
        nextStatus === 'delivered'
          ? 'Colis remis au client et paiement encaissé.'
          : 'Colis pris en charge par le livreur.',
      markPaid: nextStatus === 'delivered',
    });
    await loadQueue();
    showToast(`Livraison ${order.orderNumber} : ${ORDER_STATUS_LABELS[nextStatus]}`, 'success');
  };

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Centralisation des statuts de livraison"
        message="Les livraisons sont organisées par les boutiques vendeuses et leurs livreurs partenaires. Cet espace permet de mettre à jour le suivi de remise en temps réel."
      />

      <h2 className="font-display text-xl font-bold text-[#10243A]">
        Courses &amp; Livraisons à effectuer ({queue.length})
      </h2>
      {queue.length === 0 ? (
        <EmptyState
          title="Aucune course en attente"
          description="Les commandes confirmées ou en cours de livraison apparaîtront ici."
        />
      ) : (
        <div className="space-y-3">
          {queue.map((ord) => (
            <div
              key={ord.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-mono text-sm font-bold text-[#10243A]">
                  {ord.orderNumber} · {ord.deliveryZoneLabel || ord.deliveryCity}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Destinataire : {ord.buyerName} ({ord.buyerPhone}) — {ord.deliveryAddress}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Boutique : {ord.storeName} · Montant :{' '}
                  <strong className="font-mono text-[#10243A]">
                    {formatFCFA(ord.totalXof)}
                  </strong>{' '}
                  ({PAYMENT_STATUS_LABELS[ord.paymentStatus]})
                </p>
              </div>
              <div className="flex gap-2">
                {ord.status !== 'shipped' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleAdvance(ord, 'shipped')}
                  >
                    <Truck className="h-4 w-4" />
                    Prendre en charge
                  </Button>
                )}
                {ord.status === 'shipped' && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleAdvance(ord, 'delivered')}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmer la livraison
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
