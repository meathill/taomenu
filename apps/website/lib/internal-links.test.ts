import { readFileSync } from 'node:fs';
import { LOCALES } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import { loadAllBlogArticles } from '../../../scripts/sync-cms-articles';
import { extractMarkdownFaq } from './blog-content';
import { resolveBlogRedirect } from './blog-redirect';
import { DOC_SLUGS } from './docs';
import { LANDING_SLUGS } from './landing';
import { resolveLandingRedirect } from './landing-slugs';

const MARKDOWN_LINK_RE = /\]\((\/[^)\s#?]+)(?:[?#][^)]*)?\)/g;

describe('跨语言内链与越南语核心 SEO 质量守卫（issue #42）', () => {
  it('所有落地页 MDX 中的站内相对链接在当前语言下均直达 canonical，不指向 301 旧 slug', () => {
    for (const contentKey of LANDING_SLUGS) {
      for (const locale of LOCALES) {
        const filePath = new URL(`../content/landing/${contentKey}/${locale}.mdx`, import.meta.url);
        const raw = readFileSync(filePath, 'utf8');
        for (const match of raw.matchAll(MARKDOWN_LINK_RE)) {
          const href = match[1] ?? '';
          // MDX 内的 <Link href="/..." /> 会由 next-intl 自动补非默认 locale 前缀
          const resolvedPath = locale === 'en' ? href : `/${locale}${href}`;
          expect(
            resolveLandingRedirect(resolvedPath),
            `${contentKey}/${locale}.mdx 内链 ${href} (${resolvedPath}) 指向了落地页 301 重定向`,
          ).toBeNull();
          expect(
            resolveBlogRedirect(resolvedPath),
            `${contentKey}/${locale}.mdx 内链 ${href} (${resolvedPath}) 指向了博客 301 重定向`,
          ).toBeNull();
        }
      }
    }

    for (const docSlug of DOC_SLUGS) {
      for (const locale of LOCALES) {
        const filePath = new URL(`../content/${docSlug}/${locale}.mdx`, import.meta.url);
        const raw = readFileSync(filePath, 'utf8');
        for (const match of raw.matchAll(MARKDOWN_LINK_RE)) {
          const href = match[1] ?? '';
          const resolvedPath = locale === 'en' ? href : `/${locale}${href}`;
          expect(
            resolveLandingRedirect(resolvedPath),
            `${docSlug}/${locale}.mdx 内链 ${href} 指向了落地页 301 重定向`,
          ).toBeNull();
          expect(
            resolveBlogRedirect(resolvedPath),
            `${docSlug}/${locale}.mdx 内链 ${href} 指向了博客 301 重定向`,
          ).toBeNull();
        }
      }
    }
  });

  it('所有博客 Markdown 中的站内链接均直达对应语言 canonical，不指向 301 旧 slug', () => {
    const articles = loadAllBlogArticles();
    for (const article of articles) {
      // 同时检查相对路径链接与 https://menu.dyqr.me/... 绝对链接
      const allPaths: string[] = [];
      for (const match of article.bodyMarkdown.matchAll(MARKDOWN_LINK_RE)) {
        if (match[1]) allPaths.push(match[1]);
      }
      for (const match of article.bodyMarkdown.matchAll(/https:\/\/menu\.dyqr\.me(\/[^)\s#?]*)/g)) {
        if (match[1]) allPaths.push(match[1]);
      }

      for (const path of allPaths) {
        const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
        expect(
          resolveLandingRedirect(clean),
          `${article.relPath} 内链 ${path} 指向了落地页 301 重定向`,
        ).toBeNull();
        expect(
          resolveBlogRedirect(clean),
          `${article.relPath} 内链 ${path} 指向了博客 301 重定向`,
        ).toBeNull();
      }
    }
  });

  it('不含过期的价格或错误的免费版无图片导入描述', () => {
    const articles = loadAllBlogArticles();
    for (const article of articles) {
      expect(article.bodyMarkdown, article.relPath).not.toContain('199.000');
    }
    for (const contentKey of LANDING_SLUGS) {
      for (const locale of LOCALES) {
        const filePath = new URL(`../content/landing/${contentKey}/${locale}.mdx`, import.meta.url);
        const raw = readFileSync(filePath, 'utf8');
        expect(raw, `${contentKey}/${locale}.mdx`).not.toMatch(
          /No photo\/PDF menu import|不能照片\/PDF 导入菜单|Không nhập menu từ ảnh\/PDF|写真\/PDFからのメニュー取り込みはできません/,
        );
      }
    }
  });

  it('越南语首页与核心落地页覆盖 tạo menu quán / tạo menu QR / menu điện tử quán cafe 且具备充实 FAQ', () => {
    const viMessages = JSON.parse(
      readFileSync(new URL('../messages/vi.json', import.meta.url), 'utf8'),
    ) as {
      meta: { title: string; description: string };
      home: Record<string, string>;
      landing: Record<
        string,
        { title: string; description: string; faq: Array<{ q: string; a: string }> }
      >;
    };

    const homeCombined = [
      viMessages.meta.title,
      viMessages.meta.description,
      ...Object.values(viMessages.home),
    ]
      .join(' ')
      .toLowerCase();

    expect(homeCombined).toContain('tạo menu qr');
    expect(homeCombined).toContain('tạo menu quán');
    expect(homeCombined).toContain('menu điện tử quán cafe');

    const menuQrMdx = readFileSync(
      new URL('../content/landing/menu-qr-cho-quan-an/vi.mdx', import.meta.url),
      'utf8',
    ).toLowerCase();
    const menuQrCombined = [
      viMessages.landing['menu-qr-cho-quan-an']?.title,
      viMessages.landing['menu-qr-cho-quan-an']?.description,
      menuQrMdx,
    ]
      .join(' ')
      .toLowerCase();

    expect(menuQrCombined).toContain('tạo menu quán');
    expect(menuQrCombined).toContain('tạo menu qr');
    expect(menuQrCombined).toContain('menu điện tử quán cafe');
    expect(viMessages.landing['menu-qr-cho-quan-an']?.faq.length).toBeGreaterThanOrEqual(5);
    expect(viMessages.landing['phan-mem-order-nha-hang']?.faq.length).toBeGreaterThanOrEqual(5);
    expect(
      viMessages.landing['phan-mem-order-quan-cafe-takeaway']?.faq.length,
    ).toBeGreaterThanOrEqual(5);
  });

  it('全部 36 篇多语言博客均具备独立的 seoTitle（不与 H1 机械雷同）且正文可提取至少 3 条可见 FAQ', () => {
    const articles = loadAllBlogArticles();
    for (const article of articles) {
      expect(article.seoTitle, `${article.relPath} seoTitle 为空`).toBeTruthy();
      expect(article.seoTitle, `${article.relPath} seoTitle 与 title 完全重复`).not.toBe(
        article.title,
      );
      const faq = extractMarkdownFaq(article.bodyMarkdown);
      expect(faq.length, `${article.relPath} 提取到的可见 FAQ 少于 3 条`).toBeGreaterThanOrEqual(3);
    }
  });
});
