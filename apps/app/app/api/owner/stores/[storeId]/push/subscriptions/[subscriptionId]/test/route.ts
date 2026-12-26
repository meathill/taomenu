import { enqueueNotification, getSubscriptionForStore, processOneOutboxEvent } from '@taomenu/db';
import { notFound } from '@/lib/api-error';
import { isErrorResponse, requireStoreActor } from '@/lib/owner-context';
import { createPushSender, isPushConfigured } from '@/lib/push-send';

type RouteContext = {
  params: Promise<{ storeId: string; subscriptionId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { storeId, subscriptionId } = await context.params;
  const owner = await requireStoreActor(storeId);
  if (isErrorResponse(owner)) return owner;

  if (!isPushConfigured()) {
    return Response.json({ error: 'Push not configured' }, { status: 503 });
  }

  const sub = await getSubscriptionForStore(owner.storeCtx, owner.db, subscriptionId);
  if (
    !sub ||
    sub.disabledAt ||
    (owner.actor.type === 'terminal' && sub.terminalId !== owner.actor.terminalId)
  ) {
    return notFound();
  }

  const eventId = await enqueueNotification(owner.db, {
    storeId,
    eventType: 'push.test',
    entityId: subscriptionId,
    delayMs: 0,
  });

  const result = await processOneOutboxEvent(owner.db, eventId, createPushSender());
  const delivery = !result.skipped
    ? result.deliveries.find((item) => item.subscriptionId === subscriptionId)
    : undefined;

  if (result.skipped || !result.anySent) {
    const statusCode = delivery?.statusCode ?? 0;
    const permanentFailure = delivery?.permanentFailure ?? false;
    const needsResubscribe = delivery?.needsResubscribe ?? false;
    const httpStatus = permanentFailure ? 410 : needsResubscribe ? 409 : 502;
    return Response.json(
      {
        error: 'PUSH_DELIVERY_FAILED',
        eventId,
        statusCode,
        permanentFailure,
        needsResubscribe,
        result,
      },
      { status: httpStatus },
    );
  }

  return Response.json({
    eventId,
    statusCode: delivery?.statusCode ?? 201,
    result,
  });
}
