import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  CreditCard,
  ShieldCheck,
  Sparkles,
  Target,
  Wrench,
  Car,
  Home,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { DAILY_MISSIONS, TOKEN_PACKS } from '../data/phase5StoreContent';
import { GarageTab, TokenPack } from '../types/game';
import { getEconomyAccountId } from '../utils/offlineEconomySync';
import { normalizeMissions } from '../utils/saveStorage';

interface StorePanelProps {
  onNavigateTab: (tab: GarageTab) => void;
}

interface PaymentConfigResponse {
  mode: 'razorpay_test' | 'sandbox_simulator';
  keyId: string | null;
  testMode: boolean;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function StorePanel({ onNavigateTab }: StorePanelProps) {
  const {
    save,
    authUser,
    pendingSyncCount,
    claimDailyMission,
    creditVerifiedPurchase,
  } = useGameStore();

  const [payConfig, setPayConfig] = useState<PaymentConfigResponse>({
    mode: 'sandbox_simulator',
    keyId: null,
    testMode: true,
  });
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [busyMissionId, setBusyMissionId] = useState<string | null>(null);
  const [storeNotice, setStoreNotice] = useState<{
    kind: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const missions = normalizeMissions(save.missions);
  const accountId = getEconomyAccountId(authUser?.uid);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: PaymentConfigResponse | null) => {
        if (active && json) {
          setPayConfig({
            mode: json.mode || 'sandbox_simulator',
            keyId: json.keyId || null,
            testMode: Boolean(json.testMode),
          });
        }
      })
      .catch(() => {
        // Offline fallback keeps store view informational
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBuyPack = async (pack: TokenPack) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStoreNotice({
        kind: 'error',
        text: 'Token pack purchases require an internet connection for server verification.',
      });
      return;
    }

    setBusyPackId(pack.id);
    setStoreNotice(null);

    try {
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, packId: pack.id }),
      });

      const orderJson = (await orderRes.json()) as {
        ok: boolean;
        mode?: 'razorpay_test' | 'sandbox_simulator';
        keyId?: string | null;
        orderId?: string;
        amountPaise?: number;
        sandboxAuth?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderJson.ok || !orderJson.orderId) {
        setStoreNotice({
          kind: 'error',
          text: orderJson.error || 'Could not initialize payment order.',
        });
        setBusyPackId(null);
        return;
      }

      if (orderJson.mode === 'razorpay_test' && orderJson.keyId) {
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded || !window.Razorpay) {
          setStoreNotice({
            kind: 'error',
            text: 'Could not load Razorpay Checkout script.',
          });
          setBusyPackId(null);
          return;
        }

        const rzp = new window.Razorpay({
          key: orderJson.keyId,
          amount: orderJson.amountPaise,
          currency: 'INR',
          name: 'Redline Valley',
          description: `${pack.name} (${(pack.tokens + pack.bonusTokens).toLocaleString()} CR)`,
          order_id: orderJson.orderId,
          prefill: {
            name: authUser?.displayName || 'Redline Driver',
            email: authUser?.email || 'driver@redlinevalley.local',
          },
          theme: { color: '#FF3B30' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verifyRes = await fetch('/api/payments/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  accountId,
                  orderId: response.razorpay_order_id,
                  paymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                }),
              });
              const verifyJson = (await verifyRes.json()) as {
                ok: boolean;
                orderId?: string;
                paymentId?: string;
                packId?: string;
                tokensCredited?: number;
                balance?: number;
                error?: string;
              };
              if (!verifyRes.ok || !verifyJson.ok) {
                setStoreNotice({
                  kind: 'error',
                  text: verifyJson.error || 'Payment signature verification failed.',
                });
              } else {
                creditVerifiedPurchase(
                  {
                    orderId: verifyJson.orderId || orderJson.orderId!,
                    paymentId: verifyJson.paymentId || response.razorpay_payment_id,
                    packId: pack.id,
                    tokensCredited: verifyJson.tokensCredited || pack.tokens + pack.bonusTokens,
                    mode: 'razorpay_test',
                    createdAt: Date.now(),
                  },
                  verifyJson.balance,
                );
                setStoreNotice({
                  kind: 'success',
                  text: `Verified Razorpay Test payment: +${(verifyJson.tokensCredited || 0).toLocaleString()} CR credited.`,
                });
              }
            } finally {
              setBusyPackId(null);
            }
          },
          modal: {
            ondismiss: () => setBusyPackId(null),
          },
        });
        rzp.open();
        return;
      }

      // Signed Server Sandbox Test Mode when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are unset
      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          orderId: orderJson.orderId,
          sandboxAuth: orderJson.sandboxAuth,
        }),
      });
      const verifyJson = (await verifyRes.json()) as {
        ok: boolean;
        orderId?: string;
        paymentId?: string;
        tokensCredited?: number;
        balance?: number;
        error?: string;
      };

      if (!verifyRes.ok || !verifyJson.ok) {
        setStoreNotice({
          kind: 'error',
          text: verifyJson.error || 'Sandbox order verification failed.',
        });
      } else {
        creditVerifiedPurchase(
          {
            orderId: verifyJson.orderId || orderJson.orderId,
            paymentId: verifyJson.paymentId || 'pay_sandbox_test',
            packId: pack.id,
            tokensCredited: verifyJson.tokensCredited || pack.tokens + pack.bonusTokens,
            mode: 'sandbox_simulator',
            createdAt: Date.now(),
          },
          verifyJson.balance,
        );
        setStoreNotice({
          kind: 'success',
          text: `Test Mode Sandbox verified: +${(verifyJson.tokensCredited || 0).toLocaleString()} CR added (Order ${orderJson.orderId}).`,
        });
      }
    } catch {
      setStoreNotice({
        kind: 'error',
        text: 'Network error while verifying token purchase.',
      });
    } finally {
      if (payConfig.mode !== 'razorpay_test') {
        setBusyPackId(null);
      }
    }
  };

  const handleClaimMission = async (missionId: string) => {
    setBusyMissionId(missionId);
    try {
      const ok = await claimDailyMission(missionId);
      if (ok) {
        const m = DAILY_MISSIONS.find((d) => d.id === missionId);
        setStoreNotice({
          kind: 'success',
          text: `Mission complete! +${m?.rewardTokens ?? 0} CR credited.`,
        });
      }
    } finally {
      setBusyMissionId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400" />
            <span>Missions &amp; Token Store</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Earn tokens on track or purchase optional packs in Razorpay Test Mode.
          </p>
        </div>
        {pendingSyncCount > 0 && (
          <span className="text-[11px] font-mono-tabular text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2 py-1 rounded">
            {pendingSyncCount} queued
          </span>
        )}
      </div>

      {storeNotice && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            storeNotice.kind === 'success'
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : storeNotice.kind === 'error'
                ? 'bg-red-500/15 border-red-400/40 text-red-200'
                : 'bg-[#141A24] border-white/15 text-slate-200'
          }`}
        >
          {storeNotice.text}
        </div>
      )}

      {/* Daily Missions */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[#FF3B30]" />
            <span>Daily Missions ({missions.dayKey})</span>
          </span>
          <span className="text-slate-400 font-mono-tabular">
            {missions.claimedIds.length}/{DAILY_MISSIONS.length} Claimed
          </span>
        </div>

        <div className="space-y-2">
          {DAILY_MISSIONS.map((m) => {
            const currentVal =
              m.metric === 'races'
                ? missions.racesToday
                : m.metric === 'wins'
                  ? missions.winsToday
                  : m.metric === 'drift'
                    ? missions.driftTodayM
                    : m.metric === 'tokens_found'
                      ? missions.tokensFoundToday
                      : missions.sub90LapToday
                        ? 1
                        : 0;
            const claimed = missions.claimedIds.includes(m.id);
            const complete = currentVal >= m.target;
            const pct = Math.min(100, Math.round((currentVal / m.target) * 100));

            return (
              <div
                key={m.id}
                className="p-3 rounded-lg bg-[#121721] border border-white/8 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">{m.title}</div>
                    <div className="text-[11px] text-slate-400">{m.description}</div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-amber-400 shrink-0">
                    +{m.rewardTokens} CR
                  </span>
                </div>

                <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
                  <div
                    className={`h-full ${claimed ? 'bg-emerald-500' : 'bg-[#FF3B30]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-tabular text-slate-400">
                    {Math.min(currentVal, m.target)} / {m.target}
                    {m.metric === 'drift' ? ' m' : ''}
                  </span>
                  {claimed ? (
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Claimed</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!complete || busyMissionId === m.id}
                      onClick={() => void handleClaimMission(m.id)}
                      className="px-2.5 py-1 rounded bg-[#FF3B30] hover:bg-[#E02E24] disabled:bg-white/10 disabled:text-slate-500 text-white font-semibold cursor-pointer"
                    >
                      {busyMissionId === m.id
                        ? 'Verifying...'
                        : complete
                          ? 'Claim Reward'
                          : 'In Progress'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-white/10" />

      {/* Razorpay Test Mode Token Packs */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-amber-400" />
            <span>Token Packs (Razorpay Test Mode)</span>
          </div>
          <span className="text-[11px] text-slate-400">
            {payConfig.mode === 'razorpay_test' ? 'Razorpay Live Test Key' : 'Signed Test Sandbox'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {TOKEN_PACKS.map((pack) => {
            const total = pack.tokens + pack.bonusTokens;
            const busy = busyPackId === pack.id;
            return (
              <div
                key={pack.id}
                className={`p-3 rounded-lg border flex flex-col justify-between gap-2.5 ${
                  pack.featured
                    ? 'bg-[#191E2A] border-[#FF3B30]/60'
                    : 'bg-[#121721] border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-bold text-sm text-white">
                      {pack.name}
                    </span>
                    {pack.featured && (
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{pack.subtitle}</div>
                  <div className="font-mono-tabular text-base font-bold text-amber-400 mt-2">
                    {total.toLocaleString()} CR
                  </div>
                  <div className="text-[11px] text-emerald-400">
                    Includes +{pack.bonusTokens.toLocaleString()} bonus CR
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyPackId !== null}
                  onClick={() => void handleBuyPack(pack)}
                  className="w-full py-2 px-3 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  {busy ? 'Processing...' : `Test Buy ₹${pack.priceInr}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Fair-Play Economy Policy */}
        <div className="p-3 rounded-lg bg-[#10151E] border border-white/8 text-[11px] text-slate-400 space-y-1">
          <div className="text-slate-200 font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Fair-Play &amp; Server-Verified Economy</span>
          </div>
          <p className="leading-relaxed">
            Tokens unlock cars, upgrades, liveries, and house furniture only. No loot boxes, no transfers, no betting, and no cash-outs. Ranked online races match strictly by car PI tier.
          </p>
        </div>
      </div>

      {/* Quick Spend Links */}
      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
        <button
          type="button"
          onClick={() => onNavigateTab('cars')}
          className="py-2 px-2 rounded-lg bg-[#161C26] hover:bg-[#1E2634] border border-white/10 text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Car className="w-3.5 h-3.5 text-[#FF3B30]" />
          <span>Cars</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('upgrades')}
          className="py-2 px-2 rounded-lg bg-[#161C26] hover:bg-[#1E2634] border border-white/10 text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Wrench className="w-3.5 h-3.5 text-amber-400" />
          <span>Upgrades</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('customise')}
          className="py-2 px-2 rounded-lg bg-[#161C26] hover:bg-[#1E2634] border border-white/10 text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Home className="w-3.5 h-3.5 text-sky-400" />
          <span>Paint &amp; Kit</span>
        </button>
      </div>
    </div>
  );
}
