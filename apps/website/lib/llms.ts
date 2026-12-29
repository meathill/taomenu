import {
  APP_NAME,
  BILLING_CURRENCIES,
  DEFAULT_LOCALE,
  formatCurrency,
  getBillingPrice,
  LOCALES,
  PLAN_LIMITS,
} from '@taomenu/shared';
import { DOC_SLUGS } from '@/lib/docs';
import { LANDING_SLUGS } from '@/lib/landing';
import { getLandingSlugForLocale } from '@/lib/landing-slugs';
import { getAppSignupUrl, getDemoMenuUrl, getPublicWebsiteUrl } from '@/lib/site';
import enMessages from '@/messages/en.json';

export const AI_CRAWLER_USER_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
] as const;

const LOCALE_NAMES: Record<(typeof LOCALES)[number], string> = {
  en: 'English',
  vi: 'Vietnamese',
  ja: 'Japanese',
  zh: 'Chinese',
};

function localizedUrl(websiteUrl: string, locale: string, path = ''): string {
  if (locale === DEFAULT_LOCALE) {
    return `${websiteUrl}${path || '/'}`;
  }
  return `${websiteUrl}/${locale}${path}`;
}

function formatPlanPricingLines(): string[] {
  const proMonthly = BILLING_CURRENCIES.map(
    (currency) =>
      `${formatCurrency(getBillingPrice('pro_plan', currency, 'month'), currency, 'en-US')}`,
  ).join(' / ');
  const proYearly = BILLING_CURRENCIES.map(
    (currency) =>
      `${formatCurrency(getBillingPrice('pro_plan', currency, 'year'), currency, 'en-US')}`,
  ).join(' / ');
  const proPlusMonthly = BILLING_CURRENCIES.map(
    (currency) =>
      `${formatCurrency(getBillingPrice('pro_plus_plan', currency, 'month'), currency, 'en-US')}`,
  ).join(' / ');
  const proPlusYearly = BILLING_CURRENCIES.map(
    (currency) =>
      `${formatCurrency(getBillingPrice('pro_plus_plan', currency, 'year'), currency, 'en-US')}`,
  ).join(' / ');
  const seatMonthly = BILLING_CURRENCIES.map(
    (currency) =>
      `${formatCurrency(getBillingPrice('staff_seat', currency, 'month'), currency, 'en-US')}`,
  ).join(' / ');

  return [
    `- Free: 0 (${PLAN_LIMITS.free.maxStaffTerminals} staff seat, ${PLAN_LIMITS.free.maxMenuLocales} menu languages, ${PLAN_LIMITS.free.maxAiMenuImportsPerMonth} AI photo/PDF menu imports/month, ${PLAN_LIMITS.free.maxAiTranslationsPerMonth} AI translations/month)`,
    `- Pro: ${proMonthly} per month; ${proYearly} per year (${PLAN_LIMITS.pro.maxStaffTerminals} staff seats, up to ${PLAN_LIMITS.pro.maxMenuLocales} menu languages, ${PLAN_LIMITS.pro.maxAiMenuImportsPerMonth} imports/month, ${PLAN_LIMITS.pro.maxAiTranslationsPerMonth} translations/month, ${PLAN_LIMITS.pro.maxAiImageEnhancementsPerMonth} dish photo previews/month, Vietnamese voice entry, Pro QR templates, remove "Powered by ${APP_NAME}")`,
    `- Pro+: ${proPlusMonthly} per month; ${proPlusYearly} per year (all Pro features plus managed help with Google Maps, review sites, Instagram, Facebook, and TikTok)`,
    `- Extra staff seat add-on: ${seatMonthly} per month per seat`,
  ];
}

function getLandingTitle(slug: (typeof LANDING_SLUGS)[number]): string {
  const entry = enMessages.landing[slug];
  return entry.title;
}

function getFaqItems(): Array<{ q: string; a: string }> {
  return [
    { q: enMessages.home.faq1Q, a: enMessages.home.faq1A },
    { q: enMessages.home.faq2Q, a: enMessages.home.faq2A },
    { q: enMessages.home.faq3Q, a: enMessages.home.faq3A },
    { q: enMessages.home.faq4Q, a: enMessages.home.faq4A },
    { q: enMessages.home.faq5Q, a: enMessages.home.faq5A },
    { q: enMessages.home.faq6Q, a: enMessages.home.faq6A },
    { q: enMessages.home.faq7Q, a: enMessages.home.faq7A },
  ];
}

export function buildLlmsTxt(): string {
  const websiteUrl = getPublicWebsiteUrl();
  const signupUrl = getAppSignupUrl();
  const demoUrl = getDemoMenuUrl();

  const localeLinks = LOCALES.map(
    (locale) => `- [${LOCALE_NAMES[locale]}](${localizedUrl(websiteUrl, locale)}): Homepage`,
  );
  const pricingLinks = LOCALES.map(
    (locale) =>
      `- [${LOCALE_NAMES[locale]} Pricing](${localizedUrl(websiteUrl, locale, '/pricing')})`,
  );
  const landingLinks = LANDING_SLUGS.map((contentKey) => {
    const enSlug = getLandingSlugForLocale(contentKey, 'en');
    return `- [${getLandingTitle(contentKey)}](${websiteUrl}/${enSlug})`;
  });
  const docLinks = DOC_SLUGS.map((slug) => `- [${slug}](${websiteUrl}/${slug})`);

  return [
    `# ${APP_NAME}`,
    '',
    `> ${enMessages.meta.description}`,
    '',
    `${APP_NAME} is lightweight QR ordering software for small independent restaurants, cafés, bakeries, street shops, and takeaway counters—especially in tourist-heavy areas of Vietnam. Guests scan a table or pickup QR code and order in their own language with no app install. Owners manage menus and incoming orders from a smartphone without buying POS hardware.`,
    '',
    '## Key Links',
    '',
    `- [Live Demo Menu](${demoUrl}): Interactive public pickup menu example`,
    `- [Start Free](${signupUrl}): Create a free store account`,
    `- [Pricing](${websiteUrl}/pricing): Plans and multi-currency billing`,
    `- [Blog](${websiteUrl}/blog): Guides on QR ordering and multilingual menus`,
    `- [Vietnamese Homepage](${websiteUrl}/vi): Phần mềm order nhà hàng & tạo menu QR trên điện thoại`,
    `- [Full Reference](${websiteUrl}/llms-full.txt): Detailed plan limits, workflow, and FAQ`,
    '',
    '## Product Boundaries',
    '',
    '- No POS hardware, no guest app download, and no computer required.',
    '- Supports both dine-in table QR codes and counter pickup numbers.',
    '- Customers pay the shop directly (cash or the shop payment QR); TaoMenu does not handle meal money.',
    '- AI menu import, translation, and photo enhancement always produce editable drafts for owner review before publishing.',
    '',
    '## Pricing (USD / VND / JPY / CNY)',
    '',
    ...formatPlanPricingLines(),
    '',
    '## Localized Homepages',
    '',
    ...localeLinks,
    '',
    '## Localized Pricing Pages',
    '',
    ...pricingLinks,
    '',
    '## Guides & Use Cases',
    '',
    ...landingLinks,
    '',
    '## Docs',
    '',
    ...docLinks,
    '',
  ].join('\n');
}

export function buildLlmsFullTxt(): string {
  const faqLines = getFaqItems().flatMap((item) => [`### ${item.q}`, '', item.a, '']);
  const howItWorksLines = [
    `1. **${enMessages.home.howStep1Title}**: ${enMessages.home.howStep1Body}`,
    `2. **${enMessages.home.howStep2Title}**: ${enMessages.home.howStep2Body}`,
    `3. **${enMessages.home.howStep3Title}**: ${enMessages.home.howStep3Body}`,
  ];

  return [
    buildLlmsTxt().trimEnd(),
    '',
    '## How It Works',
    '',
    ...howItWorksLines,
    '',
    '## Frequently Asked Questions',
    '',
    ...faqLines,
  ].join('\n');
}

export function buildRobotsTxt(): string {
  const websiteUrl = getPublicWebsiteUrl();
  const aiBlocks = AI_CRAWLER_USER_AGENTS.flatMap((agent) => [
    `User-agent: ${agent}`,
    'Allow: /',
    '',
  ]);

  return [
    'User-agent: *',
    'Allow: /',
    '',
    ...aiBlocks,
    `Sitemap: ${websiteUrl}/sitemap.xml`,
    `# llms.txt: ${websiteUrl}/llms.txt`,
    '',
  ].join('\n');
}
