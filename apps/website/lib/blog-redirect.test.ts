import { DEFAULT_LOCALE, LOCALES } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import { resolveBlogRedirect } from './blog-redirect';
import { BLOG_POST_SLUGS, type BlogContentKey, getBlogSlugForLocale } from './blog-slugs';

describe('resolveBlogRedirect', () => {
  it('裸路径（en）：旧越南语或日文 slug 归一到英文 canonical slug', () => {
    expect(resolveBlogRedirect('/blog/cach-tao-menu-qr-cho-nha-hang')).toBe(
      '/blog/how-to-create-free-qr-menu',
    );
    expect(resolveBlogRedirect('/blog/tagengo-qr-menyuu')).toBe(
      '/blog/multilingual-qr-menu-for-tourists',
    );
  });

  it('中文路径：旧越南语或日文 slug 归一到中文 canonical slug', () => {
    expect(resolveBlogRedirect('/zh/blog/cach-tao-menu-qr-cho-nha-hang')).toBe(
      '/zh/blog/mianfei-zhizuo-canting-qr-caidan',
    );
    expect(resolveBlogRedirect('/zh/blog/tagengo-qr-menyuu')).toBe(
      '/zh/blog/duoyuyan-qr-caidan-jiedai-youke',
    );
  });

  it('越南语路径：其他语言 slug 归一到越南语 canonical slug', () => {
    expect(resolveBlogRedirect('/vi/blog/tagengo-qr-menyuu')).toBe(
      '/vi/blog/menu-da-ngon-ngu-cho-khach-du-lich',
    );
    expect(resolveBlogRedirect('/vi/blog/how-to-create-free-qr-menu')).toBe(
      '/vi/blog/cach-tao-menu-qr-cho-nha-hang',
    );
  });

  it('日文路径：旧越南语 slug 归一到日文 canonical slug', () => {
    expect(resolveBlogRedirect('/ja/blog/order-bang-qr-thanh-toan-tai-quay')).toBe(
      '/ja/blog/qr-chumon-reji-kaikei',
    );
  });

  it('全部正确的本地化 canonical slug 均不跳转', () => {
    for (const key of Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]) {
      for (const locale of LOCALES) {
        const slug = getBlogSlugForLocale(key, locale);
        const path = locale === DEFAULT_LOCALE ? `/blog/${slug}` : `/${locale}/blog/${slug}`;
        expect(resolveBlogRedirect(path)).toBeNull();
      }
    }
  });

  it('未知 slug、列表页、尾斜杠和 /en 前缀不在纯函数内越权处理', () => {
    expect(resolveBlogRedirect('/blog/unknown-post')).toBeNull();
    expect(resolveBlogRedirect('/blog')).toBeNull();
    expect(resolveBlogRedirect('/ja/blog/tagengo-qr-menyuu/')).toBeNull();
    expect(resolveBlogRedirect('/en/blog/tagengo-qr-menyuu')).toBeNull();
  });
});
