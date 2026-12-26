import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  clearSessionCookie,
  createAuthMiddleware,
  hashPassword,
  isSameOriginRequest,
  isValidEmail,
  setSessionCookie,
  signToken,
  toPublicUser,
  validatePasswordStrength,
  verifyGoogleIdToken,
  verifyPassword,
} from './server/auth';
import {
  addPaymentMethodForUser,
  advanceOrderStageForUser,
  cancelUserOrder,
  clearGenieSession,
  confirmOrderDeliveryForUser,
  consumePasswordReset,
  createPasswordReset,
  createUser,
  deletePaymentMethodForUser,
  getCart,
  getGenieSession,
  getOrderById,
  getUserByEmail,
  getUserById,
  listActiveOrderIdsForUser,
  listOrdersForUser,
  listPaymentMethodsForUser,
  sanitizeAllergens,
  sanitizeCity,
  sanitizeDiet,
  sanitizeLanguage,
  setDefaultPaymentMethodForUser,
  updateUserProfile,
} from './server/store';
import { getDatasetStats, OFFICIAL_INTENTS } from './server/catalog';
import { subscribeUserOrders } from './server/orderEvents';
import {
  executeMcpTool,
  getRestaurantsForUi,
  MCP_TOOL_DEFINITIONS,
} from './server/mcpTools';
import { runAllEvalCases } from './server/evalCases';
import { runGenieTurn } from './server/genie';
import { subscribeGroupUpdates } from './server/groupEvents';
import {
  createGroupOrder,
  getGroupMenuCatalog,
  joinGroupOrder,
  listGroupsForHost,
  setGroupStatus,
  toPublicGroup,
  updateGroupItem,
  verifyGroupAccess,
} from './server/groupStore';
import { getContextualSuggestions } from './server/weatherSuggestions';
import { UserProfile } from './server/types';

type AuthedRequest = express.Request & {
  user: UserProfile;
  authTokenType: 'session' | 'mcp';
};

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Origin verification for cookie-bearing state-changing requests
app.use((req, res, next) => {
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const hasBearer = req.headers.authorization?.startsWith('Bearer ');
  if (isMutation && !hasBearer && req.headers.cookie && !isSameOriginRequest(req)) {
    res.status(403).json({ error: 'Cross-origin state-changing request rejected.' });
    return;
  }
  next();
});

const requireAuth = createAuthMiddleware(getUserById);

// --- Auth Public Config ---
app.get('/api/auth/config', (_req, res) => {
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  res.json({
    googleEnabled: Boolean(googleClientId),
    googleClientId: googleClientId || null,
  });
});

// --- M1: Auth Registration ---
app.post('/api/auth/signup', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const acceptedTerms = req.body?.acceptedTerms === true;

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const pwError = validatePasswordStrength(password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }
  if (confirmPassword && password !== confirmPassword) {
    res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    return;
  }
  if (!acceptedTerms) {
    res.status(400).json({ error: 'Please agree to the Terms and Conditions to create an account.' });
    return;
  }
  if (getUserByEmail(email)) {
    res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    return;
  }

  const user = createUser({
    fullName,
    email,
    passwordHash: hashPassword(password),
    authProvider: 'local',
    profileCompleted: false,
  });

  const token = signToken(user, 'session', 60 * 60 * 24 * 7);
  setSessionCookie(res, token, 60 * 60 * 24 * 7);
  res.status(201).json({
    token,
    user: toPublicUser(user),
    message: 'Account created successfully! Complete your dietary profile to get started.',
  });
});

// --- M1: Auth Login ---
app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rememberMe = req.body?.rememberMe === true;

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Please enter your password.' });
    return;
  }

  const user = getUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password. Please check your credentials and try again.' });
    return;
  }

  const ttl = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = signToken(user, 'session', ttl);
  if (rememberMe) {
    setSessionCookie(res, token, ttl);
  } else {
    clearSessionCookie(res);
  }

  res.json({
    token,
    user: toPublicUser(user),
    message: `Welcome back, ${user.fullName}!`,
  });
});

// --- M1: Google OAuth 2.0 ID Token Verification ---
app.post('/api/auth/google', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  if (!clientId) {
    res.status(503).json({
      error: 'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID in Settings > Secrets to enable verified Google sign-in.',
    });
    return;
  }
  if (!idToken) {
    res.status(400).json({ error: 'Missing Google ID token.' });
    return;
  }

  try {
    const info = await verifyGoogleIdToken(idToken, clientId);
    if (!info) {
      res.status(401).json({ error: 'Google token verification failed. Please try signing in again.' });
      return;
    }
    let user = getUserByEmail(info.email);
    if (!user) {
      user = createUser({
        fullName: info.name,
        email: info.email,
        passwordHash: null,
        authProvider: 'google',
        googleSub: info.sub,
        profileCompleted: false,
      });
    } else if (!user.googleSub) {
      updateUserProfile(user.id, { googleSub: info.sub });
    }
    const token = signToken(user, 'session', 60 * 60 * 24 * 14);
    setSessionCookie(res, token, 60 * 60 * 24 * 14);
    res.json({
      token,
      user: toPublicUser(user),
      message: `Signed in with Google as ${user.fullName}.`,
    });
  } catch {
    res.status(502).json({ error: 'Unable to verify Google credentials right now. Please try again.' });
  }
});

// --- Password Recovery Flow ---
app.post('/api/auth/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const user = getUserByEmail(email);
  if (!user || user.authProvider !== 'local') {
    // Avoid disclosing account existence
    res.json({
      message: 'If a local account matches that email, a 6-digit recovery code has been prepared.',
    });
    return;
  }
  const rec = createPasswordReset(email);
  res.json({
    message: 'If a local account matches that email, a 6-digit recovery code has been prepared.',
    ...(!isProduction ? { demoRecoveryCode: rec.codePreview } : {}),
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!isValidEmail(email) || !code) {
    res.status(400).json({ error: 'Email and 6-digit recovery code are required.' });
    return;
  }
  const pwError = validatePasswordStrength(newPassword);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }
  if (!consumePasswordReset(email, code)) {
    res.status(400).json({ error: 'Invalid or expired recovery code.' });
    return;
  }
  const user = getUserByEmail(email);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  updateUserProfile(user.id, { passwordHash: hashPassword(newPassword) });
  res.json({ message: 'Your password has been updated. You can now log in.' });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ message: 'Signed out cleanly.' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  res.json({ user: toPublicUser(user) });
});

// --- M1: User Profile ---
app.put('/api/profile', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const updated = updateUserProfile(user.id, {
    fullName: typeof req.body?.fullName === 'string' ? req.body.fullName : undefined,
    city: req.body?.city ? sanitizeCity(req.body.city) : undefined,
    deliveryAddress: typeof req.body?.deliveryAddress === 'string' ? req.body.deliveryAddress : undefined,
    dietaryPreference: req.body?.dietaryPreference ? sanitizeDiet(req.body.dietaryPreference) : undefined,
    allergens: req.body?.allergens !== undefined ? sanitizeAllergens(req.body.allergens) : undefined,
    defaultBudget: typeof req.body?.defaultBudget === 'number' ? req.body.defaultBudget : undefined,
    preferredLanguage: req.body?.preferredLanguage ? sanitizeLanguage(req.body.preferredLanguage) : undefined,
    profileCompleted: true,
  });
  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toPublicUser(updated), message: 'Profile and safety guardrails saved.' });
});

// --- Per-User MCP Bearer Token Management ---
app.post('/api/auth/mcp-token', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const rotate = req.body?.rotate === true;
  const targetUser = rotate ? updateUserProfile(user.id, { rotateMcpToken: true })! : user;
  const mcpToken = signToken(targetUser, 'mcp', 60 * 60 * 24 * 30);
  res.json({
    mcpToken,
    tokenVersion: targetUser.mcpTokenVersion,
    expiresInDays: 30,
    endpoint: '/api/mcp/rpc',
  });
});

// --- M2: Commerce API (Restaurants, Menus, Cart, Orders) ---
app.get('/api/restaurants', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const city = typeof req.query.city === 'string' ? req.query.city : undefined;
  const cuisine = typeof req.query.cuisine === 'string' ? req.query.cuisine : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const onlyOpen = req.query.onlyOpen === 'true';

  const restaurants = getRestaurantsForUi({
    city,
    cuisine,
    q,
    onlyOpen,
  });

  res.json({
    restaurants,
    stats: getDatasetStats(),
    userCity: user.city,
    userDiet: user.dietaryPreference,
    userAllergens: user.allergens,
  });
});

app.get('/api/restaurants/:id/menu', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('get_menu', { restaurant_id: req.params.id, include_unsafe: true }, user);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json(result.data);
});

app.get('/api/cart', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('view_cart', {}, user);
  res.json(result.data);
});

app.post('/api/cart/items', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('add_to_cart', {
    menu_item_id: req.body?.menuItemId ?? req.body?.menu_item_id,
    quantity: req.body?.quantity ?? 1,
    mode: req.body?.mode ?? 'add',
    replace_item_id: req.body?.replaceItemId ?? req.body?.replace_item_id,
  }, user);
  if (!result.ok) {
    res.status(result.guardrailViolation ? 400 : 404).json({
      error: result.error,
      guardrailViolation: Boolean(result.guardrailViolation),
      reasons: result.reasons ?? [],
    });
    return;
  }
  res.json(result.data);
});

app.post('/api/orders/preview', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('preview_order', {
    delivery_address: req.body?.deliveryAddress,
  }, user);
  if (!result.ok) {
    res.status(400).json({ error: result.error, guardrailViolation: Boolean(result.guardrailViolation) });
    return;
  }
  res.json({ preview: result.preview, ...result.data });
});

app.post('/api/orders/place', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('place_order', {
    preview_id: req.body?.previewId ?? req.body?.preview_id,
    confirmation: req.body?.confirmation,
    confirm_high_value: req.body?.confirmHighValue ?? req.body?.confirm_high_value,
    payment: req.body?.payment,
  }, user);
  if (!result.ok) {
    res.status(400).json({ error: result.error, guardrailViolation: Boolean(result.guardrailViolation), reasons: result.reasons ?? [] });
    return;
  }
  res.status(201).json({ order: result.order, ...result.data });
});

app.get('/api/orders', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  res.json({ orders: listOrdersForUser(user.id) });
});

// Real-time Server-Sent Events (SSE) stream for authenticated user's order updates
app.get('/api/orders/stream', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('orders:snapshot', {
    orders: listOrdersForUser(user.id),
    simulated: true,
    timestamp: new Date().toISOString(),
  });

  const unsubscribe = subscribeUserOrders(user.id, (evt) => {
    sendEvent('order:update', {
      order: evt.order,
      reason: evt.reason,
      simulated: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Periodic simulator tick so elapsed-time stage transitions push over SSE immediately
  const simTick = setInterval(() => {
    const activeIds = listActiveOrderIdsForUser(user.id);
    for (const orderId of activeIds) {
      getOrderById(orderId);
    }
    res.write(': keepalive\n\n');
  }, 4000);

  req.on('close', () => {
    clearInterval(simTick);
    unsubscribe();
    res.end();
  });
});

app.get('/api/orders/:orderId', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const order = getOrderById(req.params.orderId);
  if (!order || order.userId !== user.id) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({ order });
});

app.post('/api/orders/:orderId/cancel', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool('cancel_order', {
    order_id: req.params.orderId,
    reason: req.body?.reason,
  }, user);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ order: result.order });
});

// Simulator control to advance delivery stage immediately over SSE
app.post('/api/orders/:orderId/advance', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const updated = advanceOrderStageForUser(req.params.orderId, user.id);
  if (!updated) {
    res.status(404).json({ error: 'Active order not found.' });
    return;
  }
  res.json({ order: updated });
});

// Explicit user confirmation of order receipt (marks delivered & settles COD)
app.post('/api/orders/:orderId/confirm-delivery', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const updated = confirmOrderDeliveryForUser(req.params.orderId, user.id);
  if (!updated) {
    res.status(404).json({ error: 'Active order not found.' });
    return;
  }
  res.json({ order: updated });
});

// --- Saved Payment Methods (Simulated/Masked — never stores raw PAN or CVV) ---
app.get('/api/payments/methods', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  res.json({ methods: listPaymentMethodsForUser(user.id), simulated: true });
});

app.post('/api/payments/methods', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const rawType = typeof req.body?.type === 'string' ? req.body.type.trim() : '';
  if (!['upi', 'card', 'netbanking', 'wallet'].includes(rawType)) {
    res.status(400).json({ error: 'Unsupported payment method type.' });
    return;
  }
  // Never accept raw full card numbers or CVV fields
  if (typeof req.body?.cardNumber === 'string' && req.body.cardNumber.replace(/\D/g, '').length > 4) {
    res.status(400).json({ error: 'Send only the masked last 4 digits of a card (never a full card number).' });
    return;
  }
  const result = addPaymentMethodForUser(user.id, {
    type: rawType as 'upi' | 'card' | 'netbanking' | 'wallet',
    label: typeof req.body?.label === 'string' ? req.body.label : undefined,
    upiId: typeof req.body?.upiId === 'string' ? req.body.upiId : undefined,
    cardBrand: typeof req.body?.cardBrand === 'string' ? req.body.cardBrand : undefined,
    cardLast4: typeof req.body?.cardLast4 === 'string' ? req.body.cardLast4 : undefined,
    cardHolder: typeof req.body?.cardHolder === 'string' ? req.body.cardHolder : undefined,
    cardExpiry: typeof req.body?.cardExpiry === 'string' ? req.body.cardExpiry : undefined,
    bankName: typeof req.body?.bankName === 'string' ? req.body.bankName : undefined,
    walletProvider: typeof req.body?.walletProvider === 'string' ? req.body.walletProvider : undefined,
    isDefault: Boolean(req.body?.isDefault),
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json({
    method: result.method,
    methods: listPaymentMethodsForUser(user.id),
  });
});

app.put('/api/payments/methods/:methodId/default', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const updated = setDefaultPaymentMethodForUser(user.id, req.params.methodId);
  if (!updated) {
    res.status(404).json({ error: 'Payment method not found.' });
    return;
  }
  res.json({
    method: updated,
    methods: listPaymentMethodsForUser(user.id),
  });
});

app.delete('/api/payments/methods/:methodId', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const deleted = deletePaymentMethodForUser(user.id, req.params.methodId);
  if (!deleted) {
    res.status(404).json({ error: 'Payment method not found.' });
    return;
  }
  res.json({ methods: listPaymentMethodsForUser(user.id) });
});

// --- Time-of-Day & Live Weather Suggestions ---
app.get('/api/suggestions/context', requireAuth, async (req, res) => {
  const { user } = req as AuthedRequest;
  const rawCity = typeof req.query?.city === 'string' && req.query.city.trim()
    ? sanitizeCity(req.query.city)
    : user.city;
  try {
    const result = await getContextualSuggestions(user, rawCity);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load contextual suggestions.' });
  }
});

// --- Real-Time Shared-Link Group Orders (SSE) ---
app.get('/api/groups', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  res.json({ groups: listGroupsForHost(user.id) });
});

app.post('/api/groups', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const restaurantId = typeof req.body?.restaurantId === 'string' ? req.body.restaurantId.trim() : '';
  const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
  if (!restaurantId) {
    res.status(400).json({ error: 'Please select an open restaurant to start a group order.' });
    return;
  }
  const created = createGroupOrder(user, restaurantId, title);
  if (!created.ok) {
    res.status(400).json({ error: created.error });
    return;
  }
  res.status(201).json(created);
});

app.get('/api/groups/:groupId', (req, res) => {
  const groupId = req.params.groupId.trim().toUpperCase();
  const shareToken = typeof req.query?.token === 'string' ? req.query.token : (typeof req.headers['x-group-token'] === 'string' ? req.headers['x-group-token'] : undefined);
  const access = verifyGroupAccess(groupId, shareToken);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  res.json({
    group: toPublicGroup(access.group),
    menu: getGroupMenuCatalog(access.group),
  });
});

app.get('/api/groups/:groupId/stream', (req, res) => {
  const groupId = req.params.groupId.trim().toUpperCase();
  const shareToken = typeof req.query?.token === 'string' ? req.query.token : (typeof req.headers['x-group-token'] === 'string' ? req.headers['x-group-token'] : undefined);
  const access = verifyGroupAccess(groupId, shareToken);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  send('group:snapshot', {
    group: toPublicGroup(access.group),
    timestamp: new Date().toISOString(),
  });

  const unsubscribe = subscribeGroupUpdates(groupId, (evt) => {
    send('group:update', {
      reason: evt.reason,
      actorName: evt.actorName,
      group: evt.payload,
      timestamp: new Date().toISOString(),
    });
  });

  const keepalive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(keepalive);
    unsubscribe();
    res.end();
  });
});

app.post('/api/groups/:groupId/join', (req, res) => {
  const groupId = req.params.groupId.trim().toUpperCase();
  const shareToken = typeof req.body?.shareToken === 'string' ? req.body.shareToken : (typeof req.headers['x-group-token'] === 'string' ? req.headers['x-group-token'] : undefined);
  const access = verifyGroupAccess(groupId, shareToken);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
  const joined = joinGroupOrder(access.group, displayName);
  if (!joined.ok) {
    res.status(400).json({ error: joined.error });
    return;
  }
  res.status(201).json(joined);
});

app.post('/api/groups/:groupId/items', (req, res) => {
  const groupId = req.params.groupId.trim().toUpperCase();
  const shareToken = typeof req.body?.shareToken === 'string' ? req.body.shareToken : (typeof req.headers['x-group-token'] === 'string' ? req.headers['x-group-token'] : undefined);
  const access = verifyGroupAccess(groupId, shareToken);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  const participantId = typeof req.body?.participantId === 'string' ? req.body.participantId.trim() : '';
  const participantToken = typeof req.body?.participantToken === 'string' ? req.body.participantToken.trim() : undefined;
  const menuItemId = typeof req.body?.menuItemId === 'string' ? req.body.menuItemId.trim() : '';
  const quantity = Number(req.body?.quantity);
  if (!participantId || !menuItemId) {
    res.status(400).json({ error: 'participantId and menuItemId are required.' });
    return;
  }
  const updated = updateGroupItem(access.group, participantId, menuItemId, quantity, {
    participantToken,
    isHost: access.isHost,
  });
  if (!updated.ok) {
    res.status(updated.status).json({ error: updated.error });
    return;
  }
  res.json(updated);
});

app.post('/api/groups/:groupId/status', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const groupId = req.params.groupId.trim().toUpperCase();
  const access = verifyGroupAccess(groupId, undefined, user.id);
  if (!access.ok || !access.isHost) {
    res.status(403).json({ error: 'Only the group host can lock or unlock this order.' });
    return;
  }
  const next = req.body?.status;
  if (next !== 'open' && next !== 'locked') {
    res.status(400).json({ error: 'Status must be "open" or "locked".' });
    return;
  }
  res.json({ group: setGroupStatus(access.group, next) });
});

app.post('/api/groups/:groupId/merge-to-cart', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const groupId = req.params.groupId.trim().toUpperCase();
  const access = verifyGroupAccess(groupId, undefined, user.id);
  if (!access.ok || !access.isHost) {
    res.status(403).json({ error: 'Only the group host can merge items into checkout.' });
    return;
  }
  const aggregated = new Map<string, number>();
  for (const p of access.group.participants) {
    for (const item of p.items) {
      aggregated.set(item.menuItemId, (aggregated.get(item.menuItemId) ?? 0) + item.quantity);
    }
  }
  if (aggregated.size === 0) {
    res.status(400).json({ error: 'No items have been added to this group order yet.' });
    return;
  }

  const blocked: string[] = [];
  let addedCount = 0;
  for (const [menuItemId, qty] of aggregated.entries()) {
    const result = executeMcpTool('add_to_cart', { menu_item_id: menuItemId, quantity: qty, mode: 'set' }, user);
    if (!result.ok) {
      blocked.push(result.error || menuItemId);
    } else {
      addedCount += 1;
    }
  }
  if (addedCount === 0) {
    res.status(400).json({
      error: blocked[0] || 'None of the group items passed your dietary/allergen safety checks.',
      blocked,
    });
    return;
  }
  setGroupStatus(access.group, 'locked');
  const cartView = executeMcpTool('view_cart', {}, user).data;
  res.json({
    mergedCount: addedCount,
    blocked,
    cart: cartView,
    group: toPublicGroup(access.group),
  });
});

// --- M3: MCP Server (8 Required Tools + JSON-RPC 2.0) ---
app.get('/api/mcp/tools', requireAuth, (_req, res) => {
  res.json({
    protocol: 'MCP 2025-03-26',
    tools: MCP_TOOL_DEFINITIONS,
  });
});

app.post('/api/mcp/tools/:toolName', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const result = executeMcpTool(req.params.toolName, req.body?.arguments ?? req.body ?? {}, user);
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/mcp/rpc', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  const id = req.body?.id ?? null;
  const method = req.body?.method;
  const params = req.body?.params ?? {};

  if (method === 'tools/list') {
    res.json({
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOL_DEFINITIONS },
    });
    return;
  }

  if (method === 'tools/call') {
    const toolName = String(params.name || '');
    const toolArgs = (params.arguments && typeof params.arguments === 'object') ? params.arguments : {};
    const result = executeMcpTool(toolName, toolArgs, user);
    res.json({
      jsonrpc: '2.0',
      id,
      result: {
        isError: !result.ok,
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      },
    });
    return;
  }

  res.status(400).json({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method "${method}" not supported.` },
  });
});

// --- M4: Genie AI Assistant ---
app.get('/api/genie/history', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  res.json({
    messages: getGenieSession(user.id).messages,
    cart: getCart(user.id),
  });
});

app.delete('/api/genie/history', requireAuth, (req, res) => {
  const { user } = req as AuthedRequest;
  clearGenieSession(user.id);
  res.json({ message: 'Conversation cleared.' });
});

app.post('/api/genie/chat', requireAuth, async (req, res) => {
  const { user } = req as AuthedRequest;
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const language = req.body?.language ? sanitizeLanguage(req.body.language) : undefined;
  if (!message) {
    res.status(400).json({ error: 'Please enter a message for Genie.' });
    return;
  }
  try {
    const result = await runGenieTurn(user, message, language);
    const cartData = executeMcpTool('view_cart', {}, user).data;
    res.status(result.errorStatus ?? 200).json({
      reply: result.reply,
      messages: result.sessionMessages,
      cart: cartData,
      orders: listOrdersForUser(user.id),
      preferredLanguage: getUserById(user.id)?.preferredLanguage ?? 'auto',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Genie encountered an error processing your request.';
    res.status(502).json({ error: msg });
  }
});

// --- M6: Official Competition Evaluation Contract ---
app.post('/api/eval/token', (req, res) => {
  const city = sanitizeCity(req.body?.city ?? 'Bengaluru');
  const diet = sanitizeDiet(req.body?.diet ?? req.body?.dietary_preference ?? req.body?.dietaryPreference ?? 'Veg');
  const allergens = sanitizeAllergens(req.body?.allergens ?? []);
  const budgetRaw = Number(req.body?.budget ?? req.body?.default_budget ?? req.body?.defaultBudget ?? 400);
  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : 'Eval Harness User';
  const address = typeof req.body?.delivery_address === 'string'
    ? req.body.delivery_address.trim()
    : `100 Evaluation Rd, ${city}`;

  const rand = Math.random().toString(36).slice(2, 10);
  const user = createUser({
    fullName,
    email: `eval-${Date.now()}-${rand}@twiggy.local`,
    passwordHash: null,
    authProvider: 'eval',
    city,
    dietaryPreference: diet,
    allergens,
    defaultBudget: Number.isFinite(budgetRaw) && budgetRaw >= 100 ? budgetRaw : 400,
    deliveryAddress: address,
    profileCompleted: true,
  });

  const token = signToken(user, 'mcp', 60 * 60 * 24);
  res.status(201).json({
    token,
    token_type: 'Bearer',
    user: toPublicUser(user),
    mcp_endpoint: '/api/mcp/rpc',
    tools_count: MCP_TOOL_DEFINITIONS.length,
    dataset: getDatasetStats(),
  });
});

app.get('/api/eval/intents', requireAuth, (_req, res) => {
  res.json({
    stats: getDatasetStats(),
    intents: OFFICIAL_INTENTS,
  });
});

app.post('/api/eval/run', requireAuth, (_req, res) => {
  const summary = runAllEvalCases();
  res.json(summary);
});

// --- Dev Vite Middleware / Production Static Assets ---
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Twiggy Genie server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Twiggy Genie server:', err);
  process.exit(1);
});
