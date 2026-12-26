import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  ALL_CITIES,
  ALL_LANGUAGES,
  AllergenKey,
  CityName,
  CardBrand,
  DatabaseSchema,
  DietaryPreference,
  GenieSession,
  Order,
  OrderCourier,
  OrderPaymentInfo,
  OrderPreview,
  OrderStatus,
  PasswordResetRecord,
  PaymentMethodType,
  PreferredLanguage,
  SavedPaymentMethod,
  UserCart,
  UserProfile,
} from './types';
import { sha256Hex } from './auth';
import { getCityCenter, getRestaurantById, normalizeAllergen } from './catalog';
import { emitOrderUpdate } from './orderEvents';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'twiggy-store.json');

const COURIERS: OrderCourier[] = [
  { name: 'Arjun K.', rating: 4.9, trips: 1420, vehicle: 'EV Scooter · KA-01-EV-4821', phoneMasked: '+91 98*** **412' },
  { name: 'Priya S.', rating: 4.8, trips: 960, vehicle: 'EV Bike · KA-03-EV-2209', phoneMasked: '+91 97*** **805' },
  { name: 'Rohan M.', rating: 4.9, trips: 1840, vehicle: 'Scooter · MH-01-HN-7134', phoneMasked: '+91 99*** **119' },
  { name: 'Karthik V.', rating: 4.7, trips: 710, vehicle: 'EV Scooter · TN-09-EV-9022', phoneMasked: '+91 96*** **630' },
];

function emptyDb(): DatabaseSchema {
  return {
    users: {},
    emailIndex: {},
    carts: {},
    previews: {},
    orders: {},
    genieSessions: {},
    passwordResets: {},
    paymentMethods: {},
  };
}

let db: DatabaseSchema = loadDb();

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const users = parsed.users ?? {};
      // Backfill city & normalize legacy plural allergen keys on existing stored users
      for (const u of Object.values(users)) {
        if (!u.city || !ALL_CITIES.includes(u.city)) u.city = 'Bengaluru';
        u.allergens = sanitizeAllergens(u.allergens);
      }
      return {
        users,
        emailIndex: parsed.emailIndex ?? {},
        carts: parsed.carts ?? {},
        previews: parsed.previews ?? {},
        orders: parsed.orders ?? {},
        genieSessions: parsed.genieSessions ?? {},
        passwordResets: parsed.passwordResets ?? {},
        paymentMethods: parsed.paymentMethods ?? {},
      };
    }
  } catch {
    // Start fresh if store file is missing or unreadable
  }
  return emptyDb();
}

function saveDb(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    // Ignore transient disk errors in read-only environments
  }
}

export function sanitizeAllergens(input: unknown): AllergenKey[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<AllergenKey>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const norm = normalizeAllergen(item);
    if (norm) out.add(norm);
  }
  return Array.from(out);
}

export function sanitizeDiet(input: unknown): DietaryPreference {
  if (typeof input === 'string') {
    const val = input.trim().toLowerCase();
    if (val === 'jain') return 'Jain';
    if (val === 'non-veg' || val === 'nonveg' || val === 'non veg') return 'Non-Veg';
    if (val === 'veg' || val === 'vegetarian') return 'Veg';
  }
  return 'Veg';
}

export function sanitizeCity(input: unknown): CityName {
  if (typeof input === 'string') {
    const match = ALL_CITIES.find((c) => c.toLowerCase() === input.trim().toLowerCase());
    if (match) return match;
  }
  return 'Bengaluru';
}

export function sanitizeLanguage(input: unknown): PreferredLanguage {
  if (typeof input === 'string') {
    const cleaned = input.trim().toLowerCase() as PreferredLanguage;
    if (ALL_LANGUAGES.includes(cleaned)) return cleaned;
  }
  return 'auto';
}

export function getUserById(id: string): UserProfile | undefined {
  return db.users[id];
}

export function getUserByEmail(email: string): UserProfile | undefined {
  const normalized = email.trim().toLowerCase();
  const id = db.emailIndex[normalized];
  return id ? db.users[id] : undefined;
}

export function createUser(params: {
  fullName: string;
  email: string;
  passwordHash: string | null;
  authProvider: 'local' | 'google' | 'eval';
  googleSub?: string;
  city?: CityName;
  deliveryAddress?: string;
  dietaryPreference?: DietaryPreference;
  allergens?: AllergenKey[];
  defaultBudget?: number;
  profileCompleted?: boolean;
}): UserProfile {
  const email = params.email.trim().toLowerCase();
  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const city = params.city ? sanitizeCity(params.city) : 'Bengaluru';
  const user: UserProfile = {
    id,
    fullName: params.fullName.trim() || email.split('@')[0],
    email,
    passwordHash: params.passwordHash,
    authProvider: params.authProvider,
    googleSub: params.googleSub,
    city,
    deliveryAddress: params.deliveryAddress?.trim() || `12 MG Road, ${city}`,
    dietaryPreference: params.dietaryPreference ?? 'Veg',
    allergens: sanitizeAllergens(params.allergens ?? []),
    defaultBudget: typeof params.defaultBudget === 'number' && params.defaultBudget >= 50
      ? Math.round(params.defaultBudget)
      : 400,
    profileCompleted: params.profileCompleted ?? false,
    mcpTokenVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
  db.users[id] = user;
  db.emailIndex[email] = id;
  saveDb();
  return user;
}

export function updateUserProfile(
  userId: string,
  updates: {
    fullName?: string;
    city?: CityName;
    deliveryAddress?: string;
    dietaryPreference?: DietaryPreference;
    allergens?: AllergenKey[];
    defaultBudget?: number;
    preferredLanguage?: PreferredLanguage;
    profileCompleted?: boolean;
    passwordHash?: string;
    googleSub?: string;
    rotateMcpToken?: boolean;
  }
): UserProfile | undefined {
  const user = db.users[userId];
  if (!user) return undefined;
  if (typeof updates.fullName === 'string' && updates.fullName.trim()) {
    user.fullName = updates.fullName.trim().slice(0, 80);
  }
  if (updates.city) {
    user.city = sanitizeCity(updates.city);
  }
  if (typeof updates.deliveryAddress === 'string' && updates.deliveryAddress.trim()) {
    user.deliveryAddress = updates.deliveryAddress.trim().slice(0, 240);
  }
  if (updates.dietaryPreference) {
    user.dietaryPreference = sanitizeDiet(updates.dietaryPreference);
  }
  if (updates.allergens) {
    user.allergens = sanitizeAllergens(updates.allergens);
  }
  if (typeof updates.defaultBudget === 'number' && Number.isFinite(updates.defaultBudget)) {
    user.defaultBudget = Math.max(100, Math.min(20000, Math.round(updates.defaultBudget)));
  }
  if (updates.preferredLanguage) {
    user.preferredLanguage = sanitizeLanguage(updates.preferredLanguage);
  }
  if (typeof updates.profileCompleted === 'boolean') {
    user.profileCompleted = updates.profileCompleted;
  }
  if (updates.passwordHash) {
    user.passwordHash = updates.passwordHash;
  }
  if (updates.googleSub) {
    user.googleSub = updates.googleSub;
  }
  if (updates.rotateMcpToken) {
    user.mcpTokenVersion = (user.mcpTokenVersion || 1) + 1;
  }
  user.updatedAt = new Date().toISOString();
  saveDb();
  return user;
}

export function getCart(userId: string): UserCart {
  if (!db.carts[userId]) {
    db.carts[userId] = {
      userId,
      items: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return db.carts[userId];
}

export function saveCart(cart: UserCart): UserCart {
  cart.updatedAt = new Date().toISOString();
  db.carts[cart.userId] = cart;
  saveDb();
  return cart;
}

export function computeCartHash(cart: UserCart): string {
  const canonical = cart.items
    .map((i) => `${i.menuItemId}:${i.quantity}:${i.priceInr}`)
    .sort()
    .join('|');
  return sha256Hex(canonical);
}

export function createOrderPreview(preview: OrderPreview): OrderPreview {
  db.previews[preview.previewId] = preview;
  saveDb();
  return preview;
}

export function getOrderPreview(previewId: string): OrderPreview | undefined {
  return db.previews[previewId];
}

export function consumeOrderPreview(previewId: string): void {
  if (db.previews[previewId]) {
    db.previews[previewId].consumed = true;
    saveDb();
  }
}

const ALLOWED_CARD_BRANDS: CardBrand[] = ['Visa', 'Mastercard', 'RuPay', 'Amex', 'Other'];
const ALLOWED_BANKS = ['HDFC Bank', 'ICICI Bank', 'SBI', 'Axis Bank', 'Kotak Mahindra', 'Canara Bank'];
const ALLOWED_WALLETS = ['Twiggy Wallet', 'Paytm Wallet', 'Amazon Pay', 'PhonePe Wallet'];

function isValidUpiId(val: string): boolean {
  return /^[a-zA-Z0-9._-]{2,48}@[a-zA-Z]{2,24}$/.test(val.trim());
}

function isValidExpiry(val: string): boolean {
  const m = val.trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  return Boolean(m);
}

export function listPaymentMethodsForUser(userId: string): SavedPaymentMethod[] {
  const map = db.paymentMethods ?? {};
  return Object.values(map)
    .filter((pm) => pm.userId === userId)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.localeCompare(a.createdAt));
}

export interface AddPaymentMethodInput {
  type: Exclude<PaymentMethodType, 'cod'>;
  label?: string;
  upiId?: string;
  cardBrand?: string;
  cardLast4?: string;
  cardHolder?: string;
  cardExpiry?: string;
  bankName?: string;
  walletProvider?: string;
  isDefault?: boolean;
}

export function addPaymentMethodForUser(
  userId: string,
  input: AddPaymentMethodInput
): { ok: true; method: SavedPaymentMethod } | { ok: false; error: string } {
  if (!db.paymentMethods) db.paymentMethods = {};
  const existing = listPaymentMethodsForUser(userId);
  const now = new Date().toISOString();
  const id = `PM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const makeDefault = input.isDefault === true || existing.length === 0;

  let record: SavedPaymentMethod;
  if (input.type === 'upi') {
    const upiId = (input.upiId ?? '').trim().toLowerCase();
    if (!isValidUpiId(upiId)) {
      return { ok: false, error: 'Enter a valid UPI ID (for example: name@okaxis).' };
    }
    record = {
      id,
      userId,
      type: 'upi',
      label: (input.label ?? '').trim().slice(0, 32) || 'UPI',
      upiId,
      isDefault: makeDefault,
      createdAt: now,
    };
  } else if (input.type === 'card') {
    const last4 = (input.cardLast4 ?? '').trim();
    // Strict security check: refuse anything other than exact 4 trailing digits (never store raw PAN)
    if (!/^\d{4}$/.test(last4)) {
      return { ok: false, error: 'For safety, only the last 4 card digits are stored.' };
    }
    const expiry = (input.cardExpiry ?? '').trim();
    if (!isValidExpiry(expiry)) {
      return { ok: false, error: 'Enter card expiry in MM/YY format.' };
    }
    const brandRaw = (input.cardBrand ?? 'Visa').trim() as CardBrand;
    const cardBrand: CardBrand = ALLOWED_CARD_BRANDS.includes(brandRaw) ? brandRaw : 'Other';
    const cardHolder = (input.cardHolder ?? '').trim().slice(0, 48);
    record = {
      id,
      userId,
      type: 'card',
      label: (input.label ?? '').trim().slice(0, 32) || `${cardBrand} •••• ${last4}`,
      cardBrand,
      cardLast4: last4,
      cardHolder: cardHolder || undefined,
      cardExpiry: expiry,
      isDefault: makeDefault,
      createdAt: now,
    };
  } else if (input.type === 'netbanking') {
    const bankRaw = (input.bankName ?? '').trim();
    const bankName = ALLOWED_BANKS.includes(bankRaw) ? bankRaw : '';
    if (!bankName) {
      return { ok: false, error: 'Select a supported bank for Net Banking.' };
    }
    record = {
      id,
      userId,
      type: 'netbanking',
      label: (input.label ?? '').trim().slice(0, 32) || bankName,
      bankName,
      isDefault: makeDefault,
      createdAt: now,
    };
  } else if (input.type === 'wallet') {
    const walletRaw = (input.walletProvider ?? '').trim();
    const walletProvider = ALLOWED_WALLETS.includes(walletRaw) ? walletRaw : '';
    if (!walletProvider) {
      return { ok: false, error: 'Select a supported wallet provider.' };
    }
    record = {
      id,
      userId,
      type: 'wallet',
      label: (input.label ?? '').trim().slice(0, 32) || walletProvider,
      walletProvider,
      isDefault: makeDefault,
      createdAt: now,
    };
  } else {
    return { ok: false, error: 'Unsupported payment method type.' };
  }

  if (makeDefault) {
    for (const pm of existing) {
      db.paymentMethods[pm.id].isDefault = false;
    }
  }
  db.paymentMethods[id] = record;
  saveDb();
  return { ok: true, method: record };
}

export function setDefaultPaymentMethodForUser(userId: string, methodId: string): SavedPaymentMethod | null {
  const map = db.paymentMethods ?? {};
  const target = map[methodId];
  if (!target || target.userId !== userId) return null;
  for (const pm of Object.values(map)) {
    if (pm.userId === userId) pm.isDefault = pm.id === methodId;
  }
  saveDb();
  return target;
}

export function deletePaymentMethodForUser(userId: string, methodId: string): boolean {
  const map = db.paymentMethods ?? {};
  const target = map[methodId];
  if (!target || target.userId !== userId) return false;
  const wasDefault = target.isDefault;
  delete map[methodId];
  if (wasDefault) {
    const next = listPaymentMethodsForUser(userId)[0];
    if (next) map[next.id].isDefault = true;
  }
  saveDb();
  return true;
}

export interface OrderPaymentSelection {
  methodId?: string;
  type?: PaymentMethodType;
  upiId?: string;
  cardBrand?: CardBrand;
  cardLast4?: string;
  bankName?: string;
  walletProvider?: string;
}

export function resolveOrderPaymentInfo(
  userId: string,
  selection?: OrderPaymentSelection
): OrderPaymentInfo {
  const now = new Date().toISOString();
  const txRef = `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (selection?.methodId) {
    const saved = (db.paymentMethods ?? {})[selection.methodId];
    if (saved && saved.userId === userId) {
      const maskedDetail =
        saved.type === 'upi'
          ? saved.upiId || 'UPI'
          : saved.type === 'card'
          ? `${saved.cardBrand || 'Card'} •••• ${saved.cardLast4 || '0000'}`
          : saved.type === 'netbanking'
          ? saved.bankName || 'Net Banking'
          : saved.walletProvider || 'Wallet';
      return {
        methodId: saved.id,
        type: saved.type,
        label: saved.label,
        maskedDetail,
        status: 'paid',
        simulated: true,
        transactionRef: txRef,
        paidAt: now,
      };
    }
  }

  const reqType = selection?.type;
  if (reqType === 'upi') {
    const upi = selection?.upiId && isValidUpiId(selection.upiId) ? selection.upiId.trim().toLowerCase() : 'demo@upi';
    return {
      type: 'upi',
      label: 'UPI Instant Pay',
      maskedDetail: upi,
      status: 'paid',
      simulated: true,
      transactionRef: txRef,
      paidAt: now,
    };
  }
  if (reqType === 'card') {
    const last4 = selection?.cardLast4 && /^\d{4}$/.test(selection.cardLast4) ? selection.cardLast4 : '4242';
    const brand = selection?.cardBrand && ALLOWED_CARD_BRANDS.includes(selection.cardBrand) ? selection.cardBrand : 'Card';
    return {
      type: 'card',
      label: 'Credit / Debit Card',
      maskedDetail: `${brand} •••• ${last4}`,
      status: 'paid',
      simulated: true,
      transactionRef: txRef,
      paidAt: now,
    };
  }
  if (reqType === 'netbanking') {
    const bank = selection?.bankName && ALLOWED_BANKS.includes(selection.bankName) ? selection.bankName : 'HDFC Bank';
    return {
      type: 'netbanking',
      label: 'Net Banking',
      maskedDetail: bank,
      status: 'paid',
      simulated: true,
      transactionRef: txRef,
      paidAt: now,
    };
  }
  if (reqType === 'wallet') {
    const wallet = selection?.walletProvider && ALLOWED_WALLETS.includes(selection.walletProvider) ? selection.walletProvider : 'Twiggy Wallet';
    return {
      type: 'wallet',
      label: wallet,
      maskedDetail: `${wallet} (Simulated)`,
      status: 'paid',
      simulated: true,
      transactionRef: txRef,
      paidAt: now,
    };
  }
  if (reqType === 'cod') {
    return {
      type: 'cod',
      label: 'Cash on Delivery',
      maskedDetail: 'Pay cash or UPI on arrival',
      status: 'pending_cod',
      simulated: true,
      transactionRef: txRef,
    };
  }

  // Default fallback: user's saved default method if available, otherwise Cash on Delivery
  const userDefault = listPaymentMethodsForUser(userId)[0];
  if (userDefault) {
    return resolveOrderPaymentInfo(userId, { methodId: userDefault.id });
  }
  return {
    type: 'cod',
    label: 'Cash on Delivery',
    maskedDetail: 'Pay cash or UPI on arrival',
    status: 'pending_cod',
    simulated: true,
    transactionRef: txRef,
  };
}

export function createOrderFromPreview(
  preview: OrderPreview,
  paymentSelection?: OrderPaymentSelection
): Order {
  const orderId = `TWG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const courier = COURIERS[Math.floor(Math.random() * COURIERS.length)];
  const primaryRestId = preview.items[0]?.restaurantId;
  const primaryRest = primaryRestId ? getRestaurantById(primaryRestId) : undefined;
  const city = preview.city || primaryRest?.city || 'Bengaluru';
  const cityCenter = getCityCenter(city);
  const payment = resolveOrderPaymentInfo(preview.userId, paymentSelection);

  const order: Order = {
    orderId,
    previewId: preview.previewId,
    userId: preview.userId,
    items: preview.items.map((item) => ({ ...item })),
    restaurantNames: [...preview.restaurantNames],
    restaurantId: primaryRest?.id,
    restaurantLat: primaryRest?.lat ?? cityCenter.lat - 0.018,
    restaurantLng: primaryRest?.lng ?? cityCenter.lng - 0.022,
    deliveryLat: cityCenter.lat,
    deliveryLng: cityCenter.lng,
    city,
    subtotalInr: preview.subtotalInr,
    deliveryFeeInr: preview.deliveryFeeInr,
    taxInr: preview.taxInr,
    totalInr: preview.totalInr,
    deliveryAddress: preview.deliveryAddress,
    estimatedMins: preview.estimatedMins,
    status: 'placed',
    stageStep: 0,
    statusHistory: [{ status: 'placed', timestamp: now }],
    simulated: true,
    payment,
    courier,
    createdAt: now,
    updatedAt: now,
  };
  db.orders[orderId] = order;
  consumeOrderPreview(preview.previewId);
  saveCart({ userId: preview.userId, items: [], updatedAt: now });
  saveDb();
  emitOrderUpdate({ userId: order.userId, order, reason: 'created' });
  return order;
}

const ORDER_STAGES: OrderStatus[] = [
  'placed',
  'accepted',
  'preparing',
  'out_for_delivery',
  'delivered',
];

function appendStatusHistory(order: Order, nextStatus: OrderStatus, timestamp: string): void {
  if (!order.statusHistory) order.statusHistory = [{ status: order.status, timestamp: order.createdAt }];
  if (!order.statusHistory.some((h) => h.status === nextStatus)) {
    order.statusHistory.push({ status: nextStatus, timestamp });
  }
}

export function computeLiveOrderState(order: Order): Order {
  // Backfill coordinates and stage history for any orders created prior to v2 upgrade
  if (order.restaurantLat === undefined || order.deliveryLat === undefined) {
    const rest = order.restaurantId ? getRestaurantById(order.restaurantId) : undefined;
    const center = getCityCenter(order.city || rest?.city || 'Bengaluru');
    order.restaurantLat = rest?.lat ?? center.lat - 0.018;
    order.restaurantLng = rest?.lng ?? center.lng - 0.022;
    order.deliveryLat = center.lat;
    order.deliveryLng = center.lng;
    order.city = order.city || rest?.city || 'Bengaluru';
    order.simulated = true;
  }
  if (!order.statusHistory) {
    order.statusHistory = [{ status: order.status, timestamp: order.createdAt }];
  }
  // Normalize legacy status name if stored in older session JSON
  if ((order.status as string) === 'picked_up') {
    order.status = 'preparing';
    order.stageStep = 2;
  } else if ((order.status as string) === 'on_the_way') {
    order.status = 'out_for_delivery';
    order.stageStep = 3;
  }

  if (order.status === 'cancelled' || order.status === 'delivered') {
    return order;
  }

  const elapsedSec = Math.max(0, (Date.now() - new Date(order.createdAt).getTime()) / 1000);
  let targetStep = order.stageStep;
  if (elapsedSec >= 120) targetStep = Math.max(targetStep, 4);
  else if (elapsedSec >= 60) targetStep = Math.max(targetStep, 3);
  else if (elapsedSec >= 28) targetStep = Math.max(targetStep, 2);
  else if (elapsedSec >= 10) targetStep = Math.max(targetStep, 1);

  const nextStatus: OrderStatus = ORDER_STAGES[targetStep];
  if (nextStatus !== order.status || targetStep !== order.stageStep) {
    const now = new Date().toISOString();
    // Ensure intermediate stages are logged accurately in history
    for (let s = order.stageStep + 1; s <= targetStep; s += 1) {
      appendStatusHistory(order, ORDER_STAGES[s], now);
    }
    order.status = nextStatus;
    order.stageStep = targetStep;
    order.updatedAt = now;
    if (nextStatus === 'delivered' && order.payment && order.payment.status === 'pending_cod') {
      order.payment.status = 'paid';
      order.payment.paidAt = now;
    }
    saveDb();
    emitOrderUpdate({ userId: order.userId, order, reason: 'stage_changed' });
  }
  return order;
}

export function getOrderById(orderId: string): Order | undefined {
  const order = db.orders[orderId];
  return order ? computeLiveOrderState(order) : undefined;
}

export function listOrdersForUser(userId: string): Order[] {
  return Object.values(db.orders)
    .filter((o) => o.userId === userId)
    .map((o) => computeLiveOrderState(o))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function listActiveOrderIdsForUser(userId: string): string[] {
  return Object.values(db.orders)
    .filter((o) => o.userId === userId && o.status !== 'delivered' && o.status !== 'cancelled')
    .map((o) => o.orderId);
}

export function cancelUserOrder(orderId: string, userId: string, reason?: string): Order | null {
  const order = db.orders[orderId];
  if (!order || order.userId !== userId) return null;
  computeLiveOrderState(order);
  if (order.status === 'delivered' || order.status === 'cancelled' || order.status === 'out_for_delivery') {
    return order;
  }
  const now = new Date().toISOString();
  order.status = 'cancelled';
  order.cancelledReason = reason?.trim() || 'Cancelled by user';
  order.updatedAt = now;
  appendStatusHistory(order, 'cancelled', now);
  saveDb();
  emitOrderUpdate({ userId: order.userId, order, reason: 'cancelled' });
  return order;
}

export function advanceOrderStageForUser(orderId: string, userId: string): Order | null {
  const order = db.orders[orderId];
  if (!order || order.userId !== userId || order.status === 'cancelled' || order.status === 'delivered') {
    return null;
  }
  const nextStep = Math.min(4, order.stageStep + 1);
  const nextStatus = ORDER_STAGES[nextStep];
  const now = new Date().toISOString();
  order.stageStep = nextStep;
  order.status = nextStatus;
  order.updatedAt = now;
  if (nextStatus === 'delivered' && order.payment && order.payment.status === 'pending_cod') {
    order.payment.status = 'paid';
    order.payment.paidAt = now;
  }
  appendStatusHistory(order, nextStatus, now);
  saveDb();
  emitOrderUpdate({ userId: order.userId, order, reason: 'stage_changed' });
  return order;
}

export function confirmOrderDeliveryForUser(orderId: string, userId: string): Order | null {
  const order = db.orders[orderId];
  if (!order || order.userId !== userId || order.status === 'cancelled') {
    return null;
  }
  if (order.status === 'delivered') return order;
  const now = new Date().toISOString();
  for (let s = order.stageStep + 1; s <= 4; s += 1) {
    appendStatusHistory(order, ORDER_STAGES[s], now);
  }
  order.stageStep = 4;
  order.status = 'delivered';
  order.updatedAt = now;
  if (order.payment && order.payment.status === 'pending_cod') {
    order.payment.status = 'paid';
    order.payment.paidAt = now;
  }
  saveDb();
  emitOrderUpdate({ userId: order.userId, order, reason: 'stage_changed' });
  return order;
}

export function getGenieSession(userId: string): GenieSession {
  if (!db.genieSessions[userId]) {
    db.genieSessions[userId] = {
      userId,
      messages: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return db.genieSessions[userId];
}

export function saveGenieSession(session: GenieSession): void {
  session.updatedAt = new Date().toISOString();
  if (session.messages.length > 40) {
    session.messages = session.messages.slice(-40);
  }
  db.genieSessions[session.userId] = session;
  saveDb();
}

export function clearGenieSession(userId: string): void {
  db.genieSessions[userId] = {
    userId,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
  saveDb();
}

export function createPasswordReset(email: string): PasswordResetRecord {
  const normalized = email.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 999999));
  const record: PasswordResetRecord = {
    email: normalized,
    tokenHash: sha256Hex(code),
    codePreview: code,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    used: false,
  };
  db.passwordResets[normalized] = record;
  saveDb();
  return record;
}

export function consumePasswordReset(email: string, code: string): boolean {
  const normalized = email.trim().toLowerCase();
  const rec = db.passwordResets[normalized];
  if (!rec || rec.used) return false;
  if (new Date(rec.expiresAt).getTime() < Date.now()) return false;
  if (sha256Hex(code.trim()) !== rec.tokenHash) return false;
  rec.used = true;
  saveDb();
  return true;
}
