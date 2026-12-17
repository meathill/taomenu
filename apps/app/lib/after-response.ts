export type WaitUntil = (promise: Promise<unknown>) => void;

/**
 * 在响应返回后继续执行任务（可延迟）。
 * Cloudflare Workers 会在响应返回后取消没有登记到 waitUntil 的定时器和 Promise，
 * 所以延迟和任务本身必须整体交给 waitUntil，不能在外面裸用 setTimeout。
 * waitUntil 最多延长约 30 秒，只适合短任务。
 */
export function runAfterResponse(
  waitUntil: WaitUntil,
  task: () => Promise<unknown>,
  options: { label: string; delayMs?: number },
): void {
  const delayMs = options.delayMs ?? 0;
  async function run() {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    await task();
  }
  waitUntil(
    run().catch((error: unknown) => {
      console.error(`[${options.label}]`, error);
    }),
  );
}
