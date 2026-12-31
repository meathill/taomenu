'use client';

import type { StoreRow, StoreSocialOnboarding } from '@taomenu/db';
import { STORE_CURRENCIES, type StoreCurrency, toStoreCurrency } from '@taomenu/shared';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/button';
import { FieldSwitch } from '@/components/field-switch';
import { TimeZoneSelect } from '@/components/time-zone-select';
import { fieldClassName } from '@/components/ui/field';
import { planLabelKey } from '@/lib/plan-label';
import { StoreBrandingSection } from './store-branding-section';
import { StorePlanUpgradeSection } from './store-plan-upgrade-section';

type StoreSettingsFormProps = {
  store: StoreRow;
  // issue #26：顾客页是否已隐藏 Powered by
  hidePoweredBy: boolean;
  coverImageKey: string | null;
  upgradeUrl: string;
  billingStatus?: string;
  // 从定价页付费入口过来：滚动到并高亮升级区块
  isUpgradeIntent?: boolean;
  upgradeIntent?: 'pro' | 'pro-plus';
  socialOnboarding?: StoreSocialOnboarding;
};

export function StoreSettingsForm({
  store,
  hidePoweredBy,
  coverImageKey,
  upgradeUrl,
  billingStatus,
  isUpgradeIntent = false,
  upgradeIntent,
  socialOnboarding,
}: StoreSettingsFormProps) {
  const t = useTranslations('owner');
  const tCommon = useTranslations('common');
  const [name, setName] = useState(store.name);
  const [serviceMode, setServiceMode] = useState(store.serviceMode);
  const [timezone, setTimezone] = useState(store.timezone);
  const [currency, setCurrency] = useState<StoreCurrency>(toStoreCurrency(store.currency));
  const [acceptingPublicRequests, setAcceptingPublicRequests] = useState(
    store.acceptingPublicRequests,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // 已有 Stripe 订阅时，改币种不会影响既有扣款，需要额外提示
  const hasSubscription = Boolean(
    store.stripePlanSubscriptionId || store.stripeStaffSeatSubscriptionId,
  );

  function clearFeedback() {
    setMessage(null);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    clearFeedback();
    try {
      const response = await fetch(`/api/owner/stores/${store.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, serviceMode, timezone, currency, acceptingPublicRequests }),
      });
      if (!response.ok) {
        setError(t('settingsSaveFailed'));
        return;
      }
      setMessage(t('settingsSaved'));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="max-w-3xl space-y-6">
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-lg font-black text-ink-900">{t('storeDetails')}</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-bold text-ink-900 sm:col-span-2">
            {t('storeName')}
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`mt-2 ${fieldClassName}`}
            />
          </label>
          <label className="block text-sm font-bold text-ink-900">
            {t('serviceMode')}
            <select
              value={serviceMode}
              onChange={(event) => setServiceMode(event.target.value as StoreRow['serviceMode'])}
              className={`mt-2 ${fieldClassName}`}
            >
              <option value="table_service">{t('modeDineIn')}</option>
              <option value="counter_pickup">{t('modeCounter')}</option>
              <option value="hybrid">{t('modeHybrid')}</option>
            </select>
          </label>
          <label className="block text-sm font-bold text-ink-900" htmlFor="store-timezone">
            {t('timezone')}
            <TimeZoneSelect
              id="store-timezone"
              value={timezone}
              onChange={setTimezone}
              className={`mt-2 ${fieldClassName}`}
            />
          </label>
          <label className="block text-sm font-bold text-ink-900">
            {t('currency')}
            <select
              value={currency}
              onChange={(event) => setCurrency(event.target.value as StoreCurrency)}
              className={`mt-2 ${fieldClassName}`}
            >
              {STORE_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">{t('currencyChangeHint')}</p>
        {hasSubscription ? (
          <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-xs leading-5 text-brand-700">
            {t('currencyBillingHint')}
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-lg font-black text-ink-900">{t('orderingStatus')}</h2>
        <FieldSwitch
          className="mt-4"
          label={t('acceptingOrders')}
          checked={acceptingPublicRequests}
          onCheckedChange={setAcceptingPublicRequests}
        />
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('acceptingOrdersHint')}</p>
      </section>

      <StoreBrandingSection
        store={store}
        initialHidePoweredBy={hidePoweredBy}
        initialCoverImageKey={coverImageKey}
      />

      <section className="rounded-2xl border border-border bg-paper-50 p-5">
        <h2 className="text-lg font-black text-ink-900">{t('readOnlyDetails')}</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t('planLabel')}</dt>
            <dd className="mt-1 font-bold text-ink-900">{tCommon(planLabelKey(store.plan))}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('baseLanguage')}</dt>
            <dd className="mt-1 font-bold text-ink-900">{store.baseLocale}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('storeSlug')}</dt>
            <dd className="mt-1 break-all font-bold text-ink-900">{store.slug}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">{t('readOnlyHint')}</p>
      </section>

      <StorePlanUpgradeSection
        store={store}
        upgradeUrl={upgradeUrl}
        billingStatus={billingStatus}
        isUpgradeIntent={isUpgradeIntent}
        upgradeIntent={upgradeIntent}
        socialOnboarding={socialOnboarding}
        onClearFeedback={clearFeedback}
        onError={setError}
      />

      {error ? <p className="text-sm font-semibold text-brand-600">{error}</p> : null}
      {message ? <p className="text-sm font-semibold text-jade-600">{message}</p> : null}
      <Button
        type="submit"
        variant="default"
        size="lg"
        pending={isBusy}
        className="w-full sm:w-auto"
      >
        {t('saveSettings')}
      </Button>
    </form>
  );
}
