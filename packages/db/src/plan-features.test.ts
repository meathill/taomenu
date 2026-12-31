import { describe, expect, it } from 'vitest';
import { assertPlanFeature } from './plan-features';
import { MenuImportError } from './repositories/menu-ai-config';
import type { StoreContext } from './types';

function createStoreContext(plan: StoreContext['plan']): StoreContext {
  return {
    storeId: 'store-1',
    userId: 'user-1',
    role: 'owner',
    plan,
    staffSeatAddons: 0,
  };
}

describe('assertPlanFeature', () => {
  it('Free 套餐访问照片导入与 AI 翻译放行，访问图片美化与托管运营抛 PRO_REQUIRED', () => {
    const freeCtx = createStoreContext('free');
    expect(() => assertPlanFeature(freeCtx, 'canUseAiMenuImport', '需要升级')).not.toThrow();
    expect(() => assertPlanFeature(freeCtx, 'canUseAiTranslation', '需要升级')).not.toThrow();

    expect(() =>
      assertPlanFeature(freeCtx, 'canUseAiImageEnhancement', '图片美化仅限 Pro'),
    ).toThrowError(MenuImportError);
    try {
      assertPlanFeature(freeCtx, 'canUseAiImageEnhancement', '图片美化仅限 Pro');
    } catch (error) {
      expect(error).toBeInstanceOf(MenuImportError);
      expect((error as MenuImportError).code).toBe('PRO_REQUIRED');
    }
  });

  it('Pro 放行图片美化但拒绝 Pro+ 专属协助运营，Pro+ 全部放行', () => {
    const proCtx = createStoreContext('pro');
    const proPlusCtx = createStoreContext('pro_plus');

    expect(() => assertPlanFeature(proCtx, 'canUseAiImageEnhancement', '仅限 Pro')).not.toThrow();
    expect(() => assertPlanFeature(proCtx, 'canUseManagedSocialOps', '仅限 Pro+')).toThrowError(
      MenuImportError,
    );
    expect(() =>
      assertPlanFeature(proPlusCtx, 'canUseManagedSocialOps', '仅限 Pro+'),
    ).not.toThrow();
  });
});
