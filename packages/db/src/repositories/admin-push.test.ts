import { describe, expect, it } from 'vitest';
import { notificationDeliveries, notificationOutbox, pushSubscriptions } from '../schema/push';
import { seedStore, seedUser } from '../testing/agent-fixtures';
import { createTestDb } from '../testing/memory-d1';
import { getAdminPushDiagnostics } from './admin-push';

describe('getAdminPushDiagnostics', () => {
  it('按时间窗汇总 Push 事件状态、活跃订阅门店数并关联投递明细', async () => {
    const db = createTestDb();
    await seedUser(db, 'owner-1', 'owner@example.com');
    await seedStore(db, 'store-a', { name: 'Phở A' });
    await seedStore(db, 'store-b', { name: 'Bún B' });

    const now = Date.now();
    const recent1 = new Date(now - 60_000);
    const recent2 = new Date(now - 120_000);
    const recent3 = new Date(now - 180_000);
    const oldDate = new Date(now - 10 * 24 * 60 * 60 * 1000);

    await db.insert(pushSubscriptions).values([
      {
        id: 'sub-a1',
        storeId: 'store-a',
        subjectType: 'owner',
        endpoint: 'https://push.example/a1',
        p256dhKey: 'k1',
        authKey: 'a1',
        createdAt: recent1,
        disabledAt: null,
      },
      {
        id: 'sub-a2',
        storeId: 'store-a',
        subjectType: 'terminal',
        endpoint: 'https://push.example/a2',
        p256dhKey: 'k2',
        authKey: 'a2',
        createdAt: recent1,
        disabledAt: null,
      },
      {
        id: 'sub-b-disabled',
        storeId: 'store-b',
        subjectType: 'owner',
        endpoint: 'https://push.example/b1',
        p256dhKey: 'k3',
        authKey: 'a3',
        createdAt: recent1,
        disabledAt: recent1,
      },
    ]);

    await db.insert(notificationOutbox).values([
      {
        id: 'evt-ok',
        storeId: 'store-a',
        eventType: 'order.submitted',
        entityId: 'ord-1',
        notBefore: recent1,
        status: 'completed',
        attempts: 1,
        lastError: null,
        createdAt: recent1,
        processedAt: recent1,
      },
      {
        id: 'evt-no-sub',
        storeId: 'store-b',
        eventType: 'order.submitted',
        entityId: 'ord-2',
        notBefore: recent2,
        status: 'completed',
        attempts: 0,
        lastError: 'no_subscriptions',
        createdAt: recent2,
        processedAt: recent2,
      },
      {
        id: 'evt-expired',
        storeId: 'store-a',
        eventType: 'service_request.created',
        entityId: 'srv-1',
        notBefore: recent3,
        status: 'failed',
        attempts: 2,
        lastError: 'expired',
        createdAt: recent3,
        processedAt: recent3,
      },
      {
        id: 'evt-old',
        storeId: 'store-a',
        eventType: 'push.test',
        entityId: 'sub-a1',
        notBefore: oldDate,
        status: 'failed',
        attempts: 1,
        lastError: 'http_500',
        createdAt: oldDate,
        processedAt: oldDate,
      },
    ]);

    await db.insert(notificationDeliveries).values({
      id: 'del-1',
      eventId: 'evt-ok',
      subscriptionId: 'sub-a1',
      status: 'sent',
      responseCode: 201,
      attempts: 1,
      lastAttemptAt: recent1,
      deliveredAt: recent1,
    });

    const diagnostics = await getAdminPushDiagnostics(db, { rangeDays: 7, limit: 2 });
    expect(diagnostics.summary).toEqual({
      totalEvents: 3,
      completedCount: 2,
      failedCount: 1,
      noSubscriptionsCount: 1,
      expiredCount: 1,
      activeSubscriptionCount: 2,
      storesWithActivePushCount: 1,
    });
    expect(diagnostics.recentEvents).toHaveLength(2);
    expect(diagnostics.recentEvents[0]?.id).toBe('evt-ok');
    expect(diagnostics.recentEvents[0]?.storeName).toBe('Phở A');
    expect(diagnostics.recentEvents[0]?.deliveries).toHaveLength(1);
    expect(diagnostics.recentEvents[0]?.deliveries[0]?.responseCode).toBe(201);
  });
});
