import { type NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { resolveBlogRedirect } from './lib/blog-redirect';
import { resolveLandingRedirect } from './lib/landing-slugs';

const intlMiddleware = createMiddleware(routing);

function stripDefaultLocaleAndTrailingSlash(pathname: string): string {
  let candidate = pathname;
  if (candidate === '/en' || candidate.startsWith('/en/')) {
    candidate = candidate.replace(/^\/en(?=\/|$)/, '') || '/';
  }
  if (candidate.length > 1 && candidate.endsWith('/')) {
    candidate = candidate.replace(/\/+$/, '');
  }
  return candidate;
}

function buildRedirectUrl(request: NextRequest, targetPathname: string): URL {
  const rawUrl = new URL(request.url);
  return new URL(`${targetPathname}${rawUrl.search}`, rawUrl.origin);
}

export default function middleware(request: NextRequest) {
  // 直接从原始 request.url 读取 pathname，避免 NextURL 在 skipTrailingSlashRedirect 模式下提前剥离尾斜杠
  const pathname = new URL(request.url).pathname;
  const normalizedCandidate = stripDefaultLocaleAndTrailingSlash(pathname);

  // 0) 非 canonical 的 blog / landing slug → 当前语言的公开本地化 slug（一步 301，无跳转链）
  const slugRedirect =
    resolveBlogRedirect(normalizedCandidate) ?? resolveLandingRedirect(normalizedCandidate);
  if (slugRedirect) {
    return NextResponse.redirect(buildRedirectUrl(request, slugRedirect), 301);
  }

  // 1) /en 前缀归一到裸路径（308），裸路径即 en；同时去尾 /
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    return NextResponse.redirect(buildRedirectUrl(request, normalizedCandidate), 308);
  }

  // 2) 尾斜杠统一：除根 / 外，一律 308 去尾 /
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return NextResponse.redirect(buildRedirectUrl(request, normalizedCandidate), 308);
  }

  // 3) 其余：带非默认前缀（/zh /ja /vi）或裸路径，交给 next-intl
  return intlMiddleware(request);
}

export const config = {
  matcher: ['/', '/(en|zh|ja|vi)/:path*', '/((?!api|_next|_vercel|.*\\..*).*)'],
};
