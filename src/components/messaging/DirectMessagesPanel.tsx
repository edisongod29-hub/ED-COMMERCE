import { useCallback, useEffect, useState } from 'react';
import { Ban, MessageSquare, Send } from 'lucide-react';
import { useMarketplace } from '../../context/MarketplaceContext.tsx';
import {
  adminBlockConversation,
  createConversation,
  fetchConversationMessages,
  fetchUserConversations,
  markConversationAsRead,
  sendDirectMessage,
} from '../../services/messagingService.ts';
import type { Conversation, DirectMessage, WorkspaceSpace } from '../../types/marketplace.ts';
import { formatDateTimeFr } from '../../utils/format.ts';
import { Button, EmptyState, FormField, inputClassName } from '../ui/Primitives.tsx';

export function DirectMessagesPanel({
  role,
  allowCreateToSupport = true,
}: {
  role: WorkspaceSpace;
  allowCreateToSupport?: boolean;
}) {
  const { firebaseUser, profile, stores, isAdmin, showToast } = useMarketplace();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newChannel, setNewChannel] = useState<Conversation['channelType']>(
    role === 'SELLER' ? 'seller_support' : 'buyer_seller',
  );
  const [targetStoreId, setTargetStoreId] = useState(stores[0]?.id || '');
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const list = await fetchUserConversations(
        firebaseUser.uid,
        isAdmin || role === 'SUPPORT_AGENT' || role === 'ADMIN',
      );
      setConversations(list);
    } catch (error) {
      console.error('Messaging load error:', error);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, isAdmin, role]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const openConv = async (conv: Conversation) => {
    setSelected(conv);
    const msgs = await fetchConversationMessages(conv.id);
    setMessages(msgs);
    if (firebaseUser) {
      await markConversationAsRead(conv, firebaseUser.uid);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? { ...c, unreadByUids: c.unreadByUids.filter((u) => u !== firebaseUser.uid) }
            : c,
        ),
      );
    }
  };

  const handleSend = async () => {
    if (!firebaseUser || !selected || !draft.trim()) return;
    try {
      const msg = await sendDirectMessage({
        conversation: selected,
        senderUid: firebaseUser.uid,
        senderName: profile?.displayName || firebaseUser.email || 'Utilisateur',
        senderRole: role,
        body: draft,
      });
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      await loadConversations();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Envoi impossible.', 'error');
    }
  };

  const handleStartConversation = async () => {
    if (!firebaseUser || !newSubject.trim() || !newMessage.trim()) return;
    const chosenStore = stores.find((s) => s.id === targetStoreId);
    const participantUids =
      newChannel === 'buyer_seller' && chosenStore
        ? [firebaseUser.uid, chosenStore.ownerUid]
        : [firebaseUser.uid];

    try {
      const created = await createConversation({
        participantUids,
        channelType: newChannel,
        storeId: newChannel === 'buyer_seller' ? chosenStore?.id : undefined,
        storeName: newChannel === 'buyer_seller' ? chosenStore?.name : undefined,
        subject: newSubject,
        initialMessage: newMessage,
        senderUid: firebaseUser.uid,
        senderName: profile?.displayName || 'Client ED-COMMERCE',
        senderRole: role,
      });
      setNewSubject('');
      setNewMessage('');
      await loadConversations();
      await openConv(created);
      showToast('Conversation démarrée.', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Impossible de créer la discussion.',
        'error',
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#10243A]">
          Messagerie interne ({conversations.length})
        </h2>

        {loading ? (
          <p className="text-xs text-slate-500">Chargement des conversations...</p>
        ) : conversations.length === 0 ? (
          <EmptyState
            title="Aucune discussion en cours"
            description="Échangez directement avec une boutique partenaire ou avec le support ED-COMMERCE."
          />
        ) : (
          <div className="space-y-2.5">
            {conversations.map((conv) => {
              const isUnread = firebaseUser ? conv.unreadByUids.includes(firebaseUser.uid) : false;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => void openConv(conv)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    selected?.id === conv.id
                      ? 'border-[#10243A] bg-white ring-1 ring-[#10243A]'
                      : isUnread
                        ? 'border-[#F28C28] bg-orange-50/30'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium uppercase tracking-wide">
                      {conv.channelType === 'buyer_seller'
                        ? conv.storeName || 'Client ↔ Boutique'
                        : conv.channelType === 'seller_support'
                          ? 'Vendeur ↔ Support'
                          : 'Client ↔ Support'}
                    </span>
                    <span>{formatDateTimeFr(conv.updatedAt)}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#10243A]">{conv.subject}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                    {conv.lastMessagePreview}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {allowCreateToSupport && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#10243A]">Nouveau message direct</h3>
            <FormField label="Canal">
              <select
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value as Conversation['channelType'])}
                className={inputClassName}
              >
                {role !== 'SELLER' && <option value="buyer_seller">Contacter une boutique</option>}
                <option value={role === 'SELLER' ? 'seller_support' : 'buyer_support'}>
                  Contacter le Support ED-COMMERCE
                </option>
              </select>
            </FormField>

            {newChannel === 'buyer_seller' && stores.length > 0 && (
              <FormField label="Boutique destinataire">
                <select
                  value={targetStoreId}
                  onChange={(e) => setTargetStoreId(e.target.value)}
                  className={inputClassName}
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Objet">
              <input
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Ex: Question sur une taille ou un délai..."
                className={inputClassName}
              />
            </FormField>

            <FormField label="Message">
              <textarea
                rows={2}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                className={inputClassName}
              />
            </FormField>

            <Button variant="primary" size="sm" onClick={handleStartConversation}>
              <MessageSquare className="h-3.5 w-3.5" />
              Envoyer le message
            </Button>
          </div>
        )}
      </div>

      <div className="lg:col-span-7">
        {selected ? (
          <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#10243A]">
                  {selected.subject}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.storeName ? `Boutique : ${selected.storeName} · ` : ''}
                  {selected.isBlocked ? 'Conversation bloquée par la modération' : 'Fil actif'}
                </p>
              </div>
              {isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await adminBlockConversation(selected.id, !selected.isBlocked);
                    await loadConversations();
                    setSelected({ ...selected, isBlocked: !selected.isBlocked });
                    showToast(
                      selected.isBlocked ? 'Conversation débloquée.' : 'Conversation bloquée.',
                      'info',
                    );
                  }}
                >
                  <Ban className="h-3.5 w-3.5" />
                  {selected.isBlocked ? 'Débloquer' : 'Bloquer'}
                </Button>
              )}
            </div>

            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {messages.map((m) => {
                const mine = m.senderUid === firebaseUser?.uid;
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-xs ${
                      mine ? 'ml-8 bg-[#10243A] text-white' : 'mr-8 bg-[#F5F7FA] text-[#10243A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 opacity-80 mb-1">
                      <span className="font-semibold">
                        {m.senderName} ({m.senderRole})
                      </span>
                      <span>{formatDateTimeFr(m.createdAt)}</span>
                    </div>
                    <p className="text-sm leading-relaxed">{m.body}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 border-t border-slate-100 pt-3">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={Boolean(selected.isBlocked)}
                placeholder={
                  selected.isBlocked
                    ? 'Fil verrouillé par la modération'
                    : 'Écrire votre réponse...'
                }
                className={inputClassName}
              />
              <Button
                variant="primary"
                disabled={Boolean(selected.isBlocked) || !draft.trim()}
                onClick={handleSend}
              >
                <Send className="h-4 w-4" />
                Envoyer
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Sélectionnez une discussion pour consulter l&apos;historique horodaté et répondre.
          </div>
        )}
      </div>
    </div>
  );
}
