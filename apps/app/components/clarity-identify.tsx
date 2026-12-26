'use client';

import { useEffect } from 'react';

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

type ClarityWindow = Window & {
  clarity?: ClarityFn;
  __tmClarityTraffic?: string;
};

type ClarityIdentifyProps = {
  userId: string;
  actorRole: 'owner' | 'staff' | 'admin';
  isSelf?: boolean;
  storeId?: string;
};

// 已登录账号打标：仅传不透明 userId，不传 email 等 PII
export function ClarityIdentify({
  userId,
  actorRole,
  isSelf = false,
  storeId,
}: ClarityIdentifyProps) {
  useEffect(() => {
    const win = window as ClarityWindow;
    if (typeof win.clarity !== 'function') {
      const stub: ClarityFn = (...args: unknown[]) => {
        stub.q = stub.q ?? [];
        stub.q.push(args);
      };
      win.clarity = stub;
    }

    win.clarity('identify', userId);
    win.clarity('set', 'actor_role', actorRole);
    if (storeId) {
      win.clarity('set', 'store_id', storeId);
    }

    if (isSelf || actorRole === 'admin') {
      win.__tmClarityTraffic = 'self';
      win.clarity('set', 'traffic', 'self');
      win.clarity('set', 'traffic_reason', 'admin_account');
      return;
    }

    const currentTraffic = win.__tmClarityTraffic;
    if (!currentTraffic || currentTraffic === 'real') {
      win.__tmClarityTraffic = actorRole;
      win.clarity('set', 'traffic', actorRole);
      win.clarity('set', 'traffic_reason', 'authenticated');
    }
  }, [actorRole, isSelf, storeId, userId]);

  return null;
}
