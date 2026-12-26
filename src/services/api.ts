// Hold active session token strictly in memory (never in localStorage/sessionStorage).
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  guardrailViolation?: boolean;
  reasons?: string[];

  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.guardrailViolation = Boolean(data?.guardrailViolation);
    this.reasons = Array.isArray(data?.reasons) ? (data.reasons as string[]) : undefined;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TwiggyGenie',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export interface OrderStreamHandlers {
  onSnapshot?: (orders: unknown[]) => void;
  onOrderUpdate?: (payload: { order: unknown; reason: string; simulated: boolean }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export function subscribeOrderStream(handlers: OrderStreamHandlers): () => void {
  let aborted = false;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const connect = async () => {
    if (aborted) return;
    controller = new AbortController();
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'X-Requested-With': 'TwiggyGenie',
    };
    if (inMemoryToken) {
      headers.Authorization = `Bearer ${inMemoryToken}`;
    }

    try {
      const res = await fetch('/api/orders/stream', {
        method: 'GET',
        headers,
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }
      attempt = 0;
      handlers.onConnectionChange?.(true);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith(':')) continue;
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length === 0) continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
            if (eventName === 'orders:snapshot' && Array.isArray(parsed.orders)) {
              handlers.onSnapshot?.(parsed.orders);
            } else if (eventName === 'order:update' && parsed.order) {
              handlers.onOrderUpdate?.({
                order: parsed.order,
                reason: String(parsed.reason || 'stage_changed'),
                simulated: Boolean(parsed.simulated),
              });
            }
          } catch {
            // Skip malformed frame
          }
        }
      }
    } catch {
      // Reconnect with bounded backoff unless unmounted
    } finally {
      handlers.onConnectionChange?.(false);
      if (!aborted) {
        const delay = Math.min(10000, 1500 * Math.pow(1.5, attempt));
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
      }
    }
  };

  connect();

  return () => {
    aborted = true;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
  };
}

export interface GroupStreamHandlers {
  onSnapshot?: (group: unknown) => void;
  onUpdate?: (payload: { group: unknown; reason: string; actorName?: string }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export function subscribeGroupStream(
  groupId: string,
  shareToken: string,
  handlers: GroupStreamHandlers
): () => void {
  let aborted = false;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const connect = async () => {
    if (aborted) return;
    controller = new AbortController();
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/stream`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          'X-Requested-With': 'TwiggyGenie',
          'x-group-token': shareToken,
        },
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Group SSE HTTP ${res.status}`);
      }
      attempt = 0;
      handlers.onConnectionChange?.(true);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith(':')) continue;
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length === 0) continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
            if (eventName === 'group:snapshot' && parsed.group) {
              handlers.onSnapshot?.(parsed.group);
            } else if (eventName === 'group:update' && parsed.group) {
              handlers.onUpdate?.({
                group: parsed.group,
                reason: String(parsed.reason || 'item_updated'),
                actorName: typeof parsed.actorName === 'string' ? parsed.actorName : undefined,
              });
            }
          } catch {
            // Skip malformed frame
          }
        }
      }
    } catch {
      // Bounded reconnect
    } finally {
      handlers.onConnectionChange?.(false);
      if (!aborted) {
        const delay = Math.min(10000, 1500 * Math.pow(1.5, attempt));
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
      }
    }
  };

  connect();

  return () => {
    aborted = true;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
  };
}


