import { describe, expect, it } from 'vitest';
import {
  decidePushSyncAction,
  resolvePushTestErrorKey,
  shouldShowEnablePushButton,
  stripPushVerifyParam,
} from './push-sync';

describe('push-sync helpers', () => {
  const activeSub = {
    id: 'sub-1',
    endpoint: 'https://push.example/1',
    verifiedAt: null,
    lastSuccessAt: null,
  };

  it('decidePushSyncAction 覆盖所有同步分支', () => {
    expect(
      decidePushSyncAction({
        localEndpoint: null,
        keyMatches: true,
        activeSubscriptions: [activeSub],
        disabledEndpoints: [],
      }),
    ).toEqual({ action: 'none' });

    expect(
      decidePushSyncAction({
        localEndpoint: activeSub.endpoint,
        keyMatches: false,
        activeSubscriptions: [activeSub],
        disabledEndpoints: [],
      }),
    ).toEqual({ action: 'resubscribe' });

    expect(
      decidePushSyncAction({
        localEndpoint: activeSub.endpoint,
        keyMatches: true,
        activeSubscriptions: [activeSub],
        disabledEndpoints: [],
      }),
    ).toEqual({ action: 'synced', subscription: activeSub });

    expect(
      decidePushSyncAction({
        localEndpoint: 'https://push.example/disabled',
        keyMatches: true,
        activeSubscriptions: [activeSub],
        disabledEndpoints: ['https://push.example/disabled'],
      }),
    ).toEqual({ action: 'resubscribe' });

    expect(
      decidePushSyncAction({
        localEndpoint: 'https://push.example/new',
        keyMatches: true,
        activeSubscriptions: [activeSub],
        disabledEndpoints: [],
      }),
    ).toEqual({ action: 'save_current' });
  });

  it('resolvePushTestErrorKey 根据状态码映射可操作提示', () => {
    expect(resolvePushTestErrorKey({ statusCode: 410 })).toBe('pushTestGone');
    expect(resolvePushTestErrorKey({ statusCode: 404 })).toBe('pushTestGone');
    expect(resolvePushTestErrorKey({ permanentFailure: true, statusCode: 500 })).toBe(
      'pushTestGone',
    );
    expect(resolvePushTestErrorKey({ statusCode: 403 })).toBe('pushTestResubscribe');
    expect(resolvePushTestErrorKey({ statusCode: 400 })).toBe('pushTestResubscribe');
    expect(resolvePushTestErrorKey({ needsResubscribe: true, statusCode: 500 })).toBe(
      'pushTestResubscribe',
    );
    expect(resolvePushTestErrorKey({ statusCode: 0 })).toBe('pushTestNetwork');
    expect(resolvePushTestErrorKey({ statusCode: 502 })).toBe('pushTestFailed');
  });

  it('shouldShowEnablePushButton 在加载中或已订阅时不重复显示开启按钮', () => {
    expect(shouldShowEnablePushButton('loading', false)).toBe(false);
    expect(shouldShowEnablePushButton('loading', true)).toBe(false);
    expect(shouldShowEnablePushButton('unsupported', false)).toBe(false);
    expect(shouldShowEnablePushButton('need_install', true)).toBe(false);
    expect(shouldShowEnablePushButton('ready', false)).toBe(true);
    expect(shouldShowEnablePushButton('error', false)).toBe(true);
    expect(shouldShowEnablePushButton('subscribed', false)).toBe(false);
    expect(shouldShowEnablePushButton('verified', false)).toBe(false);
    expect(shouldShowEnablePushButton('subscribed', true)).toBe(true);
    expect(shouldShowEnablePushButton('verified', true)).toBe(true);
  });

  it('stripPushVerifyParam 保留当前路径与其余查询参数', () => {
    expect(stripPushVerifyParam('https://app.menu.dyqr.me/terminal?push_verify=sub-1')).toBe(
      '/terminal',
    );
    expect(
      stripPushVerifyParam('https://app.menu.dyqr.me/app/orders?store=pho&push_verify=sub-1#top'),
    ).toBe('/app/orders?store=pho#top');
  });
});
