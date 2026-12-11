import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import type { Conversation, DirectMessage, WorkspaceSpace } from '../types/marketplace.ts';
import { generateId } from '../utils/format.ts';

export async function fetchUserConversations(
  uid: string,
  isSupportOrAdmin = false,
): Promise<Conversation[]> {
  try {
    const q = isSupportOrAdmin
      ? query(collection(db, 'conversations'), limit(60))
      : query(
          collection(db, 'conversations'),
          where('participantUids', 'array-contains', uid),
          limit(40),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Conversation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }
}

export async function createConversation(params: {
  participantUids: string[];
  channelType: Conversation['channelType'];
  storeId?: string;
  storeName?: string;
  orderId?: string;
  subject: string;
  initialMessage: string;
  senderUid: string;
  senderName: string;
  senderRole: WorkspaceSpace;
}): Promise<Conversation> {
  const convId = generateId('conv');
  const msgId = generateId('dmsg');
  const uniqueParticipants = Array.from(new Set(params.participantUids));
  const preview = params.initialMessage.trim().slice(0, 180);
  const unreadBy = uniqueParticipants.filter((u) => u !== params.senderUid);

  const convDoc: Record<string, unknown> = {
    id: convId,
    participantUids: uniqueParticipants,
    channelType: params.channelType,
    subject: params.subject.trim().slice(0, 140),
    lastMessagePreview: preview,
    unreadByUids: unreadBy,
    isBlocked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.storeId) convDoc.storeId = params.storeId;
  if (params.storeName) convDoc.storeName = params.storeName;
  if (params.orderId) convDoc.orderId = params.orderId;

  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', convId), convDoc);
  batch.set(doc(db, 'conversations', convId, 'messages', msgId), {
    id: msgId,
    conversationId: convId,
    senderUid: params.senderUid,
    senderName: params.senderName.trim(),
    senderRole: params.senderRole,
    body: params.initialMessage.trim(),
    readByUids: [params.senderUid],
    createdAt: serverTimestamp(),
  });

  for (const targetUid of unreadBy) {
    const notifId = generateId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetUid,
      title: `Nouveau message : ${params.subject.slice(0, 60)}`,
      body: preview,
      type: 'message',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      ...(convDoc as unknown as Conversation),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}`);
  }
}

export async function fetchConversationMessages(convId: string): Promise<DirectMessage[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'conversations', convId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(80),
      ),
    );
    return snap.docs.map((d) => d.data() as DirectMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `conversations/${convId}/messages`);
  }
}

export async function sendDirectMessage(params: {
  conversation: Conversation;
  senderUid: string;
  senderName: string;
  senderRole: WorkspaceSpace;
  body: string;
}): Promise<DirectMessage> {
  if (params.conversation.isBlocked) {
    throw new Error('Cette conversation a été bloquée par la modération.');
  }
  const msgId = generateId('dmsg');
  const trimmed = params.body.trim();
  const unreadBy = params.conversation.participantUids.filter((u) => u !== params.senderUid);

  const batch = writeBatch(db);
  const msgData = {
    id: msgId,
    conversationId: params.conversation.id,
    senderUid: params.senderUid,
    senderName: params.senderName.trim(),
    senderRole: params.senderRole,
    body: trimmed,
    readByUids: [params.senderUid],
    createdAt: serverTimestamp(),
  };

  batch.set(doc(db, 'conversations', params.conversation.id, 'messages', msgId), msgData);
  batch.update(doc(db, 'conversations', params.conversation.id), {
    lastMessagePreview: trimmed.slice(0, 180),
    unreadByUids: unreadBy,
    updatedAt: serverTimestamp(),
  });

  for (const targetUid of unreadBy) {
    const notifId = generateId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetUid,
      title: `Message de ${params.senderName}`,
      body: trimmed.slice(0, 160),
      type: 'message',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { ...msgData, createdAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${params.conversation.id}/messages/${msgId}`);
  }
}

export async function markConversationAsRead(conversation: Conversation, uid: string) {
  if (!conversation.unreadByUids.includes(uid)) return;
  try {
    await updateDoc(doc(db, 'conversations', conversation.id), {
      lastMessagePreview: conversation.lastMessagePreview,
      unreadByUids: conversation.unreadByUids.filter((id) => id !== uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent non-blocking read mark
  }
}

export async function adminBlockConversation(convId: string, isBlocked: boolean) {
  try {
    await setDoc(
      doc(db, 'conversations', convId),
      { isBlocked, updatedAt: serverTimestamp() },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}`);
  }
}
