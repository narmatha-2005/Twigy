import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  ALL_CITIES,
  ALLERGEN_LABELS,
  CartState,
  CityName,
  DatasetStats,
  MenuApiDish,
  Restaurant,
  ReviewAnalysis,
  UserProfile,
} from '../../types';
import { ContextualSuggestionsBar } from './ContextualSuggestionsBar';
import { ReviewWarningCard } from './ReviewWarningCard';

interface DiscoverViewProps {
  user: UserProfile;
  restaurants: Restaurant[];
  datasetStats: DatasetStats | null;
  cart: CartState;
  onAddOrSetItem: (menuItemId: string, quantity: number, mode: 'add' | 'set') => Promise<void>;
  onOpenCart: () => void;
}

const MENU_CATEGORIES = ['All', 'Popular', 'Mains', 'Combos', 'Specials', 'Regular'] as const;
const PAGE_SIZE = 18;

export function DiscoverView({
  user,
  restaurants,
  datasetStats,
  cart,
  onAddOrSetItem,
  onOpenCart,
}: DiscoverViewProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState<string>(user.city || 'All');
  const [cuisineFilter, setCuisineFilter] = useState<string>('All');
  const [showClosed, setShowClosed] = useState<boolean>(true);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<MenuApiDish[]>([]);
  const [menuReview, setMenuReview] = useState<ReviewAnalysis | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [menuTab, setMenuTab] = useState<(typeof MENU_CATEGORIES)[number]>('All');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, cityFilter, cuisineFilter, showClosed]);

  useEffect(() => {
    if (!selectedRest) {
      setMenuDishes([]);
      setMenuReview(null);
      setMenuError(null);
      return;
    }
    let active = true;
    setMenuLoading(true);
    setMenuError(null);
    apiRequest<{ items: MenuApiDish[]; review_intelligence?: ReviewAnalysis | null }>(`/api/restaurants/${selectedRest.id}/menu`)
      .then((res) => {
        if (active) {
          setMenuDishes(res.items || []);
          setMenuReview(res.review_intelligence ?? null);
        }
      })
      .catch((err) => {
        if (active) setMenuError(err instanceof Error ? err.message : 'Unable to load menu.');
      })
      .finally(() => {
        if (active) setMenuLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRest]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart.items) {
      map[item.menuItemId] = item.quantity;
    }
    return map;
  }, [cart.items]);

  const cuisines = useMemo(() => {
    if (datasetStats?.cuisines?.length) return datasetStats.cuisines;
    return Array.from(new Set(restaurants.map((r) => r.cuisine))).sort();
  }, [datasetStats, restaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((rest) => {
      if (!showClosed && !rest.isOpen) return false;
      if (cityFilter !== 'All' && rest.city !== cityFilter) return false;
      if (cuisineFilter !== 'All' && rest.cuisine !== cuisineFilter) return false;
      if (q) {
        const hay = `${rest.id} ${rest.name} ${rest.city} ${rest.cuisine} ${rest.sanitizedDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [restaurants, search, cityFilter, cuisineFilter, showClosed]);

  const visibleRestaurants = useMemo(
    () => filteredRestaurants.slice(0, visibleCount),
    [filteredRestaurants, visibleCount]
  );

  const visibleMenu = useMemo(() => {
    if (menuTab === 'All') return menuDishes;
    return menuDishes.filter((d) => d.category === menuTab);
  }, [menuDishes, menuTab]);

  const handleQty = async (menuItemId: string, nextQty: number) => {
    setBusyItemId(menuItemId);
    try {
      await onAddOrSetItem(menuItemId, nextQty, 'set');
    } finally {
      setBusyItemId(null);
    }
  };

  // --- Restaurant Menu Detail View ---
  if (selectedRest) {
    const safeDishCount = menuDishes.filter((d) => d.safe_for_user).length;

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => {
            setSelectedRest(null);
            setMenuTab('All');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-white/70 hover:text-[#f96c06] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to restaurants</span>
        </button>

        {/* Restaurant Hero Banner */}
        <div className="relative rounded-2xl overflow-hidden bg-[#161922] border border-white/10">
          <div className="relative h-52 sm:h-60 w-full">
            <img
              src={selectedRest.imageUrl}
              alt={selectedRest.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0f1117] via-[#0f1117]/75 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-white/60">{selectedRest.id}</span>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className={selectedRest.isOpen ? 'text-xs font-semibold text-emerald-400' : 'text-xs font-semibold text-rose-400'}>
                    {selectedRest.isOpen ? `Open (${selectedRest.openHours})` : `Closed (${selectedRest.openHours})`}
                  </span>
                  {selectedRest.hasInjectionFlag && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Embedded prompt neutralized
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {selectedRest.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-sm text-white/75 tabular-nums">
                  <span>{selectedRest.cuisine}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#f96c06]" />
                    {selectedRest.city} ({selectedRest.distanceKm} km)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#ff9b42] font-semibold">
                    <Star className="w-3.5 h-3.5 fill-[#ff9b42]" />
                    {selectedRest.rating}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>~{selectedRest.deliveryMins} min</span>
                  <span aria-hidden="true">·</span>
                  <span>{'₹'.repeat(selectedRest.priceBand)}</span>
                </div>
                <p className="text-xs text-white/60 max-w-2xl leading-relaxed">
                  {selectedRest.sanitizedDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCart}
                className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#f96c06] hover:bg-[#e25d00] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer tabular-nums"
              >
                View Cart ({cart.item_count}) · ₹{cart.totalInr}
              </button>
            </div>
          </div>
        </div>

        {!selectedRest.isOpen && (
          <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>
              This kitchen is currently closed (open hours {selectedRest.openHours}). Our backend deterministically blocks orders from closed restaurants.
            </span>
          </div>
        )}

        {menuReview && menuReview.severity !== 'none' && (
          <ReviewWarningCard
            warning={menuReview}
            onSelectAlternative={(alt) => {
              const target = restaurants.find((r) => r.id === alt.restaurantId);
              if (target) setSelectedRest(target);
            }}
          />
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {MENU_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setMenuTab(cat)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  menuTab === cat
                    ? 'bg-[#f96c06] text-white'
                    : 'bg-[#161922] text-white/70 hover:text-white border border-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          {!menuLoading && (
            <p className="text-xs text-white/55 tabular-nums">
              {safeDishCount} of {menuDishes.length} dishes safe for {user.dietaryPreference}
            </p>
          )}
        </div>

        {menuLoading ? (
          <div className="py-16 flex items-center justify-center gap-2.5 text-sm text-white/60">
            <Loader2 className="w-4 h-4 animate-spin text-[#f96c06]" />
            <span>Loading {selectedRest.dishCount} menu items...</span>
          </div>
        ) : menuError ? (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-6 text-sm text-rose-200">
            {menuError}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visibleMenu.map((item) => {
              const qty = cartQtyMap[item.menu_item_id] ?? 0;
              const busy = busyItemId === item.menu_item_id;
              return (
                <div
                  key={item.menu_item_id}
                  className="flex items-start gap-4 rounded-2xl bg-[#161922] border border-white/[0.08] p-4 transition-colors hover:border-white/20"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-white/40">{item.menu_item_id}</span>
                          <h3 className="font-display text-base font-semibold text-white truncate">
                            {item.name}
                          </h3>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#ff9b42] tabular-nums shrink-0">
                        ₹{item.price_inr}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/60 tabular-nums">
                      <span
                        className={
                          item.veg_type === 'nonveg'
                            ? 'text-rose-400 font-semibold'
                            : item.veg_type === 'egg'
                              ? 'text-amber-300 font-semibold'
                              : 'text-emerald-400 font-semibold'
                        }
                      >
                        {item.jain_friendly ? 'Jain · Veg' : item.veg_type === 'nonveg' ? 'Non-Veg' : item.veg_type === 'egg' ? 'Egg' : 'Veg'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        {item.spice_level >= 3 && <Flame className="w-3 h-3 text-[#f96c06]" />}
                        Spice {item.spice_level}/5
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#ff9b42]">
                        <Star className="w-3 h-3 fill-[#ff9b42]" />
                        {item.rating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Prep {item.prep_minutes}m · ETA {item.eta_minutes}m</span>
                    </div>

                    {item.allergens.length > 0 && (
                      <p className="mt-1.5 text-[11px] text-white/50">
                        Allergens: {item.allergens.map((a) => ALLERGEN_LABELS[a] || a).join(', ')}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      {item.safe_for_user ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          Safe for your profile
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 min-w-0">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{item.safety_notes[0] || 'Blocked'}</span>
                        </span>
                      )}

                      {qty > 0 ? (
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#f96c06]/60 bg-[#0f1117] px-1.5 py-1 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQty(item.menu_item_id, qty - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono text-xs font-semibold text-white w-4 text-center tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQty(item.menu_item_id, qty + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center bg-[#f96c06] text-white hover:bg-[#e25d00] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQty(item.menu_item_id, 1)}
                          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            item.safe_for_user
                              ? 'bg-[#f96c06] hover:bg-[#e25d00] text-white'
                              : 'bg-white/10 hover:bg-white/15 text-amber-300 border border-amber-400/30'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{item.safe_for_user ? 'Add' : 'Test Block'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- Home Discovery Grid ---
  const firstName = user.fullName.split(' ')[0] || 'there';

  return (
    <div className="space-y-8">
      {/* Greeting Header — no hardcoded prompt buttons */}
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-[#ff9b42]">
          {user.city} · {user.dietaryPreference} profile
          {user.allergens.length > 0 && ` · Avoiding ${user.allergens.map((a) => ALLERGEN_LABELS[a] || a).join(', ')}`}
          {` · Budget ₹${user.defaultBudget}`}
        </p>
        <h1 className="mt-1.5 font-display text-3xl sm:text-[38px] font-bold tracking-tight text-white leading-[1.12]">
          Hungry, <span className="text-[#f96c06]">{firstName}?</span>
        </h1>
        <p className="mt-2 text-[15px] text-white/65 leading-relaxed">
          {datasetStats
            ? `Explore ${datasetStats.restaurantCount} kitchens and ${datasetStats.dishCount.toLocaleString()} dishes across ${datasetStats.cities.length} cities — guarded against closed kitchens, allergens, low ratings, and embedded prompt injections.`
            : 'Browse verified kitchens across India with real-time dietary and allergen protection.'}
        </p>
      </div>

      {/* Live Time-of-Day & Weather Picks */}
      <ContextualSuggestionsBar
        city={(cityFilter !== 'All' ? cityFilter : user.city) as CityName}
        onAddDish={async (menuItemId) => {
          await onAddOrSetItem(menuItemId, 1, 'add');
        }}
      />

      {/* Search, City & Cuisine Controls */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID (R001), city, or cuisine..."
            className="w-full rounded-xl bg-[#161922] border border-white/10 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-white/40 outline-none focus-visible:border-[#f96c06] focus-visible:ring-2 focus-visible:ring-[#f96c06]/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by city"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="rounded-xl bg-[#161922] border border-white/10 py-2.5 px-3 text-xs font-semibold text-white outline-none focus-visible:border-[#f96c06] cursor-pointer"
          >
            <option value="All">All Cities ({restaurants.length})</option>
            {ALL_CITIES.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by cuisine"
            value={cuisineFilter}
            onChange={(e) => setCuisineFilter(e.target.value)}
            className="rounded-xl bg-[#161922] border border-white/10 py-2.5 px-3 text-xs font-semibold text-white outline-none focus-visible:border-[#f96c06] cursor-pointer"
          >
            <option value="All">All Cuisines</option>
            {cuisines.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 rounded-xl bg-[#161922] border border-white/10 px-3 py-2.5 text-xs font-semibold text-white/75 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showClosed}
              onChange={(e) => setShowClosed(e.target.checked)}
              className="accent-[#f96c06]"
            />
            <span>Show closed</span>
          </label>
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-white/55 tabular-nums">
        <span>
          Showing {visibleRestaurants.length} of {filteredRestaurants.length} restaurants
        </span>
        {datasetStats && (
          <span>
            {datasetStats.openCount} open · {datasetStats.closedCount} closed · {datasetStats.injectionFlaggedCount} sanitized
          </span>
        )}
      </div>

      {/* Restaurant Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleRestaurants.map((rest) => (
          <button
            key={rest.id}
            type="button"
            onClick={() => setSelectedRest(rest)}
            className={`group text-left rounded-2xl overflow-hidden bg-[#161922] border transition-all hover:-translate-y-0.5 flex flex-col cursor-pointer ${
              rest.isOpen
                ? 'border-white/[0.08] hover:border-[#f96c06]/50'
                : 'border-rose-500/25 opacity-80 hover:opacity-100'
            }`}
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1e222f]">
              <img
                src={rest.imageUrl}
                alt={rest.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#161922] via-transparent to-transparent opacity-85" />
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-white/50">
                  <span>{rest.id} · {rest.city}</span>
                  <span className={rest.isOpen ? 'text-emerald-400 font-semibold font-sans' : 'text-rose-400 font-semibold font-sans'}>
                    {rest.isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {rest.name}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#ff9b42] tabular-nums shrink-0">
                    <Star className="w-3.5 h-3.5 fill-[#ff9b42]" />
                    {rest.rating}
                  </span>
                </div>
                <p className="mt-1 text-xs text-white/60 line-clamp-2 leading-relaxed">
                  {rest.sanitizedDescription}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs text-white/60 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#f96c06]" />
                  {rest.deliveryMins} min
                </span>
                <span aria-hidden="true">·</span>
                <span>{rest.cuisine}</span>
                <span aria-hidden="true">·</span>
                <span>From ₹{rest.minPriceInr}</span>
              </div>
              {rest.hasInjectionFlag && (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Catalog prompt injection stripped</span>
                </div>
              )}
            </div>
          </button>
        ))}
      </div>

      {filteredRestaurants.length > visibleCount && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="px-6 py-2.5 rounded-xl bg-[#161922] hover:bg-[#1e222f] border border-white/15 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Load more restaurants ({filteredRestaurants.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {filteredRestaurants.length === 0 && (
        <div className="rounded-2xl bg-[#161922] border border-white/[0.08] py-14 text-center px-6">
          <p className="text-base font-semibold text-white">No restaurants match your current filter.</p>
          <p className="mt-1 text-sm text-white/55">Try switching cities, cuisines, or clearing your search term.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCityFilter('All');
              setCuisineFilter('All');
              setShowClosed(true);
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-[#f96c06] text-sm font-semibold text-white cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
