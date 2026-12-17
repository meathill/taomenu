import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runAfterResponse } from './after-response';

describe('runAfterResponse', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('同步登记到 waitUntil，延迟到期后才执行任务', async () => {
    const registered: Promise<unknown>[] = [];
    const task = vi.fn(async () => {});

    runAfterResponse((promise) => registered.push(promise), task, {
      label: 'test',
      delayMs: 2200,
    });

    // 回归：之前用裸 setTimeout，响应返回时 waitUntil 里什么都没有，Worker 直接取消投递
    expect(registered).toHaveLength(1);
    expect(task).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2199);
    expect(task).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('waitUntil 的 Promise 要等任务跑完才 settle', async () => {
    let finishTask: () => void = () => {};
    const registered: Promise<unknown>[] = [];
    let isSettled = false;

    runAfterResponse(
      (promise) => registered.push(promise),
      () =>
        new Promise<void>((resolve) => {
          finishTask = resolve;
        }),
      { label: 'test' },
    );
    void registered[0]?.then(() => {
      isSettled = true;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(isSettled).toBe(false);

    finishTask();
    await vi.advanceTimersByTimeAsync(0);
    expect(isSettled).toBe(true);
  });

  it('任务出错时记录日志，不让 waitUntil 的 Promise reject', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const registered: Promise<unknown>[] = [];
    const error = new Error('boom');

    runAfterResponse(
      (promise) => registered.push(promise),
      async () => {
        throw error;
      },
      { label: 'push-outbox' },
    );

    await expect(registered[0]).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith('[push-outbox]', error);
  });
});
