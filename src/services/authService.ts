import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../lib/firebase.ts';
import { handleFirestoreError, OperationType } from '../lib/firestore-error.ts';
import { MARKETPLACE_CONFIG } from '../config/marketplace.ts';
import type { AppRole, UserPrivateInfo, UserProfile, UserRoleDoc, WorkspaceSpace } from '../types/marketplace.ts';

export async function syncUserAccountOnLogin(user: User): Promise<{
  profile: UserProfile;
  privateInfo: UserPrivateInfo;
  roles: AppRole[];
}> {
  const uid = user.uid;
  const isBootstrapAdmin =
    user.emailVerified && user.email?.toLowerCase() === MARKETPLACE_CONFIG.adminBootstrapEmail;

  const profileRef = doc(db, 'profiles', uid);
  const privateRef = doc(db, 'profiles', uid, 'private', 'info');
  const rolesRef = doc(db, 'user_roles', uid);

  let profileSnap;
  try {
    profileSnap = await getDoc(profileRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
  }

  let profile: UserProfile;
  if (!profileSnap.exists()) {
    const newProfile: Record<string, unknown> = {
      uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Client ED-COMMERCE').slice(0, 80),
      activeSpace: isBootstrapAdmin ? 'ADMIN' : 'CUSTOMER',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL && user.photoURL.length <= 500) {
      newProfile.avatarUrl = user.photoURL;
    }
    try {
      await setDoc(profileRef, newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `profiles/${uid}`);
    }
    profile = {
      uid,
      displayName: newProfile.displayName as string,
      avatarUrl: newProfile.avatarUrl as string | undefined,
      activeSpace: newProfile.activeSpace as WorkspaceSpace,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } else {
    profile = profileSnap.data() as UserProfile;
  }

  let privateSnap;
  try {
    privateSnap = await getDoc(privateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}/private/info`);
  }

  let privateInfo: UserPrivateInfo;
  if (!privateSnap.exists()) {
    const newPrivate = {
      uid,
      email: user.email || 'utilisateur@ed-commerce.bj',
      city: 'Cotonou',
      emailVerified: Boolean(user.emailVerified),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(privateRef, newPrivate);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `profiles/${uid}/private/info`);
    }
    privateInfo = { ...newPrivate, updatedAt: new Date() };
  } else {
    privateInfo = privateSnap.data() as UserPrivateInfo;
    if (privateInfo.emailVerified !== Boolean(user.emailVerified)) {
      try {
        await updateDoc(privateRef, {
          emailVerified: Boolean(user.emailVerified),
          updatedAt: serverTimestamp(),
        });
        privateInfo = { ...privateInfo, emailVerified: Boolean(user.emailVerified) };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}/private/info`);
      }
    }
  }

  let rolesSnap;
  try {
    rolesSnap = await getDoc(rolesRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `user_roles/${uid}`);
  }

  let roles: AppRole[] = ['CUSTOMER'];
  if (!rolesSnap.exists()) {
    roles = isBootstrapAdmin ? ['CUSTOMER', 'SELLER', 'ADMIN', 'SUPER_ADMIN'] : ['CUSTOMER'];
    try {
      await setDoc(rolesRef, {
        uid,
        roles,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `user_roles/${uid}`);
    }
  } else {
    const roleDoc = rolesSnap.data() as UserRoleDoc;
    roles = roleDoc.roles;
    if (isBootstrapAdmin && !roles.includes('ADMIN')) {
      roles = Array.from(new Set([...roles, 'ADMIN', 'SUPER_ADMIN'])) as AppRole[];
      try {
        await updateDoc(rolesRef, {
          roles,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `user_roles/${uid}`);
      }
    }
  }

  return { profile, privateInfo, roles };
}

export async function updateUserProfileData(
  uid: string,
  payload: {
    displayName: string;
    avatarUrl?: string;
    phone?: string;
    city?: string;
  },
) {
  const profileRef = doc(db, 'profiles', uid);
  const privateRef = doc(db, 'profiles', uid, 'private', 'info');

  const profilePatch: Record<string, unknown> = {
    displayName: payload.displayName.trim(),
    updatedAt: serverTimestamp(),
  };
  if (payload.avatarUrl && payload.avatarUrl.trim()) {
    profilePatch.avatarUrl = payload.avatarUrl.trim();
  }

  const privatePatch: Record<string, unknown> = {
    phone: (payload.phone || '').trim(),
    city: (payload.city || 'Cotonou').trim(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(profileRef, profilePatch);
    await updateDoc(privateRef, privatePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function switchActiveSpace(uid: string, activeSpace: WorkspaceSpace) {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      activeSpace,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}
