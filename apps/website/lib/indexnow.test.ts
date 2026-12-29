import { describe, expect, it } from 'vitest';
import { buildIndexNowUrlList, collectLegacyRedirectPaths } from './indexnow';

describe('IndexNow URL 列表组装（issue #42）', () => {
  it('collectLegacyRedirectPaths 收集全部发生过 301 迁移的历史跨语言越南语 slug 路径', () => {
    const legacyPaths = collectLegacyRedirectPaths();
    // 12 个落地页 × 3 个非 vi 语言（en/zh/ja）= 36 条
    // 9 篇博客 × 3 个非 vi 语言（en/zh/ja）= 27 条
    // 共计 63 条历史 301 路径
    expect(legacyPaths.length).toBe(63);
    expect(legacyPaths).toContain('/phan-mem-order-nha-hang');
    expect(legacyPaths).toContain('/zh/menu-qr-cho-quan-an');
    expect(legacyPaths).toContain('/ja/phan-mem-order-quan-che');
    expect(legacyPaths).toContain('/blog/cach-tao-menu-qr-cho-nha-hang');
    expect(legacyPaths).toContain('/zh/blog/cach-tao-menu-qr-cho-nha-hang');
    expect(legacyPaths).toContain('/ja/blog/cach-tao-menu-qr-cho-nha-hang');
    // 越南语 canonical 路径未改名，不应出现在 legacy redirect 列表中
    expect(legacyPaths).not.toContain('/vi/phan-mem-order-nha-hang');
    expect(legacyPaths).not.toContain('/vi/blog/cach-tao-menu-qr-cho-nha-hang');
  });

  it('buildIndexNowUrlList 默认合并 sitemap 新 URL 与 301 旧 URL 并去重，支持仅 sitemap 模式', () => {
    const sitemapUrls = [
      'https://menu.dyqr.me/vi',
      'https://menu.dyqr.me/restaurant-ordering-software',
    ];
    const merged = buildIndexNowUrlList('menu.dyqr.me', sitemapUrls, true);
    expect(merged).toContain('https://menu.dyqr.me/vi');
    expect(merged).toContain('https://menu.dyqr.me/restaurant-ordering-software');
    expect(merged).toContain('https://menu.dyqr.me/phan-mem-order-nha-hang');
    expect(merged).toContain('https://menu.dyqr.me/zh/blog/cach-tao-menu-qr-cho-nha-hang');
    expect(new Set(merged).size).toBe(merged.length);

    const sitemapOnly = buildIndexNowUrlList('menu.dyqr.me', sitemapUrls, false);
    expect(sitemapOnly).toEqual(sitemapUrls);
  });
});
