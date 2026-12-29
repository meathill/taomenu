/*
 * IndexNow 提交脚本（taomenu issue #13 & #42）：
 * 抓取线上 sitemap（支持 sitemap index），并默认附带发生 301 永久重定向的历史旧 URL，
 * 一并推送给 IndexNow（Bing/Yandex 等），促使搜索引擎立即重抓旧跨语言越南语 slug 并切换至新本地化 URL。
 * key 文件：public/6a0570a9ec964a52bf1b057b81d3c9eb.txt（随 Worker 静态资源上线，带扩展名，不经过 middleware）。
 *
 * 用法：
 *   pnpm indexnow --dry-run        # 只打印，不发送
 *   pnpm indexnow --sitemap-only   # 仅发送当前 sitemap URL（不附带 301 历史旧 URL）
 *   pnpm indexnow                  # 正式提交（sitemap 新 URL + 301 迁移旧 URL）
 * deploy 脚本部署成功后会自动跑一次，失败不影响部署。
 */

import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // 补 .ts 失败时回落默认解析
      }
    }
    return nextResolve(specifier, context);
  },
});

const { buildIndexNowUrlList } = await import('../lib/indexnow');

const HOST = 'menu.dyqr.me';
const KEY = '6a0570a9ec964a52bf1b057b81d3c9eb';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const SITEMAP_URL = `https://${HOST}/sitemap.xml`;
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH_SIZE = 10000;
const MAX_SITEMAPS = 50;

function extractLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) =>
    (m[1] ?? '').replace(/&amp;/g, '&').trim(),
  );
}

async function fetchSitemapUrls(): Promise<string[]> {
  const queue = [SITEMAP_URL];
  const seen = new Set<string>();
  const urls = new Set<string>();
  while (queue.length > 0 && seen.size < MAX_SITEMAPS) {
    const sitemap = queue.shift() as string;
    if (seen.has(sitemap)) continue;
    seen.add(sitemap);
    const response = await fetch(`${sitemap}${sitemap.includes('?') ? '&' : '?'}cb=${Date.now()}`);
    if (!response.ok) throw new Error(`抓取 sitemap 失败：${sitemap} HTTP ${response.status}`);
    const xml = await response.text();
    const locs = extractLocs(xml);
    if (/<sitemapindex[\s>]/.test(xml)) queue.push(...locs);
    else for (const loc of locs) if (loc) urls.add(loc);
  }
  return [...urls];
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const isSitemapOnly = process.argv.includes('--sitemap-only');
  const sitemapUrls = await fetchSitemapUrls();
  if (sitemapUrls.length === 0) throw new Error('sitemap 中没有解析到任何 URL，中止');

  const urls = buildIndexNowUrlList(HOST, sitemapUrls, !isSitemapOnly);

  const foreign = urls.filter((url) => new URL(url).host !== HOST);
  if (foreign.length > 0)
    throw new Error(`URL 列表中存在非 ${HOST} 的 URL，中止：\n${foreign.join('\n')}`);

  console.log(
    `共 ${urls.length} 条 URL（sitemap: ${sitemapUrls.length} 条${isSitemapOnly ? '' : `，附带 301 旧路径: ${urls.length - sitemapUrls.length} 条`}）`,
  );
  for (const url of urls) console.log(`  ${url}`);
  if (isDryRun) {
    console.log('\n--dry-run：未发送。');
    return;
  }

  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const urlList = urls.slice(i, i + BATCH_SIZE);
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList }),
    });
    // 200/202 = 已接受；403 = key 校验失败；422 = URL 与 host 不符；429 = 提交太频繁
    console.log(
      `IndexNow 响应（第 ${i / BATCH_SIZE + 1} 批，${urlList.length} 条）：HTTP ${response.status} ${response.statusText}`,
    );
    const body = await response.text();
    if (body) console.log(body);
    if (response.status !== 200 && response.status !== 202) process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
