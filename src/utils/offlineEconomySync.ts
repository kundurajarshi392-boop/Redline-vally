import { PendingOfflineReward, PlayerSaveData } from '../types/game';
import {
  getOrCreateDeviceId,
  loadPendingOfflineRewards,
  persistPendingOfflineRewards,
} from './saveStorage';

export function getEconomyAccountId(authUid: string | null | undefined): string {
  return authUid && authUid.length > 0 ? `uid_${authUid}` : getOrCreateDeviceId();
}

export async function syncLedgerSnapshotWithServer(
  accountId: string,
  save: PlayerSaveData,
): Promise<{ ok: boolean; balance?: number; verifiedRewardCount?: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false };
  }
  try {
    const res = await fetch('/api/economy/sync-state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        clientTokens: save.tokens,
        collectedTokenIds: save.collectedTokenIds,
        claimedMissionIds: save.missions.claimedIds,
        dayKey: save.missions.dayKey,
      }),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as {
      ok: boolean;
      balance?: number;
      verifiedRewardCount?: number;
    };
  } catch {
    return { ok: false };
  }
}

export function queueOfflineReward(
  kind: PendingOfflineReward['kind'],
  payload: Record<string, unknown>,
): PendingOfflineReward {
  const entry: PendingOfflineReward = {
    rewardId: `rew_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    kind,
    payload,
    createdAt: Date.now(),
  };
  const current = loadPendingOfflineRewards();
  persistPendingOfflineRewards([...current, entry]);
  return entry;
}

export async function verifyRaceRewardWithServer(
  accountId: string,
  payload: {
    position: number;
    laps: number;
    difficulty: string;
    driftDistanceM: number;
    bestLapMs: number | null;
    racerId: string;
    raceMode?: 'quick' | 'career' | 'time_trial';
    careerFirstClearBonus?: number;
  },
): Promise<{ synced: boolean; serverBalance?: number }> {
  const queued = queueOfflineReward('race', payload);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: false };
  }

  try {
    const res = await fetch('/api/economy/verify-reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        rewardId: queued.rewardId,
        kind: queued.kind,
        payload: queued.payload,
      }),
    });
    if (!res.ok) return { synced: false };
    const json = (await res.json()) as { ok: boolean; balance?: number };
    if (json.ok) {
      const remaining = loadPendingOfflineRewards().filter((r) => r.rewardId !== queued.rewardId);
      persistPendingOfflineRewards(remaining);
      return { synced: true, serverBalance: json.balance };
    }
    return { synced: false };
  } catch {
    return { synced: false };
  }
}

export async function verifyWorldTokenWithServer(
  accountId: string,
  tokenId: string,
): Promise<boolean> {
  const queued = queueOfflineReward('world_token', { tokenId });
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    const res = await fetch('/api/economy/verify-reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        rewardId: queued.rewardId,
        kind: queued.kind,
        payload: queued.payload,
      }),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok: boolean };
    if (json.ok) {
      const remaining = loadPendingOfflineRewards().filter((r) => r.rewardId !== queued.rewardId);
      persistPendingOfflineRewards(remaining);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function verifyMissionRewardWithServer(
  accountId: string,
  missionId: string,
  dayKey: string,
): Promise<{ ok: boolean; balance?: number; rewardTokens?: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    queueOfflineReward('mission', { missionId, dayKey });
    return { ok: true };
  }
  try {
    const res = await fetch('/api/economy/verify-reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        rewardId: `mission_${dayKey}_${missionId}`,
        kind: 'mission',
        payload: { missionId, dayKey },
      }),
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      ok: boolean;
      balance?: number;
      creditedTokens?: number;
    };
    return {
      ok: json.ok,
      balance: json.balance,
      rewardTokens: json.creditedTokens,
    };
  } catch {
    queueOfflineReward('mission', { missionId, dayKey });
    return { ok: true };
  }
}

export async function flushPendingOfflineRewards(
  accountId: string,
): Promise<{ flushed: number; balance?: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0 };
  }
  const pending = loadPendingOfflineRewards();
  if (pending.length === 0) return { flushed: 0 };

  try {
    const res = await fetch('/api/economy/sync-offline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        rewards: pending,
      }),
    });
    if (!res.ok) return { flushed: 0 };
    const json = (await res.json()) as {
      ok: boolean;
      processedIds?: string[];
      balance?: number;
    };
    if (json.ok && Array.isArray(json.processedIds)) {
      const done = new Set(json.processedIds);
      const remaining = loadPendingOfflineRewards().filter((r) => !done.has(r.rewardId));
      persistPendingOfflineRewards(remaining);
      return { flushed: json.processedIds.length, balance: json.balance };
    }
    return { flushed: 0 };
  } catch {
    return { flushed: 0 };
  }
}
