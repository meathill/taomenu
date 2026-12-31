import { and, eq } from 'drizzle-orm';
import { assertLocaleAllowed } from '../menu-publish';
import {
  menuItems,
  modifierGroups,
  modifierGroupTranslations,
  modifiers,
  modifierTranslations,
} from '../schema/menu';
import { nowMs } from '../time';
import type { Db, StoreContext } from '../types';
import { getBaseLocale, listMenuLocales, MenuValidationError } from './menu';

async function assertModifierLocaleAllowed(ctx: StoreContext, db: Db, locale: string) {
  const baseLocale = await getBaseLocale(ctx, db);
  const issue = assertLocaleAllowed({
    plan: ctx.plan,
    baseLocale,
    locale,
    existingLocales: await listMenuLocales(ctx, db),
  });
  if (issue) throw new MenuValidationError([issue]);
}

export async function createModifierGroup(
  ctx: StoreContext,
  db: Db,
  input: {
    itemId: string;
    name: string;
    isRequired?: boolean;
    minSelected?: number;
    maxSelected?: number;
    locale?: string;
    sortOrder?: number;
  },
) {
  const item = await db
    .select({ id: menuItems.id })
    .from(menuItems)
    .where(and(eq(menuItems.id, input.itemId), eq(menuItems.storeId, ctx.storeId)))
    .limit(1);
  if (!item[0]) return null;

  const isRequired = input.isRequired ?? false;
  let minSelected = input.minSelected ?? (isRequired ? 1 : 0);
  let maxSelected = input.maxSelected ?? 1;
  if (isRequired && minSelected < 1) minSelected = 1;
  if (maxSelected < minSelected) maxSelected = minSelected;

  const siblings = await db
    .select({ sortOrder: modifierGroups.sortOrder })
    .from(modifierGroups)
    .where(and(eq(modifierGroups.storeId, ctx.storeId), eq(modifierGroups.itemId, input.itemId)));
  const sortOrder = input.sortOrder ?? (siblings.at(-1)?.sortOrder ?? -1) + 1;
  const groupId = crypto.randomUUID();
  const locale = input.locale ?? (await getBaseLocale(ctx, db));
  await assertModifierLocaleAllowed(ctx, db, locale);

  await db.insert(modifierGroups).values({
    id: groupId,
    storeId: ctx.storeId,
    itemId: input.itemId,
    minSelected,
    maxSelected,
    sortOrder,
    isRequired,
  });
  await db.insert(modifierGroupTranslations).values({
    id: crypto.randomUUID(),
    storeId: ctx.storeId,
    modifierGroupId: groupId,
    locale,
    name: input.name.trim(),
  });

  return { groupId };
}

export async function updateModifierGroup(
  ctx: StoreContext,
  db: Db,
  groupId: string,
  input: {
    name?: string;
    isRequired?: boolean;
    minSelected?: number;
    maxSelected?: number;
    locale?: string;
    sortOrder?: number;
  },
) {
  const rows = await db
    .select()
    .from(modifierGroups)
    .where(and(eq(modifierGroups.id, groupId), eq(modifierGroups.storeId, ctx.storeId)))
    .limit(1);
  if (!rows[0]) return null;

  let minSelected = input.minSelected ?? rows[0].minSelected;
  let maxSelected = input.maxSelected ?? rows[0].maxSelected;
  const isRequired = input.isRequired ?? rows[0].isRequired;
  if (isRequired && minSelected < 1) minSelected = 1;
  if (maxSelected < minSelected) maxSelected = minSelected;

  await db
    .update(modifierGroups)
    .set({
      minSelected,
      maxSelected,
      isRequired,
      sortOrder: input.sortOrder ?? rows[0].sortOrder,
    })
    .where(and(eq(modifierGroups.id, groupId), eq(modifierGroups.storeId, ctx.storeId)));

  if (input.name !== undefined) {
    const locale = input.locale ?? (await getBaseLocale(ctx, db));
    const existing = await db
      .select()
      .from(modifierGroupTranslations)
      .where(
        and(
          eq(modifierGroupTranslations.modifierGroupId, groupId),
          eq(modifierGroupTranslations.storeId, ctx.storeId),
          eq(modifierGroupTranslations.locale, locale),
        ),
      )
      .limit(1);
    if (existing[0]) {
      await db
        .update(modifierGroupTranslations)
        .set({ name: input.name.trim() })
        .where(eq(modifierGroupTranslations.id, existing[0].id));
    } else {
      await assertModifierLocaleAllowed(ctx, db, locale);
      await db.insert(modifierGroupTranslations).values({
        id: crypto.randomUUID(),
        storeId: ctx.storeId,
        modifierGroupId: groupId,
        locale,
        name: input.name.trim(),
      });
    }
  }

  return { groupId };
}

export async function deleteModifierGroup(ctx: StoreContext, db: Db, groupId: string) {
  const existing = await db
    .select({ id: modifierGroups.id })
    .from(modifierGroups)
    .where(and(eq(modifierGroups.id, groupId), eq(modifierGroups.storeId, ctx.storeId)))
    .limit(1);
  if (!existing[0]) return false;
  await db
    .delete(modifierGroups)
    .where(and(eq(modifierGroups.id, groupId), eq(modifierGroups.storeId, ctx.storeId)));
  return true;
}

export async function createModifier(
  ctx: StoreContext,
  db: Db,
  input: {
    groupId: string;
    name: string;
    priceDeltaAmount?: number;
    locale?: string;
    sortOrder?: number;
  },
) {
  const group = await db
    .select()
    .from(modifierGroups)
    .where(and(eq(modifierGroups.id, input.groupId), eq(modifierGroups.storeId, ctx.storeId)))
    .limit(1);
  if (!group[0]) return null;

  const siblings = await db
    .select({ sortOrder: modifiers.sortOrder })
    .from(modifiers)
    .where(and(eq(modifiers.storeId, ctx.storeId), eq(modifiers.modifierGroupId, input.groupId)));
  const sortOrder = input.sortOrder ?? (siblings.at(-1)?.sortOrder ?? -1) + 1;
  const modifierId = crypto.randomUUID();
  const locale = input.locale ?? (await getBaseLocale(ctx, db));
  await assertModifierLocaleAllowed(ctx, db, locale);
  const reviewedAt = nowMs();

  await db.insert(modifiers).values({
    id: modifierId,
    storeId: ctx.storeId,
    modifierGroupId: input.groupId,
    priceDeltaAmount: input.priceDeltaAmount ?? 0,
    sortOrder,
    isAvailable: true,
  });
  await db.insert(modifierTranslations).values({
    id: crypto.randomUUID(),
    storeId: ctx.storeId,
    modifierId,
    locale,
    name: input.name.trim(),
    source: 'manual',
    reviewStatus: 'reviewed',
    sourceGenerationId: null,
    reviewedByUserId: ctx.userId,
    reviewedAt,
  });

  return { modifierId };
}

export async function updateModifier(
  ctx: StoreContext,
  db: Db,
  modifierId: string,
  input: {
    name?: string;
    priceDeltaAmount?: number;
    isAvailable?: boolean;
    locale?: string;
    sortOrder?: number;
  },
) {
  const rows = await db
    .select()
    .from(modifiers)
    .where(and(eq(modifiers.id, modifierId), eq(modifiers.storeId, ctx.storeId)))
    .limit(1);
  if (!rows[0]) return null;

  await db
    .update(modifiers)
    .set({
      priceDeltaAmount: input.priceDeltaAmount ?? rows[0].priceDeltaAmount,
      isAvailable: input.isAvailable ?? rows[0].isAvailable,
      sortOrder: input.sortOrder ?? rows[0].sortOrder,
    })
    .where(and(eq(modifiers.id, modifierId), eq(modifiers.storeId, ctx.storeId)));

  if (input.name !== undefined) {
    const locale = input.locale ?? (await getBaseLocale(ctx, db));
    const existing = await db
      .select()
      .from(modifierTranslations)
      .where(
        and(
          eq(modifierTranslations.modifierId, modifierId),
          eq(modifierTranslations.storeId, ctx.storeId),
          eq(modifierTranslations.locale, locale),
        ),
      )
      .limit(1);
    const reviewedAt = nowMs();
    if (existing[0]) {
      await db
        .update(modifierTranslations)
        .set({
          name: input.name.trim(),
          source: 'manual',
          reviewStatus: 'reviewed',
          reviewedByUserId: ctx.userId,
          reviewedAt,
        })
        .where(eq(modifierTranslations.id, existing[0].id));
    } else {
      await assertModifierLocaleAllowed(ctx, db, locale);
      await db.insert(modifierTranslations).values({
        id: crypto.randomUUID(),
        storeId: ctx.storeId,
        modifierId,
        locale,
        name: input.name.trim(),
        source: 'manual',
        reviewStatus: 'reviewed',
        sourceGenerationId: null,
        reviewedByUserId: ctx.userId,
        reviewedAt,
      });
    }
  }

  return { modifierId };
}

export async function deleteModifier(ctx: StoreContext, db: Db, modifierId: string) {
  const existing = await db
    .select({ id: modifiers.id })
    .from(modifiers)
    .where(and(eq(modifiers.id, modifierId), eq(modifiers.storeId, ctx.storeId)))
    .limit(1);
  if (!existing[0]) return false;
  await db
    .delete(modifiers)
    .where(and(eq(modifiers.id, modifierId), eq(modifiers.storeId, ctx.storeId)));
  return true;
}
