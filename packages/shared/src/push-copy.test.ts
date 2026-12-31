import { describe, expect, it } from 'vitest';
import { LOCALES } from './locale';
import { getPushCopy } from './push-copy';

describe('getPushCopy', () => {
  it('覆盖全部支持语言且通知正文不包含菜名或金额占位符', () => {
    for (const locale of LOCALES) {
      const copy = getPushCopy(locale);
      expect(copy.newOrder.length).toBeGreaterThan(0);
      expect(copy.testNotification.length).toBeGreaterThan(0);
      expect(copy.needAssistance.length).toBeGreaterThan(0);
      expect(copy.requestBill.length).toBeGreaterThan(0);
      expect(copy.callStaff.length).toBeGreaterThan(0);
      expect(copy.genericUpdate.length).toBeGreaterThan(0);
      for (const text of Object.values(copy)) {
        expect(text).not.toMatch(/\{|\}|\$|₫|¥/);
      }
    }
  });

  it('按店铺基础语言返回对应文案，未知语言或空值回落默认英文', () => {
    expect(getPushCopy('vi').newOrder).toBe('Có đơn hàng mới');
    expect(getPushCopy('zh').requestBill).toBe('顾客请求买单');
    expect(getPushCopy('ja').callStaff).toBe('お客様がスタッフを呼んでいます');
    expect(getPushCopy('fr')).toEqual(getPushCopy('en'));
    expect(getPushCopy(null)).toEqual(getPushCopy('en'));
    expect(getPushCopy(undefined)).toEqual(getPushCopy('en'));
  });
});
