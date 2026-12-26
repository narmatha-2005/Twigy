import { useEffect, useState } from 'react';
import {
  CloudRain,
  Clock,
  Flame,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Sun,
  ThermometerSnowflake,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { CityName, ContextualSuggestions } from '../../types';

interface ContextualSuggestionsBarProps {
  city: CityName;
  onAddDish: (menuItemId: string) => Promise<void>;
}

export function ContextualSuggestionsBar({ city, onAddDish }: ContextualSuggestionsBarProps) {
  const [data, setData] = useState<ContextualSuggestions | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ContextualSuggestions>(
        `/api/suggestions/context?city=${encodeURIComponent(city)}`
      );
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  const WeatherIcon = () => {
    if (data?.weather.available) {
      if (data.weather.isRainy) return <CloudRain className="w-5 h-5 text-sky-400" />;
      if (data.weather.isCool) return <ThermometerSnowflake className="w-5 h-5 text-cyan-300" />;
      return <Sun className="w-5 h-5 text-amber-300" />;
    }
    return <Clock className="w-5 h-5 text-[#ff9b42]" />;
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-[#161922] border border-white/[0.08] p-5 flex items-center gap-3 text-sm text-white/60">
        <Loader2 className="w-4 h-4 animate-spin text-[#f96c06]" />
        <span>Checking live time &amp; weather picks for {city}...</span>
      </div>
    );
  }

  if (!data || data.items.length === 0) return null;

  return (
    <section className="rounded-2xl bg-gradient-to-br from-[#1a1e29] via-[#161922] to-[#171a24] border border-white/[0.09] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
            <WeatherIcon />
          </div>
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
              {data.headline}
            </h3>
            <p className="text-xs text-white/60 mt-0.5">{data.subline}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-md bg-white/[0.05] text-white/60 border border-white/10">
            {data.weather.available ? `Open-Meteo · ${data.istTime} IST` : `Time-based · ${data.istTime} IST`}
          </span>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh weather and time picks"
            className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data.items.map((item) => (
          <div
            key={item.menuItemId}
            className="rounded-xl bg-[#0f1117]/80 border border-white/[0.07] hover:border-[#f96c06]/45 p-3 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[10px] font-semibold text-[#ff9b42] truncate">
                {item.reason}
              </p>
              <p className="text-sm font-bold text-white truncate">{item.name}</p>
              <p className="text-[11px] text-white/55 truncate">
                {item.restaurantName} · ₹{item.priceInr}
              </p>
              <div className="flex items-center gap-2 text-[10px] text-white/45">
                <span className="inline-flex items-center gap-0.5 text-amber-300">
                  <Star className="w-3 h-3 fill-amber-300" />
                  {item.restaurantRating}
                </span>
                {item.spiceLevel >= 3 && (
                  <span className="inline-flex items-center gap-0.5 text-rose-300">
                    <Flame className="w-3 h-3" />
                    Spicy
                  </span>
                )}
                <span>{item.prepTimeMins} min</span>
              </div>
            </div>

            <button
              type="button"
              disabled={addingId === item.menuItemId}
              onClick={async () => {
                setAddingId(item.menuItemId);
                try {
                  await onAddDish(item.menuItemId);
                } finally {
                  setAddingId(null);
                }
              }}
              aria-label={`Add ${item.name} to cart`}
              className="w-9 h-9 rounded-full bg-[#f96c06] hover:bg-[#e25d00] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              {addingId === item.menuItemId ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
