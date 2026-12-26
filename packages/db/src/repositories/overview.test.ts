import { describe, expect, it } from 'vitest';
import { pushSubscriptions } from '../schema/push';
import { seedStore } from '../testing/agent-fixtures';
import { createTestDb } from '../testing/memory-d1';
import type { StoreContext } from '../types';
import { getOwnerOverview } from './overview';

function makeStoreCtx(storeId: string): StoreContext {
  return {
    storeId,
    userId: 'owner-1',
    role: 'owner',
    plan: 'free',
    staffSeatAddons: 0,
  };
}

describe('getOwnerOverview', () => {
  it('准确统计活跃推送订阅数并严格按门店隔离', async () => {
    const db = createTestDb();
    const now = new Date();
    await seedStore(db, 'store-a', { name: 'Store A' });
    await seedStore(db, 'store-b', { name: 'Store B' });

    const initial = await getOwnerOverview(makeStoreCtx('store-a'), db, 'Asia/Ho_Chi_Minh', now);
    expect(initial.readiness.activePushSubscriptionCount).toBe(0);

    await db.insert(pushSubscriptions).values([
      {
        id: 'sub-a-active',
        storeId: 'store-a',
        subjectType: 'owner',
        endpoint: 'https://push.example/a-active',
        p256dhKey: 'p256dh',
        authKey: 'auth',
        createdAt: now,
      },
      {
        id: 'sub-a-disabled',
        storeId: 'store-a',
        subjectType: 'owner',
        endpoint: 'https://push.example/a-disabled',
        p256dhKey: 'p256dh',
        authKey: 'auth',
        createdAt: now,
        disabledAt: now,
      },
      {
        id: 'sub-b-active',
        storeId: 'store-b',
        subjectType: 'owner',
        endpoint: 'https://push.example/b-active',
        p256dhKey: 'p256dh',
        authKey: 'auth',
        createdAt: now,
      },
    ]);

    const after = await getOwnerOverview(makeStoreCtx('store-a'), db, 'Asia/Ho_Chi_Minh', now);
    expect(after.readiness.activePushSubscriptionCount).toBe(1);
  });
});
