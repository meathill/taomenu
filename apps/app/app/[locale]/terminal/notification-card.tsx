'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import type { PushUiStatus } from '@/lib/push-sync';

type NotificationCardProps = {
  status: PushUiStatus;
  message: string | null;
  messageTone: 'success' | 'error';
  subscriptionId: string | null;
  showEnableButton: boolean;
  showInstallButton: boolean;
  busyAction: string | null;
  onEnable: () => void;
  onSendTest: () => void;
  onInstall: () => void;
};

export function NotificationCard({
  status,
  message,
  messageTone,
  subscriptionId,
  showEnableButton,
  showInstallButton,
  busyAction,
  onEnable,
  onSendTest,
  onInstall,
}: NotificationCardProps) {
  const t = useTranslations('terminal');

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-ink-900">{t('pushTitle')}</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('pushDesc')}</p>

      {status === 'loading' ? (
        <p className="mt-3 text-xs text-muted-foreground">{t('pushStatusChecking')}</p>
      ) : null}

      {status === 'subscribed' ? (
        <p className="mt-3 text-xs font-semibold text-jade-600">{t('pushStatusEnabled')}</p>
      ) : null}

      {message ? (
        <p
          className={
            messageTone === 'success'
              ? 'mt-2 text-xs font-medium text-jade-600'
              : 'mt-2 text-xs font-medium text-brand-600'
          }
        >
          {message}
        </p>
      ) : null}

      <div className="mt-3 flex flex-col gap-2">
        {showInstallButton ? (
          <button
            type="button"
            onClick={onInstall}
            className="min-h-11 rounded-xl border border-border text-sm font-bold text-ink-900"
          >
            {t('pushInstall')}
          </button>
        ) : null}

        {showEnableButton ? (
          <Button
            type="button"
            variant="default"
            pending={busyAction === 'enable'}
            busy={busyAction !== null}
            onClick={onEnable}
          >
            {t('pushEnable')}
          </Button>
        ) : null}

        {(status === 'subscribed' || status === 'verified') && subscriptionId ? (
          <Button
            type="button"
            variant="outline"
            pending={busyAction === 'test'}
            busy={busyAction !== null}
            onClick={onSendTest}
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
