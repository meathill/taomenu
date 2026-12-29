import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@taomenu/shared';
import {
  getBlogSlugForLocale,
  resolveBlogContentKey,
  toCmsLookupSlugs,
  toPublicBlogSlug,
} from '@/lib/blog-slugs';

// muicv Payload CMS 的 articles 集合（site=taomenu）客户端 + 本地 Git Markdown 权威源合并。
// 构建期与本地开发优先读取仓库内 content/blog/{locale}/*.md（含独立 seoTitle/seoDescription 与最新正文），
// 并合并 CMS 中可能存在的非本地新增文章；Worker 运行时无本地磁盘文件时回落 MUICV_CMS binding。

const CMS_BASE_URL = process.env.TAOMENU_CMS_URL?.trim() || 'https://cms.muicv.com';

function isBuildTime(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}

const BUILD_CACHE_KEY = process.env.WORKERS_CI_COMMIT_SHA?.trim() || String(Date.now());

async function resolveCmsFetch(): Promise<{ fetchImpl: typeof fetch; baseUrl: string }> {
  if (!isBuildTime()) {
    try {
      const { getCloudflareContext } = await import('@opennextjs/cloudflare');
      const { env } = await getCloudflareContext({ async: true });
      if (env.MUICV_CMS && typeof env.MUICV_CMS.fetch === 'function') {
        const binding = env.MUICV_CMS;
        return {
          fetchImpl: ((input, init) => binding.fetch(input, init)) as typeof fetch,
          baseUrl: CMS_BASE_URL,
        };
      }
    } catch {
      // 本地 Node 环境：回落公网 URL
    }
  }
  return { fetchImpl: fetch, baseUrl: CMS_BASE_URL };
}

const CMS_LOCALES: Record<Locale, string> = {
  en: 'en',
  zh: 'zh-CN',
  ja: 'ja',
  vi: 'vi',
};

type CmsArticleRaw = {
  slug?: unknown;
  locale?: unknown;
  status?: unknown;
  title?: unknown;
  seoTitle?: unknown;
  seoDescription?: unknown;
  summary?: unknown;
  bodyMarkdown?: unknown;
  publishedAt?: unknown;
  updatedAt?: unknown;
};

export type BlogPost = {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  summary: string;
  bodyMarkdown: string;
  publishedAt: string;
  updatedAt: string;
};

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function extractTitle(markdown: string): string {
  for (const line of markdown.split('\n')) {
    const match = /^#{1,3}\s+(.+?)\s*#*$/.exec(line.trim());
    if (match?.[1]) {
      return match[1]
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*_`~]/g, '')
        .trim();
    }
  }
  return '';
}

function resolveLocalBlogDir(): string | null {
  try {
    const direct = resolve(process.cwd(), 'content/blog');
    if (existsSync(direct)) {
      return direct;
    }
    const fromRoot = resolve(process.cwd(), 'apps/website/content/blog');
    if (existsSync(fromRoot)) {
      return fromRoot;
    }
  } catch {
    // Cloudflare Worker 运行时不存在本地源码目录
  }
  return null;
}

function parseLocalMarkdownPost(raw: string): BlogPost | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(raw);
  if (!match?.[1] || match[2] === undefined) {
    return null;
  }
  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-')) {
      continue;
    }
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0) {
      const key = trimmed.slice(0, colonIdx).trim();
      const rawVal = trimmed.slice(colonIdx + 1).trim();
      if (rawVal) {
        meta[key] = rawVal.replace(/^['"](.*)['"]$/, '$1').trim();
      }
    }
  }
  if (meta.status !== 'published') {
    return null;
  }
  const slug = meta.slug;
  const bodyMarkdown = match[2].trim();
  const summary = meta.summary;
  const publishedAt = meta.publishedAt;
  if (!slug || !bodyMarkdown || !summary || !publishedAt) {
    return null;
  }
  const title = extractTitle(bodyMarkdown) || meta.title || slug;
  const seoTitle = meta.seoTitle || title;
  const seoDescription = meta.seoDescription || summary;
  const updatedAt = meta.updatedAt || publishedAt;

  return {
    slug,
    title,
    seoTitle,
    seoDescription,
    summary,
    bodyMarkdown,
    publishedAt,
    updatedAt,
  };
}

function loadLocalPosts(locale: Locale): BlogPost[] {
  const baseDir = resolveLocalBlogDir();
  if (!baseDir) {
    return [];
  }
  const localeDir = join(baseDir, locale);
  if (!existsSync(localeDir)) {
    return [];
  }
  const files = readdirSync(localeDir).filter((file) => file.endsWith('.md'));
  const posts: BlogPost[] = [];
  for (const file of files) {
    const parsed = parseLocalMarkdownPost(readFileSync(join(localeDir, file), 'utf8'));
    if (parsed) {
      posts.push({
        ...parsed,
        slug: toPublicBlogSlug(parsed.slug, locale),
      });
    }
  }
  return posts.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function parseCmsArticle(value: unknown, expectedLocale: string): BlogPost | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const doc = value as CmsArticleRaw;

  const slug = readString(doc.slug);
  const bodyMarkdown = readString(doc.bodyMarkdown);
  const publishedAt = readString(doc.publishedAt);
  const updatedAt = readString(doc.updatedAt) ?? publishedAt;
  const summary = readString(doc.summary);

  if (!slug || !bodyMarkdown || !publishedAt || !updatedAt || !summary) {
    return null;
  }
  if (doc.status !== 'published') {
    return null;
  }
  if (doc.locale !== expectedLocale) {
    return null;
  }

  const title = extractTitle(bodyMarkdown) || readString(doc.title) || slug;
  const seoTitle = readString(doc.seoTitle) ?? title;
  const seoDescription = readString(doc.seoDescription) ?? summary;

  return {
    slug,
    title,
    seoTitle,
    seoDescription,
    summary,
    bodyMarkdown,
    publishedAt,
    updatedAt,
  };
}

export function parseCmsArticlesList(value: unknown, expectedLocale: string): BlogPost[] {
  if (!value || typeof value !== 'object') {
    return [];
  }
  const docs = (value as { docs?: unknown }).docs;
  if (!Array.isArray(docs)) {
    return [];
  }
  return docs
    .map((doc) => parseCmsArticle(doc, expectedLocale))
    .filter((post): post is BlogPost => post !== null)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

async function fetchCmsDocs(query: URLSearchParams): Promise<unknown | null> {
  try {
    const { fetchImpl, baseUrl } = await resolveCmsFetch();
    const response = await fetchImpl(`${baseUrl}/api/articles?${query.toString()}`, {
      headers: isBuildTime()
        ? { Accept: 'application/json', 'x-taomenu-build': BUILD_CACHE_KEY }
        : { Accept: 'application/json' },
      cache: 'force-cache',
    });
    if (!response.ok) {
      console.warn(`[cms-blog] CMS articles HTTP ${response.status}`);
      return null;
    }
    return (await response.json()) as unknown;
  } catch (error) {
    console.warn(`[cms-blog] CMS articles 拉取失败: ${error}`);
    return null;
  }
}

export async function listPublishedPosts(locale: Locale): Promise<BlogPost[]> {
  const localPosts = loadLocalPosts(locale);
  const seenContentKeys = new Set(
    localPosts.map((post) => resolveBlogContentKey(post.slug) ?? post.slug),
  );

  const query = new URLSearchParams({
    depth: '0',
    limit: '200',
    sort: '-publishedAt',
    'where[site][equals]': 'taomenu',
    'where[status][equals]': 'published',
    'where[locale][equals]': CMS_LOCALES[locale],
  });
  const payload = await fetchCmsDocs(query);
  const remotePosts = payload ? parseCmsArticlesList(payload, CMS_LOCALES[locale]) : [];

  const merged = [...localPosts];
  for (const remote of remotePosts) {
    const key = resolveBlogContentKey(remote.slug) ?? remote.slug;
    if (!seenContentKeys.has(key)) {
      seenContentKeys.add(key);
      merged.push({
        ...remote,
        slug: toPublicBlogSlug(remote.slug, locale),
      });
    }
  }
  return merged.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function getPost(slug: string, locale: Locale): Promise<BlogPost | null> {
  const targetKey = resolveBlogContentKey(slug) ?? slug;
  const localPosts = loadLocalPosts(locale);
  const localMatch = localPosts.find(
    (post) => (resolveBlogContentKey(post.slug) ?? post.slug) === targetKey,
  );
  if (localMatch) {
    return localMatch;
  }

  for (const lookupSlug of toCmsLookupSlugs(slug, locale)) {
    const query = new URLSearchParams({
      depth: '0',
      limit: '1',
      'where[site][equals]': 'taomenu',
      'where[status][equals]': 'published',
      'where[locale][equals]': CMS_LOCALES[locale],
      'where[slug][equals]': lookupSlug,
    });
    const payload = await fetchCmsDocs(query);
    if (!payload) {
      continue;
    }
    const post = parseCmsArticlesList(payload, CMS_LOCALES[locale])[0] ?? null;
    if (post) {
      return { ...post, slug: toPublicBlogSlug(post.slug, locale) };
    }
  }
  return null;
}

export async function getPostWithFallback(
  slug: string,
  locale: Locale,
): Promise<{ post: BlogPost; isFallback: boolean }> {
  const local = await getPost(slug, locale);
  if (local) {
    return { post: local, isFallback: false };
  }
  if (locale === DEFAULT_LOCALE || !(LOCALES as readonly string[]).includes(DEFAULT_LOCALE)) {
    return { post: null as unknown as BlogPost, isFallback: false };
  }
  const contentKey = resolveBlogContentKey(slug) ?? slug;
  const englishSlug = getBlogSlugForLocale(contentKey, DEFAULT_LOCALE);
  const english = await getPost(englishSlug, DEFAULT_LOCALE);
  if (!english) {
    return { post: null as unknown as BlogPost, isFallback: false };
  }
  return {
    post: { ...english, slug: toPublicBlogSlug(contentKey, locale) },
    isFallback: true,
  };
}
