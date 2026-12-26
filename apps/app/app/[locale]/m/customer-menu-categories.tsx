'use client';

import { memo } from 'react';
import { CustomerMenuItemCard } from './customer-menu-item-card';
import type { PublicMenuItem } from './modifier-picker';

type MenuCategoryView = {
  id: string;
  name: string;
  items: PublicMenuItem[];
};

type CustomerMenuCategoriesProps = {
  categories: MenuCategoryView[];
  currency: string;
  acceptingPublicRequests: boolean;
  hasCoverImage?: boolean;
  onOpenItem: (item: PublicMenuItem) => void;
  onQuickAddItem: (item: PublicMenuItem) => void;
};

/** 分类标题与菜品列表：分类之间留白更清楚，无图时不加占位框 */
export const CustomerMenuCategories = memo(function CustomerMenuCategories({
  categories,
  currency,
  acceptingPublicRequests,
  hasCoverImage = false,
  onOpenItem,
  onQuickAddItem,
}: CustomerMenuCategoriesProps) {
  let priorityImageAssigned = hasCoverImage;

  return (
    <ul className="space-y-8 px-4 py-5">
      {categories.map((category, categoryIndex) => (
        <li
          key={category.id}
          className={categoryIndex > 0 ? 'customer-menu-category-deferred' : undefined}
        >
          <h2 className="mb-3 border-b border-border pb-2 text-lg font-extrabold tracking-tight text-terracotta-600">
            {category.name}
          </h2>
          <ul className="space-y-3">
            {category.items.map((item, itemIndex) => {
              const isAboveFold = categoryIndex === 0 && itemIndex < 4;
              const isPriorityImage =
                !priorityImageAssigned && isAboveFold && Boolean(item.imageKey);
              if (isPriorityImage) {
                priorityImageAssigned = true;
              }
              return (
                <li key={item.id}>
                  <CustomerMenuItemCard
                    item={item}
                    currency={currency}
                    disabled={item.isSoldOut || !acceptingPublicRequests}
                    isAboveFold={isAboveFold}
                    isPriorityImage={isPriorityImage}
                    onOpenDetail={onOpenItem}
                    onQuickAdd={onQuickAddItem}
                  />
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
});
