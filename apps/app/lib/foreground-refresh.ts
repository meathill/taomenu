export type ForegroundRefreshEnv = {
  getVisibilityState: () => DocumentVisibilityState;
  setInterval: (handler: () => void, timeoutMs: number) => number;
  clearInterval: (id: number) => void;
  addDocumentListener: (type: 'visibilitychange', listener: () => void) => void;
  removeDocumentListener: (type: 'visibilitychange', listener: () => void) => void;
  addWindowListener: (type: 'focus' | 'pageshow', listener: () => void) => void;
  removeWindowListener: (type: 'focus' | 'pageshow', listener: () => void) => void;
};

export type ForegroundRefreshOptions = {
  intervalMs?: number;
  hasWakeupListeners?: boolean;
  shouldRefreshOnFocus?: boolean;
  env?: ForegroundRefreshEnv;
};

function createBrowserRefreshEnv(): ForegroundRefreshEnv {
  return {
    getVisibilityState() {
      return document.visibilityState;
    },
    setInterval(handler, timeoutMs) {
      return window.setInterval(handler, timeoutMs);
    },
    clearInterval(id) {
      window.clearInterval(id);
    },
    addDocumentListener(type, listener) {
      document.addEventListener(type, listener);
    },
    removeDocumentListener(type, listener) {
      document.removeEventListener(type, listener);
    },
    addWindowListener(type, listener) {
      window.addEventListener(type, listener);
    },
    removeWindowListener(type, listener) {
      window.removeEventListener(type, listener);
    },
  };
}

// 后台标签页的定时器会被浏览器节流，统一管理可见态轮询与切回前台唤醒刷新
export function subscribeForegroundRefresh(
  onRefresh: () => void,
  options: ForegroundRefreshOptions = {},
): () => void {
  const {
    intervalMs,
    hasWakeupListeners = true,
    shouldRefreshOnFocus = true,
    env = createBrowserRefreshEnv(),
  } = options;

  function refreshIfVisible() {
    if (env.getVisibilityState() === 'visible') {
      onRefresh();
    }
  }

  function handlePageShow() {
    onRefresh();
  }

  const timer =
    intervalMs !== undefined && intervalMs > 0
      ? env.setInterval(refreshIfVisible, intervalMs)
      : null;

  if (hasWakeupListeners) {
    env.addDocumentListener('visibilitychange', refreshIfVisible);
    if (shouldRefreshOnFocus) {
      env.addWindowListener('focus', refreshIfVisible);
    }
    env.addWindowListener('pageshow', handlePageShow);
  }

  return function unsubscribe() {
    if (timer !== null) {
      env.clearInterval(timer);
    }
    if (hasWakeupListeners) {
      env.removeDocumentListener('visibilitychange', refreshIfVisible);
      if (shouldRefreshOnFocus) {
        env.removeWindowListener('focus', refreshIfVisible);
      }
      env.removeWindowListener('pageshow', handlePageShow);
    }
  };
}
