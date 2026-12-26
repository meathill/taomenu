import type { PushCopy } from '@taomenu/shared';
import type { notificationOutbox } from '../schema/push';

export function buildPushPayload(
  event: typeof notificationOutbox.$inferSelect,
  copy: PushCopy,
  storeName: string | null,
): Record<string, unknown> {
  const base =
    event.payloadJson != null ? (JSON.parse(event.payloadJson) as Record<string, unknown>) : {};
  const title = storeName ? `TaoMenu · ${storeName}` : 'TaoMenu';

  if (event.eventType === 'order.submitted') {
    return {
      type: 'order.submitted',
      title,
      body: copy.newOrder,
      url: '/terminal',
      orderId: event.entityId,
      tag: `order-${event.entityId}`,
      ...base,
    };
  }
  if (event.eventType === 'push.test') {
    return {
      type: 'push.test',
      title,
      body: copy.testNotification,
      url: `/terminal?push_verify=${event.entityId}`,
      subscriptionId: event.entityId,
      tag: `push-test-${event.entityId}`,
      ...base,
    };
  }
  if (event.eventType === 'service_request.created') {
    // requestType 由入队方写入 payload，文案在投递时按店铺语言决定
    const body =
      base.requestType === 'request_bill'
        ? copy.requestBill
        : base.requestType === 'call_staff'
          ? copy.callStaff
          : copy.needAssistance;
    return {
      type: 'service_request.created',
      title,
      body,
      url: '/terminal',
      tag: `svc-${event.entityId}`,
      ...base,
    };
  }
  return {
    type: event.eventType,
    title,
    body: copy.genericUpdate,
    url: '/terminal',
    ...base,
  };
}
