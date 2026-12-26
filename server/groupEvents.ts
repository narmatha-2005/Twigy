import { EventEmitter } from 'events';

export interface GroupStreamEvent {
  groupId: string;
  reason: 'participant_joined' | 'item_updated' | 'status_changed' | 'deleted';
  actorName?: string;
  payload: unknown;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

export function emitGroupUpdate(evt: GroupStreamEvent): void {
  emitter.emit(`group:${evt.groupId}`, evt);
}

export function subscribeGroupUpdates(
  groupId: string,
  handler: (evt: GroupStreamEvent) => void
): () => void {
  const channel = `group:${groupId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}
