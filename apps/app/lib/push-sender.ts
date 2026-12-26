import { buildPushHTTPRequest } from '@pushforge/builder';
import type { PushSender, PushSendResult } from '@taomenu/db';

export const PUSH_TTL_SECONDS = 600;

export function readVapidConfig(env: CloudflareEnv) {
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

export function isPushConfiguredEnv(env: CloudflareEnv): boolean {
  return readVapidConfig(env) !== null;
}

export function classifyPushResponseStatus(statusCode: number): PushSendResult {
  if (statusCode === 200 || statusCode === 201) {
    return { ok: true, statusCode, permanentFailure: false, needsResubscribe: false };
  }
  if (statusCode === 404 || statusCode === 410) {
    return { ok: false, statusCode, permanentFailure: true, needsResubscribe: false };
  }
  if (statusCode === 400 || statusCode === 403) {
    return { ok: false, statusCode, permanentFailure: false, needsResubscribe: true };
  }
  return { ok: false, statusCode, permanentFailure: false, needsResubscribe: false };
}

// Edge 兼容的 Web Push 发送（PushForge / Web Crypto），可供 HTTP 与 Cron 共用
export function createPushSenderFromEnv(env: CloudflareEnv): PushSender {
  const vapid = readVapidConfig(env);
  return async function sendPush({
    endpoint,
    p256dhKey,
    authKey,
    payload,
  }): Promise<PushSendResult> {
    if (!vapid) {
      return { ok: false, statusCode: 0, permanentFailure: false, needsResubscribe: false };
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
            ttl: PUSH_TTL_SECONDS,
          },
        },
      });

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
      });

      return classifyPushResponseStatus(response.status);
    } catch {
      return { ok: false, statusCode: 0, permanentFailure: false, needsResubscribe: false };
    }
  };
}
