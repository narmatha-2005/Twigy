import { EventEmitter } from 'events';
import type { Order } from './types';

export interface OrderUpdateEvent {
  userId: string;
  order: Order;
  reason: 'created' | 'stage_changed' | 'cancelled';
}

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

export function emitOrderUpdate(event: OrderUpdateEvent): void {
  emitter.emit(`user:${event.userId}`, event);
}

export function subscribeUserOrders(
  userId: string,
  handler: (event: OrderUpdateEvent) => void
): () => void {
  const channel = `user:${userId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}
