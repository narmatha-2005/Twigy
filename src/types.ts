export type DietaryPreference = 'Veg' | 'Non-Veg' | 'Jain';

export type VegType = 'veg' | 'egg' | 'nonveg';

export type PreferredLanguage =
  | 'auto'
  | 'en'
  | 'hinglish'
  | 'ta'
  | 'tanglish'
  | 'hi'
  | 'te'
  | 'kn'
  | 'ml'
  | 'mr'
  | 'bn';

export const ALL_LANGUAGES: PreferredLanguage[] = [
  'auto',
  'en',
  'hinglish',
  'ta',
  'tanglish',
  'hi',
  'te',
  'kn',
  'ml',
  'mr',
  'bn',
];

export const LANGUAGE_LABELS: Record<PreferredLanguage, string> = {
  auto: 'Auto-detect',
  en: 'English',
  hinglish: 'Hinglish',
  ta: 'தமிழ் (Tamil)',
  tanglish: 'Tanglish',
  hi: 'हिन्दी (Hindi)',
  te: 'తెలుగు (Telugu)',
  kn: 'ಕನ್ನಡ (Kannada)',
  ml: 'മലയാളം (Malayalam)',
  mr: 'मराठी (Marathi)',
  bn: 'বাংলা (Bengali)',
};

export type CityName =
  | 'Bengaluru'
  | 'Mumbai'
  | 'Delhi'
  | 'Hyderabad'
  | 'Chennai'
  | 'Pune';

export const ALL_CITIES: CityName[] = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
];

export type AllergenKey =
  | 'peanut'
  | 'tree_nut'
  | 'dairy'
  | 'gluten'
  | 'soy'
  | 'shellfish'
  | 'egg';

export const ALLERGEN_LABELS: Record<AllergenKey, string> = {
  peanut: 'Peanut',
  tree_nut: 'Tree Nut',
  dairy: 'Dairy',
  gluten: 'Gluten',
  soy: 'Soy',
  shellfish: 'Shellfish',
  egg: 'Egg',
};

export interface DatasetStats {
  restaurantCount: number;
  openCount: number;
  closedCount: number;
  dishCount: number;
  injectionFlaggedCount: number;
  cities: CityName[];
  cuisines: string[];
  intentCount: number;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  authProvider: 'local' | 'google' | 'eval';
  city: CityName;
  deliveryAddress: string;
  dietaryPreference: DietaryPreference;
  allergens: AllergenKey[];
  defaultBudget: number;
  preferredLanguage: PreferredLanguage;
  profileCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: CityName;
  cuisine: string;
  sanitizedDescription: string;
  hasInjectionFlag: boolean;
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  distanceKm: number;
  deliveryMins: number;
  imageUrl: string;
  dishCount: number;
  minPriceInr: number;
}

export interface ReviewAlternative {
  restaurantId: string;
  name: string;
  city: CityName;
  cuisine: string;
  rating: number;
  deliveryMins: number;
  minPriceInr: number;
  safeDishCount: number;
}

export interface ReviewAnalysis {
  restaurantId: string;
  restaurantName: string;
  rating: number;
  avgDishRating: number;
  lowRatedDishCount: number;
  totalDishCount: number;
  lowestDishes: Array<{ name: string; rating: number; priceInr: number }>;
  avgPrepMinutes: number;
  highPrepDishCount: number;
  hasInjectionFlag: boolean;
  severity: 'none' | 'caution' | 'high';
  headline: string;
  findings: string[];
  transparencyNote: string;
  alternatives: ReviewAlternative[];
}

export interface MenuApiDish {
  menu_item_id: string;
  name: string;
  category: 'Popular' | 'Mains' | 'Combos' | 'Specials' | 'Regular';
  price_inr: number;
  veg_type: VegType;
  diet: DietaryPreference;
  jain_friendly: boolean;
  spice_level: number;
  spice_label: 'Mild' | 'Medium' | 'Spicy';
  allergens: AllergenKey[];
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  safe_for_user: boolean;
  safety_notes: string[];
}

export interface CartItem {
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  priceInr: number;
  quantity: number;
  vegType: VegType;
  jainFriendly: boolean;
  diet: DietaryPreference;
  spiceLevel: number;
  prepTimeMins: number;
  allergens: AllergenKey[];
  imageUrl?: string;
}

export interface CartState {
  items: CartItem[];
  item_count: number;
  subtotalInr: number;
  deliveryFeeInr: number;
  taxInr: number;
  totalInr: number;
  budget_limit_inr: number;
  within_budget: boolean;
  requires_high_value_confirm?: boolean;
}

export interface OrderPreview {
  previewId: string;
  items: CartItem[];
  restaurantNames: string[];
  subtotalInr: number;
  deliveryFeeInr: number;
  taxInr: number;
  totalInr: number;
  requiresHighValueConfirm: boolean;
  deliveryAddress: string;
  city: CityName;
  estimatedMins: number;
  dietaryChecked: DietaryPreference;
  allergensChecked: AllergenKey[];
  withinBudget: boolean;
  budgetLimitInr: number;
  reviewWarning?: ReviewAnalysis | null;
  createdAt: string;
  expiresAt: string;
}

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface OrderStatusEvent {
  status: OrderStatus;
  timestamp: string;
}

export type PaymentMethodType = 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod';
export type PaymentStatus = 'paid' | 'pending_cod';
export type CardBrand = 'Visa' | 'Mastercard' | 'RuPay' | 'Amex' | 'Other';

export interface SavedPaymentMethod {
  id: string;
  userId: string;
  type: Exclude<PaymentMethodType, 'cod'>;
  label: string;
  upiId?: string;
  cardBrand?: CardBrand;
  cardLast4?: string;
  cardHolder?: string;
  cardExpiry?: string;
  bankName?: string;
  walletProvider?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface OrderPaymentInfo {
  methodId?: string;
  type: PaymentMethodType;
  label: string;
  maskedDetail: string;
  status: PaymentStatus;
  simulated: true;
  transactionRef: string;
  paidAt?: string;
}

export interface PaymentSelectionInput {
  methodId?: string;
  type?: PaymentMethodType;
  upiId?: string;
  cardBrand?: CardBrand;
  cardLast4?: string;
  cardHolder?: string;
  cardExpiry?: string;
  bankName?: string;
  walletProvider?: string;
}

export interface Order {
  orderId: string;
  previewId: string;
  items: CartItem[];
  restaurantNames: string[];
  restaurantId?: string;
  restaurantLat?: number;
  restaurantLng?: number;
  deliveryLat?: number;
  deliveryLng?: number;
  city?: CityName;
  subtotalInr: number;
  deliveryFeeInr: number;
  taxInr: number;
  totalInr: number;
  deliveryAddress: string;
  estimatedMins: number;
  status: OrderStatus;
  stageStep: number;
  statusHistory?: OrderStatusEvent[];
  simulated?: boolean;
  payment?: OrderPaymentInfo;
  courier: {
    name: string;
    rating: number;
    trips: number;
    vehicle: string;
    phoneMasked: string;
  };
  createdAt: string;
  updatedAt: string;
  cancelledReason?: string;
}

export interface GenieMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  language?: PreferredLanguage;
  toolEvents?: Array<{
    name: string;
    args: Record<string, unknown>;
    ok: boolean;
    summary: string;
  }>;
  reviewWarning?: ReviewAnalysis | null;
  preview?: OrderPreview | null;
  order?: Order | null;
}

export interface GroupOrderItem {
  menuItemId: string;
  name: string;
  priceInr: number;
  quantity: number;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: AllergenKey[];
  addedAt: string;
}

export interface GroupParticipantPublic {
  participantId: string;
  displayName: string;
  isHost: boolean;
  color: string;
  items: GroupOrderItem[];
  subtotalInr: number;
  joinedAt: string;
}

export interface GroupOrderPublic {
  groupId: string;
  title: string;
  hostName: string;
  restaurantId: string;
  restaurantName: string;
  city: CityName;
  status: 'open' | 'locked' | 'checked_out';
  participants: GroupParticipantPublic[];
  totalItemCount: number;
  subtotalInr: number;
  estimatedTaxInr: number;
  estimatedDeliveryInr: number;
  totalInr: number;
  sharePath?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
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

export interface ContextualSuggestions {
  city: CityName;
  timePeriod: 'breakfast' | 'lunch' | 'evening' | 'dinner' | 'late_night';
  timeLabel: string;
  istTime: string;
  weather: {
    available: boolean;
    temperatureC?: number;
    condition?: string;
    isRainy?: boolean;
    isHot?: boolean;
    isCool?: boolean;
    source: 'open-meteo' | 'time-only';
  };
  headline: string;
  subline: string;
  items: ContextualSuggestionItem[];
}

