'use client';

import { BellRingingIcon, BellSlashIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import type { PushUiStatus } from '@/lib/push-sync';

type NotificationBannerProps = {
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

export function NotificationBanner({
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
}: NotificationBannerProps) {
  const t = useTranslations('terminal');

  if (status === 'loading') {
    return (
      <section className="rounded-2xl border border-border bg-white px-4 py-3 text-xs font-medium text-muted-foreground">
        {t('pushStatusChecking')}
      </section>
    );
  }

  if (status === 'unsupported') {
    return (
      <section className="rounded-2xl border border-border bg-paper-50 px-4 py-3 text-xs text-muted-foreground">
        <span className="font-semibold text-ink-900">{t('pushStatusNotEnabled')}</span>
        {' · '}
        {message || t('pushUnsupported')}
      </section>
    );
  }

  const isEnabled = status === 'subscribed' || status === 'verified';
  const showTestButton = isEnabled && Boolean(subscriptionId);

  return (
    <section
      className={[
        'rounded-2xl border px-4 py-3',
        isEnabled ? 'border-jade-200 bg-jade-50/70' : 'border-brand-200 bg-brand-50/70',
      ].join(' ')}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          {isEnabled ? (
            <CheckCircleIcon className="mt-0.5 size-5 shrink-0 text-jade-600" weight="fill" />
          ) : status === 'need_install' ? (
            <BellSlashIcon className="mt-0.5 size-5 shrink-0 text-brand-600" weight="duotone" />
          ) : (
            <BellRingingIcon className="mt-0.5 size-5 shrink-0 text-brand-600" weight="duotone" />
          )}
          <div className="min-w-0">
            <p
              className={[
                'text-sm font-bold',
                isEnabled ? 'text-jade-800' : 'text-ink-900',
              ].join(' ')}
            >
              {status === 'verified'
                ? t('pushVerified')
                : isEnabled
                  ? t('pushStatusEnabled')
                  : t('pushStatusNotEnabled')}
            </p>
            {message ? (
              <p
                className={
                  messageTone === 'success'
                    ? 'mt-0.5 text-xs font-medium text-jade-700'
                    : 'mt-0.5 text-xs font-medium text-brand-700'
                }
              >
                {message}
              </p>
            ) : !isEnabled ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{t('pushDesc')}</p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {showInstallButton ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyAction !== null}
              onClick={onInstall}
            >
              {t('pushInstall')}
            </Button>
          ) : null}

          {showEnableButton ? (
            <Button
              type="button"
              size="sm"
              variant="default"
              pending={busyAction === 'enable'}
              busy={busyAction !== null}
              onClick={onEnable}
            >
              {t('pushEnable')}
            </Button>
          ) : null}

          {showTestButton ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              pending={busyAction === 'test'}
              busy={busyAction !== null}
              onClick={onSendTest}
            >
              {t('pushTest')}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
