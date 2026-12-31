import { describe, expect, it, vi } from 'vitest';
import { type ForegroundRefreshEnv, subscribeForegroundRefresh } from './foreground-refresh';

function createFakeRefreshEnv(initialVisibility: DocumentVisibilityState = 'visible') {
  let visibility = initialVisibility;
  let intervalTick: (() => void) | null = null;
  let isCleared = false;
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();

  const env: ForegroundRefreshEnv = {
    getVisibilityState() {
      return visibility;
    },
    setInterval(handler) {
      intervalTick = handler;
      return 1;
    },
    clearInterval() {
      isCleared = true;
      intervalTick = null;
    },
    addDocumentListener(type, listener) {
      const set = docListeners.get(type) ?? new Set();
      set.add(listener);
      docListeners.set(type, set);
    },
    removeDocumentListener(type, listener) {
      docListeners.get(type)?.delete(listener);
    },
    addWindowListener(type, listener) {
      const set = winListeners.get(type) ?? new Set();
      set.add(listener);
      winListeners.set(type, set);
    },
    removeWindowListener(type, listener) {
      winListeners.get(type)?.delete(listener);
    },
  };

  return {
    env,
    setVisibility(next: DocumentVisibilityState) {
      visibility = next;
    },
    tick() {
      intervalTick?.();
    },
    emitDocument(type: 'visibilitychange') {
      for (const fn of docListeners.get(type) ?? []) fn();
    },
    emitWindow(type: 'focus' | 'pageshow') {
      for (const fn of winListeners.get(type) ?? []) fn();
    },
    isTimerCleared() {
      return isCleared;
    },
    listenerCount() {
      let total = 0;
      for (const set of docListeners.values()) total += set.size;
      for (const set of winListeners.values()) total += set.size;
      return total;
    },
  };
}

describe('subscribeForegroundRefresh', () => {
  it('仅在页面可见时响应定时轮询与 visibilitychange/focus，pageshow 始终刷新，卸载完整清理', () => {
    const harness = createFakeRefreshEnv('visible');
    const onRefresh = vi.fn();
    const unsubscribe = subscribeForegroundRefresh(onRefresh, {
      intervalMs: 5000,
      env: harness.env,
    });

    harness.tick();
    expect(onRefresh).toHaveBeenCalledTimes(1);

    harness.setVisibility('hidden');
    harness.tick();
    harness.emitDocument('visibilitychange');
    harness.emitWindow('focus');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    harness.emitWindow('pageshow');
    expect(onRefresh).toHaveBeenCalledTimes(2);

    harness.setVisibility('visible');
    harness.emitDocument('visibilitychange');
    harness.emitWindow('focus');
    expect(onRefresh).toHaveBeenCalledTimes(4);

    unsubscribe();
    expect(harness.isTimerCleared()).toBe(true);
    expect(harness.listenerCount()).toBe(0);
  });

  it('支持关闭唤醒事件或仅关闭 focus 刷新', () => {
    const harness = createFakeRefreshEnv('visible');
    const onRefresh = vi.fn();
    const unsubscribe = subscribeForegroundRefresh(onRefresh, {
      shouldRefreshOnFocus: false,
      env: harness.env,
    });

    harness.emitWindow('focus');
    expect(onRefresh).not.toHaveBeenCalled();

    harness.emitDocument('visibilitychange');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(harness.listenerCount()).toBe(0);
  });
});
