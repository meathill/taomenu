import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import middleware from '../middleware';
import { BLOG_POST_SLUGS, type BlogContentKey, getBlogSlugForLocale } from './blog-slugs';
import { LANDING_SLUGS } from './landing';
import { getLandingSlugForLocale } from './landing-slugs';

const ORIGIN = 'https://www.example.com';

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`${ORIGIN}${path}`, { headers: new Headers(headers) });
}

describe('官网语言前缀优先与跨语言 slug 单跳 301 重定向（issue #27 & #42）', () => {
  it('/zh/pricing 不受 Accept-Language 与 cookie 影响，直接按 zh 渲染', () => {
    const response = middleware(
      request('/zh/pricing', { 'accept-language': 'ja', cookie: 'NEXT_LOCALE=vi' }),
    );
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBe('zh');
  });

  it('裸路径固定为 en，不做协商重定向', () => {
    const response = middleware(request('/pricing', { 'accept-language': 'ja' }));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBe('en');
  });

  it('全部 36 个非越语落地页旧地址的所有变体（带/不带尾斜杠、带/不带 /en 前缀、带查询参数）均一步 301 到新 canonical', () => {
    for (const legacySlug of LANDING_SLUGS) {
      const enTarget = `${ORIGIN}/${getLandingSlugForLocale(legacySlug, 'en')}`;
      for (const variant of [
        `/${legacySlug}`,
        `/${legacySlug}/`,
        `/en/${legacySlug}`,
        `/en/${legacySlug}/`,
      ]) {
        const res = middleware(request(variant));
        expect(res.status, variant).toBe(301);
        expect(res.headers.get('location'), variant).toBe(enTarget);
      }

      const withQuery = middleware(request(`/en/${legacySlug}/?utm_source=bing&ref=demo`));
      expect(withQuery.status).toBe(301);
      expect(withQuery.headers.get('location')).toBe(`${enTarget}?utm_source=bing&ref=demo`);

      for (const locale of ['zh', 'ja'] as const) {
        const target = `${ORIGIN}/${locale}/${getLandingSlugForLocale(legacySlug, locale)}`;
        for (const variant of [`/${locale}/${legacySlug}`, `/${locale}/${legacySlug}/`]) {
          const res = middleware(request(variant));
          expect(res.status, variant).toBe(301);
          expect(res.headers.get('location'), variant).toBe(target);
        }
      }
    }
  });

  it('全部 27 个非越语博客旧地址（18 个 en/zh + 9 个 ja）的所有变体均一步 301 到新 canonical', () => {
    for (const legacySlug of Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]) {
      const enTarget = `${ORIGIN}/blog/${getBlogSlugForLocale(legacySlug, 'en')}`;
      for (const variant of [
        `/blog/${legacySlug}`,
        `/blog/${legacySlug}/`,
        `/en/blog/${legacySlug}`,
        `/en/blog/${legacySlug}/`,
      ]) {
        const res = middleware(request(variant));
        expect(res.status, variant).toBe(301);
        expect(res.headers.get('location'), variant).toBe(enTarget);
      }

      for (const locale of ['zh', 'ja'] as const) {
        const target = `${ORIGIN}/${locale}/blog/${getBlogSlugForLocale(legacySlug, locale)}`;
        for (const variant of [`/${locale}/blog/${legacySlug}`, `/${locale}/blog/${legacySlug}/`]) {
          const res = middleware(request(variant));
          expect(res.status, variant).toBe(301);
          expect(res.headers.get('location'), variant).toBe(target);
        }
      }
    }
  });

  it('无关路径保持既有 308 归一化行为（去尾斜杠、去 /en 前缀）', () => {
    for (const [input, expected] of [
      ['/pricing/', `${ORIGIN}/pricing`],
      ['/en/pricing', `${ORIGIN}/pricing`],
      ['/en/pricing/', `${ORIGIN}/pricing`],
      ['/en', `${ORIGIN}/`],
      ['/en/', `${ORIGIN}/`],
      ['/vi/', `${ORIGIN}/vi`],
      ['/vi/pricing/', `${ORIGIN}/vi/pricing`],
      ['/zh/blog/', `${ORIGIN}/zh/blog`],
      ['/qr-menu-for-restaurants/', `${ORIGIN}/qr-menu-for-restaurants`],
      ['/en/qr-menu-for-restaurants/', `${ORIGIN}/qr-menu-for-restaurants`],
    ] as const) {
      const res = middleware(request(input));
      expect(res.status, input).toBe(308);
      expect(res.headers.get('location'), input).toBe(expected);
    }
  });

  it('越南语路径与各语言新本地化 canonical 路径保持 200 直出，不发生重定向', () => {
    for (const path of [
      '/',
      '/vi',
      '/vi/phan-mem-order-nha-hang',
      '/vi/blog/cach-tao-menu-qr-cho-nha-hang',
      '/restaurant-ordering-software',
      '/blog/how-to-create-free-qr-menu',
      '/zh/canting-erweima-caidan',
      '/zh/blog/mianfei-zhizuo-canting-qr-caidan',
      '/ja/che-sweets-chumon-system',
      '/ja/blog/qr-menyuu-muryou-sakusei',
    ]) {
      const response = middleware(request(path));
      expect(response.headers.get('location'), path).toBeNull();
    }
  });
});
