import { DEFAULT_LOCALE, LOCALES, type Locale } from '@taomenu/shared';

// 博客跨语言 slug 映射。
// key = 历史越南语 slug（稳定翻译组 ID，CMS 未同步前仍可能存此值）。
// vi 保持越南语 slug；en/zh/ja 各自使用本地化 ASCII slug（issue #12 & #42）。
export const BLOG_POST_SLUGS = {
  'order-bang-qr-thanh-toan-tai-quay': {
    vi: 'order-bang-qr-thanh-toan-tai-quay',
    en: 'qr-ordering-counter-checkout',
    zh: 'qr-diancan-qiantai-jiezhang',
    ja: 'qr-chumon-reji-kaikei',
  },
  'menu-dien-tu-la-gi': {
    vi: 'menu-dien-tu-la-gi',
    en: 'what-is-a-digital-menu',
    zh: 'shenme-shi-dianzi-caidan',
    ja: 'dejitaru-menyuu-toha',
  },
  'cach-tao-menu-qr-cho-nha-hang': {
    vi: 'cach-tao-menu-qr-cho-nha-hang',
    en: 'how-to-create-free-qr-menu',
    zh: 'mianfei-zhizuo-canting-qr-caidan',
    ja: 'qr-menyuu-muryou-sakusei',
  },
  'qr-order-co-can-may-pos-khong': {
    vi: 'qr-order-co-can-may-pos-khong',
    en: 'does-qr-ordering-require-pos',
    zh: 'qr-diancan-xuyao-pos-ma',
    ja: 'qr-chumon-pos-hitsuyo',
  },
  'order-qr-co-can-thanh-toan-online-khong': {
    vi: 'order-qr-co-can-thanh-toan-online-khong',
    en: 'does-qr-ordering-require-online-payment',
    zh: 'saoma-diancan-bixu-zaixian-zhifu-ma',
    ja: 'qr-chumon-online-kessai',
  },
  'menu-da-ngon-ngu-cho-khach-du-lich': {
    vi: 'menu-da-ngon-ngu-cho-khach-du-lich',
    en: 'multilingual-qr-menu-for-tourists',
    zh: 'duoyuyan-qr-caidan-jiedai-youke',
    ja: 'tagengo-qr-menyuu',
  },
  'quan-an-nho-co-can-may-pos-khong': {
    vi: 'quan-an-nho-co-can-may-pos-khong',
    en: 'does-small-restaurant-need-pos',
    zh: 'xiaocanguan-xuyao-pos-xitong-ma',
    ja: 'kogata-inshokuten-pos',
  },
  'phan-biet-menu-qr-va-qr-order': {
    vi: 'phan-biet-menu-qr-va-qr-order',
    en: 'static-qr-menu-vs-interactive-qr-ordering',
    zh: 'jingtai-qr-caidan-vs-qr-diancan',
    ja: 'qr-menyuu-to-qr-order',
  },
  'cach-bat-thong-bao-don-moi': {
    vi: 'cach-bat-thong-bao-don-moi',
    en: 'how-to-turn-on-new-order-notifications',
    zh: 'kaiqi-taomenu-xindingdan-tongzhi',
    ja: 'shin-chumon-tsuchi-settei',
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type BlogContentKey = keyof typeof BLOG_POST_SLUGS;

// 旧越南语 slug → 日文罗马字 slug
export const JA_BLOG_SLUG_REDIRECTS: Readonly<Record<string, string>> = Object.fromEntries(
  (Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]).map((key) => [key, BLOG_POST_SLUGS[key].ja]),
);

// 日文新 slug → 历史越南语 slug
export const JA_BLOG_SLUG_TO_LEGACY: Readonly<Record<string, string>> = Object.fromEntries(
  (Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]).map((key) => [BLOG_POST_SLUGS[key].ja, key]),
);

export function getBlogSlugForLocale(contentKey: string, locale: string): string {
  const entry = BLOG_POST_SLUGS[contentKey as BlogContentKey];
  if (!entry) {
    return contentKey;
  }
  return entry[locale as Locale] ?? entry[DEFAULT_LOCALE] ?? contentKey;
}

// 任意语言下的公开 slug → 稳定 content key；未知文章返回 null
export function resolveBlogContentKey(slug: string): string | null {
  if (slug in BLOG_POST_SLUGS) {
    return slug;
  }
  for (const key of Object.keys(BLOG_POST_SLUGS) as BlogContentKey[]) {
    const entry = BLOG_POST_SLUGS[key];
    for (const locale of LOCALES) {
      if (entry[locale] === slug) {
        return key;
      }
    }
  }
  return null;
}

// 将 CMS/遗留 slug 规范为当前 locale 应对外暴露的 URL slug
export function toPublicBlogSlug(slug: string, locale: string): string {
  const key = resolveBlogContentKey(slug) ?? slug;
  return getBlogSlugForLocale(key, locale);
}

// CMS 查询用 slug：新旧本地化 slug 双向回退，确保 CMS sync 前后均可命中
export function toCmsLookupSlugs(slug: string, locale: string): string[] {
  const contentKey = resolveBlogContentKey(slug);
  if (!contentKey) {
    return [slug];
  }
  const localized = getBlogSlugForLocale(contentKey, locale);
  const candidates: string[] = [slug];
  if (!candidates.includes(localized)) {
    candidates.push(localized);
  }
  if (!candidates.includes(contentKey)) {
    candidates.push(contentKey);
  }
  return candidates;
}
