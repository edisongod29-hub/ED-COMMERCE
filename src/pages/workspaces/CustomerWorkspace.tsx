import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Download, ExternalLink, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase.ts';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import {
  BENIN_CITIES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  TICKET_CATEGORY_LABELS,
} from '../../config/marketplace.ts';
import { requestPasswordReset } from '../../lib/firebase.ts';
import { updateUserProfileData } from '../../services/authService.ts';
import { downloadCommercialReceiptHtml } from '../../services/documentService.ts';
import {
  createAddress,
  createSupportTicket,
  deleteAddress,
  fetchBuyerOrders,
  fetchCustomerAddresses,
  fetchNotifications,
  fetchOrderDetails,
  fetchSupportTickets,
  fetchTicketMessages,
  markNotificationRead,
  sendTicketMessage,
  transitionOrderStatus,
} from '../../services/workspaceService.ts';
import {
  addressSchema,
  profileSchema,
  supportTicketSchema,
} from '../../validations/marketplace.ts';
import type {
  Address,
  NotificationItem,
  Order,
  OrderItem,
  OrderStatusHistory,
  SupportTicket,
  TicketMessage,
} from '../../types/marketplace.ts';
import { formatDateFr, formatFCFA, isSafeUrl } from '../../utils/format.ts';
import { buildOrderShareWhatsAppLink } from '../../utils/whatsapp.ts';
import { DirectMessagesPanel } from '../../components/messaging/DirectMessagesPanel.tsx';
import { AlertBanner, Button, EmptyState, FormField, inputClassName } from '../../components/ui/Primitives.tsx';
import { ProductCard } from '../../components/ui/ProductCard.tsx';
import type { z } from 'zod';

type ProfileForm = z.infer<typeof profileSchema>;
type AddressForm = z.infer<typeof addressSchema>;
type TicketForm = z.infer<typeof supportTicketSchema>;

export function CustomerWorkspace() {
  const {
    firebaseUser,
    profile,
    privateInfo,
    favorites,
    products,
    compareIds,
    toggleCompareProduct,
    navigate,
    addToCart,
    refreshUserSession,
    showToast,
  } = useMarketplace();

  const [tab, setTab] = useState<
    | 'overview'
    | 'orders'
    | 'addresses'
    | 'favorites'
    | 'messages'
    | 'notifications'
    | 'support'
    | 'security'
  >('overview');

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderDetails, setOrderDetails] = useState<{
    items: OrderItem[];
    history: OrderStatusHistory[];
  } | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(true);

  const [notifPrefs, setNotifPrefs] = useState({
    inApp: profile?.notificationPrefs?.inApp ?? true,
    emailSummary: profile?.notificationPrefs?.emailSummary ?? true,
    whatsappUpdates: profile?.notificationPrefs?.whatsappUpdates ?? false,
  });

  useEffect(() => {
    if (profile?.notificationPrefs) {
      setNotifPrefs(profile.notificationPrefs);
    }
  }, [profile?.notificationPrefs]);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [ords, addrs, notifs, tks] = await Promise.all([
        fetchBuyerOrders(firebaseUser.uid),
        fetchCustomerAddresses(firebaseUser.uid),
        fetchNotifications(firebaseUser.uid),
        fetchSupportTickets(firebaseUser.uid, false),
      ]);
      setOrders(ords);
      setAddresses(addrs);
      setNotifications(notifs);
      setTickets(tks);
    } catch (error) {
      console.error('Customer workspace load error:', error);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openOrder = async (order: Order) => {
    setSelectedOrder(order);
    const details = await fetchOrderDetails(order.id);
    setOrderDetails(details);
  };

  const handleCancelOrder = async (order: Order) => {
    if (!firebaseUser) return;
    await transitionOrderStatus({
      order,
      nextStatus: 'cancelled',
      actorUid: firebaseUser.uid,
      actorRole: 'CUSTOMER',
      note: 'Annulée par le client avant confirmation.',
    });
    showToast(`Commande ${order.orderNumber} annulée.`, 'info');
    setSelectedOrder(null);
    await loadData();
  };

  const openTicket = async (tkt: SupportTicket) => {
    setSelectedTicket(tkt);
    const msgs = await fetchTicketMessages(tkt.id);
    setTicketMessages(msgs);
  };

  const handleSendReply = async () => {
    if (!firebaseUser || !selectedTicket || !replyText.trim()) return;
    const msg = await sendTicketMessage({
      ticketId: selectedTicket.id,
      senderUid: firebaseUser.uid,
      senderName: profile?.displayName || 'Client',
      senderRole: 'CUSTOMER',
      body: replyText,
    });
    setTicketMessages((prev) => [...prev, msg]);
    setReplyText('');
  };

  const handleSaveNotifPrefs = async (next: typeof notifPrefs) => {
    setNotifPrefs(next);
    if (!firebaseUser) return;
    await updateDoc(doc(db, 'profiles', firebaseUser.uid), {
      notificationPrefs: next,
      updatedAt: serverTimestamp(),
    });
    showToast('Préférences de notification enregistrées.', 'success');
  };

  // Profile Form
  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: '',
      phone: '',
      city: 'Cotonou',
      avatarUrl: '',
    },
  });
  const { reset: resetProfileForm } = profileForm;

  const syncedDisplayName = profile?.displayName || '';
  const syncedPhone = privateInfo?.phone || '';
  const syncedCity = privateInfo?.city || 'Cotonou';
  const syncedAvatarUrl = profile?.avatarUrl || '';

  useEffect(() => {
    resetProfileForm({
      displayName: syncedDisplayName,
      phone: syncedPhone,
      city: syncedCity,
      avatarUrl: syncedAvatarUrl,
    });
  }, [resetProfileForm, syncedAvatarUrl, syncedCity, syncedDisplayName, syncedPhone]);

  const onSaveProfile = async (data: ProfileForm) => {
    if (!firebaseUser) return;
    await updateUserProfileData(firebaseUser.uid, data);
    await refreshUserSession();
    showToast('Profil mis à jour.', 'success');
  };

  // Address Form
  const addressForm = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: 'Domicile',
      recipientName: profile?.displayName || '',
      phone: privateInfo?.phone || '',
      city: 'Cotonou',
      district: '',
      landmark: '',
      country: 'Bénin',
      isDefault: true,
    },
  });

  const onCreateAddress = async (data: AddressForm) => {
    if (!firebaseUser) return;
    await createAddress(firebaseUser.uid, data);
    addressForm.reset();
    await loadData();
    showToast('Adresse enregistrée.', 'success');
  };

  // Support Ticket Form
  const ticketForm = useForm<TicketForm>({
    resolver: zodResolver(supportTicketSchema),
    defaultValues: {
      userName: '',
      userEmail: '',
      orderId: '',
      subject: '',
      category: 'delivery',
      description: '',
      attachmentUrl: '',
    },
  });
  const {
    setValue: setTicketValue,
    getValues: getTicketValues,
    getFieldState: getTicketFieldState,
  } = ticketForm;
  const syncedEmail = privateInfo?.email || firebaseUser?.email || '';

  useEffect(() => {
    if (!getTicketFieldState('userName').isDirty && getTicketValues('userName') !== syncedDisplayName) {
      setTicketValue('userName', syncedDisplayName);
    }
    if (!getTicketFieldState('userEmail').isDirty && getTicketValues('userEmail') !== syncedEmail) {
      setTicketValue('userEmail', syncedEmail);
    }
  }, [getTicketFieldState, getTicketValues, setTicketValue, syncedDisplayName, syncedEmail]);

  const onCreateTicket = async (data: TicketForm) => {
    if (!firebaseUser) return;
    await createSupportTicket({
      userId: firebaseUser.uid,
      userName: data.userName,
      userEmail: data.userEmail,
      orderId: data.orderId,
      subject: data.subject,
      category: data.category,
      description: data.description,
      attachmentUrls: data.attachmentUrl?.trim() ? [data.attachmentUrl.trim()] : undefined,
    });
    ticketForm.reset();
    await loadData();
    showToast('Réclamation ouverte.', 'success');
  };

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const favProducts = products.filter((p) => favorites.some((f) => f.productId === p.id));

  const tabs: Array<{ id: typeof tab; label: string }> = [
    { id: 'overview', label: 'Tableau de bord' },
    { id: 'orders', label: `Commandes (${orders.length})` },
    { id: 'messages', label: 'Messagerie' },
    { id: 'addresses', label: 'Adresses' },
    { id: 'favorites', label: `Favoris (${favorites.length})` },
    { id: 'notifications', label: `Alertes (${unreadNotifs})` },
    { id: 'support', label: 'Litiges & Support' },
    { id: 'security', label: 'Profil & Sécurité' },
  ];

  return (
    <div className="space-y-8">
      {profile?.accountStatus === 'suspended' && (
        <AlertBanner
          tone="error"
          title="Compte restreint par l'administration"
          message="Votre compte est actuellement suspendu pour vérification. Vous pouvez contacter le support ci-dessous."
        />
      )}

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-[#F28C28] text-white'
                : 'text-slate-600 hover:bg-[#F5F7FA] hover:text-[#10243A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Chargement de vos données client...</p>
      ) : null}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Commandes passées</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {orders.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Total dépensé</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {formatFCFA(
                  orders
                    .filter((o) => o.status !== 'cancelled' && o.status !== 'refunded')
                    .reduce((s, o) => s + o.totalXof, 0),
                )}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Articles en favoris</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {favorites.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Adresses enregistrées</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10243A] tabular-nums">
                {addresses.length}
              </p>
            </div>
          </div>

          {orders.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-lg font-semibold text-[#10243A]">
                Dernières commandes
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                {orders.slice(0, 4).map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#10243A]">
                        {ord.orderNumber} · {ord.storeName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ORDER_STATUS_LABELS[ord.status]} · {formatDateFr(ord.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold text-[#10243A] tabular-nums">
                        {formatFCFA(ord.totalXof)}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTab('orders');
                          void openOrder(ord);
                        }}
                      >
                        Détails
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              title="Aucune commande pour le moment"
              description="Parcourez nos boutiques vérifiées au Bénin et passez votre première commande en FCFA."
              action={
                <Button variant="primary" onClick={() => navigate({ name: 'catalog' })}>
                  Découvrir le catalogue
                </Button>
              }
            />
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-3">
            {orders.length === 0 ? (
              <EmptyState
                title="Historique vide"
                description="Vos commandes et paiements apparaîtront ici dès votre premier achat."
              />
            ) : (
              orders.map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => void openOrder(ord)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    selectedOrder?.id === ord.id
                      ? 'border-[#10243A] bg-white ring-1 ring-[#10243A]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-[#10243A]">
                      {ord.orderNumber}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#10243A] tabular-nums">
                      {formatFCFA(ord.totalXof)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {ord.storeName} · {ORDER_STATUS_LABELS[ord.status]} ·{' '}
                    {formatDateFr(ord.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-6">
            {selectedOrder && orderDetails ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-slate-500">{selectedOrder.orderNumber}</p>
                    <h3 className="font-display text-lg font-bold text-[#10243A]">
                      {selectedOrder.storeName}
                    </h3>
                    <p className="text-xs font-medium text-[#16A36A]">
                      {ORDER_STATUS_LABELS[selectedOrder.status]}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        downloadCommercialReceiptHtml(selectedOrder, orderDetails.items)
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                      Reçu HTML/PDF
                    </Button>
                    {selectedOrder.status === 'pending' && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void handleCancelOrder(selectedOrder)}
                      >
                        Annuler
                      </Button>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Articles commandés
                  </h4>
                  <ul className="mt-2 divide-y divide-slate-100 text-sm">
                    {orderDetails.items.map((it) => (
                      <li key={it.id} className="flex justify-between py-2">
                        <span>
                          {it.quantity} × {it.productName}
                          {it.variantLabel ? ` (${it.variantLabel})` : ''}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatFCFA(it.lineTotalXof)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                    {selectedOrder.discountXof ? (
                      <div className="flex justify-between text-[#16A36A]">
                        <span>Remise coupon ({selectedOrder.couponCode})</span>
                        <span className="font-mono tabular-nums">
                          -{formatFCFA(selectedOrder.discountXof)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-slate-500">
                      <span>
                        Livraison ({selectedOrder.deliveryZoneLabel || selectedOrder.deliveryCity}
                        {selectedOrder.deliveryDelayLabel
                          ? ` · ${selectedOrder.deliveryDelayLabel}`
                          : ''}
                        )
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatFCFA(selectedOrder.deliveryFeeXof)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#10243A]">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">
                        {formatFCFA(selectedOrder.totalXof)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 pt-1">
                      Règlement :{' '}
                      {PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod] ||
                        selectedOrder.paymentMethod}{' '}
                      ({PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]})
                      {selectedOrder.paymentReference
                        ? ` · Réf. ${selectedOrder.paymentReference}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Suivi d&apos;acheminement
                  </h4>
                  <ol className="mt-3 space-y-2.5 text-xs">
                    {orderDetails.history.map((h) => (
                      <li key={h.id} className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-semibold text-[#10243A]">
                            {ORDER_STATUS_LABELS[h.status]}
                          </span>
                          {h.note && <p className="text-slate-500">{h.note}</p>}
                        </div>
                        <span className="shrink-0 text-slate-400">{formatDateFr(h.createdAt)}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <a
                    href={buildOrderShareWhatsAppLink(selectedOrder)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A36A] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Partager le récapitulatif sur WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Sélectionnez une commande pour afficher son détail, son reçu commercial et son
                suivi.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'messages' && <DirectMessagesPanel role="CUSTOMER" />}

      {tab === 'addresses' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#10243A]">
              Mes adresses de livraison
            </h2>
            {addresses.length === 0 ? (
              <EmptyState
                title="Aucune adresse enregistrée"
                description="Ajoutez vos adresses habituelles à Cotonou, Calavi, Porto-Novo ou Parakou."
              />
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#10243A]">
                      {addr.label} · {addr.recipientName}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {addr.district}, {addr.city} ({addr.country})
                    </p>
                    {addr.landmark && (
                      <p className="text-xs text-slate-500">Repère : {addr.landmark}</p>
                    )}
                    <p className="mt-1 font-mono text-xs text-slate-500">{addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Supprimer cette adresse"
                    onClick={async () => {
                      await deleteAddress(addr.id);
                      await loadData();
                      showToast('Adresse supprimée.', 'info');
                    }}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#10243A]">
              Ajouter une adresse
            </h3>
            <form
              onSubmit={addressForm.handleSubmit(onCreateAddress)}
              className="mt-4 space-y-3.5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Libellé" error={addressForm.formState.errors.label?.message}>
                  <input {...addressForm.register('label')} className={inputClassName} />
                </FormField>
                <FormField
                  label="Destinataire"
                  error={addressForm.formState.errors.recipientName?.message}
                >
                  <input {...addressForm.register('recipientName')} className={inputClassName} />
                </FormField>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Téléphone" error={addressForm.formState.errors.phone?.message}>
                  <input {...addressForm.register('phone')} className={inputClassName} />
                </FormField>
                <FormField label="Ville" error={addressForm.formState.errors.city?.message}>
                  <select {...addressForm.register('city')} className={inputClassName}>
                    {BENIN_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <FormField label="Quartier" error={addressForm.formState.errors.district?.message}>
                <input
                  {...addressForm.register('district')}
                  placeholder="Ex: Akpakpa, Fidjrossè, Zogbo..."
                  className={inputClassName}
                />
              </FormField>
              <FormField
                label="Repère de livraison"
                error={addressForm.formState.errors.landmark?.message}
              >
                <input
                  {...addressForm.register('landmark')}
                  placeholder="Portail bleu, en face de..."
                  className={inputClassName}
                />
              </FormField>
              <Button
                type="submit"
                variant="primary"
                disabled={addressForm.formState.isSubmitting}
              >
                Enregistrer l&apos;adresse
              </Button>
            </form>
          </div>
        </div>
      )}

      {tab === 'favorites' && (
        <div>
          {favProducts.length === 0 ? (
            <EmptyState
              title="Aucun favori enregistré"
              description="Cliquez sur le cœur d'une fiche produit pour retrouver rapidement vos articles préférés."
              action={
                <Button variant="primary" onClick={() => navigate({ name: 'catalog' })}>
                  Parcourir le catalogue
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {favProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isComparing={compareIds.includes(p.id)}
                  onToggleCompare={toggleCompareProduct}
                  onSelect={(item) => navigate({ name: 'product', productId: item.id })}
                  onQuickAdd={(item) => void addToCart(item, 1, item.variants?.[0]?.label)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <EmptyState
              title="Aucune notification"
              description="Vos alertes de suivi de commande et messages importants s'afficheront ici."
            />
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-[#F28C28]/40 bg-orange-50/40'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#10243A]">{n.title}</p>
                  <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-400">{formatDateFr(n.createdAt)}</p>
                </div>
                {!n.isRead && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await markNotificationRead(n.id);
                      await loadData();
                    }}
                  >
                    Marquer lu
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#10243A]">
              Mes réclamations &amp; litiges
            </h2>
            {tickets.map((tkt) => (
              <button
                key={tkt.id}
                type="button"
                onClick={() => void openTicket(tkt)}
                className={`w-full rounded-xl border p-4 text-left cursor-pointer ${
                  selectedTicket?.id === tkt.id
                    ? 'border-[#10243A] bg-white ring-1 ring-[#10243A]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex justify-between text-xs text-slate-500">
                  <span>
                    {TICKET_CATEGORY_LABELS[tkt.category] || tkt.category} · {tkt.status}
                  </span>
                  <span>{formatDateFr(tkt.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#10243A]">{tkt.subject}</p>
              </button>
            ))}

            {selectedTicket && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#10243A]">{selectedTicket.subject}</h3>
                <p className="text-xs text-slate-600">{selectedTicket.description}</p>
                {selectedTicket.attachmentUrls?.length ? (
                  <div className="text-xs">
                    {selectedTicket.attachmentUrls
                      .filter((u) => isSafeUrl(u))
                      .map((u, idx) => (
                        <a
                          key={u + idx}
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#F28C28] underline"
                        >
                          Pièce jointe #{idx + 1}
                        </a>
                      ))}
                  </div>
                ) : null}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {ticketMessages.map((m) => (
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
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Répondre au support..."
                    className={inputClassName}
                  />
                  <Button variant="secondary" onClick={handleSendReply}>
                    Envoyer
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#10243A]">
              Ouvrir un ticket / litige
            </h3>
            <form onSubmit={ticketForm.handleSubmit(onCreateTicket)} className="mt-4 space-y-3.5">
              <FormField label="Objet" error={ticketForm.formState.errors.subject?.message}>
                <input {...ticketForm.register('subject')} className={inputClassName} />
              </FormField>
              <FormField label="Catégorie" error={ticketForm.formState.errors.category?.message}>
                <select {...ticketForm.register('category')} className={inputClassName}>
                  <option value="payment">Paiement</option>
                  <option value="delivery">Livraison</option>
                  <option value="product">Produit</option>
                  <option value="seller">Vendeur</option>
                  <option value="refund">Remboursement</option>
                  <option value="account">Compte</option>
                  <option value="other">Autre</option>
                </select>
              </FormField>
              <FormField label="Référence commande (optionnel)">
                <input {...ticketForm.register('orderId')} className={inputClassName} />
              </FormField>
              <FormField
                label="Description détaillée"
                error={ticketForm.formState.errors.description?.message}
              >
                <textarea {...ticketForm.register('description')} rows={3} className={inputClassName} />
              </FormField>
              <FormField
                label="Lien preuve / capture (https://, optionnel)"
                error={ticketForm.formState.errors.attachmentUrl?.message}
              >
                <input
                  {...ticketForm.register('attachmentUrl')}
                  placeholder="https://..."
                  className={inputClassName}
                />
              </FormField>
              <Button type="submit" variant="primary">
                Envoyer la réclamation
              </Button>
            </form>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <form
            onSubmit={profileForm.handleSubmit(onSaveProfile)}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-[#10243A]">
              Informations personnelles
            </h2>
            <FormField
              label="Nom complet"
              error={profileForm.formState.errors.displayName?.message}
            >
              <input {...profileForm.register('displayName')} className={inputClassName} />
            </FormField>
            <FormField label="Téléphone" error={profileForm.formState.errors.phone?.message}>
              <input {...profileForm.register('phone')} className={inputClassName} />
            </FormField>
            <FormField label="Ville" error={profileForm.formState.errors.city?.message}>
              <select {...profileForm.register('city')} className={inputClassName}>
                {BENIN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              label="URL photo de profil (https://...)"
              error={profileForm.formState.errors.avatarUrl?.message}
            >
              <input {...profileForm.register('avatarUrl')} className={inputClassName} />
            </FormField>
            <Button type="submit" variant="primary" disabled={profileForm.formState.isSubmitting}>
              Mettre à jour mon profil
            </Button>
          </form>

          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#10243A]">
                Préférences de notification
              </h2>
              <label className="flex items-center justify-between text-sm text-[#10243A] cursor-pointer">
                <span>Notifications dans l&apos;application</span>
                <input
                  type="checkbox"
                  checked={notifPrefs.inApp}
                  onChange={(e) =>
                    void handleSaveNotifPrefs({ ...notifPrefs, inApp: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between text-sm text-[#10243A] cursor-pointer">
                <span>Récapitulatifs par e-mail</span>
                <input
                  type="checkbox"
                  checked={notifPrefs.emailSummary}
                  onChange={(e) =>
                    void handleSaveNotifPrefs({ ...notifPrefs, emailSummary: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between text-sm text-[#10243A] cursor-pointer">
                <span>Mises à jour WhatsApp (si activé par le vendeur)</span>
                <input
                  type="checkbox"
                  checked={notifPrefs.whatsappUpdates}
                  onChange={(e) =>
                    void handleSaveNotifPrefs({
                      ...notifPrefs,
                      whatsappUpdates: e.target.checked,
                    })
                  }
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#10243A]">
                Sécurité &amp; Sessions
              </h2>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">E-mail principal</dt>
                  <dd className="font-medium text-[#10243A]">{firebaseUser?.email}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Vérification e-mail</dt>
                  <dd
                    className={`font-medium ${
                      firebaseUser?.emailVerified ? 'text-[#16A36A]' : 'text-amber-700'
                    }`}
                  >
                    {firebaseUser?.emailVerified ? 'Vérifiée' : 'Non vérifiée'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Dernière connexion</dt>
                  <dd className="text-[#10243A]">
                    {firebaseUser?.metadata.lastSignInTime
                      ? formatDateFr(firebaseUser.metadata.lastSignInTime)
                      : 'Session active'}
                  </dd>
                </div>
              </dl>
              <AlertBanner
                tone="info"
                message="Vos jetons d'authentification sont renouvelés dynamiquement sans stockage persistant non sécurisé."
              />
              {firebaseUser?.email && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await requestPasswordReset(firebaseUser.email!);
                      showToast('E-mail de réinitialisation envoyé.', 'success');
                    } catch (error) {
                      showToast(
                        error instanceof Error ? error.message : 'Action indisponible.',
                        'error',
                      );
                    }
                  }}
                >
                  Réinitialiser mon mot de passe par e-mail
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
