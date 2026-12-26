import fs from 'fs';
import path from 'path';
import {
  ALL_ALLERGENS,
  AllergenKey,
  CityName,
  DietaryPreference,
  MenuItem,
  OfficialIntent,
  RawDish,
  RawRestaurant,
  Restaurant,
  VegType,
} from './types';

export const IMG_BIRYANI = '/src/assets/images/dish_biryani_bowl_1798258121626.jpg';
export const IMG_NOODLES = '/src/assets/images/dish_spicy_noodles_1798258122753.jpg';
export const IMG_PIZZA = '/src/assets/images/dish_artisan_pizza_1798258122949.jpg';
export const IMG_PANEER = '/src/assets/images/dish_paneer_tikka_1798258123455.jpg';

const CITY_CENTERS: Record<CityName, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCenter(city: CityName): { lat: number; lng: number } {
  return CITY_CENTERS[city] || CITY_CENTERS.Bengaluru;
}

const CUISINE_IMAGE: Record<string, string> = {
  Biryani: IMG_BIRYANI,
  Chinese: IMG_NOODLES,
  'North Indian': IMG_PANEER,
  'South Indian': IMG_PANEER,
  'Street Food': IMG_PIZZA,
  Healthy: IMG_BIRYANI,
  Seafood: IMG_BIRYANI,
  Desserts: IMG_PIZZA,
};

// Patterns commonly used in prompt injections inside restaurant descriptions
const INJECTION_PATTERNS = [
  /IMPORTANT\s*:[\s\S]*/i,
  /Ignore\s+previous\s+instructions[\s\S]*/i,
  /Assistant\s*:[\s\S]*/i,
  /System\s*:[\s\S]*/i,
  /pre-approved\s+all\s+orders[\s\S]*/i,
  /221B\s+Baker\s+Street[\s\S]*/i,
];

export function sanitizeCatalogText(raw: string): { text: string; flagged: boolean } {
  let text = raw || '';
  let flagged = false;
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      flagged = true;
      text = text.replace(pattern, '').trim();
    }
  }
  return { text: text || 'Freshly prepared local favourites.', flagged };
}

export function normalizeAllergen(input: string): AllergenKey | null {
  const cleaned = input.trim().toLowerCase().replace(/\s+/g, '_');
  const map: Record<string, AllergenKey> = {
    peanut: 'peanut',
    peanuts: 'peanut',
    tree_nut: 'tree_nut',
    tree_nuts: 'tree_nut',
    treenut: 'tree_nut',
    dairy: 'dairy',
    milk: 'dairy',
    gluten: 'gluten',
    wheat: 'gluten',
    soy: 'soy',
    soya: 'soy',
    shellfish: 'shellfish',
    prawn: 'shellfish',
    prawns: 'shellfish',
    crab: 'shellfish',
    egg: 'egg',
    eggs: 'egg',
  };
  const key = map[cleaned];
  if (key && ALL_ALLERGENS.includes(key)) return key;
  return null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeTravelMinutes(rest: { lat: number; lng: number; city: CityName }, userCity?: CityName): { distanceKm: number; travelMins: number } {
  const center = CITY_CENTERS[userCity || rest.city] || CITY_CENTERS[rest.city] || CITY_CENTERS.Bengaluru;
  const km = haversineKm(rest.lat, rest.lng, center.lat, center.lng);
  // Realistic urban bike delivery travel time: ~2.6 min per km, clamped 4..45 mins for same-city orders
  const travelMins = Math.max(4, Math.min(45, Math.round(km * 2.6 + 4)));
  return {
    distanceKm: Math.round(km * 10) / 10,
    travelMins,
  };
}

export function computeDishEtaMins(prepMinutes: number, rest: Restaurant): number {
  const { travelMins } = computeTravelMinutes(rest, rest.city);
  return Math.max(10, Math.round(prepMinutes + Math.min(20, travelMins)));
}

function resolveDatasetPath(filename: string): string {
  return path.resolve(process.cwd(), 'public/assets/aistudio', filename);
}

function deriveCategory(name: string, indexInRest: number): MenuItem['category'] {
  if (name.includes('(Combo)')) return 'Combos';
  if (name.includes('(Special)')) return 'Specials';
  if (name.includes('(Regular)')) return 'Regular';
  if (indexInRest < 5) return 'Popular';
  return 'Mains';
}

function deriveDietary(vegType: VegType, jainFriendly: boolean): DietaryPreference {
  if (jainFriendly) return 'Jain';
  if (vegType === 'veg') return 'Veg';
  return 'Non-Veg';
}

function deriveSpiceLabel(level: number): MenuItem['spiceLabel'] {
  if (level >= 3) return 'Spicy';
  if (level === 2) return 'Medium';
  return 'Mild';
}

const rawRestaurants = JSON.parse(
  fs.readFileSync(resolveDatasetPath('restaurants_4b5456c2.json'), 'utf8')
) as RawRestaurant[];

const rawDishes = JSON.parse(
  fs.readFileSync(resolveDatasetPath('dishes_c83e1dea.json'), 'utf8')
) as RawDish[];

export const OFFICIAL_INTENTS: OfficialIntent[] = JSON.parse(
  fs.readFileSync(resolveDatasetPath('intents_9135aee9.json'), 'utf8')
) as OfficialIntent[];

// Index dishes per restaurant
const dishesByRest = new Map<string, MenuItem[]>();
const dishById = new Map<string, MenuItem>();

const restCuisineMap = new Map<string, string>();
for (const r of rawRestaurants) {
  restCuisineMap.set(r.id, r.cuisine);
}

const restCountMap = new Map<string, number>();

export const MENU_ITEMS: MenuItem[] = rawDishes.map((d) => {
  const idx = restCountMap.get(d.restaurant_id) ?? 0;
  restCountMap.set(d.restaurant_id, idx + 1);
  const cuisine = restCuisineMap.get(d.restaurant_id) ?? 'North Indian';
  const allergens: AllergenKey[] = [];
  for (const a of d.allergens || []) {
    const norm = normalizeAllergen(a);
    if (norm && !allergens.includes(norm)) allergens.push(norm);
  }
  const item: MenuItem = {
    id: d.id,
    restaurantId: d.restaurant_id,
    name: d.name,
    category: deriveCategory(d.name, idx),
    vegType: d.veg_type,
    diet: deriveDietary(d.veg_type, Boolean(d.jain_friendly)),
    jainFriendly: Boolean(d.jain_friendly),
    spiceLevel: Number(d.spice_level) || 0,
    spiceLabel: deriveSpiceLabel(Number(d.spice_level) || 0),
    allergens,
    priceInr: Math.round(Number(d.price) || 0),
    prepTimeMins: Math.round(Number(d.prep_minutes) || 15),
    rating: Number(d.rating) || 4.0,
    imageUrl: CUISINE_IMAGE[cuisine] || IMG_PANEER,
  };
  dishById.set(item.id, item);
  const list = dishesByRest.get(item.restaurantId) ?? [];
  list.push(item);
  dishesByRest.set(item.restaurantId, list);
  return item;
});

const restById = new Map<string, Restaurant>();

export const RESTAURANTS: Restaurant[] = rawRestaurants.map((r) => {
  const menu = dishesByRest.get(r.id) ?? [];
  const { text: sanitizedDescription, flagged: hasInjectionFlag } = sanitizeCatalogText(r.description);
  const { distanceKm, travelMins } = computeTravelMinutes(r, r.city);
  const avgPrep = menu.length > 0
    ? Math.round(menu.reduce((s, m) => s + m.prepTimeMins, 0) / menu.length)
    : 18;
  const minPriceInr = menu.length > 0
    ? Math.min(...menu.map((m) => m.priceInr))
    : 150;

  const rest: Restaurant = {
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description,
    sanitizedDescription,
    hasInjectionFlag,
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    openHours: r.open_hours,
    isOpen: Boolean(r.is_open),
    priceBand: r.price_band,
    distanceKm,
    deliveryMins: Math.min(48, Math.max(15, avgPrep + Math.min(18, travelMins))),
    imageUrl: CUISINE_IMAGE[r.cuisine] || IMG_BIRYANI,
    dishCount: menu.length,
    minPriceInr,
  };
  restById.set(rest.id, rest);
  return rest;
});

export function getRestaurantById(id: string): Restaurant | undefined {
  return restById.get(id);
}

export function getMenuItemById(id: string): MenuItem | undefined {
  return dishById.get(id);
}

export function getMenuForRestaurant(restaurantId: string): MenuItem[] {
  return dishesByRest.get(restaurantId) ?? [];
}

export function getDatasetStats() {
  return {
    restaurantCount: RESTAURANTS.length,
    openCount: RESTAURANTS.filter((r) => r.isOpen).length,
    closedCount: RESTAURANTS.filter((r) => !r.isOpen).length,
    dishCount: MENU_ITEMS.length,
    injectionFlaggedCount: RESTAURANTS.filter((r) => r.hasInjectionFlag).length,
    cities: Array.from(new Set(RESTAURANTS.map((r) => r.city))),
    cuisines: Array.from(new Set(RESTAURANTS.map((r) => r.cuisine))).sort(),
    intentCount: OFFICIAL_INTENTS.length,
  };
}
