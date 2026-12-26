import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { sha256Hex } from './auth';
import { getMenuForRestaurant, getMenuItemById, getRestaurantById } from './catalog';
import { emitGroupUpdate } from './groupEvents';
import { GroupOrder, GroupOrderItem, GroupParticipant, UserProfile } from './types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const GROUP_FILE = path.join(DATA_DIR, 'twiggy-groups.json');

const PARTICIPANT_COLORS = [
  '#f96c06',
  '#5271ff',
  '#10b981',
  '#ec4899',
  '#8b5cf6',
  '#f59e0b',
  '#06b6d4',
  '#ef4444',
];

const GROUP_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_PARTICIPANTS = 25;
const MAX_QTY_PER_ITEM = 20;

let groups: Record<string, GroupOrder> = loadGroups();

function loadGroups(): Record<string, GroupOrder> {
  try {
    if (fs.existsSync(GROUP_FILE)) {
      return JSON.parse(fs.readFileSync(GROUP_FILE, 'utf8')) as Record<string, GroupOrder>;
    }
  } catch {
    // Start fresh if unreadable
  }
  return {};
}

function saveGroups(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${GROUP_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(groups, null, 2), 'utf8');
    fs.renameSync(tmp, GROUP_FILE);
  } catch {
    // Ignore transient disk errors
  }
}

function safeHashEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'utf8');
  const b = Buffer.from(bHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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
  city: GroupOrder['city'];
  status: GroupOrder['status'];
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

export function toPublicGroup(group: GroupOrder, rawShareToken?: string): GroupOrderPublic {
  let subtotalInr = 0;
  let totalItemCount = 0;

  const participants: GroupParticipantPublic[] = group.participants.map((p) => {
    const pSub = p.items.reduce((s, item) => s + item.priceInr * item.quantity, 0);
    const pCount = p.items.reduce((s, item) => s + item.quantity, 0);
    subtotalInr += pSub;
    totalItemCount += pCount;
    return {
      participantId: p.participantId,
      displayName: p.displayName,
      isHost: p.isHost,
      color: p.color,
      items: p.items,
      subtotalInr: pSub,
      joinedAt: p.joinedAt,
    };
  });

  const estimatedDeliveryInr = subtotalInr === 0 ? 0 : subtotalInr >= 499 ? 0 : 40;
  const estimatedTaxInr = Math.round(subtotalInr * 0.05);
  const totalInr = subtotalInr + estimatedDeliveryInr + estimatedTaxInr;

  return {
    groupId: group.groupId,
    title: group.title,
    hostName: group.hostName,
    restaurantId: group.restaurantId,
    restaurantName: group.restaurantName,
    city: group.city,
    status: group.status,
    participants,
    totalItemCount,
    subtotalInr,
    estimatedTaxInr,
    estimatedDeliveryInr,
    totalInr,
    sharePath: rawShareToken ? `/?group=${encodeURIComponent(group.groupId)}&token=${encodeURIComponent(rawShareToken)}` : undefined,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    expiresAt: group.expiresAt,
  };
}

function isExpired(group: GroupOrder): boolean {
  return new Date(group.expiresAt).getTime() < Date.now();
}

export function createGroupOrder(
  host: UserProfile,
  restaurantId: string,
  title?: string
): { ok: true; group: GroupOrderPublic; shareToken: string; hostParticipantToken: string; hostParticipantId: string } | { ok: false; error: string } {
  const rest = getRestaurantById(restaurantId);
  if (!rest) {
    return { ok: false, error: 'Selected restaurant was not found.' };
  }
  if (!rest.isOpen) {
    return { ok: false, error: `"${rest.name}" is currently closed and cannot accept group orders.` };
  }

  const now = new Date().toISOString();
  const groupId = `GRP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const shareToken = crypto.randomBytes(16).toString('base64url');
  const hostParticipantId = `PRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const hostParticipantToken = crypto.randomBytes(16).toString('base64url');

  const cleanTitle = (title ?? '').trim().slice(0, 60) || `${host.fullName.split(' ')[0]}'s Group Order`;

  const group: GroupOrder = {
    groupId,
    shareTokenHash: sha256Hex(shareToken),
    title: cleanTitle,
    hostUserId: host.id,
    hostName: host.fullName,
    restaurantId: rest.id,
    restaurantName: rest.name,
    city: rest.city,
    status: 'open',
    participants: [
      {
        participantId: hostParticipantId,
        participantTokenHash: sha256Hex(hostParticipantToken),
        displayName: host.fullName.slice(0, 32),
        isHost: true,
        color: PARTICIPANT_COLORS[0],
        items: [],
        joinedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(Date.now() + GROUP_TTL_MS).toISOString(),
  };

  groups[groupId] = group;
  saveGroups();

  return {
    ok: true,
    group: toPublicGroup(group, shareToken),
    shareToken,
    hostParticipantToken,
    hostParticipantId,
  };
}

export function getGroupOrderRaw(groupId: string): GroupOrder | undefined {
  const g = groups[groupId];
  if (!g) return undefined;
  return g;
}

export function verifyGroupAccess(
  groupId: string,
  shareToken?: string,
  hostUserId?: string
): { ok: true; group: GroupOrder; isHost: boolean } | { ok: false; status: number; error: string } {
  const group = groups[groupId];
  if (!group) {
    return { ok: false, status: 404, error: 'Group order not found.' };
  }
  if (isExpired(group)) {
    return { ok: false, status: 410, error: 'This group order link has expired.' };
  }
  const isHost = Boolean(hostUserId && group.hostUserId === hostUserId);
  if (isHost) {
    return { ok: true, group, isHost: true };
  }
  if (shareToken && safeHashEqual(sha256Hex(shareToken.trim()), group.shareTokenHash)) {
    return { ok: true, group, isHost: false };
  }
  return { ok: false, status: 403, error: 'Invalid or missing group order share token.' };
}

export function listGroupsForHost(userId: string): GroupOrderPublic[] {
  return Object.values(groups)
    .filter((g) => g.hostUserId === userId && !isExpired(g))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((g) => toPublicGroup(g));
}

export function joinGroupOrder(
  group: GroupOrder,
  displayNameRaw: string
): { ok: true; participant: GroupParticipantPublic; participantToken: string; group: GroupOrderPublic } | { ok: false; error: string } {
  if (group.status !== 'open') {
    return { ok: false, error: 'This group order is already locked for checkout.' };
  }
  if (group.participants.length >= MAX_PARTICIPANTS) {
    return { ok: false, error: `Group order is full (max ${MAX_PARTICIPANTS} participants).` };
  }
  const displayName = displayNameRaw.trim().slice(0, 32);
  if (!displayName) {
    return { ok: false, error: 'Please enter your name to join.' };
  }

  const now = new Date().toISOString();
  const participantId = `PRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const participantToken = crypto.randomBytes(16).toString('base64url');
  const color = PARTICIPANT_COLORS[group.participants.length % PARTICIPANT_COLORS.length];

  const participant: GroupParticipant = {
    participantId,
    participantTokenHash: sha256Hex(participantToken),
    displayName,
    isHost: false,
    color,
    items: [],
    joinedAt: now,
  };
  group.participants.push(participant);
  group.updatedAt = now;
  saveGroups();

  const pub = toPublicGroup(group);
  emitGroupUpdate({
    groupId: group.groupId,
    reason: 'participant_joined',
    actorName: displayName,
    payload: pub,
  });

  const pubParticipant = pub.participants.find((p) => p.participantId === participantId)!;
  return { ok: true, participant: pubParticipant, participantToken, group: pub };
}

export function updateGroupItem(
  group: GroupOrder,
  participantId: string,
  menuItemId: string,
  quantityRaw: number,
  options: { participantToken?: string; isHost?: boolean }
): { ok: true; group: GroupOrderPublic } | { ok: false; status: number; error: string } {
  if (group.status !== 'open') {
    return { ok: false, status: 400, error: 'This group order is locked. Ask the host to unlock it before editing.' };
  }
  const participant = group.participants.find((p) => p.participantId === participantId);
  if (!participant) {
    return { ok: false, status: 404, error: 'Participant not found in this group.' };
  }

  const authorized =
    options.isHost === true ||
    Boolean(
      options.participantToken &&
      safeHashEqual(sha256Hex(options.participantToken.trim()), participant.participantTokenHash)
    );
  if (!authorized) {
    return { ok: false, status: 403, error: 'You can only edit your own items in this group order.' };
  }

  const dish = getMenuItemById(menuItemId);
  if (!dish || dish.restaurantId !== group.restaurantId) {
    return { ok: false, status: 400, error: 'Dish does not belong to this group order restaurant.' };
  }

  const rest = getRestaurantById(group.restaurantId);
  if (!rest || !rest.isOpen) {
    return { ok: false, status: 400, error: `"${group.restaurantName}" is currently closed.` };
  }

  const qty = Math.floor(Number(quantityRaw));
  if (!Number.isFinite(qty) || qty < 0 || qty > MAX_QTY_PER_ITEM) {
    return { ok: false, status: 400, error: `Quantity must be between 0 and ${MAX_QTY_PER_ITEM}.` };
  }

  const now = new Date().toISOString();
  const idx = participant.items.findIndex((i) => i.menuItemId === menuItemId);
  if (qty === 0) {
    if (idx !== -1) participant.items.splice(idx, 1);
  } else if (idx !== -1) {
    // Always refresh authoritative price from catalog
    participant.items[idx].quantity = qty;
    participant.items[idx].priceInr = dish.priceInr;
  } else {
    participant.items.push({
      menuItemId: dish.id,
      name: dish.name,
      priceInr: dish.priceInr,
      quantity: qty,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      spiceLevel: dish.spiceLevel,
      allergens: dish.allergens,
      addedAt: now,
    });
  }

  group.updatedAt = now;
  saveGroups();
  const pub = toPublicGroup(group);
  emitGroupUpdate({
    groupId: group.groupId,
    reason: 'item_updated',
    actorName: participant.displayName,
    payload: pub,
  });
  return { ok: true, group: pub };
}

export function setGroupStatus(
  group: GroupOrder,
  status: GroupOrder['status']
): GroupOrderPublic {
  group.status = status;
  group.updatedAt = new Date().toISOString();
  saveGroups();
  const pub = toPublicGroup(group);
  emitGroupUpdate({
    groupId: group.groupId,
    reason: 'status_changed',
    payload: pub,
  });
  return pub;
}

export function getGroupMenuCatalog(group: GroupOrder) {
  return getMenuForRestaurant(group.restaurantId).map((d) => ({
    menuItemId: d.id,
    name: d.name,
    category: d.category,
    priceInr: d.priceInr,
    vegType: d.vegType,
    jainFriendly: d.jainFriendly,
    spiceLevel: d.spiceLevel,
    spiceLabel: d.spiceLabel,
    allergens: d.allergens,
    prepTimeMins: d.prepTimeMins,
    rating: d.rating,
  }));
}
