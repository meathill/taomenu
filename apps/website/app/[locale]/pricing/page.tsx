import { ArrowSquareOutIcon } from '@phosphor-icons/react/dist/ssr';
import {
  BILLING_PROMOS,
  formatCurrency,
  formatPromoEndDate,
  getAnnualEquivalentMonthlyPrice,
  getBillingCurrencyForLocale,
  getBillingPrice,
  getChristmasProAnnualPrice,
  isChristmasPromoActive,
  isProPlusEarlyBirdActive,
  promoDaysRemaining,
} from '@taomenu/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PricingPlans, type PromoBadge } from '@/components/pricing-plans';
import { buildPageMetadata } from '@/lib/seo';
import {
  getAppProPlusSignupUrl,
  getAppProSignupUrl,
  getAppSignupUrl,
  getDemoMenuUrl,
} from '@/lib/site';

type PricingPageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PricingPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pricing' });

  return buildPageMetadata(locale, '/pricing', t('title'), t('subtitle'));
}

export default async function PricingPage({ params }: PricingPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pricing');
  const tHome = await getTranslations('home');

  // 定价按界面语言映射币种展示，唯一事实来源在 @taomenu/shared
  const currency = getBillingCurrencyForLocale(locale);
  const freePrice = formatCurrency(0, currency, locale);
  const proMonthly = formatCurrency(
    getBillingPrice('pro_plan', currency, 'month'),
    currency,
    locale,
  );
  const proYearly = formatCurrency(getBillingPrice('pro_plan', currency, 'year'), currency, locale);
  const yearlyEquivalent = formatCurrency(
    getAnnualEquivalentMonthlyPrice('pro_plan', currency),
    currency,
    locale,
  );
  const proPlusMonthly = formatCurrency(
    getBillingPrice('pro_plus_plan', currency, 'month'),
    currency,
    locale,
  );
  const proPlusYearly = formatCurrency(
    getBillingPrice('pro_plus_plan', currency, 'year'),
    currency,
    locale,
  );
  const proPlusYearlyEquivalent = formatCurrency(
    getAnnualEquivalentMonthlyPrice('pro_plus_plan', currency),
    currency,
    locale,
  );
  const staffSeatPrice = formatCurrency(getBillingPrice('staff_seat', currency), currency, locale);
  const staffAddOn = t('staffAddOn', { price: staffSeatPrice });

  const christmasActive = isChristmasPromoActive();
  const earlyBirdActive = isProPlusEarlyBirdActive();
  const countdownLabel = (endDate: string) => {
    const days = promoDaysRemaining(endDate);
    return days === 0 ? t('promoCountdownToday') : t('promoCountdownDays', { count: days });
  };
  const christmasEnd = formatPromoEndDate(BILLING_PROMOS.christmas.endDate, locale);
  // 价签：只在促销进行中显示，过期自动消失（日期判断与 Checkout 共用 @taomenu/shared）
  const badgeNote = (endDate: string) =>
    t('promoBadgeUntil', {
      date: formatPromoEndDate(endDate, locale, 'short'),
      countdown: countdownLabel(endDate),
    });
  const christmasNote = badgeNote(BILLING_PROMOS.christmas.endDate);
  const proMonthlyBadge: PromoBadge | undefined = christmasActive
    ? { title: t('promoBadgeChristmasMonthly'), note: christmasNote, tone: 'brand' }
    : undefined;
  const proYearlyBadge: PromoBadge | undefined = christmasActive
    ? { title: t('promoBadgeChristmasYearly'), note: christmasNote, tone: 'brand' }
    : undefined;
  const earlyBirdBadge: PromoBadge | undefined = earlyBirdActive
    ? {
        title: t('promoBadgeEarlyBird'),
        note: badgeNote(BILLING_PROMOS.proPlusEarlyBird.endDate),
        tone: 'jade',
      }
    : undefined;
  const proYearlyPromo = formatCurrency(getChristmasProAnnualPrice(currency), currency, locale);
  const displayedProYearly = christmasActive ? proYearlyPromo : proYearly;
  const displayedProPlusMonthly = earlyBirdActive ? proMonthly : proPlusMonthly;
  const displayedProPlusYearly = earlyBirdActive ? proYearly : proPlusYearly;
  const displayedProPlusHint = earlyBirdActive
    ? t('yearlyHint', { price: yearlyEquivalent })
    : t('proPlusYearlyHint', { price: proPlusYearlyEquivalent });

  return (
    <div className="pt-6 sm:pt-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">
          {t('title')}
        </h1>
        <p className="mt-3 text-base text-muted-foreground sm:text-lg">{t('subtitle')}</p>
        <div className="mt-5">
          <a
            href={getDemoMenuUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-bold text-brand-700 hover:bg-brand-100"
          >
            <span>{tHome('demoCta')}</span>
            <ArrowSquareOutIcon className="size-4 shrink-0" weight="bold" aria-hidden />
          </a>
        </div>
      </div>

      <PricingPlans
        comingSoonLabel={t('comingSoon')}
        intervalLabels={{
          monthly: t('billingMonthly'),
          yearly: t('billingYearly'),
          yearlyBadge: t('billingYearlyBadge'),
          groupLabel: t('billingIntervalLabel'),
        }}
        banner={
          christmasActive
            ? t('promoChristmasBanner', {
                date: christmasEnd,
                countdown: countdownLabel(BILLING_PROMOS.christmas.endDate),
              })
            : undefined
        }
        free={{
          id: 'free',
          name: t('freeName'),
          desc: t('freeDesc'),
          features: [
            { label: t('freeF1'), status: 'available' },
            { label: t('freeF2'), status: 'available' },
            { label: t('freeF3'), status: 'available' },
            { label: t('freeF4'), status: 'available' },
            { label: staffAddOn, status: 'available' },
          ],
          highlight: false,
          ctaLabel: t('cta'),
          ctaHref: getAppSignupUrl(),
        }}
        freePrice={freePrice}
        pro={{
          id: 'pro',
          name: t('proName'),
          desc: t('proDesc'),
          features: [
            { label: t('proF1'), status: 'available' },
            { label: t('proF2'), status: 'available' },
            { label: t('proImport'), status: 'available' },
            { label: t('proQr'), status: 'available' },
            { label: t('proTranslation'), status: 'available' },
            { label: t('proVoice'), status: 'available' },
            { label: t('proEnhance'), status: 'available' },
            { label: t('proBranding'), status: 'available' },
            { label: staffAddOn, status: 'available' },
          ],
          highlight: false,
          ctaLabel: t('proCta'),
          ctaHref: getAppProSignupUrl(),
          ctaNote: t('proCtaNote'),
          monthlyPrice: t('proPrice', { price: proMonthly }),
          yearlyPrice: t('proPriceYear', { price: displayedProYearly }),
          yearlyHint: christmasActive ? undefined : t('yearlyHint', { price: yearlyEquivalent }),
          monthlyOfferLabel: christmasActive ? t('promoChristmasMonthly') : undefined,
          yearlyOfferLabel: christmasActive ? t('promoChristmasYearly') : undefined,
          yearlyListPrice: christmasActive ? t('proPriceYear', { price: proYearly }) : undefined,
          monthlyBadge: proMonthlyBadge,
          yearlyBadge: proYearlyBadge,
        }}
        proPlus={{
          id: 'pro_plus',
          name: t('proPlusName'),
          desc: t('proPlusDesc'),
          features: [
            { label: t('proPlusF1'), status: 'available' },
            { label: t('proPlusF2'), status: 'available' },
            { label: t('proPlusF3'), status: 'available' },
            { label: t('proPlusF4'), status: 'available' },
            { label: staffAddOn, status: 'available' },
          ],
          highlight: true,
          ctaLabel: t('proPlusCta'),
          ctaHref: getAppProPlusSignupUrl(),
          ctaNote: t('proPlusCtaNote'),
          monthlyPrice: t('proPlusPrice', { price: displayedProPlusMonthly }),
          yearlyPrice: t('proPlusPriceYear', { price: displayedProPlusYearly }),
          yearlyHint: displayedProPlusHint,
          monthlyBadge: earlyBirdBadge,
          yearlyBadge: earlyBirdBadge,
          monthlyListPrice: earlyBirdActive
            ? t('proPlusPrice', { price: proPlusMonthly })
            : undefined,
          yearlyListPrice: earlyBirdActive
            ? t('proPlusPriceYear', { price: proPlusYearly })
            : undefined,
          thenMonthlyLabel: earlyBirdActive
            ? t('promoThenListPrice', { price: t('proPlusPrice', { price: proPlusMonthly }) })
            : undefined,
          thenYearlyLabel: earlyBirdActive
            ? t('promoThenListPrice', { price: t('proPlusPriceYear', { price: proPlusYearly }) })
            : undefined,
        }}
      />

      <section className="mt-10 rounded-2xl border border-border bg-white p-6 sm:p-8">
        <h2 className="text-2xl font-extrabold text-ink-900">{t('aiHowTitle')}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          {t('aiHowSubtitle')}
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(['aiInput', 'aiOutput', 'aiReview'] as const).map((key) => (
            <article key={key} className="rounded-xl bg-paper-50 p-4">
              <h3 className="font-bold text-ink-900">{t(`${key}Title`)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(`${key}Body`)}</p>
            </article>
          ))}
        </div>
        <p className="mt-5 text-sm font-semibold text-ink-900">{t('aiLimit')}</p>
      </section>
    </div>
  );
}
