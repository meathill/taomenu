import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import { DOC_SLUGS } from './docs';
import { LANDING_SLUGS } from './landing';
import {
  getLandingSlugForLocale,
  LANDING_LOCALE_SLUGS,
  resolveLandingContentKey,
  resolveLandingRedirect,
} from './landing-slugs';

const RESERVED_TOP_SEGMENTS = new Set<string>(['pricing', 'blog', ...DOC_SLUGS, ...LOCALES]);

describe('landing-slugs（issue #42）', () => {
  it('覆盖全部 12 个落地页且每个 locale 的 slug 格式合法、全局唯一、不撞保留路由', () => {
    expect(Object.keys(LANDING_LOCALE_SLUGS).sort()).toEqual([...LANDING_SLUGS].sort());

    const seen = new Set<string>();
    for (const key of LANDING_SLUGS) {
      const entry = LANDING_LOCALE_SLUGS[key];
      expect(entry.vi).toBe(key);

      for (const locale of LOCALES) {
        const slug = entry[locale];
        expect(slug, `${key}.${locale}`).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(RESERVED_TOP_SEGMENTS.has(slug), `${slug} 与保留路由冲突`).toBe(false);
        expect(seen.has(slug), `${slug} 在跨语言落地页中重复`).toBe(false);
        seen.add(slug);

        if (locale !== 'vi') {
          expect(slug, `${key}.${locale} 不应继续混用越南语 slug`).not.toBe(key);
        }
      }
    }
  });

  it('resolveLandingContentKey 能从任意语言的公开 slug 反查稳定 contentKey', () => {
    for (const key of LANDING_SLUGS) {
      for (const locale of LOCALES) {
        const localized = getLandingSlugForLocale(key, locale);
        expect(resolveLandingContentKey(localized)).toBe(key);
      }
    }
    expect(resolveLandingContentKey('pricing')).toBeNull();
    expect(resolveLandingContentKey('unknown-landing-page')).toBeNull();
  });

  it('resolveLandingRedirect 将旧越南语 slug 或跨语言错误 slug 归一到当前语言 canonical', () => {
    expect(resolveLandingRedirect('/phan-mem-order-nha-hang')).toBe(
      '/restaurant-ordering-software',
    );
    expect(resolveLandingRedirect('/zh/menu-qr-cho-quan-an')).toBe('/zh/canting-erweima-caidan');
    expect(resolveLandingRedirect('/ja/phan-mem-order-quan-che')).toBe(
      '/ja/che-sweets-chumon-system',
    );
    expect(resolveLandingRedirect('/vi/restaurant-ordering-software')).toBe(
      '/vi/phan-mem-order-nha-hang',
    );

    // 已是当前语言的 canonical slug 时不跳转
    for (const key of LANDING_SLUGS) {
      for (const locale of LOCALES) {
        const slug = getLandingSlugForLocale(key, locale);
        const path = locale === DEFAULT_LOCALE ? `/${slug}` : `/${locale}/${slug}`;
        expect(resolveLandingRedirect(path)).toBeNull();
      }
    }

    // 保留路由与未知路径不跳转
    expect(resolveLandingRedirect('/pricing')).toBeNull();
    expect(resolveLandingRedirect('/vi/pricing')).toBeNull();
    expect(resolveLandingRedirect('/about')).toBeNull();
    expect(resolveLandingRedirect('/unknown-page')).toBeNull();
  });
});
