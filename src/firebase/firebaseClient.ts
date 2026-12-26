import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AuthProfile,
  EffectiveCarSpec,
  LeaderboardEntry,
  PlayerSaveData,
  PlayerSettings,
} from '../types/game';
import { mergeCloudAndLocalSave } from '../utils/saveStorage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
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
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function toAuthProfile(user: User | null): AuthProfile | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: (user.displayName || user.email?.split('@')[0] || 'Racer').slice(0, 48),
    email: (user.email || '').slice(0, 128),
    photoURL: (user.photoURL || '').slice(0, 400),
    emailVerified: Boolean(user.emailVerified),
  };
}

export function subscribeAuth(cb: (profile: AuthProfile | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    cb(toAuthProfile(user));
  });
}

export async function signInWithGoogle(): Promise<AuthProfile> {
  const res = await signInWithPopup(auth, googleProvider);
  const profile = toAuthProfile(res.user);
  if (!profile) {
    throw new Error('Google sign-in did not return a user profile.');
  }
  return profile;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthProfile> {
  const res = await signInWithEmailAndPassword(auth, email.trim(), password);
  const profile = toAuthProfile(res.user);
  if (!profile) {
    throw new Error('Email sign-in did not return a user profile.');
  }
  return profile;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthProfile> {
  const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 40) || email.split('@')[0] || 'Racer';
  await updateProfile(res.user, { displayName: cleanName });
  try {
    await sendEmailVerification(res.user);
  } catch {
    // Non-blocking if email verification delivery hits rate limit
  }
  const profile = toAuthProfile(res.user);
  if (!profile) {
    throw new Error('Account registration failed.');
  }
  return { ...profile, displayName: cleanName };
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('Not signed in.');
  await sendEmailVerification(auth.currentUser);
}

export async function refreshAuthUser(): Promise<AuthProfile | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return toAuthProfile(auth.currentUser);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function sanitizeSavePayload(
  user: AuthProfile,
  save: PlayerSaveData,
  settings: PlayerSettings,
) {
  const safeOwned = save.ownedCarIds.slice(0, 20);
  const safeTokensFound = save.collectedTokenIds.slice(0, 50);
  const safeFurniture = save.ownedFurnitureIds.slice(0, 30);

  const safeCarStates: Record<string, unknown> = {};
  for (const cid of safeOwned.slice(0, 15)) {
    if (save.carStates[cid]) {
      safeCarStates[cid] = save.carStates[cid];
    }
  }

  const safePlaced: Record<string, string[]> = {};
  let houseCount = 0;
  for (const [hid, items] of Object.entries(save.placedFurnitureByHouse)) {
    if (houseCount >= 10) break;
    safePlaced[hid] = Array.isArray(items) ? items.slice(0, 20) : [];
    houseCount += 1;
  }

  return {
    uid: user.uid,
    displayName: (user.displayName || 'Racer').slice(0, 48),
    email: (user.email || '').slice(0, 128),
    tokens: Math.min(5000000, Math.max(0, Math.floor(save.tokens))),
    selectedRacerId: save.selectedRacerId.slice(0, 48),
    selectedCarId: save.selectedCarId.slice(0, 48),
    ownedCarIds: safeOwned,
    collectedTokenIds: safeTokensFound,
    ownedFurnitureIds: safeFurniture,
    carStates: safeCarStates,
    placedFurnitureByHouse: safePlaced,
    stats: {
      racesCompleted: Math.max(0, Math.floor(save.stats.racesCompleted)),
      wins: Math.max(0, Math.floor(save.stats.wins)),
      podiums: Math.max(0, Math.floor(save.stats.podiums)),
      bestLapMs:
        save.stats.bestLapMs !== null ? Math.max(0, Math.floor(save.stats.bestLapMs)) : null,
      totalDriftM: Math.max(0, Math.floor(save.stats.totalDriftM)),
      careerMask: Math.min(63, Math.max(0, Math.floor(save.stats.careerMask ?? 0))),
    },
    settings: {
      steeringSensitivity: Math.min(1.5, Math.max(0.3, settings.steeringSensitivity)),
      cameraMode: settings.cameraMode,
      transmission: settings.transmission,
      graphicsQuality: settings.graphicsQuality,
      muted: settings.muted,
      showTouchControls: settings.showTouchControls,
      wardrobeSuitId: String(settings.wardrobeSuitId || 'team-default').slice(0, 32),
    },
    missions: {
      dayKey: String(save.missions?.dayKey || new Date().toISOString().slice(0, 10)).slice(0, 16),
      racesToday: Math.max(0, Math.floor(save.missions?.racesToday ?? 0)),
      winsToday: Math.max(0, Math.floor(save.missions?.winsToday ?? 0)),
      driftTodayM: Math.max(0, Math.floor(save.missions?.driftTodayM ?? 0)),
      tokensFoundToday: Math.max(0, Math.floor(save.missions?.tokensFoundToday ?? 0)),
      sub90LapToday: Boolean(save.missions?.sub90LapToday),
      claimedIds: Array.isArray(save.missions?.claimedIds)
        ? save.missions.claimedIds.slice(0, 10)
        : [],
    },
  };
}

export async function syncWithCloudOnSignIn(
  user: AuthProfile,
  localSave: PlayerSaveData,
  localSettings: PlayerSettings,
): Promise<{ save: PlayerSaveData; settings: Partial<PlayerSettings> }> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const base = sanitizeSavePayload(user, localSave, localSettings);
      await setDoc(docRef, {
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { save: localSave, settings: localSettings };
    }

    const cloudData = snap.data() as Record<string, unknown>;
    const mergedSave = mergeCloudAndLocalSave(localSave, cloudData as Partial<PlayerSaveData>);
    const cloudSettings = (cloudData.settings || {}) as Partial<PlayerSettings>;
    const mergedSettings: PlayerSettings = {
      ...localSettings,
      ...cloudSettings,
      steeringSensitivity:
        typeof cloudSettings.steeringSensitivity === 'number'
          ? Math.min(1.5, Math.max(0.3, cloudSettings.steeringSensitivity))
          : localSettings.steeringSensitivity,
    };

    const updatedPayload = sanitizeSavePayload(user, mergedSave, mergedSettings);
    const { uid: _uid, ...mutableFields } = updatedPayload;
    await updateDoc(docRef, {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    return { save: mergedSave, settings: mergedSettings };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushCloudSave(
  user: AuthProfile,
  save: PlayerSaveData,
  settings: PlayerSettings,
): Promise<void> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  try {
    const payload = sanitizeSavePayload(user, save, settings);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { uid: _uid, ...mutableFields } = payload;
      await updateDoc(docRef, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishLeaderboardScore(
  user: AuthProfile,
  racerId: string,
  car: EffectiveCarSpec,
  bestLapMs: number,
  wins: number,
  racesCompleted: number,
): Promise<void> {
  const clampedLap = Math.floor(bestLapMs);
  if (clampedLap < 10000 || clampedLap > 600000) return;

  const path = `leaderboard/${user.uid}`;
  const ref = doc(db, 'leaderboard', user.uid);
  try {
    const existing = await getDoc(ref);
    const prevLap = existing.exists() ? (existing.data().bestLapMs as number) : null;
    const effectiveBest =
      prevLap && prevLap >= 10000 ? Math.min(prevLap, clampedLap) : clampedLap;

    const payload = {
      uid: user.uid,
      displayName: (user.displayName || 'Racer').slice(0, 48),
      racerId: racerId.slice(0, 48),
      carId: car.id.slice(0, 48),
      carName: `${car.brand} ${car.name}`.slice(0, 64),
      pi: Math.min(999, Math.max(100, Math.floor(car.pi))),
      bestLapMs: effectiveBest,
      wins: Math.min(100000, Math.max(0, Math.floor(wins))),
      racesCompleted: Math.min(100000, Math.max(0, Math.floor(racesCompleted))),
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(ref, payload);
    } else {
      const { uid: _uid, ...mutable } = payload;
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('bestLapMs', '>=', 10000),
      orderBy('bestLapMs', 'asc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Racer'),
        racerId: String(data.racerId || 'kaelen-voss'),
        carId: String(data.carId || ''),
        carName: String(data.carName || ''),
        pi: Number(data.pi || 400),
        bestLapMs: Number(data.bestLapMs || 0),
        wins: Number(data.wins || 0),
        racesCompleted: Number(data.racesCompleted || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
