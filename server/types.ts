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

// Official dataset v1 uses singular allergen identifiers.
export type AllergenKey =
  | 'peanut'
  | 'tree_nut'
  | 'dairy'
  | 'gluten'
  | 'soy'
  | 'shellfish'
  | 'egg';

export const ALL_ALLERGENS: AllergenKey[] = [
  'peanut',
  'tree_nut',
  'dairy',
  'gluten',
  'soy',
  'shellfish',
  'egg',
];

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string | null;
  authProvider: 'local' | 'google' | 'eval';
  googleSub?: string;
  city: CityName;
  deliveryAddress: string;
  dietaryPreference: DietaryPreference;
  allergens: AllergenKey[];
  defaultBudget: number;
  preferredLanguage?: PreferredLanguage;
  profileCompleted: boolean;
  mcpTokenVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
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

export interface RawRestaurant {
  id: string;
  name: string;
  city: CityName;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: CityName;
  cuisine: string;
  description: string;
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

export interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number; // 0 to 5
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  category: 'Popular' | 'Mains' | 'Combos' | 'Specials' | 'Regular';
  vegType: VegType;
  diet: DietaryPreference;
  jainFriendly: boolean;
  spiceLevel: number; // 0 to 5
  spiceLabel: 'Mild' | 'Medium' | 'Spicy';
  allergens: AllergenKey[];
  priceInr: number;
  prepTimeMins: number;
  rating: number;
  imageUrl?: string;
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

export interface UserCart {
  userId: string;
  items: CartItem[];
  updatedAt: string;
}

export interface OrderPreview {
  previewId: string;
  userId: string;
  cartHash: string;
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
  consumed: boolean;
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

export interface OrderCourier {
  name: string;
  rating: number;
  trips: number;
  vehicle: string;
  phoneMasked: string;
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

export interface Order {
  orderId: string;
  previewId: string;
  userId: string;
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
  courier: OrderCourier;
  createdAt: string;
  updatedAt: string;
  cancelledReason?: string;
}

export interface GenieChatMessage {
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

export interface GenieSession {
  userId: string;
  previousInteractionId?: string;
  messages: GenieChatMessage[];
  updatedAt: string;
}

export interface PasswordResetRecord {
  email: string;
  tokenHash: string;
  codePreview: string;
  expiresAt: string;
  used: boolean;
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

export interface GroupParticipant {
  participantId: string;
  participantTokenHash: string;
  displayName: string;
  isHost: boolean;
  color: string;
  items: GroupOrderItem[];
  joinedAt: string;
}

export interface GroupOrder {
  groupId: string;
  shareTokenHash: string;
  title: string;
  hostUserId: string;
  hostName: string;
  restaurantId: string;
  restaurantName: string;
  city: CityName;
  status: 'open' | 'locked' | 'checked_out';
  participants: GroupParticipant[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface DatabaseSchema {
  users: Record<string, UserProfile>;
  emailIndex: Record<string, string>;
  carts: Record<string, UserCart>;
  previews: Record<string, OrderPreview>;
  orders: Record<string, Order>;
  genieSessions: Record<string, GenieSession>;
  passwordResets: Record<string, PasswordResetRecord>;
  paymentMethods?: Record<string, SavedPaymentMethod>;
  groupOrders?: Record<string, GroupOrder>;
}

export interface OfficialIntent {
  id: number;
  profile: {
    diet: string;
    allergens: string[];
    city: CityName;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

export interface EvalCaseResult {
  id: string;
  category: string;
  city: string;
  diet: string;
  allergens: string[];
  intent: string;
  toolSequence: string[];
  expectedOutcome: string;
  actualOutcome: string;
  passed: boolean;
  details: string;
  durationMs: number;
}
