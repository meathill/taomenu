import { LOCALES } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import {
  BLOG_POST_SLUGS,
  type BlogContentKey,
  getBlogSlugForLocale,
  JA_BLOG_SLUG_REDIRECTS,
  JA_BLOG_SLUG_TO_LEGACY,
  resolveBlogContentKey,
  toCmsLookupSlugs,
  toPublicBlogSlug,
} from './blog-slugs';

describe('blog-slugs（issue #12 & #42）', () => {
  it('vi 保留越南语 slug，en/zh/ja 全部使用独立本地化 slug 且全局无重名', () => {
    const seen = new Set<string>();
    for (const [key, entry] of Object.entries(BLOG_POST_SLUGS)) {
      expect(entry.vi).toBe(key);
      expect(JA_BLOG_SLUG_REDIRECTS[key]).toBe(entry.ja);
      expect(JA_BLOG_SLUG_TO_LEGACY[entry.ja]).toBe(key);

      for (const locale of LOCALES) {
        const slug = entry[locale];
        expect(slug, `${key}.${locale}`).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(seen.has(slug), `${slug} 在跨语言博客中重复`).toBe(false);
        seen.add(slug);

        if (locale !== 'vi') {
          expect(slug, `${key}.${locale} 不应混用越南语 slug`).not.toBe(key);
        }
      }
    }
  });

  it('resolveBlogContentKey 识别全部 4 种语言的公开 slug', () => {
    for (const key of Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]) {
      for (const locale of LOCALES) {
        expect(resolveBlogContentKey(BLOG_POST_SLUGS[key][locale])).toBe(key);
      }
    }
    expect(resolveBlogContentKey('unknown-post')).toBeNull();
  });

  it('toPublicBlogSlug 按 locale 输出本地化公开 slug', () => {
    expect(toPublicBlogSlug('cach-tao-menu-qr-cho-nha-hang', 'vi')).toBe(
      'cach-tao-menu-qr-cho-nha-hang',
    );
    expect(toPublicBlogSlug('cach-tao-menu-qr-cho-nha-hang', 'en')).toBe(
      'how-to-create-free-qr-menu',
    );
    expect(toPublicBlogSlug('cach-tao-menu-qr-cho-nha-hang', 'zh')).toBe(
      'mianfei-zhizuo-canting-qr-caidan',
    );
    expect(toPublicBlogSlug('cach-tao-menu-qr-cho-nha-hang', 'ja')).toBe(
      'qr-menyuu-muryou-sakusei',
    );
    expect(getBlogSlugForLocale('menu-dien-tu-la-gi', 'ja')).toBe('dejitaru-menyuu-toha');
  });

  it('toCmsLookupSlugs 支持 en/zh/ja 新旧 slug 双向回退查询', () => {
    expect(toCmsLookupSlugs('qr-chumon-reji-kaikei', 'ja')).toEqual([
      'qr-chumon-reji-kaikei',
      'order-bang-qr-thanh-toan-tai-quay',
    ]);
    expect(toCmsLookupSlugs('how-to-create-free-qr-menu', 'en')).toEqual([
      'how-to-create-free-qr-menu',
      'cach-tao-menu-qr-cho-nha-hang',
    ]);
    expect(toCmsLookupSlugs('mianfei-zhizuo-canting-qr-caidan', 'zh')).toEqual([
      'mianfei-zhizuo-canting-qr-caidan',
      'cach-tao-menu-qr-cho-nha-hang',
    ]);
    expect(toCmsLookupSlugs('order-bang-qr-thanh-toan-tai-quay', 'vi')).toEqual([
      'order-bang-qr-thanh-toan-tai-quay',
    ]);
  });
});
