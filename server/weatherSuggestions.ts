import { getCityCenter, getMenuForRestaurant, RESTAURANTS } from './catalog';
import { evaluateDishSafety } from './mcpTools';
import { CityName, UserProfile, VegType } from './types';

export type TimePeriod = 'breakfast' | 'lunch' | 'evening' | 'dinner' | 'late_night';

export interface WeatherSnapshot {
  available: boolean;
  temperatureC?: number;
  weatherCode?: number;
  condition?: string;
  isRainy?: boolean;
  isHot?: boolean;
  isCool?: boolean;
  source: 'open-meteo' | 'time-only';
}

export interface ContextualSuggestionItem {
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  restaurantRating: number;
  name: string;
  priceInr: number;
  spiceLevel: number;
  prepTimeMins: number;
  vegType: VegType;
  reason: string;
  imageUrl?: string;
}

export interface ContextualSuggestionsResult {
  city: CityName;
  timePeriod: TimePeriod;
  timeLabel: string;
  istTime: string;
  weather: WeatherSnapshot;
  headline: string;
  subline: string;
  items: ContextualSuggestionItem[];
}

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const weatherCache = new Map<CityName, { fetchedAt: number; data: WeatherSnapshot }>();

function decodeWmoCode(code: number): { condition: string; isRainy: boolean } {
  if (code === 0) return { condition: 'Clear sky', isRainy: false };
  if ([1, 2, 3].includes(code)) return { condition: 'Partly cloudy', isRainy: false };
  if ([45, 48].includes(code)) return { condition: 'Misty', isRainy: false };
  if ([51, 53, 55, 56, 57].includes(code)) return { condition: 'Light drizzle', isRainy: true };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { condition: 'Rainy', isRainy: true };
  if ([95, 96, 99].includes(code)) return { condition: 'Thunderstorm', isRainy: true };
  return { condition: 'Cloudy', isRainy: false };
}

export async function fetchCityWeather(city: CityName): Promise<WeatherSnapshot> {
  const cached = weatherCache.get(city);
  if (cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return cached.data;
  }

  // Strictly use fixed allowlisted city coordinates (never user-supplied URLs or coords)
  const center = getCityCenter(city);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    String(center.lat)
  )}&longitude=${encodeURIComponent(
    String(center.lng)
  )}&current=temperature_2m,weather_code,precipitation&timezone=Asia%2FKolkata`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; precipitation?: number };
    };
    const temp = json.current?.temperature_2m;
    const code = json.current?.weather_code;
    const precip = Number(json.current?.precipitation ?? 0);
    if (typeof temp !== 'number' || !Number.isFinite(temp)) {
      throw new Error('Missing temperature');
    }
    const decoded = decodeWmoCode(typeof code === 'number' ? code : 2);
    const snapshot: WeatherSnapshot = {
      available: true,
      temperatureC: Math.round(temp),
      weatherCode: code,
      condition: decoded.condition,
      isRainy: decoded.isRainy || precip > 0.2,
      isHot: temp >= 31,
      isCool: temp <= 22,
      source: 'open-meteo',
    };
    weatherCache.set(city, { fetchedAt: Date.now(), data: snapshot });
    return snapshot;
  } catch {
    // Never invent fake temperatures — report transparently as time-only fallback
    return {
      available: false,
      source: 'time-only',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function getIstTimeContext(date = new Date()): {
  timePeriod: TimePeriod;
  timeLabel: string;
  istTime: string;
  hour: number;
} {
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(date);
  const hour = Number(hourStr) % 24;
  const istTime = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);

  if (hour >= 5 && hour < 11) {
    return { timePeriod: 'breakfast', timeLabel: 'Breakfast', istTime, hour };
  }
  if (hour >= 11 && hour < 16) {
    return { timePeriod: 'lunch', timeLabel: 'Lunch', istTime, hour };
  }
  if (hour >= 16 && hour < 19) {
    return { timePeriod: 'evening', timeLabel: 'Evening Cravings', istTime, hour };
  }
  if (hour >= 19 && hour < 23) {
    return { timePeriod: 'dinner', timeLabel: 'Dinner', istTime, hour };
  }
  return { timePeriod: 'late_night', timeLabel: 'Late Night', istTime, hour };
}

function scoreDishForContext(
  name: string,
  cuisine: string,
  spiceLevel: number,
  prepMins: number,
  rating: number,
  restRating: number,
  timePeriod: TimePeriod,
  weather: WeatherSnapshot
): { score: number; reason: string } {
  const text = `${name} ${cuisine}`.toLowerCase();
  let score = rating * 2 + restRating;
  const reasons: string[] = [];

  if (weather.available) {
    if (weather.isRainy) {
      if (/soup|pakora|samosa|chaat|chai|masala|curry|ramen|noodle|momos|biryani|tikka|hot/.test(text) || spiceLevel >= 3) {
        score += 6;
        reasons.push('Warm rainy-day comfort');
      }
    } else if (weather.isHot) {
      if (/salad|bowl|curd|lassi|juice|smoothie|shake|ice|cold|raita|dosa|idli|sushi|wrap|chaat/.test(text) || spiceLevel <= 2) {
        score += 5;
        reasons.push('Light for warm weather');
      }
    } else if (weather.isCool) {
      if (/soup|ramen|noodle|curry|dal|biryani|tandoori|tikka|korma|pasta|pizza/.test(text) || spiceLevel >= 2) {
        score += 5;
        reasons.push('Cozy pick for cool weather');
      }
    }
  }

  if (timePeriod === 'breakfast') {
    if (/dosa|idli|paratha|poha|upma|pancake|toast|sandwich|coffee|tea|egg|omelette|vada/.test(text) || prepMins <= 18) {
      score += 6;
      reasons.push('Quick morning pick');
    }
  } else if (timePeriod === 'lunch') {
    if (/thali|biryani|rice|bowl|meal|combo|pulao|dal|curry|wrap|roti/.test(text)) {
      score += 5;
      reasons.push('Filling lunch option');
    }
  } else if (timePeriod === 'evening') {
    if (/chaat|samosa|momos|fries|burger|sandwich|tikka|roll|noodle|pizza|wings|snack|coffee|tea/.test(text) || prepMins <= 20) {
      score += 6;
      reasons.push('Evening snack favourite');
    }
  } else if (timePeriod === 'dinner') {
    if (/biryani|curry|paneer|chicken|pasta|pizza|noodle|tandoori|korma|thali|combo|fried rice/.test(text)) {
      score += 5;
      reasons.push('Hearty dinner choice');
    }
  } else if (timePeriod === 'late_night') {
    if (/burger|pizza|roll|wrap|noodle|fries|biryani|momos|sandwich|pasta/.test(text) && prepMins <= 26) {
      score += 6;
      reasons.push('Fast late-night bite');
    }
  }

  if (reasons.length === 0) {
    reasons.push(`Highly rated ${timePeriod.replace('_', ' ')} pick`);
  }
  return { score, reason: reasons[0] };
}

export async function getContextualSuggestions(
  user: UserProfile,
  cityOverride?: CityName
): Promise<ContextualSuggestionsResult> {
  const city = cityOverride ?? user.city;
  const timeCtx = getIstTimeContext();
  const weather = await fetchCityWeather(city);

  let headline = `${timeCtx.timeLabel} picks in ${city}`;
  let subline = `Based on IST time (${timeCtx.istTime}) and your ${user.dietaryPreference} safety profile`;

  if (weather.available) {
    const temp = `${weather.temperatureC}°C`;
    if (weather.isRainy) {
      headline = `Rainy ${timeCtx.timeLabel.toLowerCase()} in ${city} (${temp})`;
      subline = `${weather.condition} right now — warm, comforting & spicy picks for you`;
    } else if (weather.isHot) {
      headline = `Warm ${timeCtx.timeLabel.toLowerCase()} in ${city} (${temp})`;
      subline = `${weather.condition} right now — lighter, refreshing choices within your safety filters`;
    } else if (weather.isCool) {
      headline = `Cool ${timeCtx.timeLabel.toLowerCase()} in ${city} (${temp})`;
      subline = `${weather.condition} right now — cozy, hot dishes matched to your profile`;
    } else {
      headline = `${timeCtx.timeLabel} in ${city} · ${temp} ${weather.condition}`;
      subline = `Live weather + ${timeCtx.istTime} IST matched to safe open kitchens`;
    }
  } else {
    subline = `${timeCtx.istTime} IST · Time-based picks (live weather temporarily unavailable)`;
  }

  const openCityRests = RESTAURANTS.filter((r) => r.city === city && r.isOpen && r.rating >= 3.6);
  const candidates: Array<{ item: ContextualSuggestionItem; score: number }> = [];

  for (const rest of openCityRests) {
    const menu = getMenuForRestaurant(rest.id);
    for (const dish of menu) {
      if (dish.priceInr > user.defaultBudget) continue;
      const check = evaluateDishSafety(dish, user);
      if (!check.allowed) continue;

      const { score, reason } = scoreDishForContext(
        dish.name,
        rest.cuisine,
        dish.spiceLevel,
        dish.prepTimeMins,
        dish.rating,
        rest.rating,
        timeCtx.timePeriod,
        weather
      );
      candidates.push({
        score,
        item: {
          menuItemId: dish.id,
          restaurantId: rest.id,
          restaurantName: rest.name,
          cuisine: rest.cuisine,
          restaurantRating: rest.rating,
          name: dish.name,
          priceInr: dish.priceInr,
          spiceLevel: dish.spiceLevel,
          prepTimeMins: dish.prepTimeMins,
          vegType: dish.vegType,
          reason,
          imageUrl: dish.imageUrl || rest.imageUrl,
        },
      });
    }
  }

  // Pick up to 6 diverse dishes (max 1 per restaurant for variety)
  candidates.sort((a, b) => b.score - a.score);
  const usedRestaurants = new Set<string>();
  const picked: ContextualSuggestionItem[] = [];
  for (const c of candidates) {
    if (usedRestaurants.has(c.item.restaurantId)) continue;
    usedRestaurants.add(c.item.restaurantId);
    picked.push(c.item);
    if (picked.length >= 6) break;
  }

  return {
    city,
    timePeriod: timeCtx.timePeriod,
    timeLabel: timeCtx.timeLabel,
    istTime: timeCtx.istTime,
    weather,
    headline,
    subline,
    items: picked,
  };
}
