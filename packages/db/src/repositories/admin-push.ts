import { desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import {
  type DeliveryStatus,
  type NotificationEventType,
  notificationDeliveries,
  notificationOutbox,
  type OutboxStatus,
  pushSubscriptions,
} from '../schema/push';
import { stores } from '../schema/stores';
import { nowMs } from '../time';
import type { Db } from '../types';

export type AdminPushDeliveryRow = {
  id: string;
  subscriptionId: string;
  status: DeliveryStatus;
  responseCode: number | null;
  attempts: number;
  lastAttemptAt: Date | null;
};

export type AdminPushEventRow = {
  id: string;
  storeId: string;
  storeName: string;
  eventType: NotificationEventType;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  processedAt: Date | null;
  deliveries: AdminPushDeliveryRow[];
};

export type AdminPushDiagnostics = {
  summary: {
    totalEvents: number;
    completedCount: number;
    failedCount: number;
    noSubscriptionsCount: number;
    expiredCount: number;
    activeSubscriptionCount: number;
    storesWithActivePushCount: number;
  };
  recentEvents: AdminPushEventRow[];
};

export async function getAdminPushDiagnostics(
  db: Db,
  options: { rangeDays?: number; limit?: number } = {},
): Promise<AdminPushDiagnostics> {
  const rangeDays = options.rangeDays ?? 7;
  const limit = options.limit ?? 50;
  const since = new Date(nowMs().getTime() - rangeDays * 24 * 60 * 60 * 1000);

  const [eventRows, activeSubs] = await Promise.all([
    db
      .select({
        id: notificationOutbox.id,
        storeId: notificationOutbox.storeId,
        storeName: stores.name,
        eventType: notificationOutbox.eventType,
        status: notificationOutbox.status,
        attempts: notificationOutbox.attempts,
        lastError: notificationOutbox.lastError,
        createdAt: notificationOutbox.createdAt,
        processedAt: notificationOutbox.processedAt,
      })
      .from(notificationOutbox)
      .innerJoin(stores, eq(stores.id, notificationOutbox.storeId))
      .where(gte(notificationOutbox.createdAt, since))
      .orderBy(desc(notificationOutbox.createdAt)),
    db
      .select({ storeId: pushSubscriptions.storeId })
      .from(pushSubscriptions)
      .where(isNull(pushSubscriptions.disabledAt)),
  ]);

  let completedCount = 0;
  let failedCount = 0;
  let noSubscriptionsCount = 0;
  let expiredCount = 0;

  for (const row of eventRows) {
    if (row.status === 'completed') completedCount += 1;
    if (row.status === 'failed') failedCount += 1;
    if (row.lastError === 'no_subscriptions') noSubscriptionsCount += 1;
    if (row.lastError === 'expired') expiredCount += 1;
  }

  const recentRows = eventRows.slice(0, limit);
  const deliveryRows =
    recentRows.length === 0
      ? []
      : await db
          .select({
            id: notificationDeliveries.id,
            eventId: notificationDeliveries.eventId,
            subscriptionId: notificationDeliveries.subscriptionId,
            status: notificationDeliveries.status,
            responseCode: notificationDeliveries.responseCode,
            attempts: notificationDeliveries.attempts,
            lastAttemptAt: notificationDeliveries.lastAttemptAt,
          })
          .from(notificationDeliveries)
          .where(
            inArray(
              notificationDeliveries.eventId,
              recentRows.map((row) => row.id),
            ),
          );

  const deliveriesByEvent = new Map<string, AdminPushDeliveryRow[]>();
  for (const delivery of deliveryRows) {
    const list = deliveriesByEvent.get(delivery.eventId) ?? [];
    list.push({
      id: delivery.id,
      subscriptionId: delivery.subscriptionId,
      status: delivery.status,
      responseCode: delivery.responseCode,
      attempts: delivery.attempts,
      lastAttemptAt: delivery.lastAttemptAt,
    });
    deliveriesByEvent.set(delivery.eventId, list);
  }

  return {
    summary: {
      totalEvents: eventRows.length,
      completedCount,
      failedCount,
      noSubscriptionsCount,
      expiredCount,
      activeSubscriptionCount: activeSubs.length,
      storesWithActivePushCount: new Set(activeSubs.map((row) => row.storeId)).size,
    },
    recentEvents: recentRows.map((row) => ({
      ...row,
      deliveries: deliveriesByEvent.get(row.id) ?? [],
    })),
  };
}
