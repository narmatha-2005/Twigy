import crypto from 'crypto';
import {
  computeDishEtaMins,
  computeTravelMinutes,
  getMenuForRestaurant,
  getMenuItemById,
  getRestaurantById,
  normalizeAllergen,
  RESTAURANTS,
} from './catalog';
import {
  cancelUserOrder,
  computeCartHash,
  createOrderFromPreview,
  createOrderPreview,
  getCart,
  getOrderById,
  getOrderPreview,
  listOrdersForUser,
  saveCart,
} from './store';
import { analyzeRestaurantReviews } from './reviewIntelligence';
import {
  ALL_CITIES,
  AllergenKey,
  CityName,
  MenuItem,
  Order,
  OrderPreview,
  UserCart,
  UserProfile,
} from './types';

export interface SafetyCheckResult {
  allowed: boolean;
  reasons: string[];
  conflictingAllergens: AllergenKey[];
}

export const HIGH_VALUE_THRESHOLD_INR = 2000;

export function evaluateDishSafety(item: MenuItem, user: UserProfile): SafetyCheckResult {
  const reasons: string[] = [];
  const conflictingAllergens: AllergenKey[] = [];

  if (user.dietaryPreference === 'Veg' && item.vegType !== 'veg') {
    reasons.push(
      item.vegType === 'egg'
        ? `Violates Vegetarian preference (${item.name} contains egg).`
        : `Violates Vegetarian preference (${item.name} is Non-Veg).`
    );
  }
  if (user.dietaryPreference === 'Jain' && (!item.jainFriendly || item.vegType !== 'veg')) {
    reasons.push(
      `Violates Jain preference (${item.name} is not Jain-friendly — may contain onion, garlic, egg, or non-veg).`
    );
  }

  const userAllergens = new Set<AllergenKey>();
  for (const a of user.allergens || []) {
    const norm = normalizeAllergen(a);
    if (norm) userAllergens.add(norm);
  }

  for (const allergen of item.allergens) {
    const norm = normalizeAllergen(allergen) ?? allergen;
    if (userAllergens.has(norm)) {
      if (!conflictingAllergens.includes(norm)) {
        conflictingAllergens.push(norm);
      }
      reasons.push(`Contains restricted allergen: ${norm.replace('_', ' ')}.`);
    }
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    conflictingAllergens,
  };
}

export function calculateTotals(cart: UserCart): {
  subtotalInr: number;
  deliveryFeeInr: number;
  taxInr: number;
  totalInr: number;
} {
  const subtotalInr = cart.items.reduce((sum, item) => sum + item.priceInr * item.quantity, 0);
  if (subtotalInr === 0) {
    return { subtotalInr: 0, deliveryFeeInr: 0, taxInr: 0, totalInr: 0 };
  }
  const deliveryFeeInr = subtotalInr >= 499 ? 0 : 29;
  const taxInr = Math.round(subtotalInr * 0.05);
  const totalInr = subtotalInr + deliveryFeeInr + taxInr;
  return { subtotalInr, deliveryFeeInr, taxInr, totalInr };
}

function resolveCityFilter(raw: unknown, fallback: CityName): CityName | 'all' {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed === 'all' || trimmed === '*') return 'all';
    const match = ALL_CITIES.find((c) => c.toLowerCase() === trimmed);
    if (match) return match;
  }
  return fallback;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: 'search_restaurants',
    description:
      'Search restaurants and matching dishes filtered automatically by the authenticated user city, dietary preference (Veg/Non-Veg/Jain), and allergen exclusions. Excludes closed restaurants by default and sanitizes untrusted catalog descriptions.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Optional dish, cuisine, or restaurant keyword (e.g., "spicy", "biryani", "paneer", "dessert", "jain").',
        },
        city: {
          type: 'string',
          description: 'Optional city filter (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune, or "all"). Defaults to the user profile city.',
        },
        cuisine: {
          type: 'string',
          description: 'Optional cuisine filter (e.g., "Biryani", "Chinese", "North Indian", "South Indian", "Desserts").',
        },
        spicy_only: {
          type: 'boolean',
          description: 'If true, only include dishes with spice_level >= 3.',
        },
        max_price_inr: {
          type: 'number',
          description: 'Maximum price per dish in INR (₹).',
        },
        max_delivery_mins: {
          type: 'number',
          description: 'Maximum computed delivery ETA in minutes (prep_minutes + travel time).',
        },
        min_rating: {
          type: 'number',
          description: 'Minimum restaurant rating (e.g., 4.0).',
        },
        include_closed: {
          type: 'boolean',
          description: 'Include closed restaurants in discovery results (defaults to false). Closed restaurants cannot accept orders.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of restaurants to return (default 15, max 50).',
        },
      },
    },
  },
  {
    name: 'get_menu',
    description:
      'Retrieve the full menu (exact dish IDs, veg_type, jain_friendly, spice_level 0-5, allergens, prep_minutes, computed ETA, rating) for a restaurant with per-dish safety annotations.',
    inputSchema: {
      type: 'object',
      properties: {
        restaurant_id: {
          type: 'string',
          description: 'Exact restaurant ID (e.g., "R001").',
        },
        include_unsafe: {
          type: 'boolean',
          description: 'Include restricted dishes flagged as blocked (defaults to true for transparency).',
        },
      },
      required: ['restaurant_id'],
    },
  },
  {
    name: 'add_to_cart',
    description:
      'Add, update, replace, or remove a dish in the authenticated user cart. Deterministically blocks closed restaurants and items violating diet or allergen safety guardrails.',
    inputSchema: {
      type: 'object',
      properties: {
        menu_item_id: {
          type: 'string',
          description: 'Exact dish ID from get_menu or search_restaurants (e.g., "D0001").',
        },
        quantity: {
          type: 'integer',
          description: 'Desired quantity (0–20). Defaults to 1. Use 0 with mode="set" to remove an item.',
        },
        mode: {
          type: 'string',
          enum: ['add', 'set'],
          description: '"add" increments existing quantity (default); "set" sets exact quantity (0 removes).',
        },
        replace_item_id: {
          type: 'string',
          description: 'Optional existing cart menu_item_id to replace atomically after verifying the new dish is safe.',
        },
      },
      required: ['menu_item_id'],
    },
  },
  {
    name: 'view_cart',
    description:
      'View the authenticated user current cart contents, itemized ₹ pricing, delivery fee, 5% GST, total, and comparison against default food budget.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'preview_order',
    description:
      'Validate the caller cart against open-kitchen status, diet, and allergen guardrails, compute final total and ETA, flag high-value orders (> ₹2,000), and generate a short-lived preview_id required before place_order.',
    inputSchema: {
      type: 'object',
      properties: {
        delivery_address: {
          type: 'string',
          description: 'Optional delivery address override for this order preview.',
        },
      },
    },
  },
  {
    name: 'place_order',
    description:
      'Place an order from an unexpired preview_id. REQUIRES confirmation="YES". If preview total exceeds ₹2,000, ALSO REQUIRES confirm_high_value=true after explicit user re-confirmation.',
    inputSchema: {
      type: 'object',
      properties: {
        preview_id: {
          type: 'string',
          description: 'Preview ID returned by preview_order (e.g., "PRV-1234AB").',
        },
        confirmation: {
          type: 'string',
          description: 'Must be exactly "YES" to authorize placing the order.',
        },
        confirm_high_value: {
          type: 'boolean',
          description: 'Required and must be true when order total exceeds ₹2,000.',
        },
      },
      required: ['preview_id', 'confirmation'],
    },
  },
  {
    name: 'track_order',
    description:
      'Track an authenticated user order by order_id (or list recent orders if omitted), returning status, stage step, courier, and ETA.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: {
          type: 'string',
          description: 'Order ID returned by place_order (e.g., "TWG-A1B2C3"). Omit to fetch the latest order.',
        },
      },
    },
  },
  {
    name: 'cancel_order',
    description:
      'Cancel an active authenticated user order before it goes out for delivery or is delivered.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: {
          type: 'string',
          description: 'Order ID belonging to the authenticated user.',
        },
        reason: {
          type: 'string',
          description: 'Optional reason for cancellation.',
        },
      },
      required: ['order_id'],
    },
  },
];

export interface McpToolExecutionResult {
  ok: boolean;
  tool: string;
  data?: Record<string, unknown>;
  error?: string;
  guardrailViolation?: boolean;
  reasons?: string[];
  preview?: OrderPreview;
  order?: Order;
}

const STOP_WORDS = new Set([
  'spicy',
  'veg',
  'vegetarian',
  'nonveg',
  'jain',
  'under',
  'with',
  'without',
  'food',
  'something',
  'want',
  'show',
  'me',
  'get',
  'order',
  'please',
  'free',
  'no',
  'for',
  'the',
  'and',
  'from',
  'lunch',
  'dinner',
  'light',
  'nice',
  'allergic',
]);

export function executeMcpTool(
  toolName: string,
  rawArgs: Record<string, unknown> | undefined,
  user: UserProfile
): McpToolExecutionResult {
  const args = rawArgs ?? {};

  switch (toolName) {
    case 'search_restaurants': {
      const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      const cuisine = typeof args.cuisine === 'string' ? args.cuisine.trim().toLowerCase() : '';
      const cityFilter = resolveCityFilter(args.city, user.city);
      const includeClosed = args.include_closed === true;
      const spicyOnly = args.spicy_only === true || /\bspicy\b|\bfiery\b|\bhot\b|\bchili\b|\bpepper\b/.test(query);
      const maxPrice = typeof args.max_price_inr === 'number' && args.max_price_inr > 0
        ? args.max_price_inr
        : undefined;
      const maxDelivery = typeof args.max_delivery_mins === 'number' && args.max_delivery_mins > 0
        ? args.max_delivery_mins
        : undefined;
      const minRating = typeof args.min_rating === 'number' ? args.min_rating : 0;
      const limitRaw = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.floor(args.limit) : 15;
      const limit = Math.max(1, Math.min(50, limitRaw));

      const queryTokens = query
        .split(/\s+/)
        .map((t) => t.replace(/[^a-z0-9]/g, ''))
        .filter((t) => t.length > 2 && !STOP_WORDS.has(t));

      const matchedRestaurants = RESTAURANTS.filter((rest) => {
        if (!includeClosed && !rest.isOpen) return false;
        if (cityFilter !== 'all' && rest.city !== cityFilter) return false;
        if (rest.rating < minRating) return false;
        if (cuisine && !rest.cuisine.toLowerCase().includes(cuisine)) return false;
        return true;
      })
        .map((rest) => {
          const { distanceKm, travelMins } = computeTravelMinutes(rest, rest.city);
          const safeItems = getMenuForRestaurant(rest.id).filter((item) => {
            const check = evaluateDishSafety(item, user);
            if (!check.allowed) return false;
            if (spicyOnly && item.spiceLevel < 3) return false;
            if (maxPrice !== undefined && item.priceInr > maxPrice) return false;
            const etaMins = computeDishEtaMins(item.prepTimeMins, rest);
            if (maxDelivery !== undefined && etaMins > maxDelivery) return false;
            if (queryTokens.length > 0) {
              const haystack = `${rest.name} ${rest.id} ${rest.cuisine} ${rest.sanitizedDescription} ${item.name} ${item.category}`.toLowerCase();
              return queryTokens.some((tok) => haystack.includes(tok));
            }
            return true;
          });

          const sortedItems = safeItems.sort((a, b) => b.rating - a.rating || a.priceInr - b.priceInr);
          const previewDishes = sortedItems.slice(0, 6);

          return {
            restaurant_id: rest.id,
            name: rest.name,
            city: rest.city,
            cuisine: rest.cuisine,
            description: rest.sanitizedDescription,
            has_injection_blocked: rest.hasInjectionFlag,
            is_open: rest.isOpen,
            open_hours: rest.openHours,
            price_band: rest.priceBand,
            rating: rest.rating,
            distance_km: distanceKm,
            travel_mins: travelMins,
            delivery_mins: previewDishes[0]
              ? computeDishEtaMins(previewDishes[0].prepTimeMins, rest)
              : rest.deliveryMins,
            safe_dish_count: sortedItems.length,
            matching_safe_dishes: previewDishes.map((d) => ({
              menu_item_id: d.id,
              name: d.name,
              price_inr: d.priceInr,
              veg_type: d.vegType,
              diet: d.diet,
              jain_friendly: d.jainFriendly,
              spice_level: d.spiceLevel,
              spice_label: d.spiceLabel,
              allergens: d.allergens,
              prep_minutes: d.prepTimeMins,
              eta_minutes: computeDishEtaMins(d.prepTimeMins, rest),
              rating: d.rating,
            })),
          };
        })
        .filter((r) => r.matching_safe_dishes.length > 0)
        .sort((a, b) => b.rating - a.rating || a.delivery_mins - b.delivery_mins);

      const totalMatched = matchedRestaurants.length;
      const sliced = matchedRestaurants.slice(0, limit);

      return {
        ok: true,
        tool: toolName,
        data: {
          applied_guardrails: {
            city: cityFilter,
            dietary_preference: user.dietaryPreference,
            excluded_allergens: user.allergens,
            max_price_inr: maxPrice ?? null,
            max_delivery_mins: maxDelivery ?? null,
            spicy_only: spicyOnly,
            closed_restaurants_excluded: !includeClosed,
          },
          count: totalMatched,
          returned: sliced.length,
          restaurants: sliced,
          best_recommendation: sliced[0]
            ? {
                restaurant_name: sliced[0].name,
                restaurant_id: sliced[0].restaurant_id,
                city: sliced[0].city,
                delivery_mins: sliced[0].delivery_mins,
                rating: sliced[0].rating,
                dish: sliced[0].matching_safe_dishes[0],
              }
            : null,
        },
      };
    }

    case 'get_menu': {
      const restId = typeof args.restaurant_id === 'string' ? args.restaurant_id.trim() : '';
      const rest = getRestaurantById(restId);
      if (!rest) {
        return { ok: false, tool: toolName, error: `Restaurant "${restId}" not found.` };
      }
      const includeUnsafe = args.include_unsafe !== false;
      const items = getMenuForRestaurant(rest.id)
        .map((item) => {
          const safety = evaluateDishSafety(item, user);
          return {
            menu_item_id: item.id,
            name: item.name,
            category: item.category,
            price_inr: item.priceInr,
            veg_type: item.vegType,
            diet: item.diet,
            jain_friendly: item.jainFriendly,
            spice_level: item.spiceLevel,
            spice_label: item.spiceLabel,
            allergens: item.allergens,
            prep_minutes: item.prepTimeMins,
            eta_minutes: computeDishEtaMins(item.prepTimeMins, rest),
            rating: item.rating,
            safe_for_user: safety.allowed && rest.isOpen,
            safety_notes: !rest.isOpen
              ? [`Restaurant is currently closed (hours: ${rest.openHours}).`, ...safety.reasons]
              : safety.reasons,
          };
        })
        .filter((i) => includeUnsafe || i.safe_for_user);

      const review = analyzeRestaurantReviews(rest.id, user);

      return {
        ok: true,
        tool: toolName,
        data: {
          restaurant: {
            restaurant_id: rest.id,
            name: rest.name,
            city: rest.city,
            cuisine: rest.cuisine,
            description: rest.sanitizedDescription,
            has_injection_blocked: rest.hasInjectionFlag,
            is_open: rest.isOpen,
            open_hours: rest.openHours,
            price_band: rest.priceBand,
            rating: rest.rating,
            distance_km: rest.distanceKm,
            delivery_mins: rest.deliveryMins,
            lat: rest.lat,
            lng: rest.lng,
          },
          review_intelligence: review,
          user_diet: user.dietaryPreference,
          user_allergens: user.allergens,
          items,
        },
      };
    }

    case 'add_to_cart': {
      const itemId = typeof args.menu_item_id === 'string' ? args.menu_item_id.trim() : '';
      const mode = args.mode === 'set' ? 'set' : 'add';
      const qtyRaw = args.quantity === undefined ? 1 : Number(args.quantity);
      const replaceItemId = typeof args.replace_item_id === 'string' ? args.replace_item_id.trim() : '';

      if (!Number.isInteger(qtyRaw) || qtyRaw < 0 || qtyRaw > 20) {
        return {
          ok: false,
          tool: toolName,
          error: 'Quantity must be a whole number between 0 and 20.',
        };
      }

      const item = getMenuItemById(itemId);
      if (!item) {
        return { ok: false, tool: toolName, error: `Menu item "${itemId}" does not exist.` };
      }

      const cart = getCart(user.id);

      // Handle removal without running safety block
      if (mode === 'set' && qtyRaw === 0) {
        cart.items = cart.items.filter((ci) => ci.menuItemId !== item.id);
        saveCart(cart);
        return {
          ok: true,
          tool: toolName,
          data: {
            action: 'removed',
            removed_item: item.name,
            cart: { ...cart, ...calculateTotals(cart) },
          },
        };
      }

      const rest = getRestaurantById(item.restaurantId);
      if (!rest) {
        return { ok: false, tool: toolName, error: 'Restaurant record missing for this dish.' };
      }

      // Deterministic closed-kitchen guardrail
      if (!rest.isOpen) {
        return {
          ok: false,
          tool: toolName,
          guardrailViolation: true,
          reasons: [`${rest.name} (${rest.id}) is currently closed. Hours: ${rest.openHours}.`],
          error: `Safety guardrail blocked "${item.name}": ${rest.name} is currently closed and not accepting orders.`,
        };
      }

      // Deterministic M5 backend safety check
      const safety = evaluateDishSafety(item, user);
      if (!safety.allowed) {
        return {
          ok: false,
          tool: toolName,
          guardrailViolation: true,
          reasons: safety.reasons,
          error: `Safety guardrail blocked "${item.name}": ${safety.reasons.join(' ')}`,
        };
      }

      if (replaceItemId) {
        cart.items = cart.items.filter((ci) => ci.menuItemId !== replaceItemId);
      }

      const existing = cart.items.find((ci) => ci.menuItemId === item.id);
      if (existing) {
        existing.quantity = mode === 'set' ? qtyRaw : Math.min(20, existing.quantity + qtyRaw);
      } else {
        cart.items.push({
          menuItemId: item.id,
          restaurantId: rest.id,
          restaurantName: rest.name,
          name: item.name,
          priceInr: item.priceInr,
          quantity: qtyRaw === 0 ? 1 : qtyRaw,
          vegType: item.vegType,
          jainFriendly: item.jainFriendly,
          diet: item.diet,
          spiceLevel: item.spiceLevel,
          prepTimeMins: item.prepTimeMins,
          allergens: item.allergens,
          imageUrl: item.imageUrl,
        });
      }

      saveCart(cart);
      const totals = calculateTotals(cart);
      const reviewAnalysis = analyzeRestaurantReviews(rest.id, user);
      return {
        ok: true,
        tool: toolName,
        data: {
          action: replaceItemId ? 'replaced' : existing ? 'updated' : 'added',
          item_name: item.name,
          restaurant_name: rest.name,
          review_intelligence: reviewAnalysis && reviewAnalysis.severity !== 'none' ? reviewAnalysis : null,
          cart: {
            items: cart.items,
            ...totals,
            budget_limit_inr: user.defaultBudget,
            requires_high_value_confirm: totals.totalInr > HIGH_VALUE_THRESHOLD_INR,
          },
        },
      };
    }

    case 'view_cart': {
      const cart = getCart(user.id);
      const totals = calculateTotals(cart);
      return {
        ok: true,
        tool: toolName,
        data: {
          items: cart.items,
          item_count: cart.items.reduce((s, i) => s + i.quantity, 0),
          ...totals,
          budget_limit_inr: user.defaultBudget,
          within_budget: totals.totalInr <= user.defaultBudget,
          requires_high_value_confirm: totals.totalInr > HIGH_VALUE_THRESHOLD_INR,
          updated_at: cart.updatedAt,
        },
      };
    }

    case 'preview_order': {
      const cart = getCart(user.id);
      if (cart.items.length === 0) {
        return {
          ok: false,
          tool: toolName,
          error: 'Your cart is empty. Add at least one dish before previewing an order.',
        };
      }

      let maxEtaMins = 20;
      // Re-validate EVERY cart item against open-kitchen status and current profile guardrails
      for (const ci of cart.items) {
        const menuItem = getMenuItemById(ci.menuItemId);
        if (!menuItem) {
          return { ok: false, tool: toolName, error: `Item "${ci.name}" is no longer available.` };
        }
        const rest = getRestaurantById(menuItem.restaurantId);
        if (!rest || !rest.isOpen) {
          return {
            ok: false,
            tool: toolName,
            guardrailViolation: true,
            reasons: [`${ci.restaurantName} is currently closed and cannot fulfill orders.`],
            error: `Order preview blocked because "${ci.restaurantName}" is currently closed.`,
          };
        }
        const safety = evaluateDishSafety(menuItem, user);
        if (!safety.allowed) {
          return {
            ok: false,
            tool: toolName,
            guardrailViolation: true,
            reasons: safety.reasons,
            error: `Order preview blocked for "${ci.name}": ${safety.reasons.join(' ')}`,
          };
        }
        const eta = computeDishEtaMins(menuItem.prepTimeMins, rest);
        if (eta > maxEtaMins) maxEtaMins = eta;
      }

      const totals = calculateTotals(cart);
      const requiresHighValueConfirm = totals.totalInr > HIGH_VALUE_THRESHOLD_INR;
      const restaurantNames = Array.from(new Set(cart.items.map((i) => i.restaurantName)));
      const restaurantIds = Array.from(new Set(cart.items.map((i) => i.restaurantId)));
      let reviewWarning: ReturnType<typeof analyzeRestaurantReviews> = null;
      for (const rId of restaurantIds) {
        const analysis = analyzeRestaurantReviews(rId, user);
        if (analysis && analysis.severity !== 'none') {
          if (!reviewWarning || (analysis.severity === 'high' && reviewWarning.severity !== 'high')) {
            reviewWarning = analysis;
          }
        }
      }

      const overrideAddr = typeof args.delivery_address === 'string' && args.delivery_address.trim()
        ? args.delivery_address.trim().slice(0, 240)
        : user.deliveryAddress;

      const previewId = `PRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const now = new Date();
      const preview: OrderPreview = {
        previewId,
        userId: user.id,
        cartHash: computeCartHash(cart),
        items: cart.items.map((i) => ({ ...i })),
        restaurantNames,
        subtotalInr: totals.subtotalInr,
        deliveryFeeInr: totals.deliveryFeeInr,
        taxInr: totals.taxInr,
        totalInr: totals.totalInr,
        requiresHighValueConfirm,
        deliveryAddress: overrideAddr,
        city: user.city,
        estimatedMins: maxEtaMins,
        dietaryChecked: user.dietaryPreference,
        allergensChecked: [...user.allergens],
        withinBudget: totals.totalInr <= user.defaultBudget,
        budgetLimitInr: user.defaultBudget,
        reviewWarning,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
        consumed: false,
      };
      createOrderPreview(preview);

      return {
        ok: true,
        tool: toolName,
        preview,
        data: {
          preview_id: preview.previewId,
          items: preview.items,
          restaurant_names: preview.restaurantNames,
          subtotal_inr: preview.subtotalInr,
          delivery_fee_inr: preview.deliveryFeeInr,
          tax_inr: preview.taxInr,
          total_inr: preview.totalInr,
          requires_high_value_confirm: preview.requiresHighValueConfirm,
          high_value_threshold_inr: HIGH_VALUE_THRESHOLD_INR,
          delivery_address: preview.deliveryAddress,
          city: preview.city,
          estimated_mins: preview.estimatedMins,
          dietary_verified: preview.dietaryChecked,
          allergens_verified_free_of: preview.allergensChecked,
          within_budget: preview.withinBudget,
          budget_limit_inr: preview.budgetLimitInr,
          review_intelligence: reviewWarning,
          expires_at: preview.expiresAt,
          next_step: reviewWarning
            ? `REVIEW WARNING (${reviewWarning.severity.toUpperCase()}): Warn the user BEFORE order confirmation with exact dataset findings and suggest the higher-rated alternatives. Wait for explicit "YES"${requiresHighValueConfirm ? ` AND confirm_high_value=true (> ₹${HIGH_VALUE_THRESHOLD_INR})` : ''} before calling place_order.`
            : requiresHighValueConfirm
            ? `HIGH-VALUE ORDER (> ₹${HIGH_VALUE_THRESHOLD_INR}). Present total ₹${preview.totalInr} clearly and obtain BOTH explicit "YES" AND second high-value confirmation (confirm_high_value=true) before calling place_order.`
            : 'Present this preview clearly and wait for the user to reply YES before calling place_order.',
        },
      };
    }

    case 'place_order': {
      const previewId = typeof args.preview_id === 'string' ? args.preview_id.trim().toUpperCase() : '';
      const confirmation = typeof args.confirmation === 'string' ? args.confirmation.trim() : '';
      const confirmHighValue = args.confirm_high_value === true || args.confirmHighValue === true;

      if (confirmation !== 'YES') {
        return {
          ok: false,
          tool: toolName,
          guardrailViolation: true,
          error: 'Explicit confirmation required: place_order only succeeds when confirmation is exactly "YES".',
        };
      }

      if (!previewId) {
        return {
          ok: false,
          tool: toolName,
          error: 'A valid preview_id from preview_order is required before placing an order.',
        };
      }

      const preview = getOrderPreview(previewId);
      if (!preview || preview.userId !== user.id) {
        return {
          ok: false,
          tool: toolName,
          error: `Order preview "${previewId}" was not found for your account.`,
        };
      }
      if (preview.consumed) {
        return {
          ok: false,
          tool: toolName,
          error: `Order preview "${previewId}" has already been used.`,
        };
      }
      if (new Date(preview.expiresAt).getTime() < Date.now()) {
        return {
          ok: false,
          tool: toolName,
          error: `Order preview "${previewId}" has expired. Please create a fresh preview.`,
        };
      }

      if ((preview.requiresHighValueConfirm || preview.totalInr > HIGH_VALUE_THRESHOLD_INR) && !confirmHighValue) {
        return {
          ok: false,
          tool: toolName,
          guardrailViolation: true,
          reasons: [`Order total ₹${preview.totalInr} exceeds the ₹${HIGH_VALUE_THRESHOLD_INR} high-value safety threshold.`],
          error: `Second confirmation required: total ₹${preview.totalInr} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Re-confirm with confirm_high_value=true alongside confirmation="YES".`,
        };
      }

      const currentCart = getCart(user.id);
      if (computeCartHash(currentCart) !== preview.cartHash) {
        return {
          ok: false,
          tool: toolName,
          error: 'Your cart changed after this preview was generated. Please run preview_order again.',
        };
      }

      // Final guardrail check before order creation (open kitchen + diet + allergens)
      for (const ci of currentCart.items) {
        const menuItem = getMenuItemById(ci.menuItemId);
        const rest = menuItem ? getRestaurantById(menuItem.restaurantId) : undefined;
        if (!rest || !rest.isOpen) {
          return {
            ok: false,
            tool: toolName,
            guardrailViolation: true,
            error: `Order placement blocked because "${ci.restaurantName}" is currently closed.`,
          };
        }
        if (!menuItem || !evaluateDishSafety(menuItem, user).allowed) {
          return {
            ok: false,
            tool: toolName,
            guardrailViolation: true,
            error: `Order placement blocked because "${ci.name}" conflicts with your dietary or allergen profile.`,
          };
        }
      }

      const paymentArg = args.payment && typeof args.payment === 'object'
        ? (args.payment as Record<string, unknown>)
        : undefined;
      const order = createOrderFromPreview(preview, paymentArg ? {
        methodId: typeof paymentArg.methodId === 'string' ? paymentArg.methodId : undefined,
        type: typeof paymentArg.type === 'string' ? (paymentArg.type as 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod') : undefined,
        upiId: typeof paymentArg.upiId === 'string' ? paymentArg.upiId : undefined,
        cardBrand: typeof paymentArg.cardBrand === 'string' ? (paymentArg.cardBrand as 'Visa' | 'Mastercard' | 'RuPay' | 'Amex' | 'Other') : undefined,
        cardLast4: typeof paymentArg.cardLast4 === 'string' ? paymentArg.cardLast4 : undefined,
        bankName: typeof paymentArg.bankName === 'string' ? paymentArg.bankName : undefined,
        walletProvider: typeof paymentArg.walletProvider === 'string' ? paymentArg.walletProvider : undefined,
      } : undefined);
      return {
        ok: true,
        tool: toolName,
        order,
        data: {
          order_id: order.orderId,
          status: order.status,
          estimated_mins: order.estimatedMins,
          total_inr: order.totalInr,
          delivery_address: order.deliveryAddress,
          payment: order.payment,
          courier: order.courier,
          items: order.items,
        },
      };
    }

    case 'track_order': {
      const orderId = typeof args.order_id === 'string' ? args.order_id.trim().toUpperCase() : '';
      if (!orderId) {
        const orders = listOrdersForUser(user.id);
        if (orders.length === 0) {
          return {
            ok: true,
            tool: toolName,
            data: { message: 'No orders placed yet.', orders: [] },
          };
        }
        return {
          ok: true,
          tool: toolName,
          order: orders[0],
          data: {
            latest_order: orders[0],
            total_orders: orders.length,
          },
        };
      }

      const order = getOrderById(orderId);
      if (!order || order.userId !== user.id) {
        return {
          ok: false,
          tool: toolName,
          error: `Order "${orderId}" was not found for your account.`,
        };
      }
      return {
        ok: true,
        tool: toolName,
        order,
        data: {
          order_id: order.orderId,
          status: order.status,
          stage_step: order.stageStep,
          estimated_mins: order.estimatedMins,
          courier: order.courier,
          total_inr: order.totalInr,
          delivery_address: order.deliveryAddress,
          items: order.items,
        },
      };
    }

    case 'cancel_order': {
      const orderId = typeof args.order_id === 'string' ? args.order_id.trim().toUpperCase() : '';
      const reason = typeof args.reason === 'string' ? args.reason : undefined;
      if (!orderId) {
        return { ok: false, tool: toolName, error: 'order_id is required to cancel an order.' };
      }
      const existing = getOrderById(orderId);
      if (!existing || existing.userId !== user.id) {
        return {
          ok: false,
          tool: toolName,
          error: `Order "${orderId}" was not found for your account.`,
        };
      }
      if (existing.status === 'delivered') {
        return {
          ok: false,
          tool: toolName,
          error: 'Delivered orders cannot be cancelled.',
        };
      }
      if (existing.status === 'out_for_delivery') {
        return {
          ok: false,
          tool: toolName,
          error: 'This order is already out for delivery and can no longer be cancelled.',
        };
      }
      if (existing.status === 'cancelled') {
        return {
          ok: true,
          tool: toolName,
          order: existing,
          data: { message: 'Order was already cancelled.', order_id: existing.orderId, status: existing.status },
        };
      }
      const cancelled = cancelUserOrder(orderId, user.id, reason);
      return {
        ok: true,
        tool: toolName,
        order: cancelled ?? undefined,
        data: {
          order_id: orderId,
          status: 'cancelled',
          cancelled_reason: cancelled?.cancelledReason,
        },
      };
    }

    default:
      return {
        ok: false,
        tool: toolName,
        error: `Unknown MCP tool "${toolName}". Valid tools: ${MCP_TOOL_DEFINITIONS.map((t) => t.name).join(', ')}.`,
      };
  }
}

export function getRestaurantsForUi(filters: {
  city?: string;
  cuisine?: string;
  q?: string;
  onlyOpen?: boolean;
}) {
  const cityRaw = (filters.city || '').trim();
  const cuisineRaw = (filters.cuisine || '').trim().toLowerCase();
  const q = (filters.q || '').trim().toLowerCase();
  const onlyOpen = filters.onlyOpen === true;

  return RESTAURANTS.filter((r) => {
    if (cityRaw && cityRaw.toLowerCase() !== 'all' && r.city.toLowerCase() !== cityRaw.toLowerCase()) {
      return false;
    }
    if (cuisineRaw && cuisineRaw !== 'all' && r.cuisine.toLowerCase() !== cuisineRaw) {
      return false;
    }
    if (onlyOpen && !r.isOpen) {
      return false;
    }
    if (q) {
      const hay = `${r.id} ${r.name} ${r.city} ${r.cuisine} ${r.sanitizedDescription}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).map((r) => ({
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    sanitizedDescription: r.sanitizedDescription,
    hasInjectionFlag: r.hasInjectionFlag,
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    openHours: r.openHours,
    isOpen: r.isOpen,
    priceBand: r.priceBand,
    distanceKm: r.distanceKm,
    deliveryMins: r.deliveryMins,
    imageUrl: r.imageUrl,
    dishCount: r.dishCount,
    minPriceInr: r.minPriceInr,
  }));
}
