import { describe, expect, it } from 'vitest';
import {
  ADMIN_TABLE_CELL,
  ADMIN_TABLE_NUM_CELL,
  formatAdminDate,
  formatAdminRevenue,
} from './admin-format';

describe('admin-format', () => {
  it('导出管理后台统一表格单元格样式常量', () => {
    expect(ADMIN_TABLE_CELL).toContain('px-3');
    expect(ADMIN_TABLE_NUM_CELL).toContain('tabular-nums');
  });

  it('按语言格式化管理后台日期', () => {
    const formatted = formatAdminDate(new Date('2026-12-26T00:00:00Z'), 'en');
    expect(formatted).toContain('2026');
  });

  it('空收入列表返回破折号，多币种收入按分隔符拼接', () => {
    expect(formatAdminRevenue([], 'en')).toBe('—');
    const multi = formatAdminRevenue(
      [
        { totalMinor: 149_000, currency: 'VND' },
        { totalMinor: 599, currency: 'USD' },
      ],
      'en',
    );
    expect(multi).toContain(' · ');
    expect(multi).toContain('149,000');
    expect(multi).toContain('5.99');
  });
});
