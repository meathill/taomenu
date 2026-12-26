export type ActivePushSubscriptionSummary = {
  id: string;
  endpoint: string;
  verifiedAt: string | null;
  lastSuccessAt: string | null;
};

export type PushSyncDecision =
  | { action: 'none' }
  | { action: 'resubscribe' }
  | { action: 'save_current' }
  | { action: 'synced'; subscription: ActivePushSubscriptionSummary };

export function decidePushSyncAction(input: {
  localEndpoint: string | null;
  keyMatches: boolean;
  activeSubscriptions: ActivePushSubscriptionSummary[];
  disabledEndpoints: string[];
}): PushSyncDecision {
  if (!input.localEndpoint) {
    return { action: 'none' };
  }
  if (!input.keyMatches) {
    return { action: 'resubscribe' };
  }
  const active = input.activeSubscriptions.find((item) => item.endpoint === input.localEndpoint);
  if (active) {
    return { action: 'synced', subscription: active };
  }
  if (input.disabledEndpoints.includes(input.localEndpoint)) {
    return { action: 'resubscribe' };
  }
  return { action: 'save_current' };
}

export type PushTestErrorKey =
  | 'pushTestGone'
  | 'pushTestResubscribe'
  | 'pushTestNetwork'
  | 'pushTestFailed';

export function resolvePushTestErrorKey(input: {
  statusCode?: number;
  permanentFailure?: boolean;
  needsResubscribe?: boolean;
}): PushTestErrorKey {
  if (input.permanentFailure || input.statusCode === 404 || input.statusCode === 410) {
    return 'pushTestGone';
  }
  if (input.needsResubscribe || input.statusCode === 403 || input.statusCode === 400) {
    return 'pushTestResubscribe';
  }
  if (input.statusCode === 0) {
    return 'pushTestNetwork';
  }
  return 'pushTestFailed';
}
