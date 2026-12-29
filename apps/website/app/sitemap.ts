import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import type { MetadataRoute } from 'next';
import { getBlogSlugForLocale, resolveBlogContentKey } from '@/lib/blog-slugs';
import { listPublishedPosts } from '@/lib/cms-blog';
import { DOC_SLUGS } from '@/lib/docs';
import { LANDING_SLUGS } from '@/lib/landing';
import { getLandingSlugForLocale } from '@/lib/landing-slugs';
import { getPublicWebsiteUrl } from '@/lib/site';

// 与全站 staticAssetsIncrementalCache（只读静态资源缓存）对齐，不再使用 ISR revalidate
export const dynamic = 'force-static';

const STATIC_LAST_MODIFIED = new Date('2026-12-29T00:00:00.000Z');

function toSitemapPath(locale: string, path: string): string {
  const normalized = path || '';
  if (locale === DEFAULT_LOCALE) {
    return normalized || '';
  }
  return `/${locale}${normalized}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sharedPaths = ['', '/pricing', '/blog', ...DOC_SLUGS.map((slug) => `/${slug}`)];
  const websiteUrl = getPublicWebsiteUrl();

  const postsByLocale = new Map(
    await Promise.all(
      LOCALES.map(async (locale) => [locale, await listPublishedPosts(locale)] as const),
    ),
  );

  const sharedEntries: MetadataRoute.Sitemap = LOCALES.flatMap((locale) =>
    sharedPaths.map((path) => {
      const url = `${websiteUrl}${toSitemapPath(locale, path)}`;
      const languages: Record<string, string> = {};
      for (const alt of LOCALES) {
        languages[alt] = `${websiteUrl}${toSitemapPath(alt, path)}`;
      }
      languages['x-default'] = `${websiteUrl}${toSitemapPath(DEFAULT_LOCALE, path)}`;
      return {
        url,
        lastModified: STATIC_LAST_MODIFIED,
        alternates: { languages },
      };
    }),
  );

  const landingEntries: MetadataRoute.Sitemap = LOCALES.flatMap((locale) =>
    LANDING_SLUGS.map((contentKey) => {
      const slug = getLandingSlugForLocale(contentKey, locale);
      const url = `${websiteUrl}${toSitemapPath(locale, `/${slug}`)}`;
      const languages: Record<string, string> = {};
      for (const alt of LOCALES) {
        const altSlug = getLandingSlugForLocale(contentKey, alt);
        languages[alt] = `${websiteUrl}${toSitemapPath(alt, `/${altSlug}`)}`;
      }
      const defaultSlug = getLandingSlugForLocale(contentKey, DEFAULT_LOCALE);
      languages['x-default'] = `${websiteUrl}${toSitemapPath(DEFAULT_LOCALE, `/${defaultSlug}`)}`;
      return {
        url,
        lastModified: STATIC_LAST_MODIFIED,
        alternates: { languages },
      };
    }),
  );

  const blogEntries: MetadataRoute.Sitemap = LOCALES.flatMap((locale) =>
    (postsByLocale.get(locale) ?? []).map((post) => {
      const contentKey = resolveBlogContentKey(post.slug);
      const url = `${websiteUrl}${toSitemapPath(locale, `/blog/${post.slug}`)}`;
      if (!contentKey) {
        return {
          url,
          lastModified: new Date(post.updatedAt),
        };
      }
      const languages: Record<string, string> = {};
      for (const alt of LOCALES) {
        const altSlug = getBlogSlugForLocale(contentKey, alt);
        languages[alt] = `${websiteUrl}${toSitemapPath(alt, `/blog/${altSlug}`)}`;
      }
      const defaultSlug = getBlogSlugForLocale(contentKey, DEFAULT_LOCALE);
      languages['x-default'] = `${websiteUrl}${toSitemapPath(
        DEFAULT_LOCALE,
        `/blog/${defaultSlug}`,
      )}`;
      return {
        url,
        lastModified: new Date(post.updatedAt),
        alternates: { languages },
      };
    }),
  );

  return [...sharedEntries, ...landingEntries, ...blogEntries];
}
