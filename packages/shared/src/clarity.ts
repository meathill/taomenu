// Clarity 项目 ID 只含字母数字；不合法时直接不注入，避免把任意字符串拼进内联脚本
const CLARITY_ID_PATTERN = /^[a-z0-9]+$/i;

export const CLARITY_TRAFFIC_STORAGE_KEY = 'tm_clarity_traffic';
export const CLARITY_TRAFFIC_QUERY_PARAM = 'tm_traffic';
export const CLARITY_SITE_TYPES = ['website', 'app'] as const;
export type ClaritySiteType = (typeof CLARITY_SITE_TYPES)[number];

export const CLARITY_TRAFFIC_VALUES = [
  'real',
  'self',
  'qa',
  'bot',
  'local',
  'automation',
  'owner',
  'staff',
  'admin',
] as const;
export type ClarityTrafficValue = (typeof CLARITY_TRAFFIC_VALUES)[number];

export type ClarityTrafficOverride = 'self' | 'qa' | 'bot' | 'clear';

const BOT_UA_PATTERN =
  /HeadlessChrome|Playwright|Puppeteer|PhantomJS|\bGrok\b|\bxAI\b|Chrome-Lighthouse|Lighthouse|PTST|PageSpeed|(?:bot|crawler|spider)\b/i;

export function getClarityId(raw: string | undefined): string | null {
  const id = raw?.trim();
  if (!id || !CLARITY_ID_PATTERN.test(id)) return null;
  return id;
}

export function parseClarityTrafficOverride(
  raw: string | null | undefined,
): ClarityTrafficOverride | null {
  const value = raw?.trim().toLowerCase();
  if (value === 'self' || value === 'qa' || value === 'bot' || value === 'clear') {
    return value;
  }
  return null;
}

export function isLocalOrPreviewHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.workers.dev')
  );
}

export function isBotOrAutomationUserAgent(userAgent: string): boolean {
  return BOT_UA_PATTERN.test(userAgent);
}

export function classifyClarityTraffic(input: {
  override?: string | null;
  hostname: string;
  webdriver?: boolean;
  userAgent: string;
}): { traffic: ClarityTrafficValue; reason: string } {
  const override = parseClarityTrafficOverride(input.override);
  if (override && override !== 'clear') {
    return { traffic: override, reason: 'override' };
  }
  if (isLocalOrPreviewHost(input.hostname)) {
    return { traffic: 'local', reason: 'local_host' };
  }
  if (input.webdriver === true) {
    return { traffic: 'automation', reason: 'webdriver' };
  }
  if (isBotOrAutomationUserAgent(input.userAgent)) {
    return { traffic: 'bot', reason: 'user_agent' };
  }
  return { traffic: 'real', reason: 'default' };
}

export function resolveClaritySurface(site: ClaritySiteType, pathname: string): string {
  if (site === 'website') {
    return 'marketing';
  }
  const normalized = pathname.replace(/^\/(?:en|zh|ja|vi)(?=\/|$)/, '') || '/';
  if (normalized.startsWith('/m/')) return 'customer';
  if (normalized === '/app' || normalized.startsWith('/app/')) return 'owner';
  if (normalized === '/terminal' || normalized.startsWith('/terminal/')) return 'terminal';
  if (normalized === '/admin' || normalized.startsWith('/admin/')) return 'admin';
  if (normalized.startsWith('/login') || normalized.startsWith('/signup')) return 'auth';
  return 'app';
}

export function buildClarityBootstrapScript(clarityId: string, site: ClaritySiteType): string {
  const safeId = getClarityId(clarityId);
  if (!safeId) return '';

  return [
    '(function(c,l,a,r,i,t,y){',
    'c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};',
    't=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;',
    'y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);',
    'var k="tm_clarity_traffic",o=null;',
    'try{',
    'var q=new URLSearchParams(c.location.search).get("tm_traffic");',
    'q=q?q.trim().toLowerCase():"";',
    'if(q==="clear"){c.localStorage.removeItem(k);}',
    'else if(q==="self"||q==="qa"||q==="bot"){c.localStorage.setItem(k,q);o=q;}',
    'else{o=c.localStorage.getItem(k);}',
    '}catch(e){}',
    'if(!o){o=l.documentElement&&l.documentElement.dataset?l.documentElement.dataset.clarityTraffic:null;}',
    'o=o?o.trim().toLowerCase():"";',
    'var h=(c.location.hostname||"").toLowerCase(),ua=c.navigator&&c.navigator.userAgent||"";',
    'var tr="real",rs="default";',
    'if(o==="self"||o==="qa"||o==="bot"){tr=o;rs="override";}',
    'else if(h==="localhost"||h==="127.0.0.1"||h==="::1"||h==="[::1]"||/\\.local$|\\.workers\\.dev$/.test(h)){tr="local";rs="local_host";}',
    'else if(c.navigator&&c.navigator.webdriver===true){tr="automation";rs="webdriver";}',
    `else if(${BOT_UA_PATTERN.toString()}.test(ua)){tr="bot";rs="user_agent";}`,
    `var s=${JSON.stringify(site)},p=(c.location.pathname||"/").replace(/^\\/(?:en|zh|ja|vi)(?=\\/|$)/,"")||"/";`,
    'var sf="marketing";',
    'if(s==="app"){sf=p.indexOf("/m/")===0?"customer":(p==="/app"||p.indexOf("/app/")===0)?"owner":(p==="/terminal"||p.indexOf("/terminal/")===0)?"terminal":(p==="/admin"||p.indexOf("/admin/")===0)?"admin":(p.indexOf("/login")===0||p.indexOf("/signup")===0)?"auth":"app";}',
    'c.__tmClarityTraffic=tr;',
    'c[a]("set","site",s);',
    'c[a]("set","surface",sf);',
    'c[a]("set","traffic",tr);',
    'c[a]("set","traffic_reason",rs);',
    `})(window,document,"clarity","script",${JSON.stringify(safeId)});`,
  ].join('');
}
