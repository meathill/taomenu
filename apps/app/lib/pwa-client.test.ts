import { describe, expect, it, vi } from 'vitest';
import {
  applicationServerKeysMatch,
  detectPushCapability,
  subscribePush,
  urlBase64ToUint8Array,
} from './pwa-client';

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

describe('detectPushCapability', () => {
  it('在无 window 时返回 unsupported 形态', () => {
    const cap = detectPushCapability();
    expect(cap.serviceWorker).toBe(false);
    expect(cap.permission).toBe('unsupported');
  });
});

describe('VAPID key 比对与重订阅（issue #36）', () => {
  const keyA = toBase64Url(new Uint8Array([1, 2, 3, 4]));
  const keyB = toBase64Url(new Uint8Array([5, 6, 7, 8]));

  it('applicationServerKeysMatch 逐字节比对', () => {
    const bytesA = urlBase64ToUint8Array(keyA);
    const bufferA = bytesA.buffer.slice(bytesA.byteOffset, bytesA.byteOffset + bytesA.byteLength);
    expect(applicationServerKeysMatch(bufferA as ArrayBuffer, keyA)).toBe(true);
    expect(applicationServerKeysMatch(bufferA as ArrayBuffer, keyB)).toBe(false);
    expect(applicationServerKeysMatch(null, keyA)).toBe(false);
  });

  it('VAPID key 一致且未强制重订时复用现有订阅', async () => {
    const bytesA = urlBase64ToUint8Array(keyA);
    const unsubscribe = vi.fn(async () => true);
    const existing = {
      options: { applicationServerKey: bytesA.buffer },
      unsubscribe,
    } as unknown as PushSubscription;
    const subscribe = vi.fn();
    const reg = {
      pushManager: {
        getSubscription: async () => existing,
        subscribe,
      },
    } as unknown as ServiceWorkerRegistration;

    const result = await subscribePush(reg, keyA);
    expect(result).toBe(existing);
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('VAPID key 不一致或 forceResubscribe=true 时先退订再重新订阅', async () => {
    const bytesA = urlBase64ToUint8Array(keyA);
    const unsubscribe = vi.fn(async () => true);
    const existing = {
      options: { applicationServerKey: bytesA.buffer },
      unsubscribe,
    } as unknown as PushSubscription;
    const replacement = { endpoint: 'https://push.example/new' } as PushSubscription;
    const subscribe = vi.fn(async () => replacement);
    const reg = {
      pushManager: {
        getSubscription: async () => existing,
        subscribe,
      },
    } as unknown as ServiceWorkerRegistration;

    const rotated = await subscribePush(reg, keyB);
    expect(rotated).toBe(replacement);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(1);

    unsubscribe.mockClear();
    subscribe.mockClear();
    const forced = await subscribePush(reg, keyA, { forceResubscribe: true });
    expect(forced).toBe(replacement);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(1);
  });
});
