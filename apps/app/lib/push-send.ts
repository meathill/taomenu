import { getCloudflareContext } from '@opennextjs/cloudflare';
import { type PushSender, processOneOutboxEvent } from '@taomenu/db';
import { runAfterResponse } from '@/lib/after-response';
import { getEnv } from '@/lib/cf';
import { getDb } from '@/lib/db';
import {
  classifyPushResponseStatus,
  createPushSenderFromEnv,
  isPushConfiguredEnv,
  PUSH_TTL_SECONDS,
  readVapidConfig,
} from './push-sender';

export {
  classifyPushResponseStatus,
  createPushSenderFromEnv,
  isPushConfiguredEnv,
  PUSH_TTL_SECONDS,
};

export function isPushConfigured(): boolean {
  return isPushConfiguredEnv(getEnv());
}

export function getVapidPublicKey(): string | null {
  return readVapidConfig(getEnv())?.publicKey ?? null;
}

export function createPushSender(): PushSender {
  // 在请求上下文里读取配置；发送可能发生在 waitUntil 的延迟之后
  return createPushSenderFromEnv(getEnv());
}

// 响应返回后投递一条 outbox 事件（不阻塞下单响应）
export function scheduleOutboxDelivery(eventId: string, delayMs = 0): void {
  const db = getDb();
  const send = createPushSender();
  runAfterResponse(
    (promise) => getCloudflareContext().ctx.waitUntil(promise),
    () => processOneOutboxEvent(db, eventId, send),
    { label: 'push-outbox', delayMs },
  );
}
