import { Redis } from "ioredis";
import type { PgmqClient, PgmqMessage } from "../queue/pgmq-client.js";

export type RedisQueueConfig = {
  host: string;
  port: number;
  password?: string | undefined;
  db?: number | undefined;
};

type StoredEnvelope = {
  msg_id: number;
  read_ct: number;
  enqueued_at: string;
  message: Record<string, unknown>;
};

/**
 * Redis-backed drop-in replacement for PGMQ (reuses existing `rock-redis` on DB 2).
 * Supports delayed delivery, visibility timeout (VT) leases, VT renewal, and
 * zero-busy-loop blocking poll via BLPOP.
 */
export function createRedisQueueClient(config: RedisQueueConfig): PgmqClient {
  const baseOpts = {
    host: config.host,
    port: config.port,
    password: config.password || undefined,
    db: config.db ?? 2,
    maxRetriesPerRequest: null,
    lazyConnect: false,
  };

  // Separate connection for blocking BLPOP so normal commands never stall
  const cmd = new Redis(baseOpts);
  const blocker = new Redis(baseOpts);

  cmd.on("error", (err) => {
    console.error("[redis-queue:cmd] Error:", err.message);
  });
  blocker.on("error", (err) => {
    console.error("[redis-queue:blocker] Error:", err.message);
  });

  const keys = (queue: string) => ({
    seq: `rwq:${queue}:seq`,
    ready: `rwq:${queue}:ready`,
    delayed: `rwq:${queue}:delayed`,
    inflight: `rwq:${queue}:inflight`,
    msg: (id: number | string) => `rwq:${queue}:msg:${id}`,
  });

  async function requeueExpired(queue: string): Promise<void> {
    const k = keys(queue);
    const now = Date.now();

    // 1. Move due delayed messages to ready list
    const dueDelayed = await cmd.zrangebyscore(k.delayed, "-inf", now, "LIMIT", 0, 50);
    if (dueDelayed.length > 0) {
      const pipe = cmd.pipeline();
      for (const id of dueDelayed) {
        pipe.zrem(k.delayed, id);
        pipe.rpush(k.ready, id);
      }
      await pipe.exec();
    }

    // 2. Requeue expired inflight leases back to ready list
    const expiredInflight = await cmd.zrangebyscore(k.inflight, "-inf", now, "LIMIT", 0, 50);
    if (expiredInflight.length > 0) {
      const pipe = cmd.pipeline();
      for (const id of expiredInflight) {
        pipe.zrem(k.inflight, id);
        pipe.rpush(k.ready, id);
      }
      await pipe.exec();
    }
  }

  async function leaseMsgId<T>(
    queue: string,
    idStr: string,
    vtSeconds: number,
  ): Promise<PgmqMessage<T> | null> {
    const k = keys(queue);
    const raw = await cmd.get(k.msg(idStr));
    if (!raw) return null;

    const env = JSON.parse(raw) as StoredEnvelope;
    env.read_ct = (env.read_ct ?? 0) + 1;
    const vtUntilMs = Date.now() + vtSeconds * 1000;

    const pipe = cmd.pipeline();
    pipe.set(k.msg(idStr), JSON.stringify(env));
    pipe.zadd(k.inflight, vtUntilMs, idStr);
    await pipe.exec();

    return {
      msg_id: env.msg_id,
      read_ct: env.read_ct,
      enqueued_at: env.enqueued_at,
      vt: new Date(vtUntilMs).toISOString(),
      message: env.message as T,
    };
  }

  return {
    async send(queue, payload, delay = 0) {
      const k = keys(queue);
      const msgId = await cmd.incr(k.seq);
      const envelope: StoredEnvelope = {
        msg_id: msgId,
        read_ct: 0,
        enqueued_at: new Date().toISOString(),
        message: payload,
      };
      await cmd.set(k.msg(msgId), JSON.stringify(envelope));
      if (delay > 0) {
        await cmd.zadd(k.delayed, Date.now() + delay * 1000, String(msgId));
      } else {
        await cmd.rpush(k.ready, String(msgId));
      }
      return msgId;
    },

    async read<T>(queue: string, vt: number, qty: number) {
      await requeueExpired(queue);
      const k = keys(queue);
      const results: PgmqMessage<T>[] = [];
      for (let i = 0; i < qty; i++) {
        const idStr = await cmd.lpop(k.ready);
        if (!idStr) break;
        const msg = await leaseMsgId<T>(queue, idStr, vt);
        if (msg) results.push(msg);
      }
      return results;
    },

    async readWithPoll<T>(
      queue: string,
      vt: number,
      qty: number,
      maxPollSeconds = 5,
    ) {
      await requeueExpired(queue);
      const k = keys(queue);
      const results: PgmqMessage<T>[] = [];

      // Try non-blocking batch first
      for (let i = 0; i < qty; i++) {
        const idStr = await cmd.lpop(k.ready);
        if (!idStr) break;
        const msg = await leaseMsgId<T>(queue, idStr, vt);
        if (msg) results.push(msg);
      }
      if (results.length > 0) return results;

      // Block cleanly on BLPOP until a message arrives or timeout expires
      const popped = await blocker.blpop(k.ready, Math.max(1, Math.floor(maxPollSeconds)));
      if (!popped) return [];

      const first = await leaseMsgId<T>(queue, popped[1], vt);
      if (first) results.push(first);

      for (let i = 1; i < qty; i++) {
        const idStr = await cmd.lpop(k.ready);
        if (!idStr) break;
        const msg = await leaseMsgId<T>(queue, idStr, vt);
        if (msg) results.push(msg);
      }
      return results;
    },

    async deleteMsg(queue, msgId) {
      const k = keys(queue);
      const idStr = String(msgId);
      const pipe = cmd.pipeline();
      pipe.zrem(k.inflight, idStr);
      pipe.zrem(k.delayed, idStr);
      pipe.del(k.msg(idStr));
      await pipe.exec();
      return true;
    },

    async archive(queue, msgId) {
      return this.deleteMsg(queue, msgId);
    },

    async setVt(queue, msgId, vt) {
      const k = keys(queue);
      await cmd.zadd(k.inflight, Date.now() + vt * 1000, String(msgId));
    },

    async shutdown() {
      await Promise.allSettled([cmd.quit(), blocker.quit()]);
    },
  };
}
