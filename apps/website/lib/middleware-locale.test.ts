import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import middleware from '../middleware';

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://www.example.com${path}`, { headers: new Headers(headers) });
}

describe('官网语言前缀优先与跨语言 slug 301 重定向（issue #27 & #42）', () => {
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

  it('英文/中文/日文下的旧越南语落地页 slug 统一 301 到对应语言本地化 slug', () => {
    const enRes = middleware(request('/phan-mem-order-nha-hang'));
    expect(enRes.status).toBe(301);
    expect(enRes.headers.get('location')).toBe(
      'https://www.example.com/restaurant-ordering-software',
    );

    const zhRes = middleware(request('/zh/menu-qr-cho-quan-an'));
    expect(zhRes.status).toBe(301);
    expect(zhRes.headers.get('location')).toBe('https://www.example.com/zh/canting-erweima-caidan');

    const jaRes = middleware(request('/ja/phan-mem-order-quan-che'));
    expect(jaRes.status).toBe(301);
    expect(jaRes.headers.get('location')).toBe(
      'https://www.example.com/ja/che-sweets-chumon-system',
    );
  });

  it('英文/中文下的旧越南语博客 slug 统一 301 到对应语言本地化 slug', () => {
    const enRes = middleware(request('/blog/cach-tao-menu-qr-cho-nha-hang'));
    expect(enRes.status).toBe(301);
    expect(enRes.headers.get('location')).toBe(
      'https://www.example.com/blog/how-to-create-free-qr-menu',
    );

    const zhRes = middleware(request('/zh/blog/cach-tao-menu-qr-cho-nha-hang'));
    expect(zhRes.status).toBe(301);
    expect(zhRes.headers.get('location')).toBe(
      'https://www.example.com/zh/blog/mianfei-zhizuo-canting-qr-caidan',
    );
  });

  it('带 /en 前缀或尾斜杠的旧越南语 slug 一步 301 到最终 canonical，不产生二次跳转链', () => {
    const enLanding = middleware(request('/en/phan-mem-order-nha-hang/'));
    expect(enLanding.status).toBe(301);
    expect(enLanding.headers.get('location')).toBe(
      'https://www.example.com/restaurant-ordering-software',
    );

    const enBlog = middleware(request('/en/blog/cach-tao-menu-qr-cho-nha-hang'));
    expect(enBlog.status).toBe(301);
    expect(enBlog.headers.get('location')).toBe(
      'https://www.example.com/blog/how-to-create-free-qr-menu',
    );
  });

  it('越南语路径与各语言新本地化路径保持 200 直出，不发生重定向', () => {
    for (const path of [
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
