declare module '*/.open-next/worker.js' {
  export class DOQueueHandler {}
  export class DOShardedTagCache {}
  export class BucketCachePurge {}
  const worker: ExportedHandler<CloudflareEnv>;
  export default worker;
}
