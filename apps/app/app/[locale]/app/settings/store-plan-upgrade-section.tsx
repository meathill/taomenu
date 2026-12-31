'use client';

import type { StoreRow, StoreSocialOnboarding } from '@taomenu/db';
import {
  BILLING_PROMOS,
  type BillingInterval,
  formatCurrency,
  formatPromoEndDate,
  getAnnualEquivalentMonthlyPrice,
  getBillingCurrencyForStore,
  getBillingPrice,
  getChristmasProAnnualPrice,
  hasProEntitlements,
  isChristmasPromoActive,
  isProPlusEarlyBirdActive,
  isProPlusPlan,
  promoDaysRemaining,
} from '@taomenu/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/button';
import { BillingIntervalToggle } from '@/components/paywall/billing-interval-toggle';
import { ProBadge } from '@/components/paywall/pro-badge';
import { type BillingPath, requestBillingUrl } from '@/lib/billing-client';
import { ProPlusOnboardingForm } from './pro-plus-onboarding-form';

type StorePlanUpgradeSectionProps = {
  store: StoreRow;
  upgradeUrl: string;
  billingStatus?: string;
  isUpgradeIntent?: boolean;
  upgradeIntent?: 'pro' | 'pro-plus';
  socialOnboarding?: StoreSocialOnboarding;
  onClearFeedback: () => void;
  onError: (message: string) => void;
};

export function StorePlanUpgradeSection({
  store,
  upgradeUrl,
  billingStatus,
  isUpgradeIntent = false,
  upgradeIntent,
  socialOnboarding,
  onClearFeedback,
  onError,
}: StorePlanUpgradeSectionProps) {
  const t = useTranslations('owner');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const [isBillingBusy, setIsBillingBusy] = useState(false);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('year');
  const upgradeSectionRef = useRef<HTMLElement>(null);
  const shouldHighlightUpgrade =
    Boolean(isUpgradeIntent) &&
    (store.plan === 'free' || (store.plan === 'pro' && upgradeIntent === 'pro-plus'));

  useEffect(() => {
    if (shouldHighlightUpgrade) {
      upgradeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [shouldHighlightUpgrade]);

  useEffect(() => {
    if (billingStatus === 'success' && isProPlusPlan(store.plan)) {
      document.getElementById('pro-plus-onboarding')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [billingStatus, store.plan]);

  // 结算按已保存的门店币种进行，非计费币种（如 EUR）的门店按 USD 结算
  const billingCurrency = getBillingCurrencyForStore(store.currency);
  const proPrice = formatCurrency(
    getBillingPrice('pro_plan', billingCurrency, billingInterval),
    billingCurrency,
    locale,
  );
  const yearlyEquivalent = formatCurrency(
    getAnnualEquivalentMonthlyPrice('pro_plan', billingCurrency),
    billingCurrency,
    locale,
  );
  const proPriceLabel =
    billingInterval === 'year'
      ? t('proPriceYear', { price: proPrice })
      : t('proPrice', { price: proPrice });
  const proPlusPrice = formatCurrency(
    getBillingPrice('pro_plus_plan', billingCurrency, billingInterval),
    billingCurrency,
    locale,
  );
  const proPlusYearlyEquivalent = formatCurrency(
    getAnnualEquivalentMonthlyPrice('pro_plus_plan', billingCurrency),
    billingCurrency,
    locale,
  );
  const proPlusPriceLabel =
    billingInterval === 'year'
      ? t('proPlusPriceYear', { price: proPlusPrice })
      : t('proPlusPrice', { price: proPlusPrice });
  const isChristmasActive = isChristmasPromoActive();
  const isEarlyBirdActive = isProPlusEarlyBirdActive();

  function formatCountdown(endDate: string): string {
    const days = promoDaysRemaining(endDate);
    return days === 0 ? t('promoCountdownToday') : t('promoCountdownDays', { count: days });
  }

  const christmasBanner = isChristmasActive
    ? t('promoChristmasBanner', {
        date: formatPromoEndDate(BILLING_PROMOS.christmas.endDate, locale),
        countdown: formatCountdown(BILLING_PROMOS.christmas.endDate),
      })
    : null;
  const earlyBirdLabel = isEarlyBirdActive
    ? t('promoEarlyBirdUntil', {
        date: formatPromoEndDate(BILLING_PROMOS.proPlusEarlyBird.endDate, locale),
        countdown: formatCountdown(BILLING_PROMOS.proPlusEarlyBird.endDate),
      })
    : null;
  const christmasYearlyPrice = formatCurrency(
    getChristmasProAnnualPrice(billingCurrency),
    billingCurrency,
    locale,
  );
  const displayedProPriceLabel =
    isChristmasActive && billingInterval === 'year'
      ? t('proPriceYear', { price: christmasYearlyPrice })
      : proPriceLabel;
  const displayedProPlusPriceLabel = isEarlyBirdActive
    ? billingInterval === 'year'
      ? t('proPlusPriceYear', {
          price: formatCurrency(
            getBillingPrice('pro_plan', billingCurrency, 'year'),
            billingCurrency,
            locale,
          ),
        })
      : t('proPlusPrice', {
          price: formatCurrency(
            getBillingPrice('pro_plan', billingCurrency, 'month'),
            billingCurrency,
            locale,
          ),
        })
    : proPlusPriceLabel;

  async function openBilling(path: BillingPath) {
    setIsBillingBusy(true);
    onClearFeedback();
    const result = await requestBillingUrl(store.id, path, {
      locale,
      interval: path === 'portal' ? undefined : billingInterval,
    });
    if (result.ok) {
      window.location.assign(result.url);
      return;
    }
    setIsBillingBusy(false);
    onError(
      result.error === 'BILLING_NOT_CONFIGURED'
        ? t('billingNotConfigured')
        : t('planBillingFailed'),
    );
  }

  return (
    <section
      ref={upgradeSectionRef}
      id="upgrade"
      className={`scroll-mt-20 rounded-2xl border border-violet-600/30 bg-violet-600/5 p-5 ${
        shouldHighlightUpgrade ? 'ring-2 ring-violet-600 ring-offset-2' : ''
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-ink-900">
              {isProPlusPlan(store.plan)
                ? t('proPlusActiveTitle')
                : store.plan === 'pro'
                  ? t('proActiveTitle')
                  : t('upgradeTitle')}
            </h2>
            <ProBadge />
          </div>
          <p className="mt-1 max-w-xl text-sm leading-5 text-muted-foreground">
            {isProPlusPlan(store.plan)
              ? t('proPlusActiveSubtitle')
              : store.plan === 'pro'
                ? t('proActiveSubtitle')
                : t('upgradeSubtitle')}
          </p>
        </div>
        {store.plan !== 'pro_plus' ? (
          <div className="shrink-0 sm:text-right">
            <BillingIntervalToggle
              value={billingInterval}
              onChange={setBillingInterval}
              monthlyLabel={t('billingMonthly')}
              yearlyLabel={t('billingYearly')}
              yearlyBadge={t('billingYearlyBadge')}
              groupLabel={t('billingIntervalLabel')}
            />
          </div>
        ) : null}
      </div>
      {christmasBanner ? (
        <p className="mt-4 rounded-xl bg-white px-3 py-2 text-sm font-medium leading-6 text-ink-900">
          {christmasBanner}
        </p>
      ) : null}

      {store.plan === 'free' ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <article className="rounded-xl border border-violet-600/20 bg-white p-4">
            <h3 className="text-base font-black text-ink-900">{tCommon('planPro')}</h3>
            {isChristmasActive && billingInterval === 'year' ? (
              <p className="text-sm text-muted-foreground line-through tabular-nums">
                {proPriceLabel}
              </p>
            ) : null}
            <p className="mt-2 text-xl font-black tabular-nums text-ink-900">
              {displayedProPriceLabel}
            </p>
            {isChristmasActive ? (
              <p className="mt-1 text-sm font-semibold text-jade-700">
                {billingInterval === 'year'
                  ? t('promoChristmasYearly')
                  : t('promoChristmasMonthly')}
              </p>
            ) : billingInterval === 'year' ? (
              <p className="mt-1 text-sm font-medium text-jade-700">
                {t('yearlyHint', { price: yearlyEquivalent })}
              </p>
            ) : null}
            <ul className="mt-3 grid gap-1.5 text-sm font-semibold text-ink-900">
              <li>✓ {t('proBenefitStaff')}</li>
              <li>✓ {t('proBenefitLanguages')}</li>
              <li>✓ {t('proBenefitImport')}</li>
              <li>✓ {t('proBenefitQr')}</li>
              <li>✓ {t('proBenefitTranslation')}</li>
              <li>✓ {t('proBenefitVoice')}</li>
              <li>✓ {t('proBenefitEnhance')}</li>
              <li>✓ {t('proBenefitBranding')}</li>
            </ul>
            <Button
              type="button"
              pending={isBillingBusy}
              onClick={() => void openBilling('pro/checkout')}
              className="mt-4 min-h-12 w-full rounded-xl border border-violet-600/30 bg-white px-5 text-sm font-bold text-violet-700"
            >
              {t('upgradeNow')}
            </Button>
          </article>
          <article className="rounded-xl border-2 border-violet-600 bg-white p-4">
            <h3 className="text-base font-black text-ink-900">{tCommon('planProPlus')}</h3>
            {isEarlyBirdActive ? (
              <p className="text-sm text-muted-foreground line-through tabular-nums">
                {proPlusPriceLabel}
              </p>
            ) : null}
            <p className="mt-2 text-xl font-black tabular-nums text-ink-900">
              {displayedProPlusPriceLabel}
            </p>
            {earlyBirdLabel ? (
              <p className="mt-1 text-sm font-medium text-jade-700">{earlyBirdLabel}</p>
            ) : null}
            {billingInterval === 'year' ? (
              <p className="mt-1 text-sm font-medium text-jade-700">
                {t(isEarlyBirdActive ? 'yearlyHint' : 'proPlusYearlyHint', {
                  price: isEarlyBirdActive ? yearlyEquivalent : proPlusYearlyEquivalent,
                })}
              </p>
            ) : null}
            <ul className="mt-3 grid gap-1.5 text-sm font-semibold text-ink-900">
              <li>✓ {t('proPlusBenefitAllPro')}</li>
              <li>✓ {t('proPlusBenefitManage')}</li>
              <li>✓ {t('proPlusBenefitAuto')}</li>
              <li>✓ {t('proPlusBenefitPrepare')}</li>
            </ul>
            <Button
              type="button"
              pending={isBillingBusy}
              onClick={() => void openBilling('pro-plus/checkout')}
              className="mt-4 min-h-12 w-full rounded-xl bg-violet-600 px-5 text-sm font-bold text-white"
            >
              {t('upgradeToProPlus')}
            </Button>
          </article>
        </div>
      ) : null}

      {store.plan === 'pro' ? (
        <div className="mt-5">
          <ul className="grid gap-2 text-sm font-semibold text-ink-900 sm:grid-cols-2">
            <li>✓ {t('proBenefitStaff')}</li>
            <li>✓ {t('proBenefitLanguages')}</li>
            <li>✓ {t('proBenefitImport')}</li>
            <li>✓ {t('proBenefitQr')}</li>
            <li>✓ {t('proBenefitTranslation')}</li>
            <li>✓ {t('proBenefitVoice')}</li>
            <li>✓ {t('proBenefitEnhance')}</li>
            <li>✓ {t('proBenefitBranding')}</li>
          </ul>
          <article className="mt-4 rounded-xl border-2 border-violet-600 bg-white p-4">
            <h3 className="text-base font-black text-ink-900">{tCommon('planProPlus')}</h3>
            {isEarlyBirdActive ? (
              <p className="text-sm text-muted-foreground line-through tabular-nums">
                {proPlusPriceLabel}
              </p>
            ) : null}
            <p className="mt-2 text-xl font-black tabular-nums text-ink-900">
              {displayedProPlusPriceLabel}
            </p>
            {earlyBirdLabel ? (
              <p className="mt-1 text-sm font-medium text-jade-700">{earlyBirdLabel}</p>
            ) : null}
            {billingInterval === 'year' ? (
              <p className="mt-1 text-sm font-medium text-jade-700">
                {t(isEarlyBirdActive ? 'yearlyHint' : 'proPlusYearlyHint', {
                  price: isEarlyBirdActive ? yearlyEquivalent : proPlusYearlyEquivalent,
                })}
              </p>
            ) : null}
            <ul className="mt-3 grid gap-1.5 text-sm font-semibold text-ink-900">
              <li>✓ {t('proPlusBenefitManage')}</li>
              <li>✓ {t('proPlusBenefitAuto')}</li>
              <li>✓ {t('proPlusBenefitPrepare')}</li>
            </ul>
            <Button
              type="button"
              pending={isBillingBusy}
              onClick={() => void openBilling('pro-plus/checkout')}
              className="mt-4 min-h-12 w-full rounded-xl bg-violet-600 px-5 text-sm font-bold text-white sm:w-auto"
            >
              {t('upgradeToProPlus')}
            </Button>
          </article>
        </div>
      ) : null}

      {isProPlusPlan(store.plan) ? (
        <div className="mt-5">
          <ul className="grid gap-2 text-sm font-semibold text-ink-900 sm:grid-cols-2">
            <li>✓ {t('proPlusBenefitAllPro')}</li>
            <li>✓ {t('proPlusBenefitManage')}</li>
            <li>✓ {t('proPlusBenefitAuto')}</li>
            <li>✓ {t('proPlusBenefitPrepare')}</li>
          </ul>
          {socialOnboarding ? (
            <ProPlusOnboardingForm storeId={store.id} initial={socialOnboarding} />
          ) : null}
        </div>
      ) : null}

      <p className="mt-4 text-xs leading-5 text-muted-foreground">{t('aiReviewRule')}</p>

      {billingStatus === 'success' ? (
        <p className="mt-4 text-sm font-semibold text-jade-700" role="status">
          {t('planBillingSuccess')}
        </p>
      ) : null}
      {billingStatus === 'cancel' ? (
        <p className="mt-4 text-sm font-semibold text-muted-foreground" role="status">
          {t('planBillingCancelled')}
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {hasProEntitlements(store.plan) && store.stripeCustomerId ? (
          <Button
            type="button"
            pending={isBillingBusy}
            onClick={() => void openBilling('portal')}
            className="min-h-12 rounded-xl bg-violet-600 px-5 text-sm font-bold text-white"
          >
            {t('manageBilling')}
          </Button>
        ) : null}
        <a
          href={upgradeUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-12 items-center justify-center rounded-xl border border-violet-600/30 px-5 text-sm font-bold text-violet-700"
        >
          {t('viewPlanDetails')}
        </a>
      </div>
    </section>
  );
}
