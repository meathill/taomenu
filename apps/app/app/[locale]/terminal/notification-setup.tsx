'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/button';
import {
  type ActivePushSubscriptionSummary,
  decidePushSyncAction,
  resolvePushTestErrorKey,
} from '@/lib/push-sync';
import {
  applicationServerKeysMatch,
  detectPushCapability,
  platformHint,
  registerStaffServiceWorker,
  subscribePush,
} from '@/lib/pwa-client';

type NotificationSetupProps = {
  storeId: string;
};

type Status =
  | 'idle'
  | 'loading'
  | 'need_install'
  | 'ready'
  | 'subscribed'
  | 'verified'
  | 'unsupported'
  | 'error';

type MessageTone = 'success' | 'error';

type TestPushResponse = {
  error?: string;
  statusCode?: number;
  permanentFailure?: boolean;
  needsResubscribe?: boolean;
  result?: { anySent?: boolean };
};

export function NotificationSetup({ storeId }: NotificationSetupProps) {
  const t = useTranslations('terminal');
  const [status, setStatus] = useState<Status>('loading');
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

  const refreshCapability = useCallback(() => {
    const cap = detectPushCapability();
    if (!cap.serviceWorker || !cap.pushManager || !cap.notification) {
      setStatus('unsupported');
      showMessage(cap.ios ? t('pushIosInstall') : t('pushNoSupport'), 'error');
      return cap;
    }
    if (cap.ios && !cap.standalone) {
      setStatus('need_install');
      showMessage(t('pushIosOnlyPwa'), 'error');
      return cap;
    }
    setStatus('ready');
    return cap;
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
    if (!cap.serviceWorker || !cap.pushManager || !cap.notification) return;
    if (cap.ios && !cap.standalone) return;

    const reg = await registerStaffServiceWorker();
    if (!reg) return;
    const localSub = await reg.pushManager.getSubscription();
    if (!localSub) return;

    const [vapidRes, listRes] = await Promise.all([
      fetch(`/api/owner/stores/${storeId}/push/vapid-public-key`),
      fetch(`/api/owner/stores/${storeId}/push/subscriptions`, { cache: 'no-store' }),
    ]);
    if (!vapidRes.ok || !listRes.ok) return;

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
      }
      return;
    }

    if (decision.action === 'resubscribe') {
      setNeedsForceResubscribe(true);
      if (cap.permission === 'granted' && vapid.configured && vapid.publicKey) {
        const nextSub = await subscribePush(reg, vapid.publicKey, { forceResubscribe: true });
        if (!nextSub) return;
        const saved = await saveSubscription(nextSub);
        if (saved.ok) {
          setSubscriptionId(saved.subscriptionId);
          setNeedsForceResubscribe(false);
          setStatus('subscribed');
        }
      }
    }
  }, [saveSubscription, storeId]);

  useEffect(() => {
    refreshCapability();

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
          window.history.replaceState({}, '', '/terminal');
        }
      })();
    } else {
      void syncSubscription();
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [refreshCapability, showMessage, storeId, syncSubscription, t]);

  async function enableNotifications() {
    setBusyAction('enable');
    setMessage(null);
    try {
      const cap = refreshCapability();
      if (!cap.serviceWorker || !cap.pushManager || !cap.notification) return;
      if (cap.ios && !cap.standalone) return;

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

  async function sendTest() {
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

  async function installPwa() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
      return;
    }
    showMessage(detectPushCapability().ios ? t('pushIosHint') : t('pushDesktopHint'), 'success');
  }

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-ink-900">{t('pushTitle')}</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('pushDesc')}</p>

      {message ? (
        <p
          className={
            messageTone === 'success'
              ? 'mt-3 text-xs font-medium text-jade-600'
              : 'mt-3 text-xs font-medium text-brand-600'
          }
        >
          {message}
        </p>
      ) : null}

      <div className="mt-3 flex flex-col gap-2">
        {(status === 'need_install' || deferredPrompt) && (
          <button
            type="button"
            onClick={() => void installPwa()}
            className="min-h-11 rounded-xl border border-border text-sm font-bold text-ink-900"
          >
            {t('pushInstall')}
          </button>
        )}

        {(status === 'ready' || status === 'subscribed' || status === 'error') && (
          <Button
            type="button"
            variant="default"
            pending={busyAction === 'enable'}
            busy={busyAction !== null}
            onClick={() => void enableNotifications()}
          >
            {t('pushEnable')}
          </Button>
        )}

        {(status === 'subscribed' || status === 'verified') && subscriptionId ? (
          <Button
            type="button"
            variant="outline"
            pending={busyAction === 'test'}
            busy={busyAction !== null}
            onClick={() => void sendTest()}
          >
            {t('pushTest')}
          </Button>
        ) : null}

        {status === 'verified' ? (
          <p className="text-xs font-semibold text-jade-600">{t('pushVerified')}</p>
        ) : null}

        {status === 'unsupported' ? (
          <p className="text-xs text-muted-foreground">{t('pushUnsupported')}</p>
        ) : null}
      </div>
    </section>
  );
}
