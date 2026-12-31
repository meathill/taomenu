'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import {
  type ActivePushSubscriptionSummary,
  decidePushSyncAction,
  type PushUiStatus,
  resolvePushTestErrorKey,
  shouldShowEnablePushButton,
  stripPushVerifyParam,
} from '@/lib/push-sync';
import {
  applicationServerKeysMatch,
  detectPushCapability,
  platformHint,
  registerStaffServiceWorker,
  subscribePush,
} from '@/lib/pwa-client';
import { NotificationBanner } from './notification-banner';
import { NotificationCard } from './notification-card';

type NotificationSetupProps = {
  storeId: string;
  variant?: 'card' | 'banner';
};

type MessageTone = 'success' | 'error';

type TestPushResponse = {
  error?: string;
  statusCode?: number;
  permanentFailure?: boolean;
  needsResubscribe?: boolean;
  result?: { anySent?: boolean };
};

export function NotificationSetup({ storeId, variant = 'card' }: NotificationSetupProps) {
  const t = useTranslations('terminal');
  const [status, setStatus] = useState<PushUiStatus>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<MessageTone>('success');
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);
  const [needsForceResubscribe, setNeedsForceResubscribe] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<{
    prompt: () => Promise<void>;
  } | null>(null);

  const showMessage = useCallback((text: string, tone: MessageTone) => {
    setMessage(text);
    setMessageTone(tone);
  }, []);

  const checkCapability = useCallback(() => {
    const cap = detectPushCapability();
    if (!cap.serviceWorker || !cap.pushManager || !cap.notification) {
      setStatus('unsupported');
      showMessage(cap.ios ? t('pushIosInstall') : t('pushNoSupport'), 'error');
      return { cap, supported: false as const };
    }
    if (cap.ios && !cap.standalone) {
      setStatus('need_install');
      showMessage(t('pushIosOnlyPwa'), 'error');
      return { cap, supported: false as const };
    }
    return { cap, supported: true as const };
  }, [showMessage, t]);

  const saveSubscription = useCallback(
    async (sub: PushSubscription) => {
      const json = sub.toJSON();
      const saveRes = await fetch(`/api/owner/stores/${storeId}/push/subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          platform: platformHint(),
        }),
      });
      const saved = (await saveRes.json().catch(() => ({}))) as {
        subscriptionId?: string;
        error?: string;
      };
      if (!saveRes.ok || !saved.subscriptionId) {
        return { ok: false as const, error: saved.error || t('pushSaveFailed') };
      }
      return { ok: true as const, subscriptionId: saved.subscriptionId };
    },
    [storeId, t],
  );

  const syncSubscription = useCallback(async () => {
    const cap = detectPushCapability();
    if (!cap.serviceWorker || !cap.pushManager || !cap.notification) {
      setStatus('unsupported');
      showMessage(cap.ios ? t('pushIosInstall') : t('pushNoSupport'), 'error');
      return;
    }
    if (cap.ios && !cap.standalone) {
      setStatus('need_install');
      showMessage(t('pushIosOnlyPwa'), 'error');
      return;
    }

    try {
      const reg = await registerStaffServiceWorker();
      if (!reg) {
        setStatus('ready');
        return;
      }
      const localSub = await reg.pushManager.getSubscription();
      if (!localSub) {
        setStatus('ready');
        return;
      }

      const [vapidRes, listRes] = await Promise.all([
        fetch(`/api/owner/stores/${storeId}/push/vapid-public-key`),
        fetch(`/api/owner/stores/${storeId}/push/subscriptions`, { cache: 'no-store' }),
      ]);
      if (!vapidRes.ok || !listRes.ok) {
        setStatus('ready');
        return;
      }

      const vapid = (await vapidRes.json()) as { configured: boolean; publicKey: string | null };
      const listed = (await listRes.json()) as {
        active: ActivePushSubscriptionSummary[];
        disabledEndpoints: string[];
      };
      const existingKey = localSub.options?.applicationServerKey ?? null;
      const keyMatches =
        vapid.publicKey !== null && existingKey !== null
          ? applicationServerKeysMatch(existingKey, vapid.publicKey)
          : true;

      const decision = decidePushSyncAction({
        localEndpoint: localSub.endpoint,
        keyMatches,
        activeSubscriptions: listed.active,
        disabledEndpoints: listed.disabledEndpoints,
      });

      if (decision.action === 'synced') {
        setSubscriptionId(decision.subscription.id);
        setNeedsForceResubscribe(false);
        setStatus(decision.subscription.verifiedAt ? 'verified' : 'subscribed');
        return;
      }

      if (decision.action === 'save_current') {
        const saved = await saveSubscription(localSub);
        if (saved.ok) {
          setSubscriptionId(saved.subscriptionId);
          setNeedsForceResubscribe(false);
          setStatus('subscribed');
          return;
        }
        setStatus('ready');
        return;
      }

      if (decision.action === 'resubscribe') {
        setNeedsForceResubscribe(true);
        if (cap.permission === 'granted' && vapid.configured && vapid.publicKey) {
          const nextSub = await subscribePush(reg, vapid.publicKey, { forceResubscribe: true });
          if (nextSub) {
            const saved = await saveSubscription(nextSub);
            if (saved.ok) {
              setSubscriptionId(saved.subscriptionId);
              setNeedsForceResubscribe(false);
              setStatus('subscribed');
              return;
            }
          }
        }
        setStatus('ready');
        return;
      }

      setStatus('ready');
    } catch {
      setStatus('ready');
    }
  }, [saveSubscription, showMessage, storeId, t]);

  useEffect(() => {
    const { supported } = checkCapability();

    function onBip(event: Event) {
      event.preventDefault();
      const e = event as Event & { prompt: () => Promise<void> };
      setDeferredPrompt({ prompt: () => e.prompt() });
    }
    window.addEventListener('beforeinstallprompt', onBip);

    function onSwMessage(event: MessageEvent) {
      if (event.data?.type === 'pushsubscriptionchange') {
        void syncSubscription();
      }
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    if (supported) {
      const params = new URLSearchParams(window.location.search);
      const verifyId = params.get('push_verify');
      if (verifyId) {
        void (async () => {
          const res = await fetch(
            `/api/owner/stores/${storeId}/push/subscriptions/${verifyId}/verify`,
            { method: 'POST' },
          );
          if (res.ok) {
            setSubscriptionId(verifyId);
            setNeedsForceResubscribe(false);
            setStatus('verified');
            showMessage(t('pushConfirmed'), 'success');
            window.history.replaceState({}, '', stripPushVerifyParam(window.location.href));
          } else {
            await syncSubscription();
          }
        })();
      } else {
        void syncSubscription();
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [checkCapability, showMessage, storeId, syncSubscription, t]);

  async function handleEnableNotifications() {
    setBusyAction('enable');
    setMessage(null);
    try {
      const { supported } = checkCapability();
      if (!supported) return;

      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showMessage(t('pushDenied'), 'error');
        setStatus('error');
        return;
      }

      const vapidRes = await fetch(`/api/owner/stores/${storeId}/push/vapid-public-key`);
      const vapid = (await vapidRes.json()) as { configured: boolean; publicKey: string | null };
      if (!vapid.configured || !vapid.publicKey) {
        showMessage(t('pushNoVapid'), 'error');
        setStatus('error');
        return;
      }

      const reg = (await registerStaffServiceWorker()) || (await navigator.serviceWorker.ready);
      const sub = await subscribePush(reg, vapid.publicKey, {
        forceResubscribe: needsForceResubscribe,
      });
      if (!sub) {
        showMessage(t('pushSubFailed'), 'error');
        setStatus('error');
        return;
      }

      const saved = await saveSubscription(sub);
      if (!saved.ok) {
        showMessage(saved.error, 'error');
        setStatus('error');
        return;
      }

      setSubscriptionId(saved.subscriptionId);
      setNeedsForceResubscribe(false);
      setStatus('subscribed');
      showMessage(t('pushEnabled'), 'success');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendTest() {
    if (!subscriptionId) return;
    setBusyAction('test');
    setMessage(null);
    try {
      const res = await fetch(
        `/api/owner/stores/${storeId}/push/subscriptions/${subscriptionId}/test`,
        { method: 'POST' },
      );
      const data = (await res.json().catch(() => ({}))) as TestPushResponse;
      if (!res.ok || data.result?.anySent === false) {
        const errorKey = resolvePushTestErrorKey({
          statusCode: data.statusCode,
          permanentFailure: data.permanentFailure,
          needsResubscribe: data.needsResubscribe,
        });
        showMessage(t(errorKey), 'error');
        if (errorKey === 'pushTestGone' || errorKey === 'pushTestResubscribe') {
          setNeedsForceResubscribe(true);
          setStatus('error');
        }
        return;
      }
      showMessage(t('pushTestSent'), 'success');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleInstallPwa() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
      return;
    }
    showMessage(detectPushCapability().ios ? t('pushIosHint') : t('pushDesktopHint'), 'success');
  }

  const showEnableButton = shouldShowEnablePushButton(status, needsForceResubscribe);
  const showInstallButton = status === 'need_install' || Boolean(deferredPrompt);
  const viewProps = {
    status,
    message,
    messageTone,
    subscriptionId,
    showEnableButton,
    showInstallButton,
    busyAction,
    onEnable: () => void handleEnableNotifications(),
    onSendTest: () => void handleSendTest(),
    onInstall: () => void handleInstallPwa(),
  };

  if (variant === 'banner') {
    return <NotificationBanner {...viewProps} />;
  }

  return <NotificationCard {...viewProps} />;
}
