import { LOCALES } from '@taomenu/shared';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { LandingPage } from '@/components/landing-page';
import { LANDING_SLUGS } from '@/lib/landing';
import { getLandingSlugForLocale, resolveLandingContentKey } from '@/lib/landing-slugs';
import { buildLandingPageMetadata } from '@/lib/seo';

export const dynamic = 'force-static';

export function generateStaticParams() {
  return LOCALES.flatMap((locale) =>
    LANDING_SLUGS.map((contentKey) => ({
      locale,
      slug: getLandingSlugForLocale(contentKey, locale),
    })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const contentKey = resolveLandingContentKey(slug);
  if (!contentKey) {
    return {};
  }
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: `landing.${contentKey}` });

  return buildLandingPageMetadata(locale, contentKey, t('title'), t('description'));
}

export default async function LandingRoute({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await params;
  const contentKey = resolveLandingContentKey(slug);
  if (!contentKey) {
    notFound();
  }
  return <LandingPage slug={contentKey} params={params} />;
}
