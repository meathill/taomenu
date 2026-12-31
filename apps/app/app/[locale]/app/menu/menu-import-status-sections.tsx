'use client';

import { CameraIcon, FilePdfIcon } from '@phosphor-icons/react';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useRef } from 'react';
import { Button } from '@/components/button';
import { HiddenFileInput } from '@/components/hidden-file-input';
import { getMenuImportFailureKey, isRetryableMenuImportFailure } from './menu-import-failure';

export function MenuImportProgressCard({
  status,
  progress,
  discardButton,
}: {
  status: 'queued' | 'processing';
  progress: number;
  discardButton: ReactNode;
}) {
  const t = useTranslations('menu');
  return (
    <div className="mt-4" role="status" aria-live="polite">
      <div className="flex items-center justify-between text-sm font-semibold text-ink-900">
        <span>{status === 'queued' ? t('importQueued') : t('importProcessing')}</span>
        <span>{progress}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
        <div
          className="h-full rounded-full bg-indigo-600 transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t('importCanLeave')}</p>
      {status === 'queued' ? discardButton : null}
    </div>
  );
}

export function MenuImportFailedCard({
  errorCode,
  busyAction,
  onRetry,
}: {
  errorCode: string | null;
  busyAction: string | null;
  onRetry: () => void;
}) {
  const t = useTranslations('menu');
  return (
    <div className="mt-4 rounded-xl border border-brand-200 bg-white p-3">
      <p className="text-sm font-semibold text-brand-600">{t('importFailed')}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t(getMenuImportFailureKey(errorCode))}</p>
      {isRetryableMenuImportFailure(errorCode) ? (
        <Button
          type="button"
          variant="default"
          pending={busyAction === 'retry'}
          busy={busyAction !== null}
          onClick={onRetry}
          className="mt-3 bg-indigo-700 hover:bg-indigo-700/90"
        >
          {t('importRetry')}
        </Button>
      ) : null}
    </div>
  );
}

export function MenuImportDraftCard({
  busyAction,
  discardButton,
  onRetry,
}: {
  busyAction: string | null;
  discardButton: ReactNode;
  onRetry: () => void;
}) {
  const t = useTranslations('menu');
  return (
    <div className="mt-4 rounded-xl border border-indigo-200 bg-white p-3">
      <p className="text-xs leading-5 text-ink-900">{t('importDraftNotStarted')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="default"
          pending={busyAction === 'retry'}
          busy={busyAction !== null}
          onClick={onRetry}
          className="mt-3 bg-indigo-700 hover:bg-indigo-700/90"
        >
          {t('importRetry')}
        </Button>
        {discardButton}
      </div>
    </div>
  );
}

export function MenuImportUploadForm({
  file,
  usage,
  busyAction,
  onFileChange,
  onSubmit,
}: {
  file: File | null;
  usage: { used: number; limit: number } | null;
  busyAction: string | null;
  onFileChange: (file: File | null) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const t = useTranslations('menu');
  const importInputRef = useRef<HTMLInputElement>(null);

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <button
        type="button"
        onClick={() => importInputRef.current?.click()}
        className="flex min-h-24 w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-white px-4 text-center"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-indigo-700">
          <CameraIcon className="size-5" weight="bold" aria-hidden />
          <FilePdfIcon className="size-5" weight="bold" aria-hidden />
          {t('importChooseFile')}
        </span>
        <span className="mt-1 text-xs text-muted-foreground">
          {file?.name ?? t('importFileHint')}
        </span>
      </button>
      <HiddenFileInput
        ref={importInputRef}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
      />
      <Button
        type="submit"
        variant="default"
        size="lg"
        pending={busyAction === 'upload'}
        busy={busyAction !== null}
        disabled={!file || !usage || usage.used >= usage.limit}
        className="w-full bg-indigo-700 hover:bg-indigo-700/90"
      >
        {t('importStart')}
      </Button>
    </form>
  );
}
