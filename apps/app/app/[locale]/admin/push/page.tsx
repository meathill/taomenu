import { getAdminPushDiagnostics, resolveAdminRangeDays } from '@taomenu/db';
import { getLocale, getTranslations } from 'next-intl/server';
import { getDb } from '@/lib/db';
import { RangeTabs } from '../_components/range-tabs';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations('admin');
  return { title: t('pushTitle') };
}

type AdminPushPageProps = {
  searchParams: Promise<{ range?: string }>;
};

const CELL = 'px-3 py-3 align-top';
const NUM_CELL = 'px-3 py-3 align-top text-right tabular-nums';

function formatTime(value: Date | null, locale: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value);
}

export default async function AdminPushPage({ searchParams }: AdminPushPageProps) {
  const params = await searchParams;
  const t = await getTranslations('admin');
  const locale = await getLocale();

  const days = resolveAdminRangeDays(params.range);
  const rangeKey = `${days}d` as '7d' | '30d' | '90d';
  const diagnostics = await getAdminPushDiagnostics(getDb(), { rangeDays: days, limit: 50 });
  const { summary, recentEvents } = diagnostics;

  const cards = [
    { label: t('pushStatTotal'), value: summary.totalEvents },
    { label: t('pushStatCompleted'), value: summary.completedCount },
    { label: t('pushStatFailed'), value: summary.failedCount },
    { label: t('pushStatNoSubs'), value: summary.noSubscriptionsCount },
    { label: t('pushStatExpired'), value: summary.expiredCount },
    { label: t('pushStatActiveSubs'), value: summary.activeSubscriptionCount },
    { label: t('pushStatStores'), value: summary.storesWithActivePushCount },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-black text-ink-900">{t('pushTitle')}</h2>
        <RangeTabs
          current={rangeKey}
          base="/admin/push"
          labels={{ '7d': t('range7d'), '30d': t('range30d'), '90d': t('range90d') }}
        />
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-white p-4">
            <p className="text-xs font-bold text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-black tabular-nums text-ink-900">
              {card.value.toLocaleString(locale)}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-bold text-ink-900">{t('pushRecentTitle')}</h3>
        {recentEvents.length === 0 ? (
          <p className="rounded-2xl border border-border bg-white p-5 text-sm text-muted-foreground">
            {t('pushEmpty')}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-white">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-paper-50 text-xs font-bold text-muted-foreground">
                <tr>
                  <th className={`${CELL} text-left`}>{t('eventDate')}</th>
                  <th className={`${CELL} text-left`}>{t('colStore')}</th>
                  <th className={`${CELL} text-left`}>{t('eventKind')}</th>
                  <th className={`${CELL} text-left`}>{t('colStatus')}</th>
                  <th className={NUM_CELL}>{t('pushColAttempts')}</th>
                  <th className={`${CELL} text-left`}>{t('pushColCodes')}</th>
                  <th className={`${CELL} text-left`}>{t('pushColError')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentEvents.map((event) => {
                  const codes = event.deliveries
                    .map((delivery) => `${delivery.status}:${delivery.responseCode ?? '—'}`)
                    .join(', ');
                  return (
                    <tr key={event.id}>
                      <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`}>
                        {formatTime(event.createdAt, locale)}
                      </td>
                      <td className={`${CELL} font-medium text-ink-900`}>{event.storeName}</td>
                      <td className={`${CELL} font-mono text-xs text-ink-900`}>
                        {event.eventType}
                      </td>
                      <td className={`${CELL} font-mono text-xs text-ink-900`}>{event.status}</td>
                      <td className={NUM_CELL}>{event.attempts}</td>
                      <td className={`${CELL} font-mono text-xs text-muted-foreground`}>
                        {codes || '—'}
                      </td>
                      <td className={`${CELL} font-mono text-xs text-brand-600`}>
                        {event.lastError || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
