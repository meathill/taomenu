import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import { BLOG_POST_SLUGS, type BlogContentKey, getBlogSlugForLocale } from './blog-slugs';
import { LANDING_SLUGS, type LandingSlug } from './landing';
import { getLandingSlugForLocale } from './landing-slugs';
import {
  absoluteWebsiteUrl,
  buildAlternates,
  buildBlogAlternates,
  buildBlogPageMetadata,
  buildLandingAlternates,
  buildLandingPageMetadata,
} from './seo';

const baseUrl = absoluteWebsiteUrl('');

function expectedBlogUrl(locale: string, contentKey: string): string {
  const slug = getBlogSlugForLocale(contentKey, locale);
  const path = locale === DEFAULT_LOCALE ? `/blog/${slug}` : `/${locale}/blog/${slug}`;
  return `${baseUrl}${path}`;
}

function expectedLandingUrl(locale: string, contentKey: LandingSlug): string {
  const slug = getLandingSlugForLocale(contentKey, locale);
  const path = locale === DEFAULT_LOCALE ? `/${slug}` : `/${locale}/${slug}`;
  return `${baseUrl}${path}`;
}

describe('buildBlogAlternates', () => {
  const contentKeys = Object.keys(BLOG_POST_SLUGS) as BlogContentKey[];

  for (const contentKey of contentKeys) {
    for (const locale of LOCALES) {
      it(`${contentKey} @ ${locale}`, () => {
        const { canonical, languages } = buildBlogAlternates(locale, contentKey);

        expect(canonical).toBe(expectedBlogUrl(locale, contentKey));
        expect(languages['x-default']).toBe(expectedBlogUrl(DEFAULT_LOCALE, contentKey));

        for (const code of LOCALES) {
          expect(languages[code]).toBe(expectedBlogUrl(code, contentKey));
        }

        const localizedUrls = LOCALES.map((code) => languages[code]);
        expect(new Set(localizedUrls).size).toBe(LOCALES.length);
      });
    }
  }

  it('错误的请求 slug 仍生成当前语言 canonical', () => {
    const metadata = buildBlogPageMetadata('zh', 'tagengo-qr-menyuu', '标题', '摘要');

    expect(metadata.alternates.canonical).toBe(
      expectedBlogUrl('zh', 'menu-da-ngon-ngu-cho-khach-du-lich'),
    );
    expect(metadata.openGraph.url).toBe(
      expectedBlogUrl('zh', 'menu-da-ngon-ngu-cho-khach-du-lich'),
    );
  });
});

describe('buildLandingAlternates（issue #42）', () => {
  for (const contentKey of LANDING_SLUGS) {
    for (const locale of LOCALES) {
      it(`${contentKey} @ ${locale}`, () => {
        const { canonical, languages } = buildLandingAlternates(locale, contentKey);

        expect(canonical).toBe(expectedLandingUrl(locale, contentKey));
        expect(languages['x-default']).toBe(expectedLandingUrl(DEFAULT_LOCALE, contentKey));

        for (const code of LOCALES) {
          expect(languages[code]).toBe(expectedLandingUrl(code, contentKey));
        }

        const localizedUrls = LOCALES.map((code) => languages[code]);
        expect(new Set(localizedUrls).size).toBe(LOCALES.length);
      });
    }
  }

  it('buildLandingPageMetadata 使用当前语言本地化 slug 作为 canonical 和 OG URL', () => {
    const metadata = buildLandingPageMetadata(
      'en',
      'phan-mem-order-nha-hang',
      'Restaurant ordering software',
      'QR ordering for small restaurants',
    );
    expect(metadata.alternates.canonical).toBe(`${baseUrl}/restaurant-ordering-software`);
    expect(metadata.openGraph.url).toBe(`${baseUrl}/restaurant-ordering-software`);
  });
});

describe('buildAlternates', () => {
  for (const path of ['', '/pricing']) {
    for (const locale of LOCALES) {
      it(`${path || '/'} @ ${locale}`, () => {
        const { canonical, languages } = buildAlternates(locale, path);
        const expected = (code: string) =>
          absoluteWebsiteUrl(code === DEFAULT_LOCALE ? path : `/${code}${path}`);

        expect(canonical).toBe(expected(locale));
        expect(languages['x-default']).toBe(expected(DEFAULT_LOCALE));
        for (const code of LOCALES) {
          expect(languages[code]).toBe(expected(code));
        }
      });
    }
  }
});
