import { describe, expect, it } from 'vitest';
import { decidePushSyncAction, resolvePushTestErrorKey } from './push-sync';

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
});
