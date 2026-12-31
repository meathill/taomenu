'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

type UseMenuEditorActionsInput = {
  storeId: string;
  interfaceLocale: string;
  selectedIds: Set<string>;
  deleteTargetId: string | null;
  load: () => Promise<void>;
  exitSelectMode: () => void;
  removeSelectedId: (id: string) => void;
  setError: (error: string | null) => void;
  setMessage: (message: string | null) => void;
};

export function useMenuEditorActions({
  storeId,
  interfaceLocale,
  selectedIds,
  deleteTargetId,
  load,
  exitSelectMode,
  removeSelectedId,
  setError,
  setMessage,
}: UseMenuEditorActionsInput) {
  const t = useTranslations('menu');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  async function updateItem(itemId: string, body: Record<string, unknown>, action: string) {
    setBusyAction(action);
    setError(null);
    try {
      const response = await fetch(`/api/owner/stores/${storeId}/menu/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(t('soldOutFailed'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('soldOutFailed'));
    } finally {
      setBusyAction(null);
    }
  }

  async function copyItem(itemId: string) {
    setBusyAction(`copy-${itemId}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/owner/stores/${storeId}/menu/items/${itemId}/copy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: interfaceLocale }),
      });
      if (!response.ok) throw new Error(t('copyFailed'));
      await load();
      setMessage(t('copyDone'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('copyFailed'));
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteItem() {
    if (!deleteTargetId) return;
    const response = await fetch(`/api/owner/stores/${storeId}/menu/items/${deleteTargetId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error(t('deleteItemFailed'));
    removeSelectedId(deleteTargetId);
    await load();
    setMessage(t('deleteItemDone'));
  }

  async function batchUpdate(body: Record<string, unknown>, action: string) {
    if (selectedIds.size === 0) return;
    setBusyAction(action);
    setError(null);
    try {
      const response = await fetch(`/api/owner/stores/${storeId}/menu/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: [...selectedIds], ...body }),
      });
      if (!response.ok) throw new Error(t('batchFailed'));
      exitSelectMode();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('batchFailed'));
    } finally {
      setBusyAction(null);
    }
  }

  async function publishMenu() {
    setMessage(null);
    const response = await fetch(`/api/owner/stores/${storeId}/menu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publish' }),
    });
    const data = (await response.json().catch(() => null)) as {
      error?: string;
      issues?: Array<{ message: string }>;
    } | null;
    if (!response.ok) {
      throw new Error(data?.issues?.[0]?.message || data?.error || t('publishFailed'));
    }
    await load();
    setError(null);
    setMessage(t('publishDone'));
  }

  return {
    busyAction,
    setBusyAction,
    updateItem,
    copyItem,
    deleteItem,
    batchUpdate,
    publishMenu,
  };
}
