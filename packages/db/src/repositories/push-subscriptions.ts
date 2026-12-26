import { and, eq, isNull, or } from 'drizzle-orm';
import { type PushSubjectType, pushSubscriptions } from '../schema/push';
import { nowMs } from '../time';
import type { Db, StoreContext } from '../types';

export type SaveSubscriptionInput = {
  subjectType: PushSubjectType;
  userId?: string | null;
  terminalId?: string | null;
  endpoint: string;
  p256dhKey: string;
  authKey: string;
  platform?: string | null;
  userAgent?: string | null;
};

export type ActorPushSubscriptionList = {
  active: Array<{
    id: string;
    endpoint: string;
    verifiedAt: Date | null;
    lastSuccessAt: Date | null;
  }>;
  disabledEndpoints: string[];
};

// 按 (storeId, endpoint) upsert，同一设备可同时订阅多家门店
export async function upsertPushSubscription(
  ctx: StoreContext,
  db: Db,
  input: SaveSubscriptionInput,
) {
  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.storeId, ctx.storeId),
        eq(pushSubscriptions.endpoint, input.endpoint),
      ),
    )
    .limit(1);

  const now = nowMs();

  if (existing[0]) {
    const keysChanged =
      existing[0].p256dhKey !== input.p256dhKey || existing[0].authKey !== input.authKey;
    const wasDisabled = existing[0].disabledAt !== null;
    await db
      .update(pushSubscriptions)
      .set({
        subjectType: input.subjectType,
        userId: input.userId ?? existing[0].userId,
        terminalId: input.terminalId ?? existing[0].terminalId,
        p256dhKey: input.p256dhKey,
        authKey: input.authKey,
        platform: input.platform ?? existing[0].platform,
        userAgent: input.userAgent ?? existing[0].userAgent,
        verifiedAt: keysChanged || wasDisabled ? null : existing[0].verifiedAt,
        disabledAt: null,
      })
      .where(eq(pushSubscriptions.id, existing[0].id));
    return { id: existing[0].id, reused: true as const };
  }

  const id = crypto.randomUUID();
  await db.insert(pushSubscriptions).values({
    id,
    storeId: ctx.storeId,
    subjectType: input.subjectType,
    terminalId: input.terminalId ?? null,
    userId: input.userId ?? null,
    endpoint: input.endpoint,
    p256dhKey: input.p256dhKey,
    authKey: input.authKey,
    platform: input.platform ?? null,
    userAgent: input.userAgent ?? null,
    createdAt: now,
    lastSuccessAt: null,
    verifiedAt: null,
    disabledAt: null,
  });
  return { id, reused: false as const };
}

export async function listActiveSubscriptions(db: Db, storeId: string) {
  return db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.storeId, storeId), isNull(pushSubscriptions.disabledAt)));
}

export async function listActorPushSubscriptions(
  ctx: StoreContext,
  db: Db,
  actor: { type: 'owner' | 'terminal'; terminalId: string | null },
): Promise<ActorPushSubscriptionList> {
  const identityCond =
    actor.type === 'terminal' && actor.terminalId
      ? and(
          eq(pushSubscriptions.storeId, ctx.storeId),
          eq(pushSubscriptions.terminalId, actor.terminalId),
        )
      : and(
          eq(pushSubscriptions.storeId, ctx.storeId),
          eq(pushSubscriptions.subjectType, 'owner'),
          eq(pushSubscriptions.userId, ctx.userId),
        );

  const rows = await db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      verifiedAt: pushSubscriptions.verifiedAt,
      lastSuccessAt: pushSubscriptions.lastSuccessAt,
      disabledAt: pushSubscriptions.disabledAt,
    })
    .from(pushSubscriptions)
    .where(identityCond);

  const active: ActorPushSubscriptionList['active'] = [];
  const disabledEndpoints: string[] = [];
  for (const row of rows) {
    if (row.disabledAt) {
      disabledEndpoints.push(row.endpoint);
    } else {
      active.push({
        id: row.id,
        endpoint: row.endpoint,
        verifiedAt: row.verifiedAt,
        lastSuccessAt: row.lastSuccessAt,
      });
    }
  }
  return { active, disabledEndpoints };
}

// 处理 SW pushsubscriptionchange：仅轮换归属当前 userId 或 terminalId 的订阅
export async function rotatePushSubscriptionEndpoint(
  db: Db,
  input: {
    userId: string;
    terminalId: string | null;
    oldEndpoint: string | null;
    endpoint: string;
    p256dhKey: string;
    authKey: string;
  },
): Promise<{ updated: number }> {
  const ownerMatch = and(
    eq(pushSubscriptions.subjectType, 'owner'),
    eq(pushSubscriptions.userId, input.userId),
  );
  const terminalMatch = input.terminalId
    ? and(
        eq(pushSubscriptions.subjectType, 'terminal'),
        eq(pushSubscriptions.terminalId, input.terminalId),
      )
    : null;
  const actorScope = terminalMatch ? or(ownerMatch, terminalMatch) : ownerMatch;

  let whereClause = null;
  if (input.oldEndpoint) {
    whereClause = and(
      actorScope,
      eq(pushSubscriptions.endpoint, input.oldEndpoint),
      isNull(pushSubscriptions.disabledAt),
    );
  } else if (terminalMatch) {
    whereClause = and(terminalMatch, isNull(pushSubscriptions.disabledAt));
  } else {
    // 无 oldEndpoint 且无 terminalId 时不批量猜测，等页面下次打开按店校验补齐
    return { updated: 0 };
  }

  const targets = await db.select().from(pushSubscriptions).where(whereClause);
  if (targets.length === 0) {
    return { updated: 0 };
  }

  const now = nowMs();
  let updated = 0;

  for (const target of targets) {
    // 同店若已存在新 endpoint 记录，停用旧记录并更新已有记录，避免触发唯一约束冲突
    const conflict = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.storeId, target.storeId),
          eq(pushSubscriptions.endpoint, input.endpoint),
        ),
      )
      .limit(1);

    if (conflict[0] && conflict[0].id !== target.id) {
      await db
        .update(pushSubscriptions)
        .set({ disabledAt: now })
        .where(eq(pushSubscriptions.id, target.id));
      await db
        .update(pushSubscriptions)
        .set({
          p256dhKey: input.p256dhKey,
          authKey: input.authKey,
          disabledAt: null,
        })
        .where(eq(pushSubscriptions.id, conflict[0].id));
    } else {
      await db
        .update(pushSubscriptions)
        .set({
          endpoint: input.endpoint,
          p256dhKey: input.p256dhKey,
          authKey: input.authKey,
          disabledAt: null,
        })
        .where(eq(pushSubscriptions.id, target.id));
    }
    updated += 1;
  }

  return { updated };
}

export async function disableSubscription(db: Db, subscriptionId: string) {
  await db
    .update(pushSubscriptions)
    .set({ disabledAt: nowMs() })
    .where(eq(pushSubscriptions.id, subscriptionId));
}

export async function markSubscriptionVerified(ctx: StoreContext, db: Db, subscriptionId: string) {
  const rows = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(eq(pushSubscriptions.id, subscriptionId), eq(pushSubscriptions.storeId, ctx.storeId)),
    )
    .limit(1);
  if (!rows[0] || rows[0].disabledAt) {
    return false;
  }
  const now = nowMs();
  await db
    .update(pushSubscriptions)
    .set({ verifiedAt: now, lastSuccessAt: now })
    .where(eq(pushSubscriptions.id, subscriptionId));
  return true;
}

export async function getSubscriptionForStore(ctx: StoreContext, db: Db, subscriptionId: string) {
  const rows = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(eq(pushSubscriptions.id, subscriptionId), eq(pushSubscriptions.storeId, ctx.storeId)),
    )
    .limit(1);
  return rows[0] ?? null;
}
