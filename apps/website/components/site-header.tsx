import { APP_NAME } from '@taomenu/shared';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { getAppLoginUrl, getAppSignupUrl } from '@/lib/site';
import { type MobileNavItem, MobileNavMenu } from './mobile-nav-menu';

export async function SiteHeader() {
  const t = await getTranslations('nav');
  const loginUrl = getAppLoginUrl();
  const navItems: MobileNavItem[] = [
    { href: '/pricing', label: t('pricing') },
    { href: '/blog', label: t('blog') },
    { href: '/about', label: t('about') },
  ];

  return (
    <header className="relative z-40 border-b border-border/80 bg-paper-50/90 backdrop-blur-sm">
      <div className="container mx-auto flex items-center justify-between gap-4 px-4 py-4">
        <div className="flex items-center gap-2 sm:gap-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-brand-600"
          >
            <Image
              src="/brand/taomenu-mark.svg"
              alt=""
              aria-hidden="true"
              width={32}
              height={32}
              className="size-8 rounded-lg"
            />
            <span>{APP_NAME}</span>
          </Link>
          <nav className="hidden items-center gap-1 sm:flex sm:gap-2" aria-label="Primary">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="rounded-xl px-3 py-2 text-sm font-semibold text-ink-900 hover:bg-brand-50"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={loginUrl}
            className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-ink-900 hover:bg-brand-50 sm:inline-flex"
          >
            {t('login')}
          </a>
          <a
            href={getAppSignupUrl()}
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-bold text-white hover:bg-brand-700 sm:px-4"
          >
            {t('cta')}
          </a>
          <MobileNavMenu
            items={navItems}
            loginUrl={loginUrl}
            loginLabel={t('login')}
            openLabel={t('openMenu')}
            closeLabel={t('closeMenu')}
          />
        </div>
      </div>
    </header>
  );
}
