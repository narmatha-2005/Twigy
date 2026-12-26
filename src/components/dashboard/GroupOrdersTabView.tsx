import { useMemo, useState, type FormEvent } from 'react';
import { Loader2, Plus, Share2, Users } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { ALL_CITIES, CityName, GroupOrderPublic, Restaurant, UserProfile } from '../../types';
import { GroupOrderRoomView } from '../group/GroupOrderRoomView';

interface GroupOrdersTabViewProps {
  user: UserProfile;
  restaurants: Restaurant[];
  onMergedToCart: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface ActiveHostSession {
  groupId: string;
  shareToken: string;
  hostParticipantId: string;
  hostParticipantToken: string;
}

export function GroupOrdersTabView({
  user,
  restaurants,
  onMergedToCart,
  onToast,
}: GroupOrdersTabViewProps) {
  const [city, setCity] = useState<CityName>(user.city);
  const [title, setTitle] = useState('');
  const [restaurantId, setRestaurantId] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeSession, setActiveSession] = useState<ActiveHostSession | null>(null);

  const openCityRests = useMemo(
    () =>
      restaurants
        .filter((r) => r.city === city && r.isOpen)
        .sort((a, b) => b.rating - a.rating),
    [restaurants, city]
  );

  const selectedRestId =
    restaurantId && openCityRests.some((r) => r.id === restaurantId)
      ? restaurantId
      : openCityRests[0]?.id ?? '';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRestId || creating) return;
    setCreating(true);
    try {
      const res = await apiRequest<{
        group: GroupOrderPublic;
        shareToken: string;
        hostParticipantId: string;
        hostParticipantToken: string;
      }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: selectedRestId,
          title: title.trim() || undefined,
        }),
      });
      setActiveSession({
        groupId: res.group.groupId,
        shareToken: res.shareToken,
        hostParticipantId: res.hostParticipantId,
        hostParticipantToken: res.hostParticipantToken,
      });
      setTitle('');
      onToast('success', `Group order ${res.group.groupId} created! Share the link with friends.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to start group order.');
    } finally {
      setCreating(false);
    }
  };

  if (activeSession) {
    return (
      <GroupOrderRoomView
        groupId={activeSession.groupId}
        shareToken={activeSession.shareToken}
        isHost
        initialParticipantId={activeSession.hostParticipantId}
        initialParticipantToken={activeSession.hostParticipantToken}
        onBack={() => setActiveSession(null)}
        onMergedToCart={onMergedToCart}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="rounded-2xl bg-[#161922] border border-white/[0.08] p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#5271ff]/15 border border-[#5271ff]/35 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-[#7c94ff]" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Start a Group Order</h2>
            <p className="text-sm text-white/60 mt-1">
              Create a live shared link so friends can join without signing in, pick dishes from the same restaurant, and watch everyone&apos;s items sync in real time.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="grp-title" className="block text-xs font-semibold text-white/80">
              Group Order Name (optional)
            </label>
            <input
              id="grp-title"
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`${user.fullName.split(' ')[0]}'s Friday Lunch`}
              className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3.5 text-sm text-white outline-none focus-visible:border-[#5271ff]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-3">
            <div className="space-y-1.5">
              <label htmlFor="grp-city" className="block text-xs font-semibold text-white/80">
                City
              </label>
              <select
                id="grp-city"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value as CityName);
                  setRestaurantId('');
                }}
                className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3 text-sm text-white outline-none focus-visible:border-[#5271ff]"
              >
                {ALL_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="grp-rest" className="block text-xs font-semibold text-white/80">
                Open Restaurant
              </label>
              <select
                id="grp-rest"
                value={selectedRestId}
                onChange={(e) => setRestaurantId(e.target.value)}
                className="w-full rounded-xl bg-[#0f1117] border border-white/10 py-2.5 px-3 text-sm text-white outline-none focus-visible:border-[#5271ff]"
              >
                {openCityRests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.cuisine} · {r.rating}★)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !selectedRestId}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#5271ff] hover:bg-[#4160eb] py-3 px-5 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Create Group Order &amp; Get Share Link</span>
          </button>
        </form>

        <div className="pt-3 border-t border-white/[0.06] flex items-start gap-2 text-xs text-white/50">
          <Share2 className="w-4 h-4 text-[#7c94ff] shrink-0 mt-0.5" />
          <span>
            Each friend can add or edit only their own items. When everyone is done, merge the room into your cart and check out safely with explicit YES confirmation.
          </span>
        </div>
      </div>
    </div>
  );
}
