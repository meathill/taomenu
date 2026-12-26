import { describe, expect, it } from 'vitest';
import {
  buildClarityBootstrapScript,
  classifyClarityTraffic,
  getClarityId,
  isBotOrAutomationUserAgent,
  isLocalOrPreviewHost,
  parseClarityTrafficOverride,
  resolveClaritySurface,
} from './clarity';

describe('clarity helpers', () => {
  it('getClarityId 只接受字母数字 ID', () => {
    expect(getClarityId(undefined)).toBeNull();
    expect(getClarityId('')).toBeNull();
    expect(getClarityId(' zddybcgngs ')).toBe('zddybcgngs');
    expect(getClarityId('abc";alert(1);//')).toBeNull();
  });

  it('parseClarityTrafficOverride 只接受白名单值', () => {
    expect(parseClarityTrafficOverride('self')).toBe('self');
    expect(parseClarityTrafficOverride(' QA ')).toBe('qa');
    expect(parseClarityTrafficOverride('Bot')).toBe('bot');
    expect(parseClarityTrafficOverride('clear')).toBe('clear');
    expect(parseClarityTrafficOverride('evil')).toBeNull();
    expect(parseClarityTrafficOverride(null)).toBeNull();
  });

  it('isLocalOrPreviewHost 识别本地与 workers.dev 域名', () => {
    expect(isLocalOrPreviewHost('localhost')).toBe(true);
    expect(isLocalOrPreviewHost('127.0.0.1')).toBe(true);
    expect(isLocalOrPreviewHost('::1')).toBe(true);
    expect(isLocalOrPreviewHost('[::1]')).toBe(true);
    expect(isLocalOrPreviewHost('dev.local')).toBe(true);
    expect(isLocalOrPreviewHost('taomenu-app.meathill.workers.dev')).toBe(true);
    expect(isLocalOrPreviewHost('menu.dyqr.me')).toBe(false);
    expect(isLocalOrPreviewHost('app.menu.dyqr.me')).toBe(false);
  });

  it('isBotOrAutomationUserAgent 识别自动化/Bot 且不误伤真实手机与 Zalo WebView', () => {
    expect(isBotOrAutomationUserAgent('HeadlessChrome/130.0')).toBe(true);
    expect(isBotOrAutomationUserAgent('Mozilla/5.0 Grok/1.0')).toBe(true);
    expect(isBotOrAutomationUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(
      isBotOrAutomationUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(false);
    expect(
      isBotOrAutomationUserAgent(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/128.0 Mobile Safari/537.36 Zalo/24.11',
      ),
    ).toBe(false);
  });

  it('classifyClarityTraffic 按优先级判定流量来源', () => {
    expect(
      classifyClarityTraffic({
        override: 'qa',
        hostname: 'menu.dyqr.me',
        webdriver: true,
        userAgent: 'HeadlessChrome',
      }),
    ).toEqual({ traffic: 'qa', reason: 'override' });

    expect(
      classifyClarityTraffic({
        hostname: 'localhost',
        webdriver: false,
        userAgent: 'Safari/604.1',
      }),
    ).toEqual({ traffic: 'local', reason: 'local_host' });

    expect(
      classifyClarityTraffic({
        hostname: 'app.menu.dyqr.me',
        webdriver: true,
        userAgent: 'Chrome/130.0',
      }),
    ).toEqual({ traffic: 'automation', reason: 'webdriver' });

    expect(
      classifyClarityTraffic({
        hostname: 'menu.dyqr.me',
        webdriver: false,
        userAgent: 'Mozilla/5.0 Grok/1.0',
      }),
    ).toEqual({ traffic: 'bot', reason: 'user_agent' });

    expect(
      classifyClarityTraffic({
        override: 'clear',
        hostname: 'menu.dyqr.me',
        webdriver: false,
        userAgent: 'Safari/604.1',
      }),
    ).toEqual({ traffic: 'real', reason: 'default' });
  });

  it('resolveClaritySurface 识别站点各功能面并兼容语言前缀', () => {
    expect(resolveClaritySurface('website', '/vi/pricing')).toBe('marketing');
    expect(resolveClaritySurface('app', '/m/pho/t/abc')).toBe('customer');
    expect(resolveClaritySurface('app', '/vi/m/pho/p/abc')).toBe('customer');
    expect(resolveClaritySurface('app', '/app')).toBe('owner');
    expect(resolveClaritySurface('app', '/zh/app/orders')).toBe('owner');
    expect(resolveClaritySurface('app', '/terminal/pair')).toBe('terminal');
    expect(resolveClaritySurface('app', '/admin/push')).toBe('admin');
    expect(resolveClaritySurface('app', '/login')).toBe('auth');
    expect(resolveClaritySurface('app', '/')).toBe('app');
  });

  it('buildClarityBootstrapScript 注入安全 ID 与首包打标逻辑', () => {
    expect(buildClarityBootstrapScript('bad";id', 'website')).toBe('');
    const script = buildClarityBootstrapScript('zddybcgngs', 'app');
    expect(script).toContain('"zddybcgngs"');
    expect(script).toContain('"site"');
    expect(script).toContain('"surface"');
    expect(script).toContain('"traffic"');
    expect(script).toContain('tm_traffic');
  });
});
