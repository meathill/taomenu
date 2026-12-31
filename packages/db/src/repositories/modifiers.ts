import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  modifierGroups,
  modifierGroupTranslations,
  modifiers,
  modifierTranslations,
} from '../schema/menu';
import type { Db, StoreContext } from '../types';
import {
  createModifier,
  createModifierGroup,
  deleteModifier,
  deleteModifierGroup,
  updateModifier,
  updateModifierGroup,
} from './modifier-crud';

export {
  createModifier,
  createModifierGroup,
  deleteModifier,
  deleteModifierGroup,
  updateModifier,
  updateModifierGroup,
};

export type MenuModifierOption = {
  id: string;
  priceDeltaAmount: number;
  sortOrder: number;
  isAvailable: boolean;
  translations: Array<{ locale: string; name: string }>;
};

export type MenuModifierGroup = {
  id: string;
  minSelected: number;
  maxSelected: number;
  sortOrder: number;
  isRequired: boolean;
  translations: Array<{ locale: string; name: string }>;
  options: MenuModifierOption[];
};

// 批量加载菜品规格树（owner / public 共用）
export async function loadModifierGroupsForItems(
  db: Db,
  storeId: string,
  itemIds: string[],
): Promise<Map<string, MenuModifierGroup[]>> {
  const result = new Map<string, MenuModifierGroup[]>();
  if (itemIds.length === 0) return result;

  const groups = await db
    .select()
    .from(modifierGroups)
    .where(and(eq(modifierGroups.storeId, storeId), inArray(modifierGroups.itemId, itemIds)))
    .orderBy(asc(modifierGroups.sortOrder));

  if (groups.length === 0) return result;

  const groupIds = groups.map((g) => g.id);
  const groupTr = await db
    .select()
    .from(modifierGroupTranslations)
    .where(
      and(
        eq(modifierGroupTranslations.storeId, storeId),
        inArray(modifierGroupTranslations.modifierGroupId, groupIds),
      ),
    );

  const options = await db
    .select()
    .from(modifiers)
    .where(and(eq(modifiers.storeId, storeId), inArray(modifiers.modifierGroupId, groupIds)))
    .orderBy(asc(modifiers.sortOrder));

  const optionIds = options.map((o) => o.id);
  const optionTr =
    optionIds.length === 0
      ? []
      : await db
          .select()
          .from(modifierTranslations)
          .where(
            and(
              eq(modifierTranslations.storeId, storeId),
              inArray(modifierTranslations.modifierId, optionIds),
            ),
          );

  for (const group of groups) {
    const view: MenuModifierGroup = {
      id: group.id,
      minSelected: group.minSelected,
      maxSelected: group.maxSelected,
      sortOrder: group.sortOrder,
      isRequired: group.isRequired,
      translations: groupTr
        .filter((t) => t.modifierGroupId === group.id)
        .map((t) => ({ locale: t.locale, name: t.name })),
      options: options
        .filter((o) => o.modifierGroupId === group.id)
        .map((o) => ({
          id: o.id,
          priceDeltaAmount: o.priceDeltaAmount,
          sortOrder: o.sortOrder,
          isAvailable: o.isAvailable,
          translations: optionTr
            .filter((t) => t.modifierId === o.id)
            .map((t) => ({ locale: t.locale, name: t.name })),
        })),
    };
    const list = result.get(group.itemId) ?? [];
    list.push(view);
    result.set(group.itemId, list);
  }

  return result;
}

// 将源菜品的规格组/选项复制到目标菜品
export async function copyModifiersToItem(
  ctx: StoreContext,
  db: Db,
  sourceItemId: string,
  targetItemId: string,
) {
  const map = await loadModifierGroupsForItems(db, ctx.storeId, [sourceItemId]);
  const groups = map.get(sourceItemId) ?? [];
  for (const group of groups) {
    // 菜单内容语言归 baseLocale 管，与 UI locale 体系无关；仅在源数据无 translations 时兜底
    const groupName = group.translations[0]?.name ?? 'Tùy chọn';
    const created = await createModifierGroup(ctx, db, {
      itemId: targetItemId,
      name: groupName,
      isRequired: group.isRequired,
      minSelected: group.minSelected,
      maxSelected: group.maxSelected,
      locale: group.translations[0]?.locale,
    });
    if (!created) continue;
    for (const option of group.options) {
      const name = option.translations[0]?.name ?? '—';
      const createdOpt = await createModifier(ctx, db, {
        groupId: created.groupId,
        name,
        priceDeltaAmount: option.priceDeltaAmount,
        locale: option.translations[0]?.locale,
      });
      if (createdOpt && !option.isAvailable) {
        await updateModifier(ctx, db, createdOpt.modifierId, { isAvailable: false });
      }
    }
  }
}
