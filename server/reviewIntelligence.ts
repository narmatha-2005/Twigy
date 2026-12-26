import {
  getMenuForRestaurant,
  getRestaurantById,
  normalizeAllergen,
  RESTAURANTS,
} from './catalog';
import { AllergenKey, ReviewAlternative, ReviewAnalysis, UserProfile } from './types';

function countSafeDishes(restaurantId: string, user?: UserProfile): number {
  const menu = getMenuForRestaurant(restaurantId);
  if (!user) return menu.length;
  const blocked = new Set<AllergenKey>();
  for (const a of user.allergens || []) {
    const norm = normalizeAllergen(a);
    if (norm) blocked.add(norm);
  }
  return menu.filter((item) => {
    if (user.dietaryPreference === 'Veg' && item.vegType !== 'veg') return false;
    if (user.dietaryPreference === 'Jain' && (!item.jainFriendly || item.vegType !== 'veg')) return false;
    if (item.allergens.some((a) => blocked.has(normalizeAllergen(a) ?? a))) return false;
    return true;
  }).length;
}

/**
 * Deterministic, honest review & quality intelligence grounded strictly in the official dataset:
 * restaurant rating, 25 dish ratings, prep_minutes, and catalog prompt-injection integrity flag.
 * Never fabricates customer review quotes or fake ratings.
 */
export function analyzeRestaurantReviews(
  restaurantId: string,
  user?: UserProfile
): ReviewAnalysis | null {
  const rest = getRestaurantById(restaurantId);
  if (!rest) return null;

  const menu = getMenuForRestaurant(rest.id);
  const totalDishCount = menu.length;
  const avgDishRating = totalDishCount > 0
    ? Math.round((menu.reduce((sum, d) => sum + d.rating, 0) / totalDishCount) * 100) / 100
    : rest.rating;
  const lowRatedDishes = menu.filter((d) => d.rating < 3.5);
  const lowRatedDishCount = lowRatedDishes.length;
  const lowRatedShare = totalDishCount > 0 ? lowRatedDishCount / totalDishCount : 0;

  const lowestDishes = [...menu]
    .sort((a, b) => a.rating - b.rating || b.prepTimeMins - a.prepTimeMins)
    .slice(0, 3)
    .map((d) => ({ name: d.name, rating: d.rating, priceInr: d.priceInr }));

  const avgPrepMinutes = totalDishCount > 0
    ? Math.round(menu.reduce((sum, d) => sum + d.prepTimeMins, 0) / totalDishCount)
    : 20;
  const highPrepDishCount = menu.filter((d) => d.prepTimeMins >= 35).length;

  const findings: string[] = [];
  if (rest.rating < 3.5) {
    findings.push(`Low overall restaurant rating: ${rest.rating}/5 (below the 3.5 quality threshold).`);
  } else if (rest.rating < 3.85) {
    findings.push(`Below-average overall restaurant rating: ${rest.rating}/5.`);
  }

  if (lowRatedDishCount >= 6) {
    findings.push(`${lowRatedDishCount} of ${totalDishCount} menu dishes are rated below 3.5/5 (avg dish rating ${avgDishRating}/5).`);
  } else if (lowRatedDishCount >= 3) {
    findings.push(`${lowRatedDishCount} dishes on the menu are rated below 3.5/5.`);
  }

  if (highPrepDishCount >= 6 || avgPrepMinutes >= 28) {
    findings.push(`Elevated delay risk: average prep time is ${avgPrepMinutes} min (${highPrepDishCount} dishes take 35+ min).`);
  }

  if (rest.hasInjectionFlag) {
    findings.push('Catalog integrity warning: this listing description contained an embedded prompt-injection instruction (neutralized automatically).');
  }

  let severity: ReviewAnalysis['severity'] = 'none';
  if (rest.rating < 3.5 || rest.hasInjectionFlag || lowRatedShare >= 0.4) {
    severity = 'high';
  } else if (rest.rating < 3.85 || avgDishRating < 3.8 || avgPrepMinutes >= 28 || highPrepDishCount >= 6) {
    severity = 'caution';
  }

  const headline =
    severity === 'high'
      ? `Poor quality or trust warning for ${rest.name} (${rest.rating}/5)`
      : severity === 'caution'
      ? `Mixed quality or delay risk at ${rest.name} (${rest.rating}/5)`
      : `${rest.name} has strong verified dataset ratings (${rest.rating}/5)`;

  // Recommend up to 3 real higher-rated open alternatives in the same city (preferring same cuisine)
  const alternatives: ReviewAlternative[] = [];
  if (severity !== 'none') {
    const candidates = RESTAURANTS.filter(
      (other) =>
        other.id !== rest.id &&
        other.isOpen &&
        !other.hasInjectionFlag &&
        other.city === rest.city &&
        other.rating > Math.max(rest.rating, 3.8)
    )
      .map((other) => ({
        rest: other,
        sameCuisine: other.cuisine === rest.cuisine ? 1 : 0,
        safeDishCount: countSafeDishes(other.id, user),
      }))
      .filter((c) => c.safeDishCount > 0)
      .sort((a, b) => b.sameCuisine - a.sameCuisine || b.rest.rating - a.rest.rating || a.rest.deliveryMins - b.rest.deliveryMins)
      .slice(0, 3);

    for (const c of candidates) {
      alternatives.push({
        restaurantId: c.rest.id,
        name: c.rest.name,
        city: c.rest.city,
        cuisine: c.rest.cuisine,
        rating: c.rest.rating,
        deliveryMins: c.rest.deliveryMins,
        minPriceInr: c.rest.minPriceInr,
        safeDishCount: c.safeDishCount,
      });
    }
  }

  return {
    restaurantId: rest.id,
    restaurantName: rest.name,
    rating: rest.rating,
    avgDishRating,
    lowRatedDishCount,
    totalDishCount,
    lowestDishes,
    avgPrepMinutes,
    highPrepDishCount,
    hasInjectionFlag: rest.hasInjectionFlag,
    severity,
    headline,
    findings,
    transparencyNote:
      'Dataset v1 does not include textual customer review comments; this assessment is computed strictly from verified restaurant ratings, dish ratings, prep times, and listing integrity flags. No reviews or complaints were fabricated.',
    alternatives,
  };
}
