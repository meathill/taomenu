import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import { BLOG_POST_SLUGS, type BlogContentKey } from './blog-slugs';
import type { LandingSlug } from './landing';
import { LANDING_LOCALE_SLUGS } from './landing-slugs';

function toLocalePath(locale: string, path: string): string {
  return locale === DEFAULT_LOCALE ? path : `/${locale}${path}`;
}

// 收集全部从历史越南语 slug 301 迁移到各语言本地化 slug 的旧路径。
// IndexNow 官方推荐在 URL 发生 301 变更时同时推送旧 URL 与新 URL，使 Bing/Yandex 尽快抓取旧 URL 并合并替换索引。
export function collectLegacyRedirectPaths(): string[] {
  const paths: string[] = [];

  for (const legacySlug of Object.keys(LANDING_LOCALE_SLUGS) as LandingSlug[]) {
    const entry = LANDING_LOCALE_SLUGS[legacySlug];
    for (const locale of LOCALES) {
      if (entry[locale] !== legacySlug) {
        paths.push(toLocalePath(locale, `/${legacySlug}`));
      }
    }
  }

  for (const legacySlug of Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]) {
    const entry = BLOG_POST_SLUGS[legacySlug];
    for (const locale of LOCALES) {
      if (entry[locale] !== legacySlug) {
        paths.push(toLocalePath(locale, `/blog/${legacySlug}`));
      }
    }
  }

  return paths;
}

export function buildIndexNowUrlList(
  host: string,
  sitemapUrls: string[],
  includeLegacyRedirects = true,
): string[] {
  const unique = new Set<string>(sitemapUrls);
  if (includeLegacyRedirects) {
    for (const path of collectLegacyRedirectPaths()) {
      unique.add(`https://${host}${path}`);
    }
  }
  return [...unique];
}
