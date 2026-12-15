import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  Firestore,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyD4Z90tLFySpXUFflqDVy7oNXq9kLzn_ss',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'rose-x-passport.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'rose-x-passport',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'rose-x-passport.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1095878424391',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1095878424391:web:3d78cc235fb382b5b4fe62',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-09Z6EQ6E2L',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

function initDb(): Firestore {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = initDb();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn(
        'Firestore is currently unreachable or not yet enabled in the Firebase console; server vault remains active.'
      );
    }
    return false;
  }
}

export async function syncUserProfileToFirestore(params: {
  uid: string;
  email: string;
  displayName: string;
  pinConfigured: boolean;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) return;
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  const safeDisplayName = params.displayName.trim().slice(0, 120) || 'Member';
  const safeEmail = params.email.trim().toLowerCase().slice(0, 254);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        passportEdition: '2027',
        pinConfigured: Boolean(params.pinConfigured),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        pinConfigured: Boolean(params.pinConfigured),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Log structured FirestoreErrorInfo without blocking server-verified vault operations
    // in case rules haven't been published yet to the user's manual Firebase project.
    const errInfo = buildFirestoreErrorInfo(error, OperationType.WRITE, path);
    console.warn('Firestore profile mirror skipped:', JSON.stringify(errInfo));
  }
}

export async function mirrorRedemptionToFirestore(params: {
  uid: string;
  cardId: string;
  brand: string;
  amount: number;
  currency: string;
}): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== params.uid) return;
  const path = `users/${params.uid}/redemptions/${params.cardId}`;
  const ref = doc(db, 'users', params.uid, 'redemptions', params.cardId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      cardId: params.cardId.slice(0, 128),
      ownerUid: params.uid.slice(0, 128),
      brand: params.brand.trim().slice(0, 80),
      amount: Number(params.amount),
      currency: params.currency.trim().toUpperCase().slice(0, 8),
      redeemedAt: serverTimestamp(),
    });
  } catch (error) {
    const errInfo = buildFirestoreErrorInfo(error, OperationType.CREATE, path);
    console.warn('Firestore redemption mirror skipped:', JSON.stringify(errInfo));
  }
}

export async function fetchFirestoreRedemptions(uid: string): Promise<
  Array<{ cardId: string; brand: string; amount: number; currency: string; redeemedAt: string }>
> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return [];
  const path = `users/${uid}/redemptions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'redemptions'),
      where('ownerUid', '==', uid),
      orderBy('redeemedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.redeemedAt?.toDate ? data.redeemedAt.toDate().toISOString() : new Date().toISOString();
      return {
        cardId: String(data.cardId || d.id),
        brand: String(data.brand || ''),
        amount: Number(data.amount || 0),
        currency: String(data.currency || 'USD'),
        redeemedAt: ts,
      };
    });
  } catch (error) {
    const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, path);
    console.warn('Firestore redemption read skipped:', JSON.stringify(errInfo));
    return [];
  }
}
