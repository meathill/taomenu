import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import { getBlogSlugForLocale, resolveBlogContentKey } from '@/lib/blog-slugs';
import type { LandingSlug } from '@/lib/landing';
import { getLandingSlugForLocale, resolveLandingContentKey } from '@/lib/landing-slugs';
import { getPublicWebsiteUrl } from '@/lib/site';

// 拼接站点绝对 URL，path 以 / 开头（空串表示首页）
export function absoluteWebsiteUrl(path = ''): string {
  return `${getPublicWebsiteUrl()}${path}`;
}

function normalizeSeoPath(path: string): string {
  if (!path || path === '/') {
    return '';
  }
  const withLeading = path.startsWith('/') ? path : `/${path}`;
  if (withLeading.length > 1 && withLeading.endsWith('/')) {
    return withLeading.slice(0, -1);
  }
  return withLeading;
}

function toLocalizedPath(locale: string, normalized: string): string {
  if (locale === DEFAULT_LOCALE) {
    return normalized || '';
  }
  return `/${locale}${normalized}`;
}

// 生成通用页 canonical + hreflang 标签所需的 alternates。
// 默认语言 en 裸路径（/pricing），其余语言带前缀（/ja/pricing），全量无尾斜杠（根 / 除外）。
export function buildAlternates(locale: string, path: string) {
  const normalized = normalizeSeoPath(path);
  const canonical = absoluteWebsiteUrl(toLocalizedPath(locale, normalized));
  const languages: Record<string, string> = {};
  for (const code of LOCALES) {
    languages[code] = absoluteWebsiteUrl(toLocalizedPath(code, normalized));
  }
  languages['x-default'] = absoluteWebsiteUrl(toLocalizedPath(DEFAULT_LOCALE, normalized));
  return {
    canonical,
    languages,
  };
}

export function buildPageMetadata(
  locale: string,
  path: string,
  title: string,
  description: string,
) {
  return {
    title,
    description,
    alternates: buildAlternates(locale, path),
    openGraph: {
      title,
      description,
      url: absoluteWebsiteUrl(toLocalizedPath(locale, normalizeSeoPath(path))),
      images: [
        {
          url: absoluteWebsiteUrl('/brand/og-default.png'),
          width: 1200,
          height: 630,
          alt: 'TaoMenu',
        },
      ],
    },
    twitter: {
      title,
      description,
      images: [absoluteWebsiteUrl('/brand/og-default.png')],
    },
  };
}

// 营销落地页的 canonical + hreflang：各语言使用各自本地化 slug，绝不指向跨语言 301 页。
export function buildLandingAlternates(locale: string, slugOrKey: string) {
  const contentKey: LandingSlug | null = resolveLandingContentKey(slugOrKey);
  if (!contentKey) {
    return buildAlternates(locale, `/${slugOrKey}`);
  }
  const canonicalPath = toLocalizedPath(locale, `/${getLandingSlugForLocale(contentKey, locale)}`);
  const canonical = absoluteWebsiteUrl(canonicalPath);
  const languages: Record<string, string> = {};
  for (const code of LOCALES) {
    const localizedSlug = getLandingSlugForLocale(contentKey, code);
    languages[code] = absoluteWebsiteUrl(toLocalizedPath(code, `/${localizedSlug}`));
  }
  languages['x-default'] = absoluteWebsiteUrl(
    toLocalizedPath(DEFAULT_LOCALE, `/${getLandingSlugForLocale(contentKey, DEFAULT_LOCALE)}`),
  );
  return { canonical, languages };
}

export function buildLandingPageMetadata(
  locale: string,
  contentKey: LandingSlug,
  title: string,
  description: string,
) {
  const publicSlug = getLandingSlugForLocale(contentKey, locale);
  const path = `/${publicSlug}`;
  return {
    title,
    description,
    alternates: buildLandingAlternates(locale, contentKey),
    openGraph: {
      title,
      description,
      url: absoluteWebsiteUrl(toLocalizedPath(locale, path)),
      images: [
        {
          url: absoluteWebsiteUrl('/brand/og-default.png'),
          width: 1200,
          height: 630,
          alt: 'TaoMenu',
        },
      ],
    },
    twitter: {
      title,
      description,
      images: [absoluteWebsiteUrl('/brand/og-default.png')],
    },
  };
}

// 博客文章的 canonical + hreflang：各语言使用各自本地化 slug。
export function buildBlogAlternates(locale: string, slug: string) {
  const contentKey = resolveBlogContentKey(slug) ?? slug;
  const canonicalPath = toLocalizedPath(
    locale,
    `/blog/${getBlogSlugForLocale(contentKey, locale)}`,
  );
  const canonical = absoluteWebsiteUrl(canonicalPath);
  const languages: Record<string, string> = {};
  for (const code of LOCALES) {
    const localizedSlug = getBlogSlugForLocale(contentKey, code);
    languages[code] = absoluteWebsiteUrl(toLocalizedPath(code, `/blog/${localizedSlug}`));
  }
  languages['x-default'] = absoluteWebsiteUrl(
    toLocalizedPath(DEFAULT_LOCALE, `/blog/${getBlogSlugForLocale(contentKey, DEFAULT_LOCALE)}`),
  );
  return { canonical, languages };
}

export function buildBlogPageMetadata(
  locale: string,
  slug: string,
  title: string,
  description: string,
) {
  const contentKey = resolveBlogContentKey(slug) ?? slug;
  const publicSlug = getBlogSlugForLocale(contentKey, locale);
  const path = `/blog/${publicSlug}`;
  return {
    title,
    description,
    alternates: buildBlogAlternates(locale, contentKey),
    openGraph: {
      title,
      description,
      url: absoluteWebsiteUrl(toLocalizedPath(locale, path)),
      type: 'article' as const,
      images: [
        {
          url: absoluteWebsiteUrl('/brand/og-default.png'),
          width: 1200,
          height: 630,
          alt: 'TaoMenu',
        },
      ],
    },
    twitter: {
      title,
      description,
      images: [absoluteWebsiteUrl('/brand/og-default.png')],
    },
  };
}
