import { formatCurrency } from '@taomenu/shared';

export const ADMIN_TABLE_CELL = 'px-3 py-3 align-top';
export const ADMIN_TABLE_NUM_CELL = 'px-3 py-3 align-top text-right tabular-nums';

export type CurrencyTotalItem = {
  totalMinor: number;
  currency: string;
};

export function formatAdminDate(value: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(value);
}

export function formatAdminRevenue(items: readonly CurrencyTotalItem[], locale: string): string {
  if (items.length === 0) {
    return '—';
  }
  return items.map((item) => formatCurrency(item.totalMinor, item.currency, locale)).join(' · ');
}
