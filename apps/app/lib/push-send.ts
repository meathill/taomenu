import { getCloudflareContext } from '@opennextjs/cloudflare';
import { buildPushHTTPRequest } from '@pushforge/builder';
import { type PushSender, type PushSendResult, processOneOutboxEvent } from '@taomenu/db';
import { runAfterResponse } from '@/lib/after-response';
import { getEnv } from '@/lib/cf';
import { getDb } from '@/lib/db';

function getVapidConfig() {
  const env = getEnv();
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateJwkRaw = env.VAPID_PRIVATE_JWK;
  const subject = env.VAPID_SUBJECT || 'mailto:ops@dyqr.me';
  if (!publicKey || !privateJwkRaw) {
    return null;
  }
  let privateJWK: JsonWebKey;
  try {
    privateJWK = JSON.parse(privateJwkRaw) as JsonWebKey;
  } catch {
    return null;
  }
  return { publicKey, privateJWK, subject };
}

export function isPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

export function getVapidPublicKey(): string | null {
  return getVapidConfig()?.publicKey ?? null;
}

/** Edge 兼容的 Web Push 发送（PushForge / Web Crypto）。 */
export function createPushSender(): PushSender {
  // 在请求上下文里读取配置；发送可能发生在 waitUntil 的延迟之后
  const vapid = getVapidConfig();
  return async function sendPush({
    endpoint,
    p256dhKey,
    authKey,
    payload,
  }): Promise<PushSendResult> {
    if (!vapid) {
      return { ok: false, statusCode: 0, permanentFailure: false };
    }

    try {
      const {
        endpoint: url,
        headers,
        body,
      } = await buildPushHTTPRequest({
        privateJWK: vapid.privateJWK,
        subscription: {
          endpoint,
          keys: {
            p256dh: p256dhKey,
            auth: authKey,
          },
        },
        message: {
          payload: payload as Record<string, string | number | boolean | null>,
          adminContact: vapid.subject,
          options: {
            // 高优先级：新订单需要尽快唤醒
            urgency: 'high',
            ttl: 60,
          },
        },
      });

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
      });

      const statusCode = response.status;
      // 410 Gone / 404：subscription 永久失效
      const permanentFailure = statusCode === 404 || statusCode === 410;
      const ok = statusCode === 201 || statusCode === 200;
      return { ok, statusCode, permanentFailure };
    } catch {
      return { ok: false, statusCode: 0, permanentFailure: false };
    }
  };
}

/**
 * 响应返回后投递一条 outbox 事件（不阻塞下单响应）。
 * 只处理本请求写入的事件，避免顺带把别店积压的旧事件推出去。
 */
export function scheduleOutboxDelivery(eventId: string, delayMs = 0): void {
  const db = getDb();
  const send = createPushSender();
  runAfterResponse(
    (promise) => getCloudflareContext().ctx.waitUntil(promise),
    () => processOneOutboxEvent(db, eventId, send),
    { label: 'push-outbox', delayMs },
  );
}
