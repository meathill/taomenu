import { createDb, processDueOutbox } from '@taomenu/db';
import openNextWorker, {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from './.open-next/worker.js';
import { createPushSenderFromEnv, isPushConfiguredEnv } from './lib/push-sender';

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache };

export default {
  fetch: openNextWorker.fetch,
  async scheduled(_controller, env, ctx) {
    if (!isPushConfiguredEnv(env)) {
      return;
    }
    ctx.waitUntil(processDueOutbox(createDb(env.DB), createPushSenderFromEnv(env)));
  },
} satisfies ExportedHandler<CloudflareEnv>;
