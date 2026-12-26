import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { notificationDeliveries, notificationOutbox, pushSubscriptions } from '../schema/push';
import { diningTables } from '../schema/tables-orders';
import { seedStore, seedUser } from '../testing/agent-fixtures';
import { createTestDb } from '../testing/memory-d1';
import type { Db, StoreContext } from '../types';
import { getAdminPushDiagnostics } from './admin-push';
import {
  enqueueNotification,
  MAX_OUTBOX_ATTEMPTS,
  OUTBOX_MAX_AGE_MS,
  OUTBOX_STALE_PROCESSING_MS,
  type PushSender,
  processDueOutbox,
  processOneOutboxEvent,
} from './push';
import {
  listActiveSubscriptions,
  listActorPushSubscriptions,
  rotatePushSubscriptionEndpoint,
  upsertPushSubscription,
} from './push-subscriptions';
import { createServiceRequest } from './service-requests';

const STORE_ID = 'store-push';

function makeStoreCtx(storeId: string, userId = 'owner-1'): StoreContext {
  return {
    storeId,
    userId,
    role: 'owner',
    plan: 'free',
    staffSeatAddons: 0,
  };
}

async function seedStoreWithSubscription(db: Db, name = 'Phở Xưa') {
  const now = new Date();
  await seedStore(db, STORE_ID, { name });
  await db.insert(diningTables).values({
    id: 'table-1',
    storeId: STORE_ID,
    name: 'Bàn 1',
    token: 'table-token-1',
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(pushSubscriptions).values({
    id: 'sub-1',
    storeId: STORE_ID,
    subjectType: 'owner',
    endpoint: 'https://fcm.googleapis.com/fcm/send/sub-1',
    p256dhKey: 'p256dh',
    authKey: 'auth',
    createdAt: now,
  });
}

describe('服务请求 Push 投递', () => {
  it('createServiceRequest 返回 outbox 事件 id，按该 id 投递到门店订阅', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const send = vi.fn<PushSender>(async () => ({
      ok: true,
      statusCode: 201,
      permanentFailure: false,
    }));

    const created = await createServiceRequest(db, {
      storeId: STORE_ID,
      tableId: 'table-1',
      type: 'call_staff',
      idempotencyKey: 'idem-1',
    });
    if (!created.ok || created.reused) throw new Error('expected a new service request');
    expect(created.outboxId).toEqual(expect.any(String));
    if (!created.outboxId) throw new Error('expected outboxId');

    const result = await processOneOutboxEvent(db, created.outboxId, send);

    expect(result).toEqual({
      skipped: false,
      anySent: true,
      deliveries: [
        {
          subscriptionId: 'sub-1',
          ok: true,
          statusCode: 201,
          permanentFailure: false,
          needsResubscribe: false,
        },
      ],
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/sub-1',
      payload: {
        type: 'service_request.created',
        title: 'TaoMenu · Phở Xưa',
        url: '/terminal',
      },
    });
    const [event] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, created.outboxId));
    expect(event).toMatchObject({ status: 'completed', attempts: 1, lastError: null });
    const deliveries = await db
      .select()
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.eventId, created.outboxId));
    expect(deliveries).toMatchObject([
      { subscriptionId: 'sub-1', status: 'sent', responseCode: 201 },
    ]);
  });

  it('重复提交合并到已有请求时不返回新的 outbox 事件', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const input = {
      storeId: STORE_ID,
      tableId: 'table-1',
      type: 'call_staff' as const,
      idempotencyKey: 'idem-1',
    };

    await createServiceRequest(db, input);
    const again = await createServiceRequest(db, input);

    expect(again).toMatchObject({ ok: true, reused: true });
    expect('outboxId' in again).toBe(false);
  });

  it('同一设备 endpoint 可同时订阅多家门店，互不改绑（issue #37）', async () => {
    const db = createTestDb();
    await seedStore(db, 'store-a', { name: 'Quán A' });
    await seedStore(db, 'store-b', { name: 'Quán B' });
    const sharedEndpoint = 'https://fcm.googleapis.com/fcm/send/shared-device';

    const subA = await upsertPushSubscription(makeStoreCtx('store-a'), db, {
      subjectType: 'owner',
      endpoint: sharedEndpoint,
      p256dhKey: 'p256dh-a',
      authKey: 'auth-a',
    });
    const subB = await upsertPushSubscription(makeStoreCtx('store-b'), db, {
      subjectType: 'owner',
      endpoint: sharedEndpoint,
      p256dhKey: 'p256dh-b',
      authKey: 'auth-b',
    });

    expect(subA.reused).toBe(false);
    expect(subB.reused).toBe(false);
    expect(subA.id).not.toBe(subB.id);

    const activeA = await listActiveSubscriptions(db, 'store-a');
    const activeB = await listActiveSubscriptions(db, 'store-b');
    expect(activeA).toHaveLength(1);
    expect(activeB).toHaveLength(1);
    expect(activeA[0]).toMatchObject({ id: subA.id, storeId: 'store-a', endpoint: sharedEndpoint });
    expect(activeB[0]).toMatchObject({ id: subB.id, storeId: 'store-b', endpoint: sharedEndpoint });
  });
});

describe('Push 投递可靠性与测试反馈（issue #35, #38）', () => {
  it('push.test 失败时 outbox 标为 failed 并返回状态码（issue #35）', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const eventId = await enqueueNotification(db, {
      storeId: STORE_ID,
      eventType: 'push.test',
      entityId: 'sub-1',
    });
    const send = vi.fn<PushSender>(async () => ({
      ok: false,
      statusCode: 500,
      permanentFailure: false,
    }));

    const result = await processOneOutboxEvent(db, eventId, send);

    expect(result).toEqual({
      skipped: false,
      anySent: false,
      deliveries: [
        {
          subscriptionId: 'sub-1',
          ok: false,
          statusCode: 500,
          permanentFailure: false,
          needsResubscribe: false,
        },
      ],
    });
    const [event] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, eventId));
    expect(event).toMatchObject({ status: 'failed', lastError: 'fail:sub-1:500' });
  });

  it('403/400 返回 needsResubscribe 时停用订阅且不无限重扫（issue #36, #38）', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const eventId = await enqueueNotification(db, {
      storeId: STORE_ID,
      eventType: 'service_request.created',
      entityId: 'req-403',
    });
    const send = vi.fn<PushSender>(async () => ({
      ok: false,
      statusCode: 403,
      permanentFailure: false,
      needsResubscribe: true,
    }));

    const result = await processOneOutboxEvent(db, eventId, send);

    expect(result).toMatchObject({
      skipped: false,
      anySent: false,
      deliveries: [{ subscriptionId: 'sub-1', statusCode: 403, needsResubscribe: true }],
    });
    expect(await listActiveSubscriptions(db, STORE_ID)).toHaveLength(0);
    const [event] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, eventId));
    expect(event).toMatchObject({
      status: 'failed',
      attempts: MAX_OUTBOX_ATTEMPTS,
      lastError: 'resubscribe:sub-1:403',
    });
    const [delivery] = await db
      .select()
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.eventId, eventId));
    expect(delivery).toMatchObject({ status: 'gone', responseCode: 403 });
  });

  it('重试时已 sent 的订阅不再重复发送，仅补发失败订阅（issue #38）', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const now = new Date();
    await db.insert(pushSubscriptions).values({
      id: 'sub-2',
      storeId: STORE_ID,
      subjectType: 'owner',
      endpoint: 'https://fcm.googleapis.com/fcm/send/sub-2',
      p256dhKey: 'p256dh-2',
      authKey: 'auth-2',
      createdAt: now,
    });
    const eventId = await enqueueNotification(db, {
      storeId: STORE_ID,
      eventType: 'service_request.created',
      entityId: 'req-retry',
    });

    const firstSend = vi.fn<PushSender>(async ({ endpoint }) => {
      if (endpoint.endsWith('/sub-1')) {
        return { ok: true, statusCode: 201, permanentFailure: false };
      }
      return { ok: false, statusCode: 503, permanentFailure: false };
    });
    const first = await processOneOutboxEvent(db, eventId, firstSend);
    expect(first).toMatchObject({ skipped: false, anySent: true });
    expect(firstSend).toHaveBeenCalledTimes(2);

    const [afterFirst] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, eventId));
    expect(afterFirst?.status).toBe('failed');

    const secondSend = vi.fn<PushSender>(async () => ({
      ok: true,
      statusCode: 201,
      permanentFailure: false,
    }));
    const second = await processOneOutboxEvent(db, eventId, secondSend);
    expect(second).toMatchObject({ skipped: false, anySent: true });
    expect(secondSend).toHaveBeenCalledTimes(1);
    expect(secondSend.mock.calls[0]?.[0].endpoint).toContain('/sub-2');

    const [afterSecond] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, eventId));
    expect(afterSecond?.status).toBe('completed');
  });

  it('processDueOutbox 回收卡死 processing、过滤过期事件、排除 push.test 并按创建时间升序处理', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db);
    const now = Date.now();

    const expiredId = 'evt-expired';
    const staleId = 'evt-stale';
    const newerId = 'evt-newer';
    const testId = 'evt-test';
    await db.insert(notificationOutbox).values([
      {
        id: expiredId,
        storeId: STORE_ID,
        eventType: 'service_request.created',
        entityId: 'req-exp',
        notBefore: new Date(now - OUTBOX_MAX_AGE_MS - 60_000),
        status: 'pending',
        attempts: 0,
        createdAt: new Date(now - OUTBOX_MAX_AGE_MS - 60_000),
      },
      {
        id: staleId,
        storeId: STORE_ID,
        eventType: 'service_request.created',
        entityId: 'req-stale',
        payloadJson: JSON.stringify({ orderSeq: 1 }),
        notBefore: new Date(now - 3 * 60_000),
        status: 'processing',
        attempts: 1,
        createdAt: new Date(now - 3 * 60_000),
        processedAt: new Date(now - OUTBOX_STALE_PROCESSING_MS - 10_000),
      },
      {
        id: newerId,
        storeId: STORE_ID,
        eventType: 'service_request.created',
        entityId: 'req-newer',
        payloadJson: JSON.stringify({ orderSeq: 2 }),
        notBefore: new Date(now - 30_000),
        status: 'pending',
        attempts: 0,
        createdAt: new Date(now - 30_000),
      },
      {
        id: testId,
        storeId: STORE_ID,
        eventType: 'push.test',
        entityId: 'sub-1',
        notBefore: new Date(now - 60_000),
        status: 'failed',
        attempts: 1,
        createdAt: new Date(now - 60_000),
      },
    ]);

    const seen: number[] = [];
    const send = vi.fn<PushSender>(async ({ payload }) => {
      seen.push(Number(payload.orderSeq));
      return { ok: true, statusCode: 201, permanentFailure: false };
    });

    const summary = await processDueOutbox(db, send);

    expect(summary).toEqual({ processed: 2, expired: 1 });
    expect(seen).toEqual([1, 2]);
    const [expiredEvent] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, expiredId));
    expect(expiredEvent).toMatchObject({ status: 'completed', lastError: 'expired' });
    const [testEvent] = await db
      .select()
      .from(notificationOutbox)
      .where(eq(notificationOutbox.id, testId));
    expect(testEvent?.status).toBe('failed');
  });

  it('getAdminPushDiagnostics 汇总统计与投递状态码', async () => {
    const db = createTestDb();
    await seedStoreWithSubscription(db, 'Quán Diagnostic');
    const eventId = await enqueueNotification(db, {
      storeId: STORE_ID,
      eventType: 'service_request.created',
      entityId: 'req-diag',
    });
    const send = vi.fn<PushSender>(async () => ({
      ok: false,
      statusCode: 502,
      permanentFailure: false,
    }));
    await processOneOutboxEvent(db, eventId, send);

    const diagnostics = await getAdminPushDiagnostics(db, { rangeDays: 7 });

    expect(diagnostics.summary).toMatchObject({
      totalEvents: 1,
      completedCount: 0,
      failedCount: 1,
      activeSubscriptionCount: 1,
      storesWithActivePushCount: 1,
    });
    expect(diagnostics.recentEvents[0]).toMatchObject({
      id: eventId,
      storeName: 'Quán Diagnostic',
      status: 'failed',
      lastError: 'fail:sub-1:502',
      deliveries: [{ subscriptionId: 'sub-1', status: 'failed', responseCode: 502 }],
    });
  });

  it('listActorPushSubscriptions 与 rotatePushSubscriptionEndpoint 支持多店轮换与冲突去重（issue #36）', async () => {
    const db = createTestDb();
    await seedUser(db, 'user-rot', 'rot@example.com');
    await seedStore(db, 'store-r1', { name: 'Store R1' });
    await seedStore(db, 'store-r2', { name: 'Store R2' });
    const oldEndpoint = 'https://fcm.googleapis.com/fcm/send/old-ep';
    const newEndpoint = 'https://fcm.googleapis.com/fcm/send/new-ep';

    const sub1 = await upsertPushSubscription(makeStoreCtx('store-r1', 'user-rot'), db, {
      subjectType: 'owner',
      userId: 'user-rot',
      endpoint: oldEndpoint,
      p256dhKey: 'old-p256dh',
      authKey: 'old-auth',
    });
    const sub2 = await upsertPushSubscription(makeStoreCtx('store-r2', 'user-rot'), db, {
      subjectType: 'owner',
      userId: 'user-rot',
      endpoint: oldEndpoint,
      p256dhKey: 'old-p256dh',
      authKey: 'old-auth',
    });
    // store-r2 提前存在一条目标新 endpoint 记录，用于验证不会触发唯一键冲突
    await upsertPushSubscription(makeStoreCtx('store-r2', 'user-rot'), db, {
      subjectType: 'owner',
      userId: 'user-rot',
      endpoint: newEndpoint,
      p256dhKey: 'existing-new',
      authKey: 'existing-auth',
    });

    const rotated = await rotatePushSubscriptionEndpoint(db, {
      userId: 'user-rot',
      terminalId: null,
      oldEndpoint,
      endpoint: newEndpoint,
      p256dhKey: 'new-p256dh',
      authKey: 'new-auth',
    });
    expect(rotated).toEqual({ updated: 2 });

    const actorR1 = await listActorPushSubscriptions(makeStoreCtx('store-r1', 'user-rot'), db, {
      type: 'owner',
      terminalId: null,
    });
    expect(actorR1.active).toHaveLength(1);
    expect(actorR1.active[0]).toMatchObject({ id: sub1.id, endpoint: newEndpoint });

    const actorR2 = await listActorPushSubscriptions(makeStoreCtx('store-r2', 'user-rot'), db, {
      type: 'owner',
      terminalId: null,
    });
    expect(actorR2.active).toHaveLength(1);
    expect(actorR2.active[0]?.endpoint).toBe(newEndpoint);
    expect(actorR2.disabledEndpoints).toEqual([oldEndpoint]);
    expect(sub2.id).not.toBe(actorR2.active[0]?.id);
  });
});
