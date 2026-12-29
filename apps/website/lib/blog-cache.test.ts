import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const blogIndex = readFileSync(new URL('../app/[locale]/blog/page.tsx', import.meta.url), 'utf8');
const blogPost = readFileSync(
  new URL('../app/[locale]/blog/[slug]/page.tsx', import.meta.url),
  'utf8',
);
const landing = readFileSync(new URL('../app/[locale]/[slug]/page.tsx', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../app/sitemap.ts', import.meta.url), 'utf8');
const middleware = readFileSync(new URL('../middleware.ts', import.meta.url), 'utf8');
const nextConfig = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');

describe('SSG 缓存与跨语言 301 边界（issue #12 & #42）', () => {
  it('落地页、博客列表/详情与 sitemap 统一使用 force-static（对齐只读 staticAssetsIncrementalCache）', () => {
    expect(landing).toContain("export const dynamic = 'force-static'");
    expect(blogIndex).toContain("export const dynamic = 'force-static'");
    expect(blogPost).toContain("export const dynamic = 'force-static'");
    expect(sitemap).toContain("export const dynamic = 'force-static'");
    expect(blogIndex).not.toContain('export const revalidate');
    expect(blogPost).not.toContain('export const revalidate');
    expect(sitemap).not.toContain('export const revalidate');
  });

  it('博客详情与落地页预渲染 generateStaticParams', () => {
    expect(blogPost).toContain('generateStaticParams');
    expect(landing).toContain('generateStaticParams');
  });

  it('middleware 对非 canonical 的 blog 与 landing slug 统一做一步 301，且关闭框架前置尾斜杠 308', () => {
    expect(middleware).toContain('resolveBlogRedirect');
    expect(middleware).toContain('resolveLandingRedirect');
    expect(middleware).toContain('301');
    expect(nextConfig).toMatch(/skipTrailingSlashRedirect\s*:\s*true/);
  });
});
