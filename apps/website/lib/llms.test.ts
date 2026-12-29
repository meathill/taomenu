import { formatCurrency, getBillingPrice, LOCALES, PLAN_LIMITS } from '@taomenu/shared';
import { describe, expect, it } from 'vitest';
import { LANDING_SLUGS } from './landing';
import { getLandingSlugForLocale } from './landing-slugs';
import { AI_CRAWLER_USER_AGENTS, buildLlmsFullTxt, buildLlmsTxt, buildRobotsTxt } from './llms';
import { getAppSignupUrl, getDemoMenuUrl, getPublicWebsiteUrl } from './site';

describe('llms.txt & robots.txt', () => {
  it('buildLlmsTxt 输出核心链接、所有英文落地页本地化 canonical URL 和准确价格', () => {
    const content = buildLlmsTxt();
    const websiteUrl = getPublicWebsiteUrl();

    expect(content).toContain('# TaoMenu');
    expect(content).toContain(getDemoMenuUrl());
    expect(content).toContain(getAppSignupUrl());
    expect(content).toContain(`${websiteUrl}/llms-full.txt`);
    expect(content).not.toContain('taomenu.app');

    expect(content).toContain(
      formatCurrency(getBillingPrice('pro_plan', 'USD', 'month'), 'USD', 'en-US'),
    );
    expect(content).toContain(
      formatCurrency(getBillingPrice('pro_plus_plan', 'VND', 'month'), 'VND', 'en-US'),
    );
    expect(content).toContain(`${PLAN_LIMITS.free.maxAiMenuImportsPerMonth} AI photo/PDF`);

    for (const contentKey of LANDING_SLUGS) {
      const enSlug = getLandingSlugForLocale(contentKey, 'en');
      expect(content).toContain(`${websiteUrl}/${enSlug}`);
      expect(content).not.toContain(`${websiteUrl}/${contentKey}`);
    }
    for (const locale of LOCALES) {
      if (locale === 'en') {
        expect(content).toContain(`${websiteUrl}/pricing`);
      } else {
        expect(content).toContain(`${websiteUrl}/${locale}/pricing`);
      }
    }
  });

  it('buildLlmsFullTxt 包含流程与完整 FAQ', () => {
    const content = buildLlmsFullTxt();
    expect(content).toContain('## How It Works');
    expect(content).toContain('## Frequently Asked Questions');
    expect(content).toContain('Do guests need an app to order?');
    expect(content).toContain('What is Pro+?');
  });

  it('buildRobotsTxt 显式放行主流 AI 爬虫并指向 sitemap 与 llms.txt', () => {
    const content = buildRobotsTxt();
    const websiteUrl = getPublicWebsiteUrl();

    expect(content).toContain('User-agent: *');
    expect(content).toContain('Allow: /');
    for (const agent of AI_CRAWLER_USER_AGENTS) {
      expect(content).toContain(`User-agent: ${agent}`);
    }
    expect(content).toContain(`Sitemap: ${websiteUrl}/sitemap.xml`);
    expect(content).toContain(`# llms.txt: ${websiteUrl}/llms.txt`);
  });
});
