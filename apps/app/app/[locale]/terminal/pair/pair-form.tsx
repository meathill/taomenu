'use client';

import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/button';
import { fieldClassName } from '@/components/ui/field';
import { detectPushCapability } from '@/lib/pwa-client';
import { isValidPairingCodeInput, normalizeManualPairingCode } from './pair-code';

type PairFormProps = {
  code: string | null;
};

export function PairForm({ code }: PairFormProps) {
  const t = useTranslations('terminal');
  const [manualCode, setManualCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showIosPwaTip, setShowIosPwaTip] = useState(false);

  const normalizedInitialCode = code ? normalizeManualPairingCode(code) : '';
  const effectiveCode = normalizedInitialCode || normalizeManualPairingCode(manualCode);
  const isCodeValid = isValidPairingCodeInput(effectiveCode);

  useEffect(() => {
    if (!code) return;
    const cap = detectPushCapability();
    if (cap.ios && !cap.standalone) {
      setShowIosPwaTip(true);
    }
  }, [code]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCodeValid) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/terminal/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: effectiveCode, name }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(
          data?.error === 'TERMINAL_LIMIT'
            ? t('pairSeatLimit')
            : data?.error === 'STAFF_ALREADY_PAIRED'
              ? t('pairAlreadyPaired')
              : data?.error === 'OWNER_CANNOT_PAIR'
                ? t('pairOwnerNotAllowed')
                : t('pairFailed'),
        );
        return;
      }
      window.location.assign('/terminal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
      {showIosPwaTip ? (
        <div
          role="note"
          className="rounded-xl border border-gold-300 bg-gold-50 p-3 text-xs leading-5 text-ink-900"
        >
          {t('pairIosPwaTip')}
        </div>
      ) : null}

      {normalizedInitialCode ? (
        <div>
          <p className="text-sm font-bold text-ink-900">{t('pairCode')}</p>
          <p className="mt-2 rounded-xl border border-jade-600 bg-jade-50 px-3 py-3 text-center font-mono text-3xl font-black tracking-[0.18em] text-ink-900">
            {normalizedInitialCode}
          </p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('pairCodeConfirm')}</p>
        </div>
      ) : (
        <label className="block text-sm font-bold text-ink-900">
          {t('pairCode')}
          <input
            value={manualCode}
            onChange={(event) => setManualCode(normalizeManualPairingCode(event.target.value))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={t('pairCodeHint')}
            className={`mt-2 text-center font-mono text-2xl font-black tracking-[0.18em] ${fieldClassName}`}
          />
          <span className="mt-2 block text-xs font-normal leading-5 text-muted-foreground">
            {t('pairManualHint')}
          </span>
        </label>
      )}

      <label className="block text-sm font-bold text-ink-900">
        {t('deviceName')}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          placeholder={t('deviceNameHint')}
          className={`mt-2 ${fieldClassName}`}
        />
      </label>
      {error ? <p className="text-sm font-semibold text-brand-600">{error}</p> : null}
      <Button
        type="submit"
        variant="default"
        size="lg"
        pending={busy}
        disabled={!isCodeValid || !name.trim()}
        className="w-full"
      >
        {t('pairDevice')}
      </Button>
    </form>
  );
}
