import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Unlock,
  Users,
} from 'lucide-react';
import { TwiggyLogo } from '../auth/TwiggyLogo';
import { apiRequest, subscribeGroupStream } from '../../services/api';
import { AllergenKey, GroupOrderPublic, VegType } from '../../types';

interface GroupMenuDish {
  menuItemId: string;
  name: string;
  category: string;
  priceInr: number;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  spiceLabel: string;
  allergens: AllergenKey[];
  prepTimeMins: number;
  rating: number;
}

interface GroupOrderRoomViewProps {
  groupId: string;
  shareToken: string;
  isHost?: boolean;
  initialParticipantId?: string;
  initialParticipantToken?: string;
  onBack?: () => void;
  onMergedToCart?: () => void;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function GroupOrderRoomView({
  groupId,
  shareToken,
  isHost = false,
  initialParticipantId,
  initialParticipantToken,
  onBack,
  onMergedToCart,
  onToast,
}: GroupOrderRoomViewProps) {
  const storageKey = `twiggy_grp_${groupId}`;
  const [group, setGroup] = useState<GroupOrderPublic | null>(null);
  const [menu, setMenu] = useState<GroupMenuDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseLive, setSseLive] = useState(false);

  const [participantId, setParticipantId] = useState<string | null>(() => {
    if (initialParticipantId) return initialParticipantId;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as { id?: string } | null;
      return saved?.id ?? null;
    } catch {
      return null;
    }
  });
  const [participantToken, setParticipantToken] = useState<string | null>(() => {
    if (initialParticipantToken) return initialParticipantToken;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as { token?: string } | null;
      return saved?.token ?? null;
    } catch {
      return null;
    }
  });

  const [joinName, setJoinName] = useState('');
  const [joining, setJoining] = useState(false);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [lastEventNote, setLastEventNote] = useState<string | null>(null);

  // Initial fetch of group + menu
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/groups/${encodeURIComponent(groupId)}?token=${encodeURIComponent(shareToken)}`,
          { headers: { 'x-group-token': shareToken } }
        );
        const data = (await res.json()) as { group?: GroupOrderPublic; menu?: GroupMenuDish[]; error?: string };
        if (!res.ok || !data.group) {
          throw new Error(data.error || 'Could not load group order.');
        }
        if (active) {
          setGroup(data.group);
          setMenu(data.menu ?? []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to open group order.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [groupId, shareToken]);

  // Real-time SSE sync for all participants
  useEffect(() => {
    const unsub = subscribeGroupStream(groupId, shareToken, {
      onConnectionChange: setSseLive,
      onSnapshot: (snap) => setGroup(snap as GroupOrderPublic),
      onUpdate: ({ group: next, reason, actorName }) => {
        setGroup(next as GroupOrderPublic);
        const note =
          reason === 'participant_joined'
            ? `${actorName || 'A friend'} joined the group order`
            : reason === 'item_updated'
            ? `${actorName || 'Someone'} updated items`
            : reason === 'status_changed'
            ? `Group order status updated`
            : null;
        if (note) {
          setLastEventNote(note);
          setTimeout(() => setLastEventNote((cur) => (cur === note ? null : cur)), 3500);
        }
      },
    });
    return () => unsub();
  }, [groupId, shareToken]);

  const myParticipant = useMemo(
    () => group?.participants.find((p) => p.participantId === participantId) ?? null,
    [group, participantId]
  );

  const myItemQty = (menuItemId: string) =>
    myParticipant?.items.find((i) => i.menuItemId === menuItemId)?.quantity ?? 0;

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return menu;
    return menu.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.vegType.toLowerCase().includes(q)
    );
  }, [menu, search]);

  const shareUrl = `${window.location.origin}/?group=${encodeURIComponent(groupId)}&token=${encodeURIComponent(shareToken)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onToast?.('success', 'Shared group order link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.('error', 'Could not copy automatically. Copy the URL shown below.');
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const clean = joinName.trim();
    if (!clean || joining) return;
    setJoining(true);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-group-token': shareToken,
        },
        body: JSON.stringify({ displayName: clean, shareToken }),
      });
      const data = (await res.json()) as {
        participant?: { participantId: string };
        participantToken?: string;
        group?: GroupOrderPublic;
        error?: string;
      };
      if (!res.ok || !data.participant || !data.participantToken) {
        throw new Error(data.error || 'Could not join group order.');
      }
      setParticipantId(data.participant.participantId);
      setParticipantToken(data.participantToken);
      if (data.group) setGroup(data.group);
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ id: data.participant.participantId, token: data.participantToken })
        );
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join.');
    } finally {
      setJoining(false);
    }
  };

  const handleUpdateQty = async (menuItemId: string, nextQty: number) => {
    if (!participantId || !participantToken || !group) return;
    setBusyItem(menuItemId);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-group-token': shareToken,
        },
        body: JSON.stringify({
          shareToken,
          participantId,
          participantToken,
          menuItemId,
          quantity: Math.max(0, nextQty),
        }),
      });
      const data = (await res.json()) as { group?: GroupOrderPublic; error?: string };
      if (!res.ok || !data.group) {
        throw new Error(data.error || 'Could not update item.');
      }
      setGroup(data.group);
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Could not update item.');
    } finally {
      setBusyItem(null);
    }
  };

  const handleToggleLock = async () => {
    if (!group || !isHost) return;
    setActionBusy(true);
    try {
      const next = group.status === 'open' ? 'locked' : 'open';
      const res = await apiRequest<{ group: GroupOrderPublic }>(
        `/api/groups/${encodeURIComponent(groupId)}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ status: next }),
        }
      );
      setGroup(res.group);
      onToast?.('success', next === 'locked' ? 'Group order locked for checkout.' : 'Group order reopened.');
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Could not change group status.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleMergeToCart = async () => {
    if (!group || !isHost) return;
    setActionBusy(true);
    try {
      const res = await apiRequest<{ mergedCount: number; blocked: string[]; group: GroupOrderPublic }>(
        `/api/groups/${encodeURIComponent(groupId)}/merge-to-cart`,
        { method: 'POST' }
      );
      setGroup(res.group);
      if (res.blocked.length > 0) {
        onToast?.(
          'error',
          `Merged ${res.mergedCount} safe dish(es). Skipped ${res.blocked.length} due to your safety filters.`
        );
      } else {
        onToast?.('success', `Merged ${res.mergedCount} group dish(es) into your cart for checkout!`);
      }
      onMergedToCart?.();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Could not merge group items.');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[320px] flex flex-col items-center justify-center gap-3 text-white/60">
        <Loader2 className="w-7 h-7 animate-spin text-[#f96c06]" />
        <p className="text-sm">Loading shared group order...</p>
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-[#161922] border border-rose-500/35 p-8 text-center space-y-4">
        <p className="font-display text-lg font-bold text-white">Unable to open Group Order</p>
        <p className="text-sm text-rose-200">{error || 'Group order link is invalid or expired.'}</p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-[#f96c06] text-white text-sm font-bold cursor-pointer"
          >
            Back to Dashboard
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Guest header bar when opened directly via shared URL */}
      {!isHost && (
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/[0.08]">
          <TwiggyLogo variant="dark" compact />
          <span className="inline-flex items-center gap-1.5 text-xs text-white/65">
            <span className={`w-2 h-2 rounded-full ${sseLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
            {sseLive ? 'Live Group Sync' : 'Connecting...'}
          </span>
        </div>
      )}

      {/* Room Top Banner */}
      <div className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-xs text-white/55 hover:text-white mb-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Group Orders
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">{group.title}</h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${
                group.status === 'open'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-200 border border-amber-400/30'
              }`}
            >
              {group.status}
            </span>
          </div>
          <p className="text-sm text-white/65">
            {group.restaurantName} · {group.city} · Hosted by <span className="text-white">{group.hostName}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-white/55">
            <span className="font-mono text-[#ff9b42]">{group.groupId}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${sseLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
              {sseLive ? 'SSE Live' : 'Syncing'}
            </span>
            {lastEventNote && (
              <>
                <span>·</span>
                <span className="text-emerald-300 font-medium">{lastEventNote}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#5271ff] hover:bg-[#4160eb] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Copy Share Link'}</span>
          </button>
          {isHost && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleToggleLock}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              {group.status === 'open' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{group.status === 'open' ? 'Lock' : 'Unlock'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Shareable URL display */}
      <div className="rounded-xl bg-[#0f1117] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2 text-xs">
        <span className="text-white/45 shrink-0">Invite link:</span>
        <input
          type="text"
          readOnly
          value={shareUrl}
          onFocus={(e) => e.currentTarget.select()}
          className="flex-1 bg-transparent font-mono text-[#9cb0ff] outline-none min-w-0"
        />
      </div>

      {/* Join form for friends opening the link for the first time */}
      {!myParticipant && (
        <form
          onSubmit={handleJoin}
          className="rounded-2xl bg-[#1a1e29] border border-[#5271ff]/45 p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="flex-1">
            <h3 className="font-display text-base font-bold text-white">Join this Group Order</h3>
            <p className="text-xs text-white/60 mt-0.5">
              No account needed. Enter your name to pick items from {group.restaurantName}.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              maxLength={32}
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              placeholder="Your name"
              className="rounded-xl bg-[#0f1117] border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus-visible:border-[#5271ff]"
            />
            <button
              type="submit"
              disabled={joining || !joinName.trim() || group.status !== 'open'}
              className="rounded-xl bg-[#f96c06] hover:bg-[#e25d00] px-5 py-2.5 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {joining ? 'Joining...' : 'Join'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Menu Browser + Live Group Cart */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        {/* Restaurant Menu */}
        <section className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-lg font-bold text-white">
              Menu · {group.restaurantName}
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="w-full rounded-xl bg-[#0f1117] border border-white/10 pl-9 pr-3 py-2 text-xs text-white outline-none focus-visible:border-[#f96c06]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto nocturne-scroll pr-1">
            {filteredMenu.map((dish) => {
              const qty = myItemQty(dish.menuItemId);
              const disabled = !myParticipant || group.status !== 'open' || busyItem === dish.menuItemId;
              return (
                <div
                  key={dish.menuItemId}
                  className="rounded-xl bg-[#0f1117] border border-white/[0.07] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold text-white truncate">{dish.name}</p>
                    <p className="text-[11px] text-white/55">
                      ₹{dish.priceInr} · {dish.vegType.toUpperCase()} · {dish.spiceLabel}
                    </p>
                    {dish.allergens.length > 0 && (
                      <p className="text-[10px] text-amber-300/80 truncate">
                        Contains: {dish.allergens.join(', ')}
                      </p>
                    )}
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleUpdateQty(dish.menuItemId, 1)}
                      className="px-3 py-1.5 rounded-lg bg-[#f96c06] hover:bg-[#e25d00] text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                    >
                      Add
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161922] px-1 py-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleUpdateQty(dish.menuItemId, qty - 1)}
                        aria-label={`Remove one ${dish.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10 cursor-pointer disabled:opacity-40"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-xs font-bold text-white w-4 text-center tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleUpdateQty(dish.menuItemId, qty + 1)}
                        aria-label={`Add one more ${dish.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center bg-[#f96c06] text-white cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Shared Group Cart */}
        <aside className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 flex flex-col gap-4 self-start">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#5271ff]" />
              Group Cart ({group.participants.length})
            </h3>
            <span className="text-xs text-white/55 tabular-nums">{group.totalItemCount} item(s)</span>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto nocturne-scroll pr-1">
            {group.participants.map((p) => (
              <div
                key={p.participantId}
                className="rounded-xl bg-[#0f1117] border border-white/[0.07] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="text-xs font-bold text-white truncate">
                      {p.displayName}
                      {p.isHost ? ' (Host)' : ''}
                      {p.participantId === participantId ? ' · You' : ''}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#ff9b42] tabular-nums">
                    ₹{p.subtotalInr}
                  </span>
                </div>
                {p.items.length === 0 ? (
                  <p className="text-[11px] text-white/40">Choosing items...</p>
                ) : (
                  <div className="space-y-1 text-[11px] text-white/75 tabular-nums">
                    {p.items.map((item) => (
                      <div key={item.menuItemId} className="flex justify-between gap-2">
                        <span className="truncate">{item.quantity}x {item.name}</span>
                        <span>₹{item.priceInr * item.quantity}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bill Breakdown */}
          <div className="rounded-xl bg-[#0f1117] border border-white/[0.08] p-3.5 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-white/65">
              <span>Group Subtotal</span>
              <span>₹{group.subtotalInr}</span>
            </div>
            <div className="flex justify-between text-white/65">
              <span>Est. Delivery</span>
              <span>₹{group.estimatedDeliveryInr}</span>
            </div>
            <div className="flex justify-between text-white/65">
              <span>Est. GST (5%)</span>
              <span>₹{group.estimatedTaxInr}</span>
            </div>
            <div className="pt-2 border-t border-white/10 flex justify-between text-sm font-bold text-white">
              <span>Group Total</span>
              <span className="text-[#ff9b42]">₹{group.totalInr}</span>
            </div>
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={actionBusy || group.totalItemCount === 0}
              onClick={handleMergeToCart}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-45"
            >
              {actionBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
              <span>Merge to Cart &amp; Checkout</span>
            </button>
          ) : (
            <p className="text-[11px] text-white/50 text-center">
              Your items sync live to {group.hostName}, who will review and place the final order.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
