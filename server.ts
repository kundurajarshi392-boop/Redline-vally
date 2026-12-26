import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerCarMeta {
  displayName: string;
  carId: string;
  carName: string;
  primaryColor: string;
  accentColor: string;
  caliperColor: string;
  bodyStyle: 'street' | 'sport' | 'offroad' | 'super';
  pi: number;
}

interface ServerRoomPlayer extends PlayerCarMeta {
  clientId: string;
  ready: boolean;
  isHost: boolean;
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  gear: number;
  isDrifting: boolean;
  isNitroActive: boolean;
  lap: number;
  totalProgress: number;
  bestLapMs: number | null;
  raceFinished: boolean;
  finishTimeMs: number | null;
}

type RankedBracketId = 'street' | 'sport' | 'pro' | 'hyper';

interface ServerRoom {
  code: string;
  isPublic: boolean;
  isRanked: boolean;
  rankedBracket?: RankedBracketId;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  totalLaps: number;
  countdownValue: number;
  hostClientId: string;
  players: Map<string, ServerRoomPlayer>;
  countdownTimer?: NodeJS.Timeout;
}

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface ServerTokenPack {
  id: string;
  name: string;
  tokens: number;
  bonusTokens: number;
  priceInr: number;
  amountPaise: number;
}

interface ServerLedger {
  accountId: string;
  balance: number;
  lastRaceAt: number;
  processedRewards: Set<string>;
  claimedTokens: Set<string>;
  claimedMissions: Set<string>;
}

interface PendingOrder {
  orderId: string;
  accountId: string;
  packId: string;
  amountPaise: number;
  tokensToCredit: number;
  mode: 'razorpay_test' | 'sandbox_simulator';
  createdAt: number;
}

const MAX_ROOM_PLAYERS = 8;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_BODY_STYLES = new Set(['street', 'sport', 'offroad', 'super']);
const SANDBOX_SIGNING_KEY =
  process.env.ECONOMY_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const SERVER_TOKEN_PACKS: ServerTokenPack[] = [
  { id: 'pack-starter', name: 'Starter Crate', tokens: 1000, bonusTokens: 200, priceInr: 99, amountPaise: 9900 },
  { id: 'pack-club', name: 'Club Racer Bundle', tokens: 3000, bonusTokens: 500, priceInr: 249, amountPaise: 24900 },
  { id: 'pack-pro', name: 'Apex Tuning Vault', tokens: 6800, bonusTokens: 1200, priceInr: 499, amountPaise: 49900 },
  { id: 'pack-founder', name: 'Redline Legend Reserve', tokens: 15000, bonusTokens: 3000, priceInr: 999, amountPaise: 99900 },
];

const SERVER_MISSION_REWARDS: Record<string, number> = {
  'mission-sprint': 300,
  'mission-victory': 450,
  'mission-drift': 350,
  'mission-explorer': 300,
  'mission-pace': 500,
};

const VALID_WORLD_TOKENS = new Set([
  'tok-city-1', 'tok-city-2', 'tok-city-3',
  'tok-coast-1', 'tok-coast-2', 'tok-coast-3',
  'tok-vil-1', 'tok-vil-2', 'tok-vil-3',
  'tok-for-1', 'tok-for-2', 'tok-for-3',
  'tok-des-1', 'tok-des-2', 'tok-des-3',
  'tok-mnt-1', 'tok-mnt-2', 'tok-mnt-3',
  'tok-snw-1', 'tok-snw-2', 'tok-snw-3',
]);

const PI_BRACKETS: Array<{ id: RankedBracketId; minPi: number; maxPi: number }> = [
  { id: 'street', minPi: 100, maxPi: 460 },
  { id: 'sport', minPi: 461, maxPi: 580 },
  { id: 'pro', minPi: 581, maxPi: 710 },
  { id: 'hyper', minPi: 711, maxPi: 999 },
];

const rooms = new Map<string, ServerRoom>();
const clients = new Map<string, ClientConn>();
const ledgers = new Map<string, ServerLedger>();
const pendingOrders = new Map<string, PendingOrder>();
const verifiedOrderIds = new Set<string>();

function getBracketForPi(pi: number): { id: RankedBracketId; minPi: number; maxPi: number } {
  return (
    PI_BRACKETS.find((b) => pi >= b.minPi && pi <= b.maxPi) ||
    PI_BRACKETS[PI_BRACKETS.length - 1]
  );
}

function sanitizeAccountId(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!/^[a-zA-Z0-9_-]{4,80}$/.test(trimmed)) return null;
  return trimmed;
}

function getOrCreateLedger(accountId: string, initialBalance = 600): ServerLedger {
  let ledger = ledgers.get(accountId);
  if (!ledger) {
    ledger = {
      accountId,
      balance: Math.min(5000000, Math.max(600, Math.floor(initialBalance))),
      lastRaceAt: 0,
      processedRewards: new Set(),
      claimedTokens: new Set(),
      claimedMissions: new Set(),
    };
    ledgers.set(accountId, ledger);
  }
  return ledger;
}

function computeAuthoritativeRaceReward(payload: Record<string, unknown>): number {
  const position = Math.round(sanitizeNum(payload.position, 4, 1, 8));
  const rawLaps = Math.round(sanitizeNum(payload.laps, 3, 1, 5));
  const laps = rawLaps === 1 || rawLaps === 5 ? rawLaps : 3;
  const diff = typeof payload.difficulty === 'string' ? payload.difficulty : 'pro';
  const driftDistanceM = sanitizeNum(payload.driftDistanceM, 0, 0, 20000);
  const racerId = typeof payload.racerId === 'string' ? payload.racerId : '';
  const raceMode = typeof payload.raceMode === 'string' ? payload.raceMode : 'quick';

  if (raceMode === 'time_trial') {
    const baseTokens = laps === 1 ? 140 : laps === 5 ? 280 : 210;
    const driftBonus = Math.min(180, Math.floor(driftDistanceM / 20));
    const subtotal = Math.max(50, baseTokens + driftBonus);
    const perkMult = racerId === 'nora-vance' ? 1.15 : 1.0;
    const perkBonus = Math.round(subtotal * (perkMult - 1));
    return subtotal + perkBonus;
  }

  const posTable = [450, 340, 260, 200, 160, 130, 105, 85];
  const rawPos = posTable[position - 1] ?? 90;
  const lapMult = laps === 1 ? 0.6 : laps === 5 ? 1.5 : 1.0;
  const baseTokens = Math.round(rawPos * lapMult);
  const diffMult = diff === 'ace' ? 0.3 : diff === 'club' ? -0.15 : 0;
  const difficultyBonus = Math.round(baseTokens * diffMult);
  const driftBonus = Math.min(180, Math.floor(driftDistanceM / 20));
  const subtotal = Math.max(50, baseTokens + difficultyBonus + driftBonus);
  const perkMult = racerId === 'nora-vance' ? 1.15 : 1.0;
  const perkBonus = Math.round(subtotal * (perkMult - 1));
  const careerBonus =
    raceMode === 'career' && position === 1
      ? Math.round(sanitizeNum(payload.careerFirstClearBonus, 0, 0, 600))
      : 0;
  return subtotal + perkBonus + careerBonus;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!/^[a-fA-F0-9]+$/.test(a) || !/^[a-fA-F0-9]+$/.test(b)) return false;
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function signSandboxChallenge(orderId: string, accountId: string, amountPaise: number): string {
  return crypto
    .createHmac('sha256', SANDBOX_SIGNING_KEY)
    .update(`${orderId}|${accountId}|${amountPaise}`)
    .digest('hex');
}

function sanitizeStr(val: unknown, fallback: string, maxLen = 32): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function sanitizeColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) return val;
  return fallback;
}

function sanitizeNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function sanitizePlayerMeta(raw: Record<string, unknown> | undefined): PlayerCarMeta {
  const styleRaw = typeof raw?.bodyStyle === 'string' ? raw.bodyStyle : 'sport';
  const bodyStyle = VALID_BODY_STYLES.has(styleRaw)
    ? (styleRaw as PlayerCarMeta['bodyStyle'])
    : 'sport';

  return {
    displayName: sanitizeStr(raw?.displayName, 'Racer', 28),
    carId: sanitizeStr(raw?.carId, 'kuro-apex-gt', 40),
    carName: sanitizeStr(raw?.carName, 'Apex GT', 48),
    primaryColor: sanitizeColor(raw?.primaryColor, '#FF3B30'),
    accentColor: sanitizeColor(raw?.accentColor, '#F8FAFC'),
    caliperColor: sanitizeColor(raw?.caliperColor, '#FBBF24'),
    bodyStyle,
    pi: Math.round(sanitizeNum(raw?.pi, 480, 100, 999)),
  };
}

function generateRoomCode(): string {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
  } while (rooms.has(code));
  return code;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function serializeRoom(room: ServerRoom) {
  const players = Array.from(room.players.values()).sort((a, b) => a.slotIndex - b.slotIndex);
  return {
    code: room.code,
    isPublic: room.isPublic,
    isRanked: room.isRanked,
    rankedBracket: room.rankedBracket,
    status: room.status,
    totalLaps: room.totalLaps,
    countdownValue: room.countdownValue,
    hostClientId: room.hostClientId,
    players,
  };
}

function broadcastRoomState(room: ServerRoom) {
  const msg = { type: 'room_state', room: serializeRoom(room) };
  for (const p of room.players.values()) {
    const conn = clients.get(p.clientId);
    if (conn) sendJson(conn.ws, msg);
  }
}

function assignSlotIndexes(room: ServerRoom) {
  let idx = 0;
  for (const p of room.players.values()) {
    p.slotIndex = idx++;
    p.isHost = p.clientId === room.hostClientId;
  }
}

function removeClientFromRoom(client: ClientConn) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  if (room.players.size === 0) {
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    rooms.delete(room.code);
    return;
  }

  if (room.hostClientId === client.id) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostClientId = nextHost.clientId;
    }
  }
  assignSlotIndexes(room);
  broadcastRoomState(room);
}

function createRoomPlayer(
  clientId: string,
  meta: PlayerCarMeta,
  isHost: boolean,
  slotIndex: number,
): ServerRoomPlayer {
  return {
    clientId,
    ...meta,
    ready: isHost,
    isHost,
    slotIndex,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speedKmh: 0,
    gear: 1,
    isDrifting: false,
    isNitroActive: false,
    lap: 1,
    totalProgress: 0,
    bestLapMs: null,
    raceFinished: false,
    finishTimeMs: null,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => r.isPublic && r.status === 'lobby' && r.players.size < MAX_ROOM_PLAYERS)
      .map((r) => ({
        code: r.code,
        isRanked: r.isRanked,
        rankedBracket: r.rankedBracket,
        players: r.players.size,
        maxPlayers: MAX_ROOM_PLAYERS,
        totalLaps: r.totalLaps,
      }));
    res.json({ rooms: publicRooms });
  });

  // --- Authoritative Server Economy & Offline Verification Routes ---
  app.post('/api/economy/sync-state', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = sanitizeAccountId(body.accountId);
    if (!accountId) {
      res.status(400).json({ ok: false, error: 'Invalid account identifier' });
      return;
    }

    const rawClientTokens = Math.max(600, Math.floor(sanitizeNum(body.clientTokens, 600, 0, 5000000)));
    const initialSafeFloor = Math.min(25000, rawClientTokens);
    const ledger = getOrCreateLedger(accountId, initialSafeFloor);

    if (Array.isArray(body.collectedTokenIds)) {
      for (const tid of body.collectedTokenIds) {
        if (typeof tid === 'string' && VALID_WORLD_TOKENS.has(tid)) {
          ledger.claimedTokens.add(tid);
        }
      }
    }
    const dayKey = sanitizeStr(body.dayKey, new Date().toISOString().slice(0, 10), 16);
    if (Array.isArray(body.claimedMissionIds)) {
      for (const mid of body.claimedMissionIds) {
        if (typeof mid === 'string' && SERVER_MISSION_REWARDS[mid]) {
          ledger.claimedMissions.add(`${dayKey}_${mid}`);
        }
      }
    }

    res.json({
      ok: true,
      balance: ledger.balance,
      verifiedRewardCount: ledger.processedRewards.size,
    });
  });

  function applyVerifiedReward(
    ledger: ServerLedger,
    rewardId: string,
    kind: string,
    payload: Record<string, unknown>,
    isOfflineBatch: boolean,
  ): { accepted: boolean; credited: number; reason?: string } {
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(rewardId)) {
      return { accepted: false, credited: 0, reason: 'Invalid rewardId' };
    }
    if (ledger.processedRewards.has(rewardId)) {
      return { accepted: false, credited: 0, reason: 'Already credited' };
    }

    if (kind === 'world_token') {
      const tokenId = typeof payload.tokenId === 'string' ? payload.tokenId : '';
      if (!VALID_WORLD_TOKENS.has(tokenId)) {
        return { accepted: false, credited: 0, reason: 'Unknown world token' };
      }
      if (ledger.claimedTokens.has(tokenId)) {
        ledger.processedRewards.add(rewardId);
        return { accepted: false, credited: 0, reason: 'Token already collected' };
      }
      ledger.claimedTokens.add(tokenId);
      ledger.processedRewards.add(rewardId);
      ledger.balance = Math.min(5000000, ledger.balance + 75);
      return { accepted: true, credited: 75 };
    }

    if (kind === 'mission') {
      const missionId = typeof payload.missionId === 'string' ? payload.missionId : '';
      const dayKey = sanitizeStr(payload.dayKey, new Date().toISOString().slice(0, 10), 16);
      const rewardAmount = SERVER_MISSION_REWARDS[missionId];
      if (!rewardAmount) {
        return { accepted: false, credited: 0, reason: 'Unknown mission' };
      }
      const key = `${dayKey}_${missionId}`;
      if (ledger.claimedMissions.has(key)) {
        ledger.processedRewards.add(rewardId);
        return { accepted: false, credited: 0, reason: 'Mission already claimed today' };
      }
      ledger.claimedMissions.add(key);
      ledger.processedRewards.add(rewardId);
      ledger.balance = Math.min(5000000, ledger.balance + rewardAmount);
      return { accepted: true, credited: rewardAmount };
    }

    if (kind === 'race') {
      const now = Date.now();
      if (!isOfflineBatch && now - ledger.lastRaceAt < 8000) {
        return { accepted: false, credited: 0, reason: 'Race cooldown active' };
      }
      const earned = computeAuthoritativeRaceReward(payload);
      ledger.lastRaceAt = now;
      ledger.processedRewards.add(rewardId);
      ledger.balance = Math.min(5000000, ledger.balance + earned);
      return { accepted: true, credited: earned };
    }

    return { accepted: false, credited: 0, reason: 'Unsupported reward kind' };
  }

  app.post('/api/economy/verify-reward', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = sanitizeAccountId(body.accountId);
    const rewardId = typeof body.rewardId === 'string' ? body.rewardId : '';
    const kind = typeof body.kind === 'string' ? body.kind : '';
    const payload =
      body.payload && typeof body.payload === 'object'
        ? (body.payload as Record<string, unknown>)
        : {};

    if (!accountId) {
      res.status(400).json({ ok: false, error: 'Invalid account identifier' });
      return;
    }

    const ledger = getOrCreateLedger(accountId);
    const result = applyVerifiedReward(ledger, rewardId, kind, payload, false);
    res.json({
      ok: true,
      accepted: result.accepted,
      creditedTokens: result.credited,
      balance: ledger.balance,
    });
  });

  app.post('/api/economy/sync-offline', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = sanitizeAccountId(body.accountId);
    if (!accountId || !Array.isArray(body.rewards)) {
      res.status(400).json({ ok: false, error: 'Invalid offline sync payload' });
      return;
    }

    const ledger = getOrCreateLedger(accountId);
    const processedIds: string[] = [];
    let totalCredited = 0;

    for (const item of body.rewards.slice(0, 40)) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      const rewardId = typeof entry.rewardId === 'string' ? entry.rewardId : '';
      const kind = typeof entry.kind === 'string' ? entry.kind : '';
      const payload =
        entry.payload && typeof entry.payload === 'object'
          ? (entry.payload as Record<string, unknown>)
          : {};
      const outcome = applyVerifiedReward(ledger, rewardId, kind, payload, true);
      if (rewardId) processedIds.push(rewardId);
      totalCredited += outcome.credited;
    }

    res.json({
      ok: true,
      processedIds,
      totalCredited,
      balance: ledger.balance,
    });
  });

  // --- Razorpay Test-Mode Payment Routes (secrets stay strictly server-side) ---
  app.get('/api/payments/config', (_req, res) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    const configured = Boolean(keyId && keySecret);
    res.json({
      ok: true,
      testMode: true,
      mode: configured ? 'razorpay_test' : 'sandbox_simulator',
      keyId: configured ? keyId : null,
      currency: 'INR',
      packs: SERVER_TOKEN_PACKS,
    });
  });

  app.post('/api/payments/create-order', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = sanitizeAccountId(body.accountId);
    const packId = typeof body.packId === 'string' ? body.packId : '';
    const pack = SERVER_TOKEN_PACKS.find((p) => p.id === packId);

    if (!accountId || !pack) {
      res.status(400).json({ ok: false, error: 'Invalid account or token pack.' });
      return;
    }

    getOrCreateLedger(accountId);
    const tokensToCredit = pack.tokens + pack.bonusTokens;
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';

    if (keyId && keySecret) {
      try {
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${basicAuth}`,
          },
          body: JSON.stringify({
            amount: pack.amountPaise,
            currency: 'INR',
            receipt: `rv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            notes: {
              packId: pack.id,
              accountId,
            },
          }),
        });

        if (!rzpRes.ok) {
          const errText = await rzpRes.text();
          console.error('Razorpay order error:', rzpRes.status, errText);
          res.status(502).json({ ok: false, error: 'Razorpay test order creation failed.' });
          return;
        }

        const rzpOrder = (await rzpRes.json()) as { id: string; amount: number; currency: string };
        pendingOrders.set(rzpOrder.id, {
          orderId: rzpOrder.id,
          accountId,
          packId: pack.id,
          amountPaise: pack.amountPaise,
          tokensToCredit,
          mode: 'razorpay_test',
          createdAt: Date.now(),
        });

        res.json({
          ok: true,
          mode: 'razorpay_test',
          keyId,
          orderId: rzpOrder.id,
          amountPaise: pack.amountPaise,
          currency: 'INR',
          pack,
        });
        return;
      } catch (err) {
        console.error('Razorpay fetch failure:', err);
        res.status(502).json({ ok: false, error: 'Unable to reach Razorpay API.' });
        return;
      }
    }

    // Signed Sandbox Test Mode fallback when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured yet
    const orderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
    const sandboxAuth = signSandboxChallenge(orderId, accountId, pack.amountPaise);
    pendingOrders.set(orderId, {
      orderId,
      accountId,
      packId: pack.id,
      amountPaise: pack.amountPaise,
      tokensToCredit,
      mode: 'sandbox_simulator',
      createdAt: Date.now(),
    });

    res.json({
      ok: true,
      mode: 'sandbox_simulator',
      keyId: null,
      orderId,
      amountPaise: pack.amountPaise,
      currency: 'INR',
      sandboxAuth,
      pack,
    });
  });

  app.post('/api/payments/verify', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = sanitizeAccountId(body.accountId);
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const signature = typeof body.signature === 'string' ? body.signature.trim() : '';
    const sandboxAuth = typeof body.sandboxAuth === 'string' ? body.sandboxAuth.trim() : '';

    if (!accountId || !orderId) {
      res.status(400).json({ ok: false, error: 'Missing account or orderId.' });
      return;
    }
    if (verifiedOrderIds.has(orderId)) {
      res.status(409).json({ ok: false, error: 'Order already verified and credited.' });
      return;
    }

    const order = pendingOrders.get(orderId);
    if (!order || order.accountId !== accountId) {
      res.status(404).json({ ok: false, error: 'Order not found for this account.' });
      return;
    }

    if (order.mode === 'razorpay_test') {
      const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
      if (!keySecret || !paymentId || !signature) {
        res.status(400).json({ ok: false, error: 'Missing Razorpay verification fields.' });
        return;
      }
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      if (!timingSafeHexEqual(expected, signature)) {
        res.status(403).json({ ok: false, error: 'Razorpay payment signature verification failed.' });
        return;
      }
    } else {
      const expectedSandbox = signSandboxChallenge(orderId, accountId, order.amountPaise);
      if (!timingSafeHexEqual(expectedSandbox, sandboxAuth)) {
        res.status(403).json({ ok: false, error: 'Sandbox payment challenge verification failed.' });
        return;
      }
    }

    verifiedOrderIds.add(orderId);
    pendingOrders.delete(orderId);

    const ledger = getOrCreateLedger(accountId);
    ledger.balance = Math.min(5000000, ledger.balance + order.tokensToCredit);

    res.json({
      ok: true,
      orderId,
      paymentId: paymentId || `pay_test_${crypto.randomBytes(5).toString('hex')}`,
      packId: order.packId,
      tokensCredited: order.tokensToCredit,
      balance: ledger.balance,
      mode: order.mode,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID();
    const conn: ClientConn = { id: clientId, ws, roomCode: null };
    clients.set(clientId, conn);

    sendJson(ws, { type: 'welcome', clientId });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'create_room') {
        removeClientFromRoom(conn);
        const code = generateRoomCode();
        const isPublic = Boolean(msg.isPublic);
        const isRanked = Boolean(msg.isRanked);
        const totalLaps = Math.round(sanitizeNum(msg.totalLaps, 3, 1, 5));
        const meta = sanitizePlayerMeta(msg.player as Record<string, unknown> | undefined);
        const bracket = isRanked ? getBracketForPi(meta.pi).id : undefined;

        const room: ServerRoom = {
          code,
          isPublic,
          isRanked,
          rankedBracket: bracket,
          status: 'lobby',
          totalLaps,
          countdownValue: 3,
          hostClientId: clientId,
          players: new Map(),
        };
        room.players.set(clientId, createRoomPlayer(clientId, meta, true, 0));
        rooms.set(code, room);
        conn.roomCode = code;
        broadcastRoomState(room);
      } else if (type === 'quick_match' || type === 'ranked_match') {
        removeClientFromRoom(conn);
        const isRanked = type === 'ranked_match';
        const meta = sanitizePlayerMeta(msg.player as Record<string, unknown> | undefined);
        const bracket = getBracketForPi(meta.pi);
        const totalLaps = Math.round(sanitizeNum(msg.totalLaps, 3, 1, 5));

        let target: ServerRoom | undefined;
        for (const r of rooms.values()) {
          if (
            r.isPublic &&
            r.status === 'lobby' &&
            r.players.size < MAX_ROOM_PLAYERS &&
            r.isRanked === isRanked &&
            (!isRanked || r.rankedBracket === bracket.id)
          ) {
            target = r;
            break;
          }
        }

        if (!target) {
          const code = generateRoomCode();
          target = {
            code,
            isPublic: true,
            isRanked,
            rankedBracket: isRanked ? bracket.id : undefined,
            status: 'lobby',
            totalLaps,
            countdownValue: 3,
            hostClientId: clientId,
            players: new Map(),
          };
          target.players.set(clientId, createRoomPlayer(clientId, meta, true, 0));
          rooms.set(code, target);
        } else {
          const slot = target.players.size;
          target.players.set(clientId, createRoomPlayer(clientId, meta, false, slot));
        }

        conn.roomCode = target.code;
        broadcastRoomState(target);
      } else if (type === 'join_room') {
        const code = sanitizeStr(msg.code, '', 8).toUpperCase();
        const target = rooms.get(code);
        if (!target) {
          sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        if (target.players.size >= MAX_ROOM_PLAYERS) {
          sendJson(ws, { type: 'error', message: 'Room is full (8/8 players).' });
          return;
        }
        if (target.status !== 'lobby') {
          sendJson(ws, { type: 'error', message: 'Race already in progress in this room.' });
          return;
        }
        const meta = sanitizePlayerMeta(msg.player as Record<string, unknown> | undefined);
        if (target.isRanked && target.rankedBracket) {
          const b = PI_BRACKETS.find((br) => br.id === target.rankedBracket);
          if (b && (meta.pi < b.minPi || meta.pi > b.maxPi)) {
            sendJson(ws, {
              type: 'error',
              message: `Ranked room requires ${b.id.toUpperCase()} tier car (PI ${b.minPi}-${b.maxPi}).`,
            });
            return;
          }
        }
        removeClientFromRoom(conn);
        target.players.set(
          clientId,
          createRoomPlayer(clientId, meta, false, target.players.size),
        );
        conn.roomCode = target.code;
        broadcastRoomState(target);
      } else if (type === 'leave_room') {
        removeClientFromRoom(conn);
        sendJson(ws, { type: 'room_state', room: null });
      } else if (type === 'toggle_ready') {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : null;
        if (!room || room.status !== 'lobby') return;
        const player = room.players.get(clientId);
        if (!player) return;
        player.ready = !player.ready;
        broadcastRoomState(room);
      } else if (type === 'update_car') {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : null;
        if (!room || room.status !== 'lobby') return;
        const player = room.players.get(clientId);
        if (!player) return;
        const meta = sanitizePlayerMeta(msg.player as Record<string, unknown> | undefined);
        if (room.isRanked && room.rankedBracket) {
          const b = PI_BRACKETS.find((br) => br.id === room.rankedBracket);
          if (b && (meta.pi < b.minPi || meta.pi > b.maxPi)) {
            sendJson(ws, {
              type: 'error',
              message: `Car PI ${meta.pi} exceeds ${b.id.toUpperCase()} ranked bracket (${b.minPi}-${b.maxPi}).`,
            });
            return;
          }
        }
        Object.assign(player, meta);
        broadcastRoomState(room);
      } else if (type === 'start_race') {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : null;
        if (!room || room.hostClientId !== clientId || room.status !== 'lobby') return;

        room.status = 'countdown';
        room.countdownValue = 3;
        for (const p of room.players.values()) {
          p.lap = 1;
          p.raceFinished = false;
          p.finishTimeMs = null;
          p.bestLapMs = null;
          p.totalProgress = -100;
        }
        broadcastRoomState(room);

        if (room.countdownTimer) clearInterval(room.countdownTimer);
        room.countdownTimer = setInterval(() => {
          if (!rooms.has(room.code)) {
            if (room.countdownTimer) clearInterval(room.countdownTimer);
            return;
          }
          if (room.countdownValue > 1) {
            room.countdownValue -= 1;
            broadcastRoomState(room);
          } else {
            room.countdownValue = 0;
            room.status = 'racing';
            if (room.countdownTimer) {
              clearInterval(room.countdownTimer);
              room.countdownTimer = undefined;
            }
            broadcastRoomState(room);
          }
        }, 1000);
      } else if (type === 'return_to_lobby') {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : null;
        if (!room || room.hostClientId !== clientId) return;
        if (room.countdownTimer) {
          clearInterval(room.countdownTimer);
          room.countdownTimer = undefined;
        }
        room.status = 'lobby';
        room.countdownValue = 3;
        for (const p of room.players.values()) {
          p.ready = p.isHost;
          p.raceFinished = false;
          p.finishTimeMs = null;
        }
        broadcastRoomState(room);
      } else if (type === 'telemetry') {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : null;
        if (!room) return;
        const p = room.players.get(clientId);
        if (!p) return;

        p.x = sanitizeNum(msg.x, p.x, -5000, 5000);
        p.y = sanitizeNum(msg.y, p.y, -500, 500);
        p.z = sanitizeNum(msg.z, p.z, -5000, 5000);
        p.heading = sanitizeNum(msg.heading, p.heading, -100, 100);
        p.speedKmh = Math.round(sanitizeNum(msg.speedKmh, 0, 0, 450));
        p.gear = Math.round(sanitizeNum(msg.gear, 1, -1, 6));
        p.isDrifting = Boolean(msg.isDrifting);
        p.isNitroActive = Boolean(msg.isNitroActive);
        p.lap = Math.round(sanitizeNum(msg.lap, 1, 1, 20));
        p.totalProgress = sanitizeNum(msg.totalProgress, 0, -5000, 500000);
        p.bestLapMs =
          typeof msg.bestLapMs === 'number' && Number.isFinite(msg.bestLapMs)
            ? Math.round(sanitizeNum(msg.bestLapMs, 0, 1000, 9999999))
            : null;
        p.raceFinished = Boolean(msg.raceFinished);
        p.finishTimeMs =
          typeof msg.finishTimeMs === 'number' && Number.isFinite(msg.finishTimeMs)
            ? Math.round(sanitizeNum(msg.finishTimeMs, 0, 1000, 9999999))
            : null;

        const allFinished =
          room.players.size > 0 && Array.from(room.players.values()).every((pl) => pl.raceFinished);
        if (allFinished && room.status === 'racing') {
          room.status = 'finished';
          broadcastRoomState(room);
        }
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(conn);
      clients.delete(clientId);
    });
  });

  // 20 Hz state sync for active multiplayer races
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.status === 'countdown' || room.status === 'racing') {
        const players = Array.from(room.players.values()).map((p) => ({
          clientId: p.clientId,
          x: p.x,
          y: p.y,
          z: p.z,
          heading: p.heading,
          speedKmh: p.speedKmh,
          gear: p.gear,
          isDrifting: p.isDrifting,
          isNitroActive: p.isNitroActive,
          lap: p.lap,
          totalProgress: p.totalProgress,
          bestLapMs: p.bestLapMs,
          raceFinished: p.raceFinished,
          finishTimeMs: p.finishTimeMs,
        }));
        const msg = { type: 'players_sync', players };
        for (const p of room.players.values()) {
          const conn = clients.get(p.clientId);
          if (conn) sendJson(conn.ws, msg);
        }
      }
    }
  }, 50);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: ['.run.app'],
        ws: {
          server,
          path: '/vite-hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Redline Valley server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
