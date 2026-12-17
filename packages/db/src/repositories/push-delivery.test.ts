import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { notificationDeliveries, notificationOutbox, pushSubscriptions } from '../schema/push';
import { diningTables } from '../schema/tables-orders';
import { seedStore } from '../testing/agent-fixtures';
import { createTestDb } from '../testing/memory-d1';
import type { Db } from '../types';
import { type PushSender, processOneOutboxEvent } from './push';
import { createServiceRequest } from './service-requests';

const STORE_ID = 'store-push';

async function seedStoreWithSubscription(db: Db) {
  const now = new Date();
  await seedStore(db, STORE_ID);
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

    expect(result).toEqual({ skipped: false, anySent: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/sub-1',
      payload: { type: 'service_request.created', url: '/terminal' },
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
});
