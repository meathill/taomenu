import { DEFAULT_LOCALE, LOCALES, type Locale } from '@taomenu/shared';
import type { LandingSlug } from './landing';

// 高意图落地页跨语言本地化 slug 映射。
// 顶层 key 为稳定翻译组 ID（越南语原始 slug，同时对应 messages.landing[key] 与 content/landing/[key]）。
export const LANDING_LOCALE_SLUGS = {
  'phan-mem-order-nha-hang': {
    vi: 'phan-mem-order-nha-hang',
    en: 'restaurant-ordering-software',
    zh: 'canting-saoma-diancan-ruanjian',
    ja: 'inshokuten-qr-order-system',
  },
  'menu-qr-cho-quan-an': {
    vi: 'menu-qr-cho-quan-an',
    en: 'qr-menu-for-restaurants',
    zh: 'canting-erweima-caidan',
    ja: 'inshokuten-qr-menyuu',
  },
  'phan-mem-quan-ly-nha-hang-mien-phi': {
    vi: 'phan-mem-quan-ly-nha-hang-mien-phi',
    en: 'free-restaurant-management-software',
    zh: 'mianfei-canting-guanli-ruanjian',
    ja: 'muryou-inshokuten-kanri-soft',
  },
  'phan-mem-order-tren-dien-thoai': {
    vi: 'phan-mem-order-tren-dien-thoai',
    en: 'phone-ordering-software',
    zh: 'shouji-diancan-ruanjian',
    ja: 'sumaho-order-system',
  },
  'menu-da-ngon-ngu': {
    vi: 'menu-da-ngon-ngu',
    en: 'multilingual-restaurant-menu',
    zh: 'canting-duoyuyan-caidan',
    ja: 'inshokuten-tagengo-menyuu',
  },
  'goi-nhan-vien-bang-ma-qr': {
    vi: 'goi-nhan-vien-bang-ma-qr',
    en: 'qr-code-call-waiter',
    zh: 'saoma-hujiao-fuwuyuan',
    ja: 'qr-staff-yobidashi',
  },
  'phan-mem-order-quan-banh-mi': {
    vi: 'phan-mem-order-quan-banh-mi',
    en: 'banh-mi-shop-ordering-software',
    zh: 'fagundian-diancan-ruanjian',
    ja: 'banh-mi-ten-order-system',
  },
  'phan-mem-order-tiem-banh': {
    vi: 'phan-mem-order-tiem-banh',
    en: 'bakery-ordering-software',
    zh: 'mianbaodian-diancan-ruanjian',
    ja: 'panya-chumon-system',
  },
  'phan-mem-order-quan-cafe-takeaway': {
    vi: 'phan-mem-order-quan-cafe-takeaway',
    en: 'cafe-takeaway-ordering-software',
    zh: 'waidai-kafeidian-diancan-ruanjian',
    ja: 'cafe-takeout-chumon-system',
  },
  'phan-mem-order-quan-an-sang': {
    vi: 'phan-mem-order-quan-an-sang',
    en: 'breakfast-shop-ordering-software',
    zh: 'zaocandian-diancan-ruanjian',
    ja: 'choshokuten-chumon-system',
  },
  'phan-mem-order-quan-do-an-nhanh': {
    vi: 'phan-mem-order-quan-do-an-nhanh',
    en: 'fast-food-ordering-software',
    zh: 'kuaicandian-diancan-ruanjian',
    ja: 'fastfood-chumon-system',
  },
  'phan-mem-order-quan-che': {
    vi: 'phan-mem-order-quan-che',
    en: 'dessert-shop-ordering-software',
    zh: 'tianpindian-diancan-ruanjian',
    ja: 'che-sweets-chumon-system',
  },
} as const satisfies Record<LandingSlug, Record<Locale, string>>;

const NON_DEFAULT_LOCALE_PATTERN = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).join('|');
const LANDING_PATH_PATTERN = new RegExp(`^/(?:(${NON_DEFAULT_LOCALE_PATTERN})/)?([^/]+)$`);

export function getLandingSlugForLocale(contentKey: LandingSlug, locale: string): string {
  const entry = LANDING_LOCALE_SLUGS[contentKey];
  return entry[locale as Locale] ?? entry[DEFAULT_LOCALE];
}

// 返回供 next-intl Link 使用的不带 locale 前缀路径
export function getLandingHrefForLocale(contentKey: LandingSlug, locale: string): string {
  return `/${getLandingSlugForLocale(contentKey, locale)}`;
}

// 从任意语言的公开落地页 slug 反查稳定 contentKey；未知路径返回 null
export function resolveLandingContentKey(slug: string): LandingSlug | null {
  if (slug in LANDING_LOCALE_SLUGS) {
    return slug as LandingSlug;
  }
  for (const key of Object.keys(LANDING_LOCALE_SLUGS) as LandingSlug[]) {
    const entry = LANDING_LOCALE_SLUGS[key];
    for (const locale of LOCALES) {
      if (entry[locale] === slug) {
        return key;
      }
    }
  }
  return null;
}

// 把非当前语言 canonical 的落地页路径归一为当前语言公开路径（用于 middleware 301）
export function resolveLandingRedirect(pathname: string): string | null {
  const match = LANDING_PATH_PATTERN.exec(pathname);
  if (!match) {
    return null;
  }
  const [, localePrefix, slug] = match;
  if (!slug) {
    return null;
  }
  const locale = (localePrefix as Locale | undefined) ?? DEFAULT_LOCALE;
  const contentKey = resolveLandingContentKey(slug);
  if (!contentKey) {
    return null;
  }
  const expectedSlug = getLandingSlugForLocale(contentKey, locale);
  if (expectedSlug === slug) {
    return null;
  }
  return locale === DEFAULT_LOCALE ? `/${expectedSlug}` : `/${locale}/${expectedSlug}`;
}
