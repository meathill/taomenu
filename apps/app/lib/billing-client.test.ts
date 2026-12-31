import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestBillingUrl } from './billing-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestBillingUrl', () => {
  it('成功时传递 locale 与 interval 并返回结算跳转 URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay_123' }), {
        status: 201,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await requestBillingUrl('store-1', 'pro/checkout', {
      locale: 'vi',
      interval: 'year',
    });

    expect(result).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay_123' });
    expect(fetchMock).toHaveBeenCalledWith('/api/owner/stores/store-1/billing/pro/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: 'vi', interval: 'year' }),
    });
  });

  it('服务端返回 BILLING_NOT_CONFIGURED 时保留特定错误码', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: 'BILLING_NOT_CONFIGURED' }), { status: 503 }),
        ),
    );

    const result = await requestBillingUrl('store-1', 'pro-plus/checkout');
    expect(result).toEqual({ ok: false, error: 'BILLING_NOT_CONFIGURED' });
  });

  it('其他服务端错误、缺少 url 或网络异常时统一回落 BILLING_FAILED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'OTHER' }), { status: 502 })),
    );
    expect(await requestBillingUrl('store-1', 'portal')).toEqual({
      ok: false,
      error: 'BILLING_FAILED',
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    expect(await requestBillingUrl('store-1', 'portal')).toEqual({
      ok: false,
      error: 'BILLING_FAILED',
    });
  });
});
