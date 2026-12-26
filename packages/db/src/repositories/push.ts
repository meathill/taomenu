import { getPushCopy } from '@taomenu/shared';
import { and, asc, eq, inArray, isNull, lt, lte, ne, or } from 'drizzle-orm';
import {
  type NotificationEventType,
  notificationDeliveries,
  notificationOutbox,
  pushSubscriptions,
} from '../schema/push';
import { stores } from '../schema/stores';
import { orders } from '../schema/tables-orders';
import { nowMs } from '../time';
import type { Db } from '../types';
import { buildPushPayload } from './push-payload';
import { disableSubscription, listActiveSubscriptions } from './push-subscriptions';

export const OUTBOX_MAX_AGE_MS = 10 * 60 * 1000;
export const OUTBOX_STALE_PROCESSING_MS = 2 * 60 * 1000;
export const MAX_OUTBOX_ATTEMPTS = 5;

const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000] as const;

export function nextRetryDelayMs(attempts: number): number {
  const index = Math.min(Math.max(attempts - 1, 0), RETRY_DELAYS_MS.length - 1);
  return RETRY_DELAYS_MS[index] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1]!;
}

export async function enqueueNotification(
  db: Db,
  input: {
    storeId: string;
    eventType: NotificationEventType;
    entityId: string;
    payload?: Record<string, unknown>;
    delayMs?: number;
  },
) {
  const id = crypto.randomUUID();
  const now = nowMs();
  const notBefore = new Date(now.getTime() + (input.delayMs ?? 0));
  await db.insert(notificationOutbox).values({
    id,
    storeId: input.storeId,
    eventType: input.eventType,
    entityId: input.entityId,
    payloadJson: input.payload ? JSON.stringify(input.payload) : null,
    notBefore,
    status: 'pending',
    attempts: 0,
    lastError: null,
    createdAt: now,
    processedAt: null,
  });
  return id;
}

export type PushSendResult = {
  ok: boolean;
  statusCode: number;
  permanentFailure: boolean;
  needsResubscribe?: boolean;
};

export type OutboxDeliveryDetail = {
  subscriptionId: string;
  ok: boolean;
  statusCode: number;
  permanentFailure: boolean;
  needsResubscribe: boolean;
};

export type PushSender = (input: {
  endpoint: string;
  p256dhKey: string;
  authKey: string;
  payload: Record<string, unknown>;
}) => Promise<PushSendResult>;

function isStaleProcessingCondition(staleBefore: Date) {
  return and(
    eq(notificationOutbox.status, 'processing'),
    or(isNull(notificationOutbox.processedAt), lte(notificationOutbox.processedAt, staleBefore)),
  );
}

// 处理到期 outbox：先清理过期事件，再按创建时间升序补扫可重试事件（排除 push.test）
export async function processDueOutbox(db: Db, send: PushSender, limit = 20) {
  const now = nowMs();
  const expireBefore = new Date(now.getTime() - OUTBOX_MAX_AGE_MS);
  const staleBefore = new Date(now.getTime() - OUTBOX_STALE_PROCESSING_MS);

  const expiredRows = await db
    .select({ id: notificationOutbox.id })
    .from(notificationOutbox)
    .where(
      and(
        ne(notificationOutbox.eventType, 'push.test'),
        lt(notificationOutbox.createdAt, expireBefore),
        or(
          eq(notificationOutbox.status, 'pending'),
          eq(notificationOutbox.status, 'failed'),
          isStaleProcessingCondition(staleBefore),
        ),
      ),
    );

  if (expiredRows.length > 0) {
    await db
      .update(notificationOutbox)
      .set({
        status: 'completed',
        processedAt: now,
        lastError: 'expired',
      })
      .where(
        inArray(
          notificationOutbox.id,
          expiredRows.map((row) => row.id),
        ),
      );
  }

  const events = await db
    .select({ id: notificationOutbox.id })
    .from(notificationOutbox)
    .where(
      and(
        ne(notificationOutbox.eventType, 'push.test'),
        lt(notificationOutbox.attempts, MAX_OUTBOX_ATTEMPTS),
        or(
          and(
            or(eq(notificationOutbox.status, 'pending'), eq(notificationOutbox.status, 'failed')),
            lte(notificationOutbox.notBefore, now),
          ),
          isStaleProcessingCondition(staleBefore),
        ),
      ),
    )
    .orderBy(asc(notificationOutbox.createdAt))
    .limit(limit);

  let processed = 0;
  for (const event of events) {
    await processOneOutboxEvent(db, event.id, send);
    processed += 1;
  }
  return { processed, expired: expiredRows.length };
}

export async function processOneOutboxEvent(db: Db, eventId: string, send: PushSender) {
  const rows = await db
    .select()
    .from(notificationOutbox)
    .where(eq(notificationOutbox.id, eventId))
    .limit(1);
  const event = rows[0];
  if (!event) return { skipped: true as const, reason: 'not_found' as const };

  const now = nowMs();
  const staleBefore = new Date(now.getTime() - OUTBOX_STALE_PROCESSING_MS);

  // 原子抢占：防止并发重复投递，同时允许回收卡死超过 2 分钟的 processing 事件
  const claim = await db
    .update(notificationOutbox)
    .set({
      status: 'processing',
      attempts: event.attempts + 1,
      processedAt: now,
    })
    .where(
      and(
        eq(notificationOutbox.id, eventId),
        or(
          eq(notificationOutbox.status, 'pending'),
          eq(notificationOutbox.status, 'failed'),
          isStaleProcessingCondition(staleBefore),
        ),
      ),
    );
  if (claim.meta.changes === 0) {
    return { skipped: true as const, reason: 'already_claimed' as const };
  }

  const nextAttempts = event.attempts + 1;

  if (
    event.eventType !== 'push.test' &&
    now.getTime() - event.createdAt.getTime() > OUTBOX_MAX_AGE_MS
  ) {
    await db
      .update(notificationOutbox)
      .set({ status: 'completed', processedAt: now, lastError: 'expired' })
      .where(eq(notificationOutbox.id, eventId));
    return { skipped: true as const, reason: 'expired' as const };
  }

  if (event.eventType === 'order.submitted') {
    const orderRows = await db
      .select({ status: orders.status })
      .from(orders)
      .where(and(eq(orders.id, event.entityId), eq(orders.storeId, event.storeId)))
      .limit(1);
    const order = orderRows[0];
    if (order?.status !== 'submitted') {
      await db
        .update(notificationOutbox)
        .set({ status: 'completed', processedAt: now, lastError: 'order_not_submitted' })
        .where(eq(notificationOutbox.id, eventId));
      return { skipped: true as const, reason: 'order_not_submitted' as const };
    }
  }

  const activeSubscriptions = await listActiveSubscriptions(db, event.storeId);
  const subscriptions =
    event.eventType === 'push.test'
      ? activeSubscriptions.filter((sub) => sub.id === event.entityId)
      : activeSubscriptions;

  if (subscriptions.length === 0) {
    if (event.eventType === 'push.test') {
      await db
        .update(notificationOutbox)
        .set({ status: 'failed', processedAt: now, lastError: 'subscription_not_active' })
        .where(eq(notificationOutbox.id, eventId));
      return { skipped: false as const, anySent: false, deliveries: [] as OutboxDeliveryDetail[] };
    }
    await db
      .update(notificationOutbox)
      .set({ status: 'completed', processedAt: now, lastError: 'no_subscriptions' })
      .where(eq(notificationOutbox.id, eventId));
    return { skipped: true as const, reason: 'no_subscriptions' as const };
  }

  // push 正文按店铺 baseLocale 本地化，标题带上店名便于多店区分
  const storeRows = await db
    .select({ name: stores.name, baseLocale: stores.baseLocale })
    .from(stores)
    .where(eq(stores.id, event.storeId))
    .limit(1);
  const storeName = storeRows[0]?.name ?? null;
  const copy = getPushCopy(storeRows[0]?.baseLocale);

  // 先查已有投递记录，避免重试时对已经 sent 或 gone 的订阅重复发送
  const existingDeliveries = await db
    .select()
    .from(notificationDeliveries)
    .where(eq(notificationDeliveries.eventId, eventId));
  const deliveryBySub = new Map(existingDeliveries.map((row) => [row.subscriptionId, row]));

  const payload = buildPushPayload(event, copy, storeName);
  const deliveries: OutboxDeliveryDetail[] = [];
  let anySent = false;
  let hasRetryableFailure = false;
  let lastError: string | null = null;

  for (const sub of subscriptions) {
    const existing = deliveryBySub.get(sub.id);
    if (existing?.status === 'sent') {
      anySent = true;
      continue;
    }
    if (existing?.status === 'gone') {
      continue;
    }

    const result = await send({
      endpoint: sub.endpoint,
      p256dhKey: sub.p256dhKey,
      authKey: sub.authKey,
      payload,
    });

    const needsResubscribe = Boolean(result.needsResubscribe);
    const isInvalidSub = result.permanentFailure || needsResubscribe;
    const deliveryStatus = isInvalidSub
      ? ('gone' as const)
      : result.ok
        ? ('sent' as const)
        : ('failed' as const);

    if (existing) {
      await db
        .update(notificationDeliveries)
        .set({
          status: deliveryStatus,
          responseCode: result.statusCode,
          attempts: existing.attempts + 1,
          lastAttemptAt: now,
          deliveredAt: result.ok ? now : null,
        })
        .where(eq(notificationDeliveries.id, existing.id));
    } else {
      await db.insert(notificationDeliveries).values({
        id: crypto.randomUUID(),
        eventId,
        subscriptionId: sub.id,
        status: deliveryStatus,
        responseCode: result.statusCode,
        attempts: 1,
        lastAttemptAt: now,
        deliveredAt: result.ok ? now : null,
      });
    }

    deliveries.push({
      subscriptionId: sub.id,
      ok: result.ok,
      statusCode: result.statusCode,
      permanentFailure: result.permanentFailure,
      needsResubscribe,
    });

    if (result.ok) {
      anySent = true;
      await db
        .update(pushSubscriptions)
        .set({ lastSuccessAt: now })
        .where(eq(pushSubscriptions.id, sub.id));
    } else if (isInvalidSub) {
      await disableSubscription(db, sub.id);
      lastError = `${needsResubscribe ? 'resubscribe' : 'gone'}:${sub.id}:${result.statusCode}`;
    } else {
      hasRetryableFailure = true;
      lastError = `fail:${sub.id}:${result.statusCode}`;
    }
  }

  if (event.eventType === 'push.test') {
    await db
      .update(notificationOutbox)
      .set({
        status: anySent ? 'completed' : 'failed',
        processedAt: now,
        lastError,
      })
      .where(eq(notificationOutbox.id, eventId));
    return { skipped: false as const, anySent, deliveries };
  }

  if (!hasRetryableFailure && anySent) {
    await db
      .update(notificationOutbox)
      .set({ status: 'completed', processedAt: now, lastError })
      .where(eq(notificationOutbox.id, eventId));
  } else if (hasRetryableFailure) {
    await db
      .update(notificationOutbox)
      .set({
        status: 'failed',
        notBefore: new Date(now.getTime() + nextRetryDelayMs(nextAttempts)),
        processedAt: now,
        lastError,
      })
      .where(eq(notificationOutbox.id, eventId));
  } else {
    // 所有订阅均为永久失效/需重订，标记耗尽避免无效重扫
    await db
      .update(notificationOutbox)
      .set({
        status: 'failed',
        attempts: MAX_OUTBOX_ATTEMPTS,
        processedAt: now,
        lastError,
      })
      .where(eq(notificationOutbox.id, eventId));
  }

  return { skipped: false as const, anySent, deliveries };
}

// 新订单：写入 outbox（默认 2s 后投递，避免已接单仍推）
export async function enqueueOrderSubmittedNotification(db: Db, storeId: string, orderId: string) {
  return enqueueNotification(db, {
    storeId,
    eventType: 'order.submitted',
    entityId: orderId,
    delayMs: 2000,
  });
}
