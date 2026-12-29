import {
  BookOpenTextIcon,
  CoffeeIcon,
  MapPinIcon,
  QrCodeIcon,
  RoadHorizonIcon,
  ShareNetworkIcon,
  StarIcon,
  StorefrontIcon,
  TranslateIcon,
} from '@phosphor-icons/react/dist/ssr';
import type { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/routing';
import { type BlogContentKey, getBlogSlugForLocale } from '@/lib/blog-slugs';
import type { LandingSlug } from '@/lib/landing';
import { getLandingHrefForLocale } from '@/lib/landing-slugs';

export type FaqItem = { q: string; a: string };
export type HomeT = Awaited<ReturnType<typeof getTranslations>>;

const EXTRA_SCENARIOS: Array<{ key: LandingSlug; labelKey: string }> = [
  { key: 'phan-mem-quan-ly-nha-hang-mien-phi', labelKey: 'moreScenario1' },
  { key: 'menu-da-ngon-ngu', labelKey: 'moreScenario2' },
  { key: 'goi-nhan-vien-bang-ma-qr', labelKey: 'moreScenario3' },
  { key: 'phan-mem-order-quan-cafe-takeaway', labelKey: 'moreScenario4' },
  { key: 'phan-mem-order-tiem-banh', labelKey: 'moreScenario5' },
  { key: 'phan-mem-order-quan-an-sang', labelKey: 'moreScenario6' },
  { key: 'phan-mem-order-quan-do-an-nhanh', labelKey: 'moreScenario7' },
  { key: 'phan-mem-order-quan-che', labelKey: 'moreScenario8' },
];

const CORE_GUIDES: Array<{ key: BlogContentKey; titleKey: string; descKey: string }> = [
  {
    key: 'cach-tao-menu-qr-cho-nha-hang',
    titleKey: 'guide1Title',
    descKey: 'guide1Body',
  },
  {
    key: 'menu-dien-tu-la-gi',
    titleKey: 'guide2Title',
    descKey: 'guide2Body',
  },
  {
    key: 'order-bang-qr-thanh-toan-tai-quay',
    titleKey: 'guide3Title',
    descKey: 'guide3Body',
  },
];

export function LocalCaseStudiesSection({ t, locale }: { t: HomeT; locale: string }) {
  const cases = [
    {
      id: 'dineIn',
      icon: <StorefrontIcon className="size-6" aria-hidden />,
      title: t('case1Title'),
      tag: t('case1Tag'),
      body: t('case1Body'),
      href: getLandingHrefForLocale('phan-mem-order-nha-hang', locale),
      cta: t('case1Cta'),
    },
    {
      id: 'cafeTakeaway',
      icon: <CoffeeIcon className="size-6" aria-hidden />,
      title: t('case2Title'),
      tag: t('case2Tag'),
      body: t('case2Body'),
      href: getLandingHrefForLocale('menu-qr-cho-quan-an', locale),
      cta: t('case2Cta'),
    },
    {
      id: 'tourists',
      icon: <TranslateIcon className="size-6" aria-hidden />,
      title: t('case3Title'),
      tag: t('case3Tag'),
      body: t('case3Body'),
      href: getLandingHrefForLocale('menu-da-ngon-ngu', locale),
      cta: t('case3Cta'),
    },
  ];

  return (
    <section className="mt-14">
      <h2 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
        {t('casesTitle')}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
        {t('casesSubtitle')}
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {cases.map((item) => (
          <article
            key={item.id}
            className="flex h-full flex-col rounded-2xl border border-border bg-white p-5 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                {item.icon}
              </div>
              <span className="rounded-full bg-paper-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">
                {item.tag}
              </span>
            </div>
            <h3 className="mt-3 text-base font-bold text-ink-900">{item.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            <Link
              href={item.href}
              prefetch={false}
              className="mt-4 inline-flex items-center text-sm font-bold text-brand-700 hover:underline"
            >
              {item.cta} →
            </Link>
          </article>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-brand-700">
          <BookOpenTextIcon className="size-5 shrink-0" aria-hidden />
          <span>{t('guidesTitle')}</span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {CORE_GUIDES.map((guide) => (
            <Link
              key={guide.key}
              href={`/blog/${getBlogSlugForLocale(guide.key, locale)}`}
              prefetch={false}
              className="group rounded-xl border border-border bg-paper-50/70 p-4 hover:border-brand-600/40 hover:bg-brand-50/50"
            >
              <h3 className="text-sm font-bold text-ink-900 group-hover:text-brand-700">
                {t(guide.titleKey)}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {t(guide.descKey)}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ScenariosSection({ t, locale }: { t: HomeT; locale: string }) {
  return (
    <section className="mt-14">
      <h2 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
        {t('scenariosTitle')}
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ScenarioCard
          icon={<StorefrontIcon className="size-6" aria-hidden />}
          title={t('scenario1Title')}
          body={t('scenario1Body')}
          href={getLandingHrefForLocale('phan-mem-order-nha-hang', locale)}
        />
        <ScenarioCard
          icon={<CoffeeIcon className="size-6" aria-hidden />}
          title={t('scenario2Title')}
          body={t('scenario2Body')}
          href={getLandingHrefForLocale('menu-qr-cho-quan-an', locale)}
        />
        <ScenarioCard
          icon={<RoadHorizonIcon className="size-6" aria-hidden />}
          title={t('scenario3Title')}
          body={t('scenario3Body')}
          href={getLandingHrefForLocale('phan-mem-order-tren-dien-thoai', locale)}
        />
        <ScenarioCard
          icon={<QrCodeIcon className="size-6" aria-hidden />}
          title={t('scenario4Title')}
          body={t('scenario4Body')}
          href={getLandingHrefForLocale('phan-mem-order-quan-banh-mi', locale)}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
        <span>{t('moreScenarios')}</span>
        {EXTRA_SCENARIOS.map((item, idx) => (
          <span key={item.key} className="inline-flex items-center gap-2">
            {idx > 0 ? <span aria-hidden>·</span> : null}
            <Link
              href={getLandingHrefForLocale(item.key, locale)}
              prefetch={false}
              className="font-semibold text-brand-700 hover:underline"
            >
              {t(item.labelKey)}
            </Link>
          </span>
        ))}
      </div>
    </section>
  );
}

function ScenarioCard({
  icon,
  title,
  body,
  href,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="flex h-full flex-col rounded-2xl border border-border bg-white p-5 shadow-sm hover:bg-brand-50"
    >
      <div className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
        {icon}
      </div>
      <h3 className="mt-3 font-bold text-ink-900">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </Link>
  );
}

export function GrowthSection({ t, earlyBirdDate }: { t: HomeT; earlyBirdDate: string | null }) {
  const channels = [
    { icon: <MapPinIcon className="size-6" aria-hidden />, key: 'Maps' as const },
    { icon: <StarIcon className="size-6" aria-hidden />, key: 'Reviews' as const },
    { icon: <ShareNetworkIcon className="size-6" aria-hidden />, key: 'Social' as const },
  ];

  return (
    <section className="mt-14 rounded-2xl bg-brand-50 p-6 sm:p-8">
      <h2 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
        {t('growthTitle')}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
        {t('growthSubtitle')}
      </p>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-900 sm:text-base">
        {t('growthBody')}
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {channels.map((channel) => (
          <li key={channel.key} className="min-w-0 rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex size-11 items-center justify-center rounded-xl bg-jade-600 text-white">
              {channel.icon}
            </div>
            <h3 className="mt-3 font-bold text-ink-900">{t(`growth${channel.key}Title`)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {t(`growth${channel.key}Body`)}
            </p>
          </li>
        ))}
      </ul>
      {earlyBirdDate ? (
        <p className="mt-6 text-sm font-medium text-jade-800">
          {t('growthEarlyBird', { date: earlyBirdDate })}
        </p>
      ) : null}
      <Link
        href="/pricing"
        prefetch={false}
        className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-6 py-3 text-base font-bold text-white hover:bg-brand-700"
      >
        {t('growthCta')}
      </Link>
    </section>
  );
}

export function FaqSection({ faq, title }: { faq: FaqItem[]; title: string }) {
  return (
    <section className="mt-14">
      <h2 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">{title}</h2>
      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {faq.map((item) => (
          <li key={item.q} className="rounded-2xl border border-border bg-white p-5">
            <h3 className="font-bold text-ink-900">{item.q}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
